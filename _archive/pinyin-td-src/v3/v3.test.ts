// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioDirector } from '../quest/audio/AudioDirector';
import { AUDIO_MANIFEST } from '../quest/audio/audio-manifest';
import { VoiceAsrBridge } from '../quest/input/VoiceAsrBridge';
import {
  buildSessionItems,
  GentleScaffold,
  getLevelsForIsland,
  isLevelUnlocked,
} from './core/CurriculumEngine';
import {
  defaultV3Save,
  feedPetFruit,
  loadV3Save,
  recordV3LevelClear,
  recordWeakItem,
  saveV3,
} from './core/SaveStore';
import { ISLANDS, V3_LEVELS, type MinigameTemplateId } from './data/islands';
import { HandEngine } from './multimodal/HandEngine';
import { buildSyntheticLandmarks } from './multimodal/HandSynthetic';
import { preloadSyncedIcons, renderArt, resetSyncedIcons } from './render/Artwork';
import { JuiceFX } from './render/JuiceFX';
import { openExitConfirmModal, openParentModal } from './scenes/ParentGateModal';
import { mountPetHouse } from './scenes/PetHouseScene';
import { mountWorldMap } from './scenes/WorldMapScene';
import { mountClapRhythm, mountFruitSlice, mountSteerDrive } from './scenes/minigames/ActionArcadeScene';
import { mountBubbleSpeak } from './scenes/minigames/BubbleSpeakScene';
import { mountFeedMonster } from './scenes/minigames/FeedMonsterScene';
import { mountBalanceScale, mountFingerPick } from './scenes/minigames/FingerOrchardScene';
import { mountHanziTrace, mountSlideBlend } from './scenes/minigames/HanziAndSlideScene';
import { mountPatternTrain, mountShapeCastle, mountTiltMaze } from './scenes/minigames/PatternAndShapeScene';
import type { V3SceneApi, V3SceneHandle } from './scenes/minigames/SceneTypes';
import { LiveMascotRig } from './engine/LiveMascotRig';
import { MaskTransition } from './engine/MaskTransition';
import { PixiStage } from './engine/PixiStage';
import { openWinModal } from './scenes/minigames/SceneTypes';

import { mountMemoryPair, mountWhackOrShadow } from './scenes/minigames/WhackZoneScene';

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  resetSyncedIcons();
  document.body.innerHTML = '';
  try {
    window.localStorage.clear();
  } catch {
    /* ignore */
  }
});

describe('v3 SaveStore & Pet Progression', () => {
  it('migrates v3 save cleanly and evolves pet egg when fed energy fruits', () => {
    const store = makeMemoryStorage({
      'kidquest.v3': JSON.stringify({
        v: 3,
        ageBand: 'junior',
        soundOn: true,
        musicOn: false,
        gestureOn: true,
        gestureGain: 1.9,
        stickers: ['apple'],
        clearedLevels: { 'py-1': 3 },
      }),
    });

    const loaded = loadV3Save(store);
    expect(loaded.v).toBe(4);
    expect(loaded.ageBand).toBe('junior');
    expect(loaded.musicOn).toBe(false);
    expect(loaded.stickers).toContain('apple');
    expect(loaded.petStage).toBe(0);

    // Earn 3 bonus fruits from a milestone chest & feed pet to evolve egg (stage 0 -> 1 at 3 fruits)
    recordV3LevelClear('forest-3', 3, 'rabbit', 3, store);
    let evolved = false;
    for (let i = 0; i < 3; i += 1) {
      const res = feedPetFruit(store);
      expect(res.fed).toBe(true);
      if (res.evolved) evolved = true;
    }
    expect(evolved).toBe(true);
    expect(loadV3Save(store).petStage).toBeGreaterThanOrEqual(1);
  });

  it('tracks weak items and prioritizes them in session item ordering', () => {
    const store = makeMemoryStorage();
    saveV3(defaultV3Save(), store);
    const lvl = getLevelsForIsland('forest')[0]!;
    const lastItem = lvl.items[lvl.items.length - 1]!;
    const updated = recordWeakItem(lastItem.id, 1, store);
    const session = buildSessionItems(lvl, updated);
    expect(session[0]!.id).toBe(lastItem.id);
  });
});

