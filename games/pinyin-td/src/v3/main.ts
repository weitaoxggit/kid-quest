import './v3.css';
import { AudioDirector } from '../quest/audio/AudioDirector';
import { exitApplication } from '../quest/core/AppShell';
import { VoiceAsrBridge } from '../quest/input/VoiceAsrBridge';
import { getLevelsForIsland, type V3LevelDef } from './core/CurriculumEngine';
import {
  loadV3Save,
  recordV3LevelClear,
  recordV3Speak,
  recordWeakItem,
  updateV3Save,
  V3_AGE_PROFILES,
  type IslandId,
  type V3Save,
} from './core/SaveStore';
import { ISLANDS } from './data/islands';
import { HandEngine, type HandEngineState } from './multimodal/HandEngine';
import { preloadSyncedIcons } from './render/Artwork';
import { MaskTransition } from './engine/MaskTransition';
import { warmLocalIconTextures } from './engine/PixiStage';
import { JuiceFX } from './render/JuiceFX';
import { openExitConfirmModal, openParentModal } from './scenes/ParentGateModal';
import { mountPetHouse } from './scenes/PetHouseScene';
import { mountWorldMap } from './scenes/WorldMapScene';
import { mountClapRhythm, mountFruitSlice, mountSteerDrive } from './scenes/minigames/ActionArcadeScene';
import { mountBubbleSpeak } from './scenes/minigames/BubbleSpeakScene';
import { mountBalanceScale, mountFingerPick } from './scenes/minigames/FingerOrchardScene';
import { mountFeedMonster } from './scenes/minigames/FeedMonsterScene';
import { mountHanziTrace, mountSlideBlend } from './scenes/minigames/HanziAndSlideScene';
import { mountPatternTrain, mountShapeCastle, mountTiltMaze } from './scenes/minigames/PatternAndShapeScene';
import { openWinModal, type V3SceneApi, type V3SceneHandle } from './scenes/minigames/SceneTypes';
import { mountMemoryPair, mountWhackOrShadow } from './scenes/minigames/WhackZoneScene';

type RouteState =
  | { kind: 'map'; island: IslandId }
  | { kind: 'pet' }
  | { kind: 'play'; level: V3LevelDef };

function gestureButtonLabel(state: HandEngineState): string {
  if (state === 'ready') return '✋ 体感开启';
  if (state === 'loading') return '✋ 连接中';
  return '✋ 开体感';
}

