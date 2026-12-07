import './ui/candy.css';
import { HandTracker } from '../app/motion/HandTracker';
import { AudioDirector } from './audio/AudioDirector';
import type { CurriculumLevel, SubjectKey } from './core/CurriculumRegistry';
import { loadQuestSave, recordLevelClear, updateQuestSave, type QuestSave } from './core/SaveStore';
import { SceneManager, type SceneApi } from './core/SceneManager';
import { InputRouter } from './input/InputRouter';
import { VoiceAsrBridge } from './input/VoiceAsrBridge';
import { mountCloudCatch } from './scenes/CloudCatchScene';
import { mountFruitSlice } from './scenes/FruitSliceScene';
import { mountGardenDefense } from './scenes/GardenDefenseScene';
import { mountHanziMagic } from './scenes/HanziMagicScene';
import { mountTonePose } from './scenes/TonePoseScene';
import { openParentPanel, openStickerAlbum, showWinCelebration } from './ui/CandyKit';
import { mountLevelGrid } from './ui/LevelGridScreen';
import { mountLobby } from './ui/LobbyScreen';
import { GardenStage } from './world3d/GardenStage';
import { resolveQualityProfile } from './world3d/QualityProfile';

type RouteState =
  | { kind: 'lobby'; subject: SubjectKey }
  | { kind: 'grid'; subject: SubjectKey }
  | { kind: 'scene'; level: CurriculumLevel };