describe('v3 5-Island 30-Level Curriculum & Zero-404 Offline Asset Contract', () => {
  it('defines 5 islands x 6 levels = 30 levels covering all 15 gameplay templates', () => {
    expect(ISLANDS).toHaveLength(5);
    expect(V3_LEVELS).toHaveLength(30);
    for (const isl of ISLANDS) {
      expect(getLevelsForIsland(isl.id)).toHaveLength(6);
    }

    const expectedTemplates: MinigameTemplateId[] = [
      'feed_monster',
      'bubble_speak',
      'slide_blend',
      'whack_mole',
      'shadow_guess',
      'memory_pair',
      'hanzi_trace',
      'finger_pick',
      'balance_scale',
      'pattern_train',
      'shape_castle',
      'tilt_maze',
      'fruit_slice',
      'steer_drive',
      'clap_rhythm',
    ];
    const present = new Set(V3_LEVELS.map((l) => l.template));
    for (const tpl of expectedTemplates) {
      expect(present.has(tpl)).toBe(true);
    }
  });

  it('unlocks level 1 on every island and unlocks subsequent nodes sequentially', () => {
    const save = defaultV3Save();
    for (const isl of ISLANDS) {
      const lvls = getLevelsForIsland(isl.id);
      expect(isLevelUnlocked(lvls[0]!, save)).toBe(true);
      expect(isLevelUnlocked(lvls[1]!, save)).toBe(false);
    }
    save.clearedLevels['forest-1'] = 3;
    expect(isLevelUnlocked(getLevelsForIsland('forest')[1]!, save)).toBe(true);
  });

  it('verifies every audio ID, Hanzi JSON, and default icons-manifest.json exists offline', () => {
    const pubDir = path.resolve(process.cwd(), 'public');
    const audioIds = new Set<string>(ISLANDS.map((i) => i.introAudioId));
    const hanziChars = new Set<string>();

    for (const lvl of V3_LEVELS) {
      for (const item of lvl.items) {
        audioIds.add(item.promptAudioId);
        audioIds.add(item.targetAudioId);
        if (item.fusion) {
          audioIds.add(item.fusion.leftAudioId);
          audioIds.add(item.fusion.rightAudioId);
        }
        if (item.hanzi) hanziChars.add(item.hanzi.char);
      }
    }

    for (const id of audioIds) {
      const rel = AUDIO_MANIFEST[id];
      expect(rel, `AUDIO_MANIFEST missing key "${id}"`).toBeTruthy();
      expect(fs.existsSync(path.join(pubDir, rel!)), `Missing offline audio file: ${rel}`).toBe(true);
    }

    for (const ch of hanziChars) {
      const jsonPath = path.join(pubDir, 'data', 'hanzi', `${ch}.json`);
      expect(fs.existsSync(jsonPath), `Missing offline hanzi stroke JSON: ${ch}.json`).toBe(true);
    }

    // Default offline placeholder guarantees zero 404 on startup before sync-visual-assets.mjs is run
    const manifestPath = path.join(pubDir, 'assets', 'v3', 'icons-manifest.json');
    expect(fs.existsSync(manifestPath), 'Missing default public/assets/v3/icons-manifest.json').toBe(true);
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { icons?: Record<string, string> };
    expect(parsed.icons).toBeTypeOf('object');
  });

  it('preloads icons-manifest cleanly and falls back to inline paper-craft SVG when empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ icons: {} }),
      })
    );
    await preloadSyncedIcons('./');
    expect(renderArt('apple')).toContain('<svg');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ icons: { apple: 'assets/v3/icons/apple.png' } }),
      })
    );
    await preloadSyncedIcons('./');
    expect(renderArt('apple')).toContain('./assets/v3/icons/apple.png');
  });

  it('GentleScaffold progresses retry -> hint -> demo without punishing', () => {
    const s = new GentleScaffold();
    expect(s.recordMiss()).toBe('retry');
    expect(s.recordMiss()).toBe('hint');
    expect(s.recordMiss()).toBe('demo');
  });
});

