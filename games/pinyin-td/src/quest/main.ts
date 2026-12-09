import './ui/candy.css';
import { HandTracker } from '../app/motion/HandTracker';
import { AudioDirector } from './audio/AudioDirector';
import { exitApplication } from './core/AppShell';
import type { CurriculumLevel, SubjectKey } from './core/CurriculumRegistry';
import { loadQuestSave, recordLevelClear, updateQuestSave, type QuestSave } from './core/SaveStore';
import { SceneManager, type SceneApi } from './core/SceneManager';
import { InputRouter } from './input/InputRouter';
import { QuestGestureCursor } from './input/QuestGestureCursor';
import { VoiceAsrBridge } from './input/VoiceAsrBridge';
import { mountBubbleSpeak } from './scenes/BubbleSpeakScene';
import { mountCloudCatch } from './scenes/CloudCatchScene';
import { mountFruitSlice } from './scenes/FruitSliceScene';
import { mountGardenDefense } from './scenes/GardenDefenseScene';
import { mountHanziMagic } from './scenes/HanziMagicScene';
import { mountMemoryPair } from './scenes/MemoryPairScene';
import { mountShadowMatch } from './scenes/ShadowMatchScene';
import { mountTonePose } from './scenes/TonePoseScene';
import { mountWhackMole } from './scenes/WhackMoleScene';
import { openExitConfirm, openParentPanel, openStickerAlbum, showWinCelebration } from './ui/CandyKit';
import { mountLevelGrid } from './ui/LevelGridScreen';
import { mountLobby } from './ui/LobbyScreen';
import { GardenStage } from './world3d/GardenStage';
import { resolveQualityProfile } from './world3d/QualityProfile';

type RouteState =
  | { kind: 'lobby'; subject: SubjectKey }
  | { kind: 'grid'; subject: SubjectKey }
  | { kind: 'scene'; level: CurriculumLevel };

