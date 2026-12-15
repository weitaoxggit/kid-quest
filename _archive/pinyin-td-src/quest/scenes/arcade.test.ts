import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioDirector } from '../audio/AudioDirector';
import type { CurriculumLevel } from '../core/CurriculumRegistry';
import { defaultQuestSave } from '../core/SaveStore';
import type { SceneApi } from '../core/SceneManager';
import { InputRouter } from '../input/InputRouter';
import type { VoiceAsrBridge } from '../input/VoiceAsrBridge';
import type { GardenStage } from '../world3d/GardenStage';
import { checkFruitHits, mountFruitSlice } from './FruitSliceScene';
import { mountCloudCatch, resolveCloudCatch } from './CloudCatchScene';

function makeSliceLevel(overrides: Partial<CurriculumLevel> = {}): CurriculumLevel {
  return {
    id: 'test-slice-1',
    subject: 'pinyin',
    scene: 'slice',
    order: 2,
    minAge: 'middle',
    title: '果园切音果测试',
    badgeText: 'a · o',
    tagText: '挥手切水果',
    rewardSticker: 'sticker_apple_slice',
    items: [
      {
        id: 'pys-a',
        kind: 'choice',
        promptText: '切出韵母 a',
        promptAudioId: 'guide_slice',
        targetAudioId: 'phonics_py_a',
        targetValue: 'a',
        distractors: ['o', 'e'],
        illustrationId: 'apple',
      },
      {
        id: 'pys-o',
        kind: 'choice',
        promptText: '切出韵母 o',
        promptAudioId: 'guide_slice',
        targetAudioId: 'phonics_py_o',
        targetValue: 'o',
        distractors: ['a', 'u'],
        illustrationId: 'orange',
      },
    ],
    ...overrides,
  };
}

function makeCatchLevel(overrides: Partial<CurriculumLevel> = {}): CurriculumLevel {
  return {
    id: 'test-catch-1',
    subject: 'english',
    scene: 'catch',
    order: 1,
    minAge: 'middle',
    title: '云朵接接乐测试',
    badgeText: 'apple · cat',
    tagText: '平移接词',
    rewardSticker: 'sticker_gulu_fruit',
    items: [
      {
        id: 'en1-apple',
        kind: 'catch',
        promptText: '接住 Apple（苹果）',
        promptAudioId: 'guide_catch',
        targetAudioId: 'phonics_en_apple',
        targetValue: 'apple',
        distractors: ['banana', 'dog'],
        illustrationId: 'apple',
      },
      {
        id: 'en1-cat',
        kind: 'catch',
        promptText: '接住 Cat（小猫）',
        promptAudioId: 'guide_catch',
        targetAudioId: 'phonics_en_cat',
        targetValue: 'cat',
        distractors: ['fish', 'duck'],
        illustrationId: 'cat',
      },
    ],
    ...overrides,
  };
}

function makeMockApi(level: CurriculumLevel, overrides: Partial<SceneApi> = {}) {
  const input = new InputRouter({ width: window.innerWidth || 1024, height: window.innerHeight || 768 });

  const stage3d = {
    setMode: vi.fn(),
    clearBattleActors: vi.fn(),
    setDoudouMood: vi.fn(),
  } as unknown as GardenStage;

  const audio = {
    playSfx: vi.fn(),
    playVoice: vi.fn(),
    playTarget: vi.fn(),
  } as unknown as AudioDirector;

  const asr = {
    isAvailable: vi.fn().mockResolvedValue(false),
    listenForCandidates: vi.fn().mockResolvedValue(null),
    stop: vi.fn(),
  } as unknown as VoiceAsrBridge;

  const api: SceneApi = {
    level,
    save: defaultQuestSave(),
    audio,
    input,
    asr,
    stage3d,
    overlayRoot: document.createElement('div'),
    onComplete: vi.fn(),
    onExit: vi.fn(),
    ...overrides,
  };

  return { api, input };
}

