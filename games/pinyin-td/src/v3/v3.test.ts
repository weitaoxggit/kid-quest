// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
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
import { JuiceFX } from './render/JuiceFX';
import { mountWorldMap } from './scenes/WorldMapScene';
import { mountPetHouse } from './scenes/PetHouseScene';
import { mountFeedMonster } from './scenes/minigames/FeedMonsterScene';
import { mountBalanceScale, mountFingerPick } from './scenes/minigames/FingerOrchardScene';
import { mountPatternTrain } from './scenes/minigames/PatternAndShapeScene';
import { mountClapRhythm } from './scenes/minigames/ActionArcadeScene';
import type { V3SceneApi } from './scenes/minigames/SceneTypes';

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

  it('verifies every audio ID and Hanzi JSON referenced across all 30 levels exists offline', () => {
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
  });

  it('GentleScaffold progresses retry -> hint -> demo without punishing', () => {
    const s = new GentleScaffold();
    expect(s.recordMiss()).toBe('retry');
    expect(s.recordMiss()).toBe('hint');
    expect(s.recordMiss()).toBe('demo');
  });
});

describe('v3 HandEngine (open-source-hands inspired two-hand & ergonomic gestures)', () => {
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
});

describe('v3 Scene Mount & Teardown Smoke Tests', () => {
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

  it('mounts WorldMapScene, PetHouseScene, and core minigames without DOM errors', () => {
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

    const petHandle = mountPetHouse(host, {
      save: defaultV3Save(),
      audio,
      fx,
      onSaveChanged: vi.fn(),
      onBack: vi.fn(),
    });
    expect(host.querySelectorAll('.v3-sticker-slot').length).toBeGreaterThan(0);
    petHandle.destroy();

    const feed = mountFeedMonster(host, makeTestApi('forest-1'));
    expect(host.querySelectorAll('.v3-card').length).toBeGreaterThanOrEqual(2);
    feed.destroy();

    const finger = mountFingerPick(host, makeTestApi('orchard-1'));
    expect(host.querySelectorAll('[data-fruit]').length).toBeGreaterThanOrEqual(5);
    finger.destroy();

    const balance = mountBalanceScale(host, makeTestApi('orchard-4'));
    expect(host.querySelector('.v3-scale-beam')).toBeTruthy();
    balance.destroy();

    const train = mountPatternTrain(host, makeTestApi('orchard-3'));
    expect(host.querySelector('[data-missing-slot]')).toBeTruthy();
    train.destroy();

    const clap = mountClapRhythm(host, makeTestApi('valley-6'));
    expect(host.querySelectorAll('.v3-beat-tile').length).toBe(4);
    clap.destroy();

    host.remove();
  });
});