export function startQuest(): void {
  const root = document.getElementById('kid-root');
  if (!root) throw new Error('Missing #kid-root');
  for (const id of ['app', 'game-container']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }

  root.innerHTML = `
    <div class="quest-root">
      <div class="quest-stage3d"></div>
      <div class="quest-ui-host"></div>
      <div class="quest-gesture-cursor" aria-hidden="true"></div>
    </div>`;

  const questRoot = root.querySelector<HTMLElement>('.quest-root')!;
  const stageHost = root.querySelector<HTMLElement>('.quest-stage3d')!;
  const uiHost = root.querySelector<HTMLElement>('.quest-ui-host')!;
  const cursorEl = root.querySelector<HTMLElement>('.quest-gesture-cursor')!;

  let save: QuestSave = loadQuestSave();
  const quality = resolveQualityProfile(save.qualityMode);
  const stage3d = new GardenStage(stageHost, quality);
  const audio = new AudioDirector(import.meta.env.BASE_URL);
  const input = new InputRouter({ width: window.innerWidth, height: window.innerHeight });
  const asr = new VoiceAsrBridge();
  const scenes = new SceneManager();

  audio.setSoundOn(save.soundOn);
  audio.setMusicOn(save.musicOn);
  const unsubVoice = audio.onVoiceEvent((kind) => {
    if (kind === 'start') stage3d.setDoudouMood('talk', 2.0);
  });

  const detachDom = input.attachDom(questRoot);
  const onFirstPointerDown = () => {
    audio.unlock();
    if (save.soundOn && save.musicOn) audio.startBgm();
  };
  window.addEventListener('pointerdown', onFirstPointerDown, { once: true });

  const onResize = () => {
    stage3d.resize(window.innerWidth, window.innerHeight);
    input.setStageSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  // Real-time gesture cursor, 650ms dwell / pinch click, and Doudou eye tracking
  let handActive = false;
  let dwellEl: HTMLElement | null = null;
  let dwellSince = 0;
  let lastTapAt = 0;

  const triggerHandElement = (pt: { x: number; y: number }) => {
    const now = performance.now();
    if (now - lastTapAt < 450) return;
    const hit = document.elementFromPoint(pt.x, pt.y)?.closest<HTMLElement>('button, [data-seed]');
    if (hit && !hit.hasAttribute('disabled')) {
      lastTapAt = now;
      hit.click();
    }
  };

  const unsubMove = input.on('pointerMove', (pt) => {
    stage3d.lookAtNormalized(pt.x / Math.max(1, window.innerWidth), pt.y / Math.max(1, window.innerHeight));
    if (handActive) {
      cursorEl.classList.add('is-visible');
      cursorEl.style.left = `${pt.x}px`;
      cursorEl.style.top = `${pt.y}px`;
      const over = document.elementFromPoint(pt.x, pt.y)?.closest<HTMLElement>('button, [data-seed]') ?? null;
      if (over !== dwellEl) {
        dwellEl = over;
        dwellSince = performance.now();
      } else if (over && performance.now() - dwellSince >= 650) {
        dwellSince = performance.now() + 900;
        triggerHandElement(pt);
      }
    }
  });
  const unsubPinchStart = input.on('pinchStart', (pt) => {
    cursorEl.classList.add('is-pinch');
    if (handActive) triggerHandElement(pt);
  });
  const unsubPinchEnd = input.on('pinchEnd', () => cursorEl.classList.remove('is-pinch'));

  let tracker: HandTracker | null = null;
  let gestureState = 'idle';
  let activeSubject: SubjectKey = 'pinyin';
  let route: RouteState = { kind: 'lobby', subject: activeSubject };

  const navigateBack = (): boolean => {
    const modal = uiHost.querySelector('.quest-modal-backdrop');
    if (modal) {
      modal.remove();
      audio.playSfx('tap');
      return true;
    }
    if (route.kind === 'scene') {
      audio.playSfx('tap');
      showLevelGrid(route.level.subject);
      return true;
    }
    if (route.kind === 'grid') {
      audio.playSfx('tap');
      showLobby(route.subject);
      return true;
    }
    return false;
  };

  const unsubBack = input.on('back', () => {
    navigateBack();
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' && e.key !== 'Backspace') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (navigateBack()) {
      e.preventDefault();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const toggleGesture = () => {
    if (tracker && (gestureState === 'ready' || gestureState === 'loading')) {
      tracker.stop();
      tracker = null;
      handActive = false;
      gestureState = 'idle';
      cursorEl.classList.remove('is-visible');
      save = updateQuestSave((d) => {
        d.gestureOn = false;
      });
      if (route.kind === 'lobby') showLobby(activeSubject);
      return;
    }
    tracker = new HandTracker(
      {
        onFrame: (f) => {
          handActive = f.present;
          if (!f.present) cursorEl.classList.remove('is-visible');
          input.feedHandFrame(f);
        },
        onState: (s) => {
          gestureState = s;
          if (s === 'ready') {
            save = updateQuestSave((d) => {
              d.gestureOn = true;
            });
          }
          if (s === 'error') {
            handActive = false;
            save = updateQuestSave((d) => {
              d.gestureOn = false;
            });
          }
          if (route.kind === 'lobby') showLobby(activeSubject);
        },
      },
      { lowPower: quality.lowPowerCam, fpsCap: quality.cameraFps }
    );
    void tracker.start();
  };

  // E2E hook for synthetic hand frames & save inspection
  (window as unknown as { __questTest?: unknown }).__questTest = {
    feedHandFrame: (f: Parameters<InputRouter['feedHandFrame']>[0]) => {
      handActive = f.present;
      if (!f.present) cursorEl.classList.remove('is-visible');
      input.feedHandFrame(f);
    },
    getSave: () => loadQuestSave(),
  };

  function showLobby(initialSubject: SubjectKey = activeSubject): void {
    audio.stopVoice();
    save = loadQuestSave();
    activeSubject = initialSubject;
    route = { kind: 'lobby', subject: initialSubject };
    stage3d.setMode('lobby');
    stage3d.clearBattleActors();
    scenes.mount(() =>
      mountLobby(uiHost, {
        save,
        audio,
        gestureState,
        initialSubject,
        onSubjectChange: (sub) => {
          activeSubject = sub;
          if (route.kind === 'lobby') route = { kind: 'lobby', subject: sub };
        },
        onToggleGesture: toggleGesture,
        onToggleSound: () => {
          save = updateQuestSave((d) => {
            d.soundOn = !d.soundOn;
          });
          audio.setSoundOn(save.soundOn);
          if (save.soundOn && save.musicOn) audio.startBgm();
          showLobby(activeSubject);
        },
        onOpenAlbum: () => openStickerAlbum(uiHost, save, audio),
        onOpenParent: () =>
          openParentPanel(uiHost, save, audio, (next) => {
            save = next;
            audio.setMusicOn(save.musicOn);
            showLobby(activeSubject);
          }),
        onEnterSubject: (sub) => showLevelGrid(sub),
        onStartLevel: (lvl) => startLevel(lvl),
      })
    );
  }

  function showLevelGrid(subject: SubjectKey): void {
    audio.stopVoice();
    save = loadQuestSave();
    activeSubject = subject;
    route = { kind: 'grid', subject };
    stage3d.setMode('lobby');
    stage3d.clearBattleActors();
    scenes.mount(() =>
      mountLevelGrid(uiHost, {
        subject,
        save,
        audio,
        onBack: () => showLobby(subject),
        onSelectLevel: (lvl) => startLevel(lvl),
      })
    );
  }

  function startLevel(level: CurriculumLevel): void {
    audio.stopVoice();
    save = loadQuestSave();
    activeSubject = level.subject;
    route = { kind: 'scene', level };
    const api: SceneApi = {
      level,
      save,
      audio,
      input,
      asr,
      stage3d,
      overlayRoot: uiHost,
      onComplete: (stars, stickerId) => {
        save = recordLevelClear(level.id, stars, stickerId ?? level.rewardSticker, 15);
        showWinCelebration(uiHost, {
          title: `${level.title} 通关啦！`,
          stickerId: stickerId ?? level.rewardSticker,
          audio,
          onReplay: () => startLevel(level),
          onHome: () => showLevelGrid(level.subject),
        });
      },
      onExit: () => showLevelGrid(level.subject),
    };

    scenes.mount(() => {
      switch (level.scene) {
        case 'defense':
          return mountGardenDefense(uiHost, api);
        case 'slice':
          return mountFruitSlice(uiHost, api);
        case 'hanzi':
          return mountHanziMagic(uiHost, api);
        case 'catch':
          return mountCloudCatch(uiHost, api);
        case 'tone':
          return mountTonePose(uiHost, api);
      }
    });
  }

  showLobby();

  const cleanup = () => {
    window.removeEventListener('pointerdown', onFirstPointerDown);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKeyDown);
    unsubMove();
    unsubPinchStart();
    unsubPinchEnd();
    unsubBack();
    unsubVoice();
    tracker?.stop();
    detachDom();
    scenes.destroy();
    stage3d.destroy();
    audio.destroy();
  };
  window.addEventListener('beforeunload', cleanup, { once: true });
}