export function startKidQuestV3(): void {
  const root = document.getElementById('kid-root');
  if (!root) throw new Error('Missing #kid-root');

  document.body.classList.add('mode-v3');
  for (const id of ['app', 'game-container', 'gesture-layer']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }

  root.innerHTML = `
    <div class="v3-shell">
      <div class="v3-paper-grain" aria-hidden="true"></div>
      <div class="v3-stage-host"></div>
      <div class="v3-cam-box" aria-hidden="true"></div>
      <div class="v3-fist-bar" aria-hidden="true">
        <span>✊ 握拳返回</span>
        <div class="v3-fist-track"><div class="v3-fist-fill"></div></div>
      </div>
      <div class="v3-hand-cursor" aria-hidden="true">
        <div class="v3-hand-ring"></div>
        <div class="v3-hand-core">✋</div>
      </div>
    </div>
  `;

  const shellEl = root.querySelector<HTMLElement>('.v3-shell')!;
  const stageHost = root.querySelector<HTMLElement>('.v3-stage-host')!;
  const camBox = root.querySelector<HTMLElement>('.v3-cam-box')!;
  const fistBar = root.querySelector<HTMLElement>('.v3-fist-bar')!;
  const fistFill = root.querySelector<HTMLElement>('.v3-fist-fill')!;
  const cursorEl = root.querySelector<HTMLElement>('.v3-hand-cursor')!;
  const cursorRing = root.querySelector<HTMLElement>('.v3-hand-ring')!;

  const baseUrl = import.meta.env?.BASE_URL ?? './';
  void preloadSyncedIcons(baseUrl).then(() => {
    warmLocalIconTextures(
      ['apple', 'orange', 'watermelon', 'peach', 'banana', 'rabbit', 'cat', 'dog', 'star', 'sun', 'moon'],
      baseUrl
    );
  });

  let save: V3Save = loadV3Save();
  const audio = new AudioDirector(baseUrl);
  const asr = new VoiceAsrBridge();
  const fx = new JuiceFX();
  fx.attach(shellEl);
  const transition = new MaskTransition(shellEl);
  let hasMountedOnce = false;

  const hand = new HandEngine({
    stageWidth: window.innerWidth || 1280,
    stageHeight: window.innerHeight || 720,
    gain: save.gestureGain,
    lowPower: save.qualityMode === 'tv',
    previewHost: camBox,
  });

  audio.setSoundOn(save.soundOn);
  audio.setMusicOn(save.musicOn);
  fx.setSoundOn(save.soundOn);

  let gestureState: HandEngineState = 'idle';
  let activeScene: V3SceneHandle | null = null;
  let activeModal: { close(): void } | null = null;
  let route: RouteState = { kind: 'map', island: save.activeIsland };

  // Map-mode magnetic dwell cursor (automatically disabled in 'play' mode to prevent accidental Back triggers)
  let dwellTarget: HTMLElement | null = null;
  let dwellSince = 0;
  let dwellCooldownUntil = 0;
  let lastVoiceHoverAt = 0;
  let lastVoiceHoverEl: HTMLElement | null = null;
  let wasPinch = false;

  const clearDwell = () => {
    dwellTarget?.classList.remove('is-gesture-hover');
    dwellTarget = null;
    dwellSince = 0;
    cursorRing.style.setProperty('--p', '0%');
  };

  const activateTarget = (el: HTMLElement) => {
    clearDwell();
    dwellCooldownUntil = performance.now() + 450;
    el.classList.add('is-gesture-pressed');
    window.setTimeout(() => el.classList.remove('is-gesture-pressed'), 200);
    el.click();
  };

  const unsubCursor = hand.on('cursor', ({ x, y, vx, vy, present, pinch }) => {
    if (!present || hand.getMode() !== 'map' || activeModal || shellEl.querySelector('.v3-modal-backdrop')) {
      cursorEl.classList.remove('is-visible');
      clearDwell();
      wasPinch = false;
      return;
    }

    cursorEl.classList.add('is-visible');
    cursorEl.style.left = `${x.toFixed(1)}px`;
    cursorEl.style.top = `${y.toFixed(1)}px`;

    const now = performance.now();
    if (now < dwellCooldownUntil) {
      wasPinch = pinch;
      return;
    }

    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-gesture-target], button') ?? null;
    const valid = hit && !hit.hasAttribute('disabled') ? hit : null;

    if (pinch && !wasPinch && valid) {
      activateTarget(valid);
      wasPinch = true;
      return;
    }
    wasPinch = pinch;

    const speed = Math.hypot(vx, vy);
    if (speed > 0.6) {
      clearDwell();
      return;
    }

    if (valid !== dwellTarget) {
      clearDwell();
      if (valid) {
        dwellTarget = valid;
        dwellSince = now;
        valid.classList.add('is-gesture-hover');
        const spoken = valid.dataset.voice;
        if (spoken && (valid !== lastVoiceHoverEl || now - lastVoiceHoverAt > 2500)) {
          lastVoiceHoverEl = valid;
          lastVoiceHoverAt = now;
          audio.playVoice('', spoken);
        }
      }
    } else if (dwellTarget) {
      const dwellMs = V3_AGE_PROFILES[save.ageBand].dwellLargeMs;
      const p = Math.min(1, (now - dwellSince) / dwellMs);
      cursorRing.style.setProperty('--p', `${Math.round(p * 100)}%`);
      if (p >= 1) {
        activateTarget(dwellTarget);
      }
    }
  });

  const unsubState = hand.on('state', ({ state }) => {
    gestureState = state;
    camBox.classList.toggle('is-show', state === 'ready');
    shellEl.classList.toggle('has-cam', state === 'ready');
    if (state === 'ready') {
      save = updateV3Save((d) => {
        d.gestureOn = true;
      });
    } else if (state === 'error') {
      save = updateV3Save((d) => {
        d.gestureOn = false;
      });
    }
    // Update the gesture toggle badge in-place so async camera state changes
    // never interrupt an open modal or parent long-press interaction.
    const gestureBtn = stageHost.querySelector<HTMLElement>('[data-act="gesture"]');
    if (gestureBtn) {
      gestureBtn.textContent = gestureButtonLabel(state);
    }
  });

  const unsubFist = hand.on('fistBack', ({ progress, confirmed }) => {
    fistBar.classList.toggle('is-show', progress > 0.05);
    fistFill.style.setProperty('--p', `${Math.round(progress * 100)}%`);
    if (confirmed) navigateBack();
  });

  const unsubSwipe = hand.on('swipe', ({ dir }) => {
    if (route.kind !== 'map' || activeModal) return;
    const currentIsland = route.island;
    const idx = ISLANDS.findIndex((i) => i.id === currentIsland);
    const nextIdx = (idx + (dir === 'left' ? 1 : -1) + ISLANDS.length) % ISLANDS.length;
    const nextIsland = ISLANDS[nextIdx]!.id;
    fx.playSfx('tap');
    showMap(nextIsland);
  });

  const toggleGesture = () => {
    if (gestureState === 'ready' || gestureState === 'loading') {
      hand.stop();
      shellEl.classList.remove('has-cam');
      save = updateV3Save((d) => {
        d.gestureOn = false;
      });
      const gestureBtn = stageHost.querySelector<HTMLElement>('[data-act="gesture"]');
      if (gestureBtn) gestureBtn.textContent = gestureButtonLabel('idle');
    } else {
      void hand.start(camBox);
    }
  };

  const closeModal = () => {
    activeModal?.close();
    activeModal = null;
  };

  const navigateBack = (): boolean => {
    if (activeModal) {
      closeModal();
      fx.playSfx('tap');
      return true;
    }
    if (route.kind === 'play' || route.kind === 'pet') {
      fx.playSfx('tap');
      showMap(save.activeIsland);
      return true;
    }
    return false;
  };

  const mountScene = (factory: () => V3SceneHandle, useTransition = true) => {
    const performSwap = () => {
      closeModal();
      activeScene?.destroy();
      activeScene = null;
      audio.stopVoice();
      asr.stop();
      clearDwell();
      activeScene = factory();
    };
    if (useTransition && hasMountedOnce) {
      transition.play(performSwap);
    } else {
      hasMountedOnce = true;
      performSwap();
    }
  };

  const requestExit = () => {
    closeModal();
    clearDwell();
    cursorEl.classList.remove('is-visible');
    activeModal = openExitConfirmModal(
      shellEl,
      audio,
      fx,
      () => {
        activeModal = null;
        void exitApplication();
      },
      () => {
        activeModal = null;
      }
    );
  };

  function showMap(island: IslandId = save.activeIsland): void {
    save = updateV3Save((d) => {
      d.activeIsland = island;
    });
    route = { kind: 'map', island };
    hand.setMode('map');
    mountScene(() =>
      mountWorldMap(stageHost, {
        save,
        audio,
        fx,
        gestureState,
        onSelectIsland: (next) => showMap(next),
        onStartLevel: (lvl) => startLevel(lvl),
        onOpenPetHouse: () => showPetHouse(),
        onOpenParent: () => {
          closeModal();
          clearDwell();
          cursorEl.classList.remove('is-visible');
          activeModal = openParentModal(shellEl, {
            save,
            audio,
            fx,
            onUpdate: (next) => {
              save = next;
              audio.setMusicOn(save.musicOn);
              hand.setGain(save.gestureGain);
              if (route.kind === 'map') {
                const currentIsland = route.island;
                // Re-render map behind modal while preserving the open parent modal
                const prevModal = activeModal;
                activeScene?.destroy();
                activeScene = null;
                activeModal = prevModal;
                save = updateV3Save((d) => {
                  d.activeIsland = currentIsland;
                });
                activeScene = mountWorldMap(stageHost, {
                  save,
                  audio,
                  fx,
                  gestureState,
                  onSelectIsland: (n) => showMap(n),
                  onStartLevel: (lvl) => startLevel(lvl),
                  onOpenPetHouse: () => showPetHouse(),
                  onOpenParent: () => {},
                  onToggleGesture: toggleGesture,
                  onToggleSound: () => {
                    save = updateV3Save((d) => {
                      d.soundOn = !d.soundOn;
                    });
                    audio.setSoundOn(save.soundOn);
                    fx.setSoundOn(save.soundOn);
                    showMap(currentIsland);
                  },
                  onRequestExit: requestExit,
                });
              }
            },
            onQuitApp: () => void exitApplication(),
            onClose: () => {
              activeModal = null;
            },
          });
        },
        onToggleGesture: toggleGesture,
        onToggleSound: () => {
          save = updateV3Save((d) => {
            d.soundOn = !d.soundOn;
          });
          audio.setSoundOn(save.soundOn);
          fx.setSoundOn(save.soundOn);
          showMap(island);
        },
        onRequestExit: requestExit,
      })
    );
  }

  function showPetHouse(): void {
    save = loadV3Save();
    route = { kind: 'pet' };
    hand.setMode('map');
    mountScene(() =>
      mountPetHouse(stageHost, {
        save,
        audio,
        fx,
        onSaveChanged: (next) => {
          save = next;
        },
        onBack: () => showMap(save.activeIsland),
      })
    );
  }

  function startLevel(level: V3LevelDef): void {
    save = loadV3Save();
    route = { kind: 'play', level };
    hand.setMode('play');
    cursorEl.classList.remove('is-visible');

    const api: V3SceneApi = {
      level,
      save,
      audio,
      asr,
      hand,
      fx,
      onSpeakSuccess: () => {
        save = recordV3Speak();
      },
      onRecordWeak: (itemId, delta) => {
        save = recordWeakItem(itemId, delta);
      },
      onComplete: (stars) => {
        const bonusFruits = level.milestoneChest ? 3 : 1;
        save = recordV3LevelClear(level.id, stars, level.rewardStickerId, bonusFruits);
        hand.setMode('map');
        const islandLevels = getLevelsForIsland(level.island);
        const nextLevel = islandLevels.find((l) => l.order === level.order + 1);
        activeModal = openWinModal(shellEl, {
          level,
          stars,
          fx,
          audio,
          onNext: () => {
            activeModal = null;
            if (nextLevel) startLevel(nextLevel);
            else showPetHouse();
          },
          onReplay: () => {
            activeModal = null;
            startLevel(level);
          },
          onMap: () => {
            activeModal = null;
            showMap(level.island);
          },
        });
      },
      onExit: () => showMap(level.island),
    };

    mountScene(() => {
      switch (level.template) {
        case 'feed_monster':
          return mountFeedMonster(stageHost, api);
        case 'bubble_speak':
          return mountBubbleSpeak(stageHost, api);
        case 'whack_mole':
          return mountWhackOrShadow(stageHost, api, 'whack_mole');
        case 'shadow_guess':
          return mountWhackOrShadow(stageHost, api, 'shadow_guess');
        case 'memory_pair':
          return mountMemoryPair(stageHost, api);
        case 'finger_pick':
          return mountFingerPick(stageHost, api);
        case 'balance_scale':
          return mountBalanceScale(stageHost, api);
        case 'shape_castle':
          return mountShapeCastle(stageHost, api);
        case 'pattern_train':
          return mountPatternTrain(stageHost, api);
        case 'tilt_maze':
          return mountTiltMaze(stageHost, api);
        case 'fruit_slice':
          return mountFruitSlice(stageHost, api);
        case 'steer_drive':
          return mountSteerDrive(stageHost, api);
        case 'clap_rhythm':
          return mountClapRhythm(stageHost, api);
        case 'hanzi_trace':
          return mountHanziTrace(stageHost, api);
        case 'slide_blend':
          return mountSlideBlend(stageHost, api);
      }
    });
  }

  const onFirstPointer = () => {
    audio.unlock();
    if (save.soundOn && save.musicOn) audio.startBgm();
  };
  window.addEventListener('pointerdown', onFirstPointer, { once: true });

  const onResize = () => {
    fx.resize();
    hand.setStageSize(window.innerWidth || 1280, window.innerHeight || 720);
  };
  window.addEventListener('resize', onResize);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Backspace') {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (navigateBack()) e.preventDefault();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // Test hook for Playwright visual & synthetic hand verification
  (window as unknown as { __kidV3Test?: unknown }).__kidV3Test = {
    feedLandmarks: (hands: Parameters<HandEngine['feedLandmarks']>[0], nowMs?: number) =>
      hand.feedLandmarks(hands, nowMs),
    getSave: () => loadV3Save(),
    openIsland: (id: IslandId) => showMap(id),
    startLevelById: (id: string) => {
      for (const isl of ISLANDS) {
        const found = getLevelsForIsland(isl.id).find((l) => l.id === id);
        if (found) {
          startLevel(found);
          return true;
        }
      }
      return false;
    },
  };

  showMap(save.activeIsland);

  if (save.gestureOn) {
    window.setTimeout(() => {
      void hand.start(camBox);
    }, 450);
  }

  window.addEventListener(
    'beforeunload',
    () => {
      unsubCursor();
      unsubState();
      unsubFist();
      unsubSwipe();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      activeScene?.destroy();
      hand.stop();
      asr.stop();
      transition.destroy();
      fx.destroy();
      audio.destroy();
    },
    { once: true }
  );
}