describe('v3 HandEngine (open-source-hands inspired gestures & silent degradation)', () => {
  it('detects two-hand clap, steering wheel angle, palm tilt, and <=140ms velocity carry', () => {
    const engine = new HandEngine({ stageWidth: 1280, stageHeight: 720, gain: 1.6 });
    const claps: number[] = [];
    const steers: Array<{ normalizedX: number; twoHand: boolean }> = [];
    const tilts: Array<{ pitch: number; roll: number }> = [];
    const cursors: Array<{ present: boolean; x: number }> = [];

    engine.on('clap', (e) => claps.push(e.strength));
    engine.on('steer', (e) => steers.push({ normalizedX: e.normalizedX, twoHand: e.twoHand }));
    engine.on('tilt', (e) => tilts.push(e));
    engine.on('cursor', (e) => cursors.push({ present: e.present, x: e.x }));

    // 1. Two hands apart (arms clap) & tilted steering right
    const leftApart = buildSyntheticLandmarks({ x: 0.25, y: 0.42, handedness: 'Left' });
    const rightApart = buildSyntheticLandmarks({ x: 0.75, y: 0.62, handedness: 'Right' });
    engine.feedLandmarks(
      [
        { landmarks: leftApart, handedness: 'Left' },
        { landmarks: rightApart, handedness: 'Right' },
      ],
      1000
    );
    expect(steers[steers.length - 1]!.twoHand).toBe(true);
    expect(steers[steers.length - 1]!.normalizedX).toBeGreaterThan(0.55);

    // 2. Two hands slapped together -> fires clap!
    const leftClose = buildSyntheticLandmarks({ x: 0.46, y: 0.52, handedness: 'Left' });
    const rightClose = buildSyntheticLandmarks({ x: 0.54, y: 0.52, handedness: 'Right' });
    engine.feedLandmarks(
      [
        { landmarks: leftClose, handedness: 'Left' },
        { landmarks: rightClose, handedness: 'Right' },
      ],
      1080
    );
    expect(claps.length).toBe(1);

    // 3. Palm roll tilt check
    const tilted = buildSyntheticLandmarks({ x: 0.5, y: 0.65, roll: 0.8 });
    engine.feedLandmarks([{ landmarks: tilted, handedness: 'Right' }], 1200);
    expect(tilts[tilts.length - 1]!.roll).toBeGreaterThan(0.2);

    // 4. Short 60ms dropped frame keeps hand alive via velocity carry (<=140ms)
    engine.feedLandmarks([], 1260);
    expect(cursors[cursors.length - 1]!.present).toBe(true);

    // 5. After >140ms loss, hand cleanly disappears
    engine.feedLandmarks([], 1420);
    expect(cursors[cursors.length - 1]!.present).toBe(false);
  });

  it('requires sustained finger stability before confirming finger count', () => {
    const engine = new HandEngine();
    const confirmedCounts: number[] = [];
    engine.on('fingers', (e) => {
      if (e.confirmed) confirmedCounts.push(e.count);
    });

    const three = buildSyntheticLandmarks({ x: 0.5, y: 0.5, fingers: 3 });
    engine.feedLandmarks([{ landmarks: three }], 100);
    engine.feedLandmarks([{ landmarks: three }], 220);
    expect(confirmedCounts).toEqual([]);
    engine.feedLandmarks([{ landmarks: three }], 410);
    expect(confirmedCounts).toEqual([3]);
  });

  it('degrades silently without throwing when navigator.mediaDevices is unavailable', async () => {
    const origMediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });

    const engine = new HandEngine();
    const states: Array<{ state: string; message?: string }> = [];
    engine.on('state', (s) => states.push(s));

    try {
      await expect(engine.start()).resolves.toBeUndefined();
      expect(states.map((s) => s.state)).toEqual(['loading', 'error']);
      expect(engine.getState()).toBe('error');
      expect(states[1]?.message).toBeTruthy();

      engine.stop();
      expect(engine.getState()).toBe('idle');
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
    }
  });
});