const SUBJECT_ORDER: SubjectKey[] = ['pinyin', 'hanzi', 'english', 'arcade'];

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
      <div class="quest-cam-preview is-hidden" aria-hidden="true"></div>
    </div>`;

  const questRoot = root.querySelector<HTMLElement>('.quest-root')!;
  const stageHost = root.querySelector<HTMLElement>('.quest-stage3d')!;
  const uiHost = root.querySelector<HTMLElement>('.quest-ui-host')!;
  const camPreview = root.querySelector<HTMLElement>('.quest-cam-preview')!;

  let save: QuestSave = loadQuestSave();
  const quality = resolveQualityProfile(save.qualityMode);
  const stage3d = new GardenStage(stageHost, quality);
  const audio = new AudioDirector(import.meta.env.BASE_URL);
  const input = new InputRouter({ width: window.innerWidth, height: window.innerHeight }, save.gestureGain);
  const asr = new VoiceAsrBridge();
  const scenes = new SceneManager();

  audio.setSoundOn(save.soundOn);
  audio.setMusicOn(save.musicOn);
  const unsubVoice = audio.onVoiceEvent((kind) => {
    if (kind === 'start') stage3d.setDoudouMood('talk', 2.0);
  });

  const cursor = new QuestGestureCursor({
    host: questRoot,
    uiRoot: uiHost,
    input,
    gain: save.gestureGain,
    onActivate: () => {
      audio.playSfx('tap');
    },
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

  const unsubMove = input.on('pointerMove', (pt) => {
    stage3d.lookAtNormalized(pt.x / Math.max(1, window.innerWidth), pt.y / Math.max(1, window.innerHeight));
  });

  let tracker: HandTracker | null = null;
  let gestureState = 'idle';
  let activeSubject: SubjectKey = 'pinyin';
  let route: RouteState = { kind: 'lobby', subject: activeSubject };

  const stopGesture = (persistOff: boolean) => {
    tracker?.stop();
    tracker = null;
    gestureState = 'idle';
    camPreview.classList.add('is-hidden');
    camPreview.replaceChildren();
    if (persistOff) {
      save = updateQuestSave((d) => {
        d.gestureOn = false;
      });
    }
    if (route.kind === 'lobby') showLobby(activeSubject);
  };

  const startGesture = (userInitiated: boolean) => {
    if (tracker && (gestureState === 'ready' || gestureState === 'loading')) return;
    camPreview.replaceChildren();
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cam-close';
    closeBtn.setAttribute('aria-label', '关闭手势摄像头');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
      audio.playSfx('tap');
      stopGesture(true);
    });

    tracker = new HandTracker(
      {
        onFrame: (f) => {
          if (f.present) camPreview.classList.remove('is-hidden');
          input.feedHandFrame(f);
        },
        onState: (s, message) => {
          gestureState = s;
          if (s === 'ready') {
            camPreview.classList.remove('is-hidden');
            if (!camPreview.querySelector('.cam-close')) camPreview.appendChild(closeBtn);
            save = updateQuestSave((d) => {
              d.gestureOn = true;
            });
            cursor.showToast(
              userInitiated ? '摄像头好了，举起小手停一停就能选！' : '手势已自动开启，挥挥手就能玩！',
              3200
            );
          } else if (s === 'error') {
            tracker = null;
            camPreview.classList.add('is-hidden');
            camPreview.replaceChildren();
            if (userInitiated) {
              cursor.showToast(message ?? '没找到摄像头，点按或遥控也能玩哦', 3400);
            }
          }
          if (route.kind === 'lobby') showLobby(activeSubject);
        },
      },
      { preview: camPreview, lowPower: quality.lowPowerCam, fpsCap: quality.cameraFps }
    );
    void tracker.start();
  };

  const toggleGesture = () => {
    if (tracker && (gestureState === 'ready' || gestureState === 'loading')) {
      stopGesture(true);
      return;
    }
    startGesture(true);
  };

  const handleExitApp = async () => {
    audio.stopVoice();
    tracker?.stop();
    tracker = null;
    const mode = await exitApplication();
    if (mode === 'browser') {
      cursor.showToast('已暂停休息，直接关闭页面窗口就可以啦～', 3200);
    } else if (mode === 'fullscreen') {
      cursor.showToast('已退出全屏模式～', 2600);
    }
  };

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

  const unsubSwipe = input.on('swipe', ({ dir }) => {
    if (uiHost.querySelector('.quest-modal-backdrop')) return;
    const delta = dir === 'right' ? 1 : -1;
    if (route.kind === 'lobby') {
      const idx = SUBJECT_ORDER.indexOf(activeSubject);
      const next = SUBJECT_ORDER[(idx + delta + SUBJECT_ORDER.length) % SUBJECT_ORDER.length];
      audio.playSfx('tap');
      showLobby(next);
      return;
    }
    if (route.kind === 'grid') {
      const btns = Array.from(uiHost.querySelectorAll<HTMLButtonElement>('.level-btn:not([disabled])'));
      if (!btns.length) return;
      const cur = document.activeElement as HTMLButtonElement | null;
      const idx = cur ? btns.indexOf(cur) : -1;
      const next = btns[(Math.max(0, idx) + delta + btns.length) % btns.length];
      next.focus();
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      audio.playSfx('tap');
    }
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

  // E2E hook for synthetic hand frames & save inspection
  (window as unknown as { __questTest?: unknown }).__questTest = {
    feedHandFrame: (f: Parameters<InputRouter['feedHandFrame']>[0]) => {
      input.feedHandFrame(f);
    },
    getSave: () => loadQuestSave(),
  };

  function showLobby(initialSubject: SubjectKey = activeSubject): void {
    audio.stopVoice();
    save = loadQuestSave();
    activeSubject = initialSubject;
    route = { kind: 'lobby', subject: initialSubject };
    cursor.setMode('menu');
    input.setErgonomicProfile('menu');
    tracker?.setResponsiveness('menu');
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
        onOpenParent: () => {
          const prevGestureOn = save.gestureOn;
          openParentPanel(
            uiHost,
            save,
            audio,
            (next) => {
              save = next;
              input.setGain(save.gestureGain);
              cursor.setGain(save.gestureGain);
              audio.setMusicOn(save.musicOn);
              if (!prevGestureOn && save.gestureOn && gestureState !== 'ready' && gestureState !== 'loading') {
                startGesture(true);
              } else if (!save.gestureOn && (gestureState === 'ready' || gestureState === 'loading')) {
                stopGesture(false);
              }
              showLobby(activeSubject);
            },
            () => void handleExitApp()
          );
        },
        onExitApp: () => openExitConfirm(uiHost, audio, () => void handleExitApp()),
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
    cursor.setMode('menu');
    input.setErgonomicProfile('menu');
    tracker?.setResponsiveness('menu');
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
    cursor.setMode('scene');
    input.setErgonomicProfile('scene');
    tracker?.setResponsiveness('scene');
    const api: SceneApi = {
      level,
      save,
      audio,
      input,
      asr,
      stage3d,
      overlayRoot: uiHost,
      onComplete: (stars, stickerId) => {
        cursor.setMode('menu');
        input.setErgonomicProfile('menu');
        tracker?.setResponsiveness('menu');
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
        case 'whack':
          return mountWhackMole(uiHost, api);
        case 'memory':
          return mountMemoryPair(uiHost, api);
        case 'shadow':
          return mountShadowMatch(uiHost, api);
        case 'bubble':
          return mountBubbleSpeak(uiHost, api);
      }
    });
  }

  showLobby();

  // 默认自动开启摄像头手势 + 欢迎语音（硬件不可用时温和降级）
  const autoTimers: number[] = [];
  if (save.gestureOn) {
    autoTimers.push(window.setTimeout(() => startGesture(false), 350));
  }
  if (save.soundOn) {
    autoTimers.push(window.setTimeout(() => audio.playVoice('hi', '嗨！我是豆豆，举起小手一起玩吧！'), 550));
  }

  const cleanup = () => {
    autoTimers.forEach((id) => window.clearTimeout(id));
    window.removeEventListener('pointerdown', onFirstPointerDown);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKeyDown);
    unsubMove();
    unsubBack();
    unsubSwipe();
    unsubVoice();
    cursor.destroy();
    tracker?.stop();
    detachDom();
    scenes.destroy();
    stage3d.destroy();
    audio.destroy();
  };
  window.addEventListener('beforeunload', cleanup, { once: true });
}