describe('FruitSlice & CloudCatch pure helpers', () => {
  it('hits target fruit bubble crossed by fast slice segment', () => {
    const fruits = [
      { id: '1', label: 'a', isTarget: true, x: 400, y: 300, radius: 64, sliced: false },
      { id: '2', label: 'o', isTarget: false, x: 800, y: 300, radius: 64, sliced: false },
    ];
    const hit = checkFruitHits(fruits, { x1: 300, y1: 310, x2: 520, y2: 295, speed: 2.0 });
    expect(hit?.label).toBe('a');
    expect(resolveCloudCatch(420, 450, 90)).toBe(true);
    expect(resolveCloudCatch(420, 620, 90)).toBe(false);
  });

  it('ignores already-sliced fruits and handles boundary catch radius', () => {
    const fruits = [
      { id: '1', label: 'a', isTarget: true, x: 400, y: 300, radius: 64, sliced: true },
      { id: '2', label: 'o', isTarget: false, x: 400, y: 300, radius: 64, sliced: false },
    ];
    const hit = checkFruitHits(fruits, { x1: 350, y1: 300, x2: 450, y2: 300, speed: 1.5 });
    expect(hit?.id).toBe('2');
    expect(checkFruitHits(fruits, { x1: 10, y1: 10, x2: 40, y2: 40, speed: 1 })).toBeNull();
    expect(resolveCloudCatch(400, 490, 90)).toBe(true);
    expect(resolveCloudCatch(400, 491, 90)).toBe(false);
  });
});

describe('mountFruitSlice runtime behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('advances rounds on slice, shows celebration popup, guards double advance, and completes', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeSliceLevel());
    const handle = mountFruitSlice(host, api);

    expect(api.stage3d.setMode).toHaveBeenCalledWith('backdrop');
    expect(host.querySelector('[data-progress]')?.textContent).toBe('1 / 2');
    expect(host.querySelector('[data-prompt]')?.textContent).toBe('切出韵母 a');

    const w = window.innerWidth || 1024;
    const h = window.innerHeight || 768;
    const targetX = w * 0.28;
    const targetY = h * 0.72;

    // Slice target fruit in round 1
    input.emit('slice', {
      x1: targetX - 50,
      y1: targetY,
      x2: targetX + 50,
      y2: targetY,
      speed: 2,
    });

    expect(api.audio.playSfx).toHaveBeenCalledWith('slice');
    expect(api.audio.playSfx).toHaveBeenCalledWith('sparkle');
    expect(host.querySelector('[data-celebrate]')).not.toBeNull();
    expect(host.querySelector('[data-celebrate]')?.textContent).toContain('a');

    // Second slice during round lock must not double-advance
    input.emit('slice', {
      x1: targetX - 40,
      y1: targetY,
      x2: targetX + 40,
      y2: targetY,
      speed: 2,
    });
    expect(api.onComplete).not.toHaveBeenCalled();

    // Advance into round 2
    vi.advanceTimersByTime(900);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');
    expect(host.querySelector('[data-celebrate]')).toBeNull();

    // Slice target fruit in round 2
    input.emit('slice', {
      x1: targetX - 50,
      y1: targetY,
      x2: targetX + 50,
      y2: targetY,
      speed: 2,
    });

    vi.advanceTimersByTime(900);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_apple_slice');

    handle.destroy();
  });

  it('scales pinchStart coordinates using canvas.width / rect.width', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeSliceLevel());
    const handle = mountFruitSlice(host, api);

    const canvas = host.querySelector('canvas')!;
    const rectW = canvas.width / 2;
    const rectH = canvas.height / 2;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: rectW,
      bottom: rectH,
      width: rectW,
      height: rectH,
      toJSON: () => ({}),
    });

    // Target fruit 0 is at (canvas.width * 0.28, canvas.height * 0.72).
    // With rect = half of canvas dimensions, pinchStart at half-coords must scale x2 to hit it.
    input.emit('pinchStart', {
      x: (canvas.width * 0.28) / 2,
      y: (canvas.height * 0.72) / 2,
    });

    expect(api.audio.playSfx).toHaveBeenCalledWith('slice');
    vi.advanceTimersByTime(900);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');

    handle.destroy();
  });

  it('cleans up timers, rAF, listeners, and DOM on destroy()', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeSliceLevel());
    const handle = mountFruitSlice(host, api);

    const w = window.innerWidth || 1024;
    const h = window.innerHeight || 768;
    input.emit('slice', {
      x1: w * 0.28 - 40,
      y1: h * 0.72,
      x2: w * 0.28 + 40,
      y2: h * 0.72,
      speed: 2,
    });
    expect(api.audio.playSfx).toHaveBeenCalledWith('slice');

    const targetCallsBeforeDestroy = (api.audio.playTarget as ReturnType<typeof vi.fn>).mock.calls.length;
    const sfxCallsBeforeDestroy = (api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.length;

    handle.destroy();
    expect(host.children.length).toBe(0);

    vi.advanceTimersByTime(2000);
    expect((api.audio.playTarget as ReturnType<typeof vi.fn>).mock.calls.length).toBe(targetCallsBeforeDestroy);
    expect(api.onComplete).not.toHaveBeenCalled();

    // Emitting slice after destroy must be ignored
    input.emit('slice', {
      x1: w * 0.28 - 40,
      y1: h * 0.72,
      x2: w * 0.28 + 40,
      y2: h * 0.72,
      speed: 2,
    });
    expect((api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.length).toBe(sfxCallsBeforeDestroy);
  });

  it('plays bounce feedback on wrong fruit without advancing round', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeSliceLevel());
    const handle = mountFruitSlice(host, api);

    const w = window.innerWidth || 1024;
    const h = window.innerHeight || 768;
    // Distractor fruit 1 (2 choices for middle ageBand -> i=1 at x = w * 0.72, y = h * 0.72 + 25)
    input.emit('slice', {
      x1: w * 0.72 - 30,
      y1: h * 0.72 + 25,
      x2: w * 0.72 + 30,
      y2: h * 0.72 + 25,
      speed: 2,
    });

    expect(api.audio.playSfx).toHaveBeenCalledWith('bounce');
    vi.advanceTimersByTime(1000);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('1 / 2');
    expect(api.onComplete).not.toHaveBeenCalled();

    handle.destroy();
  });
});