describe('v3 ParentGateModal, WorldMap Long-Press & Exit Confirm', () => {
  it('blocks accidental short taps on parent button and opens after 1.8s long press', () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'],
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const audio = new AudioDirector('./');
    audio.setSoundOn(false);
    const fx = new JuiceFX();
    fx.setSoundOn(false);
    const onOpenParent = vi.fn();

    const mapHandle = mountWorldMap(host, {
      save: defaultV3Save(),
      audio,
      fx,
      gestureState: 'idle',
      onSelectIsland: vi.fn(),
      onStartLevel: vi.fn(),
      onOpenPetHouse: vi.fn(),
      onOpenParent,
      onToggleGesture: vi.fn(),
      onToggleSound: vi.fn(),
      onRequestExit: vi.fn(),
    });

    try {
      const parentBtn = host.querySelector<HTMLButtonElement>('[data-act="parent"]')!;
      expect(parentBtn).toBeTruthy();

      // Short accidental tap (300ms) must NOT open parent modal
      parentBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      vi.advanceTimersByTime(300);
      parentBtn.dispatchEvent(new Event('pointerup', { bubbles: true }));
      expect(onOpenParent).not.toHaveBeenCalled();

      // Deliberate 1.8s hold opens parent modal
      parentBtn.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      vi.advanceTimersByTime(1900);
      parentBtn.dispatchEvent(new Event('pointerup', { bubbles: true }));
      expect(onOpenParent).toHaveBeenCalledTimes(1);
    } finally {
      mapHandle.destroy();
      vi.useRealTimers();
    }
  });

  it('persists ageBand, gestureGain, unlockAllLevels and handles quit in ParentGateModal', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const audio = new AudioDirector('./');
    audio.setSoundOn(false);
    const fx = new JuiceFX();
    fx.setSoundOn(false);
    const onUpdate = vi.fn();
    const onQuitApp = vi.fn();

    saveV3(defaultV3Save());
    const modal = openParentModal(host, {
      save: loadV3Save(),
      audio,
      fx,
      onUpdate,
      onQuitApp,
    });

    expect(host.querySelector('.v3-modal')).toBeTruthy();

    // Switch ageBand to junior
    host.querySelector<HTMLButtonElement>('[data-age="junior"]')!.click();
    expect(loadV3Save().ageBand).toBe('junior');
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ ageBand: 'junior' }));

    // Switch gestureGain to 2.0
    host.querySelector<HTMLButtonElement>('[data-gain="2"]')!.click();
    expect(loadV3Save().gestureGain).toBe(2);

    // Toggle unlockAllLevels
    host.querySelector<HTMLButtonElement>('[data-act="unlock"]')!.click();
    expect(loadV3Save().unlockAllLevels).toBe(true);

    // Quit button closes modal and triggers onQuitApp
    host.querySelector<HTMLButtonElement>('[data-act="quit"]')!.click();
    expect(onQuitApp).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.v3-modal')).toBeNull();
    modal.close();
  });

  it('handles stay vs confirm in ExitConfirmModal', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const audio = new AudioDirector('./');
    audio.setSoundOn(false);
    const fx = new JuiceFX();
    fx.setSoundOn(false);
    const onConfirm = vi.fn();

    openExitConfirmModal(host, audio, fx, onConfirm);
    host.querySelector<HTMLButtonElement>('[data-act="stay"]')!.click();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(host.querySelector('.v3-modal')).toBeNull();

    openExitConfirmModal(host, audio, fx, onConfirm);
    host.querySelector<HTMLButtonElement>('[data-act="quit"]')!.click();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.v3-modal')).toBeNull();
  });
});

describe('v3 All 15 Minigame Templates + WorldMap + PetHouse Mount & Teardown', () => {
  function makeTestApi(levelId: string): V3SceneApi {
    const lvl = V3_LEVELS.find((l) => l.id === levelId)!;
    const audio = new AudioDirector('./');
    audio.setSoundOn(false);
    const fx = new JuiceFX();
    fx.setSoundOn(false);
    return {
      level: lvl,
      save: defaultV3Save(),
      audio,
      asr: new VoiceAsrBridge(),
      hand: new HandEngine(),
      fx,
      onSpeakSuccess: vi.fn(),
      onRecordWeak: vi.fn(),
      onComplete: vi.fn(),
      onExit: vi.fn(),
    };
  }

  function mountByTemplate(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
    switch (api.level.template) {
      case 'feed_monster':
        return mountFeedMonster(host, api);
      case 'bubble_speak':
        return mountBubbleSpeak(host, api);
      case 'whack_mole':
        return mountWhackOrShadow(host, api, 'whack_mole');
      case 'shadow_guess':
        return mountWhackOrShadow(host, api, 'shadow_guess');
      case 'memory_pair':
        return mountMemoryPair(host, api);
      case 'finger_pick':
        return mountFingerPick(host, api);
      case 'balance_scale':
        return mountBalanceScale(host, api);
      case 'shape_castle':
        return mountShapeCastle(host, api);
      case 'pattern_train':
        return mountPatternTrain(host, api);
      case 'tilt_maze':
        return mountTiltMaze(host, api);
      case 'fruit_slice':
        return mountFruitSlice(host, api);
      case 'steer_drive':
        return mountSteerDrive(host, api);
      case 'clap_rhythm':
        return mountClapRhythm(host, api);
      case 'hanzi_trace':
        return mountHanziTrace(host, api);
      case 'slide_blend':
        return mountSlideBlend(host, api);
    }
  }

  it('mounts and cleanly destroys WorldMapScene and PetHouseScene', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const audio = new AudioDirector('./');
    audio.setSoundOn(false);
    const fx = new JuiceFX();
    fx.setSoundOn(false);

    const mapHandle = mountWorldMap(host, {
      save: defaultV3Save(),
      audio,
      fx,
      gestureState: 'idle',
      onSelectIsland: vi.fn(),
      onStartLevel: vi.fn(),
      onOpenPetHouse: vi.fn(),
      onOpenParent: vi.fn(),
      onToggleGesture: vi.fn(),
      onToggleSound: vi.fn(),
      onRequestExit: vi.fn(),
    });
    expect(host.querySelectorAll('.v3-node').length).toBe(6);
    mapHandle.destroy();
    expect(host.querySelector('.v3-map-screen')).toBeNull();

    const petHandle = mountPetHouse(host, {
      save: defaultV3Save(),
      audio,
      fx,
      onSaveChanged: vi.fn(),
      onBack: vi.fn(),
    });
    expect(host.querySelectorAll('.v3-sticker-slot').length).toBeGreaterThan(0);
    petHandle.destroy();
    expect(host.querySelector('.v3-scene')).toBeNull();
  });

  const templateCases: Array<{ template: MinigameTemplateId; levelId: string; selector: string }> = [
    { template: 'feed_monster', levelId: 'forest-1', selector: '.v3-gulu-svg' },
    { template: 'whack_mole', levelId: 'forest-2', selector: '.v3-card' },
    { template: 'bubble_speak', levelId: 'forest-3', selector: '.v3-bubble-giant' },
    { template: 'slide_blend', levelId: 'forest-4', selector: '.v3-blend-slot-a' },
    { template: 'shadow_guess', levelId: 'valley-1', selector: '.v3-silhouette' },
    { template: 'hanzi_trace', levelId: 'valley-2', selector: '#v3-hanzi-target' },
    { template: 'memory_pair', levelId: 'valley-3', selector: '.v3-mem-card' },
    { template: 'clap_rhythm', levelId: 'valley-6', selector: '.v3-beat-tile' },
    { template: 'finger_pick', levelId: 'orchard-1', selector: '[data-fruit]' },
    { template: 'pattern_train', levelId: 'orchard-3', selector: '[data-missing-slot]' },
    { template: 'balance_scale', levelId: 'orchard-4', selector: '.v3-scale-beam' },
    { template: 'shape_castle', levelId: 'bay-1', selector: '[data-slot]' },
    { template: 'tilt_maze', levelId: 'bay-4', selector: 'canvas.v3-game-canvas' },
    { template: 'fruit_slice', levelId: 'discovery-2', selector: 'canvas.v3-game-canvas' },
    { template: 'steer_drive', levelId: 'discovery-3', selector: 'canvas.v3-game-canvas' },
  ];

  it.each(templateCases)(
    'mounts and cleanly destroys template "$template" (level $levelId)',
    async ({ template, levelId, selector }) => {
      // Stub fetch for hanzi_trace using real offline stroke JSON so HanziWriter runs cleanly in jsdom
      const sampleHanziPath = path.resolve(process.cwd(), 'public', 'data', 'hanzi', '日.json');
      const sampleHanzi = JSON.parse(fs.readFileSync(sampleHanziPath, 'utf8'));
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => sampleHanzi,
        })
      );

      const host = document.createElement('div');
      document.body.appendChild(host);
      const api = makeTestApi(levelId);
      expect(api.level.template).toBe(template);

      const handle = mountByTemplate(host, api);
      expect(host.querySelector('.v3-scene')).toBeTruthy();
      expect(host.querySelector(selector)).toBeTruthy();

      // Let async microtasks (e.g. hanzi_trace fetch) settle before teardown
      await Promise.resolve();
      await Promise.resolve();

      handle.destroy();
      expect(host.querySelector('.v3-scene')).toBeNull();
    }
  );
});