describe('mountCloudCatch runtime behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance',
        'Date',
      ],
    });
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('escapes dynamic curriculum labels safely via textContent and renders cloud parachutes', () => {
    const level = makeCatchLevel();
    level.items[0].targetValue = '<img src=x onerror=alert(1)>';
    level.items[0].promptText = '<b>test</b>';
    const host = document.createElement('div');
    const { api } = makeMockApi(level);
    const handle = mountCloudCatch(host, api);

    expect(host.querySelector('[data-prompt]')?.textContent).toBe('<b>test</b>');
    expect(host.querySelector('[data-prompt] b')).toBeNull();
    expect(host.querySelector('[data-clouds] img')).toBeNull();
    expect(host.querySelector('[data-clouds]')?.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(host.querySelectorAll('[data-cloud-top]').length).toBeGreaterThanOrEqual(2);

    handle.destroy();
  });

  it('steers cart to catch falling target cloud, shows Gulu feedback, and completes level', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeCatchLevel());
    const handle = mountCloudCatch(host, api);

    expect(api.stage3d.setMode).toHaveBeenCalledWith('backdrop');
    expect(host.querySelector('[data-progress]')?.textContent).toBe('1 / 2');

    // Target drop (index 0) is at x = 1280 * 0.22 = 281.6 -> normalizedX = (0.22 - 0.1) / 0.8 = 0.15
    input.emit('steer', { normalizedX: 0.15 });

    // Advance rAF frames (~4.2s) so drop 0 falls into catch zone [420, 510]
    for (let i = 0; i < 320; i += 1) {
      vi.advanceTimersByTime(16);
      if ((api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === 'chew')) {
        break;
      }
    }

    expect(api.audio.playSfx).toHaveBeenCalledWith('chew');
    expect(host.querySelector('[data-cart]')?.textContent).toContain('💖');

    // Wait for round 2 spawn
    vi.advanceTimersByTime(700);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');

    // Round 2 target drop is also at normalizedX = 0.15
    input.emit('steer', { normalizedX: 0.15 });
    for (let i = 0; i < 320; i += 1) {
      vi.advanceTimersByTime(16);
      if (host.querySelector('[data-clouds]')?.children.length === 0) {
        break;
      }
    }

    vi.advanceTimersByTime(700);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_gulu_fruit');

    handle.destroy();
  });

  it('bounces distractor drop with gentle sneeze puff without advancing round', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeCatchLevel());
    const handle = mountCloudCatch(host, api);

    // Distractor drop 1 (banana, 2 choices for middle ageBand) is at x = 1280 * 0.78 -> normalizedX = 0.85
    input.emit('steer', { normalizedX: 0.85 });
    for (let i = 0; i < 360; i += 1) {
      vi.advanceTimersByTime(16);
      if ((api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === 'bounce')) {
        break;
      }
    }

    expect(api.audio.playSfx).toHaveBeenCalledWith('bounce');
    expect(host.querySelector('[data-cart]')?.textContent).toContain('💨');
    expect(host.querySelector('[data-progress]')?.textContent).toBe('1 / 2');

    handle.destroy();
  });

  it('cleans up timers, rAF, steer & keydown listeners, and DOM on destroy()', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeCatchLevel());
    const handle = mountCloudCatch(host, api);

    // Steer to catch round 1 so transition timer is scheduled
    input.emit('steer', { normalizedX: 0.15 });
    for (let i = 0; i < 320; i += 1) {
      vi.advanceTimersByTime(16);
      if ((api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === 'chew')) {
        break;
      }
    }
    expect(api.audio.playSfx).toHaveBeenCalledWith('chew');

    const targetCallsBeforeDestroy = (api.audio.playTarget as ReturnType<typeof vi.fn>).mock.calls.length;

    handle.destroy();
    expect(host.children.length).toBe(0);

    vi.advanceTimersByTime(2000);
    expect((api.audio.playTarget as ReturnType<typeof vi.fn>).mock.calls.length).toBe(targetCallsBeforeDestroy);
    expect(api.onComplete).not.toHaveBeenCalled();

    // Keyboard & steer events after destroy must not throw or trigger anything
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    input.emit('steer', { normalizedX: 0.8 });
  });

  it('keeps falling cloud drops aligned via normX when arena width resizes mid-round', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeCatchLevel());
    const handle = mountCloudCatch(host, api);

    const arena = host.querySelector<HTMLElement>('[data-arena]')!;
    let arenaWidth = 1280;
    Object.defineProperty(arena, 'clientWidth', {
      get: () => arenaWidth,
      configurable: true,
    });

    // Resize mid-round from 1280 to 800
    arenaWidth = 800;
    vi.advanceTimersByTime(16);

    const drops = Array.from(host.querySelectorAll<HTMLElement>('[data-clouds] > div'));
    expect(drops[0].style.left).toBe(`${0.22 * 800 - 77}px`);
    expect(drops[1].style.left).toBe(`${0.78 * 800 - 77}px`);

    // Steer cart to target drop normX=0.22 -> cartNormX=0.15, verify catch succeeds at resized 800px width
    input.emit('steer', { normalizedX: 0.15 });
    for (let i = 0; i < 320; i += 1) {
      vi.advanceTimersByTime(16);
      if ((api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === 'chew')) {
        break;
      }
    }
    expect(api.audio.playSfx).toHaveBeenCalledWith('chew');

    handle.destroy();
  });

  it('renders animated GestureCoachBadge in FruitSlice and custom Gulu SVG + steer coach in CloudCatch', () => {
    const sliceHost = document.createElement('div');
    const sliceMock = makeMockApi(makeSliceLevel());
    const sliceHandle = mountFruitSlice(sliceHost, sliceMock.api);
    expect(sliceHost.querySelector('[data-gesture-coach]')?.getAttribute('data-coach-mode')).toBe('slice');
    sliceHandle.destroy();

    const catchHost = document.createElement('div');
    const catchMock = makeMockApi(makeCatchLevel());
    const catchHandle = mountCloudCatch(catchHost, catchMock.api);
    expect(catchHost.querySelector('[data-gesture-coach]')?.getAttribute('data-coach-mode')).toBe('steer');
    expect(catchHost.querySelector('[data-gulu-face] svg')).not.toBeNull();
    catchHandle.destroy();
  });
});