describe('v4 Plan A Core Engine (PixiStage, MaskTransition, LiveMascotRig & ResultStars)', () => {
  it('initializes PixiStage, MaskTransition, and LiveMascotRig cleanly with safe jsdom fallback', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);

    const stage = new PixiStage({ host, width: 640, height: 360, className: 'test-stage' });
    expect(host.querySelector('canvas.test-stage')).toBeTruthy();
    stage.shake(8, 0.2);
    stage.hitStop(0.06);
    stage.resize(800, 450);
    expect(await stage.whenReady()).toBe(false);
    stage.destroy();
    expect(host.querySelector('canvas.test-stage')).toBeNull();

    const transition = new MaskTransition(host);
    const swapped = vi.fn();
    transition.play(swapped);
    expect(swapped).toHaveBeenCalledTimes(1);
    transition.destroy();

    const mascotHost = document.createElement('div');
    host.appendChild(mascotHost);
    const rig = new LiveMascotRig({ host: mascotHost, kind: 'gulu', size: 140, initialState: 'open' });
    expect(mascotHost.querySelector('.v3-live-mascot.is-gulu')).toBeTruthy();
    rig.setLookTarget(0.5, -0.3);
    rig.setVoiceRms(0.75);
    rig.setState('chew');
    rig.setState('celebrate');
    rig.triggerJump();
    rig.destroy();
  });

  it('renders sequential ResultStars victory modal with 3 earned stars and closes cleanly', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const audio = new AudioDirector('./');
    audio.setSoundOn(false);
    const fx = new JuiceFX();
    fx.setSoundOn(false);
    const onNext = vi.fn();

    const modal = openWinModal(host, {
      level: V3_LEVELS[0]!,
      stars: 3,
      fx,
      audio,
      onNext,
      onReplay: vi.fn(),
      onMap: vi.fn(),
    });
    expect(host.querySelectorAll('.v3-win-star.is-earned').length).toBe(3);
    host.querySelector<HTMLButtonElement>('[data-act="next"]')!.click();
    expect(onNext).toHaveBeenCalledTimes(1);
    modal.close();
  });
});

describe('v4 Round 2 Real-Device Regression Guards (Zero WS Errors, AnalyserNode, Idle rAF, Modal onClose)', () => {
  it('skips WebSocket connection when desktop IPC reports ASR sidecar unavailable and uses AnalyserNode in startMicMonitor', async () => {
    const wsSpy = vi.fn();
    vi.stubGlobal('WebSocket', wsSpy as unknown as typeof WebSocket);
    const origDesktop = (window as unknown as { kidDesktop?: unknown }).kidDesktop;
    (window as unknown as { kidDesktop?: unknown }).kidDesktop = {
      isDesktop: true,
      isAsrReady: vi.fn().mockResolvedValue(false),
    };

    const createAnalyser = vi.fn(() => ({
      fftSize: 1024,
      disconnect: vi.fn(),
      getFloatTimeDomainData: (arr: Float32Array) => {
        arr.fill(0.1);
      },
    }));
    const createScriptProcessor = vi.fn();
    const trackStop = vi.fn();
    const ctxClose = vi.fn().mockResolvedValue(undefined);
    const origMediaDevices = navigator.mediaDevices;

    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => ({
        createMediaStreamSource: () => ({ connect: vi.fn() }),
        createAnalyser,
        createScriptProcessor,
        close: ctxClose,
      })) as unknown as typeof AudioContext
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: trackStop }],
        }),
      },
    });

    try {
      const bridge = new VoiceAsrBridge();
      expect(await bridge.isAvailable()).toBe(false);
      expect(await bridge.listenForCandidates(['小兔'])).toBeNull();
      expect(wsSpy).not.toHaveBeenCalled();

      const levels: number[] = [];
      const stop = await bridge.startMicMonitor((rms) => levels.push(rms));
      expect(createAnalyser).toHaveBeenCalledTimes(1);
      expect(createScriptProcessor).not.toHaveBeenCalled();
      stop();
      expect(trackStop).toHaveBeenCalledTimes(1);
      expect(ctxClose).toHaveBeenCalledTimes(1);
    } finally {
      (window as unknown as { kidDesktop?: unknown }).kidDesktop = origDesktop;
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
    }
  });

  it('keeps JuiceFX rAF idle on attach and wakes only on burst/addTrail', () => {
    const rafSpy = vi.fn(() => 42);
    const cancelSpy = vi.fn();
    vi.stubGlobal('requestAnimationFrame', rafSpy);
    vi.stubGlobal('cancelAnimationFrame', cancelSpy);

    const host = document.createElement('div');
    document.body.appendChild(host);
    const fx = new JuiceFX();
    fx.setSoundOn(false);
    fx.attach(host);
    expect(rafSpy).not.toHaveBeenCalled();

    fx.burst(100, 100, 6, 'star');
    expect(rafSpy).toHaveBeenCalledTimes(1);

    fx.detach();
    expect(cancelSpy).toHaveBeenCalledWith(42);
  });

  it('invokes ParentGateModal onClose cleanly when dismissed via close button', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const audio = new AudioDirector('./');
    audio.setSoundOn(false);
    const fx = new JuiceFX();
    fx.setSoundOn(false);
    const onClose = vi.fn();

    openParentModal(host, {
      save: defaultV3Save(),
      audio,
      fx,
      onUpdate: vi.fn(),
      onQuitApp: vi.fn(),
      onClose,
    });
    host.querySelector<HTMLButtonElement>('[data-act="close"]')!.click();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.v3-modal-backdrop')).toBeNull();
  });
});
