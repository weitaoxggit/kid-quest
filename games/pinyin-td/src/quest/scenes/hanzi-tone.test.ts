import HanziWriter from 'hanzi-writer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioDirector } from '../audio/AudioDirector';
import type { CurriculumLevel } from '../core/CurriculumRegistry';
import { defaultQuestSave } from '../core/SaveStore';
import type { SceneApi } from '../core/SceneManager';
import { InputRouter } from '../input/InputRouter';
import type { VoiceAsrBridge } from '../input/VoiceAsrBridge';
import type { GardenStage } from '../world3d/GardenStage';
import { matchHanziTraceStroke, mountHanziMagic } from './HanziMagicScene';
import { advanceToneOrCountMatch, mountTonePose } from './TonePoseScene';

function makeHanziLevel(overrides: Partial<CurriculumLevel> = {}): CurriculumLevel {
  return {
    id: 'test-hz-1',
    subject: 'hanzi',
    scene: 'hanzi',
    order: 1,
    minAge: 'senior',
    title: '汉字偏旁测试',
    badgeText: '日 + 月 = 明',
    tagText: '组字+笔顺',
    rewardSticker: 'sticker_magic_pot',
    items: [
      {
        id: 'hz3-ming',
        kind: 'hanzi',
        promptText: '变出并描红：明',
        promptAudioId: 'guide_trace',
        targetAudioId: 'phonics_hz_ming',
        targetValue: '明',
        hanzi: {
          char: '明',
          pinyin: 'míng',
          radicals: ['日', '月'],
          mnemonic: '太阳和月亮一起照，变成明亮的明',
        },
        illustrationId: 'sun',
      },
      {
        id: 'hz1-sun',
        kind: 'hanzi',
        promptText: '写一写：日',
        promptAudioId: 'guide_trace',
        targetAudioId: 'phonics_hz_ri',
        targetValue: '日',
        hanzi: {
          char: '日',
          pinyin: 'rì',
          mnemonic: '圆圆红太阳，中间一横亮堂堂',
        },
        illustrationId: 'sun',
      },
    ],
    ...overrides,
  };
}

function makeToneCountLevel(overrides: Partial<CurriculumLevel> = {}): CurriculumLevel {
  return {
    id: 'test-tone-1',
    subject: 'arcade',
    scene: 'tone',
    order: 1,
    minAge: 'senior',
    title: '手指与声调测试',
    badgeText: '3 · á',
    tagText: '体感识别',
    rewardSticker: 'sticker_hand_gem',
    items: [
      {
        id: 'arc1-3',
        kind: 'count',
        promptText: '伸出 3 根手指（Three）',
        promptAudioId: 'guide_fingers',
        targetAudioId: 'phonics_en_three',
        targetValue: '3',
        count: 3,
        illustrationId: 'cat',
      },
      {
        id: 'pyt-2',
        kind: 'tone',
        promptText: '二声 á 往上爬',
        promptAudioId: 'guide_tone',
        targetAudioId: 'phonics_py_a2',
        targetValue: 'á',
        tone: 2,
        illustrationId: 'mountain',
      },
    ],
    ...overrides,
  };
}

function makeMockApi(level: CurriculumLevel, overrides: Partial<SceneApi> = {}) {
  const input = new InputRouter({ width: 1024, height: 768 });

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
    save: { ...defaultQuestSave(), ageBand: 'senior' },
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

function makeOpenHandLandmarks(fingerCount: 1 | 2 | 3 | 4 | 5 = 3) {
  const pts = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7 }));
  pts[0] = { x: 0.5, y: 0.85 };
  pts[17] = { x: 0.62, y: 0.72 };
  // Thumb (4 vs 3 relative to 17)
  pts[3] = { x: 0.45, y: 0.72 };
  pts[4] = fingerCount >= 5 ? { x: 0.25, y: 0.68 } : { x: 0.52, y: 0.72 };
  // Fingers [tip, pip]
  const pairs: Array<[number, number, number]> = [
    [8, 6, 0.4],
    [12, 10, 0.48],
    [16, 14, 0.56],
    [20, 18, 0.64],
  ];
  pairs.forEach(([tip, pip, x], idx) => {
    pts[pip] = { x, y: 0.65 };
    pts[tip] = idx < fingerCount ? { x, y: 0.35 } : { x, y: 0.72 };
  });
  return pts;
}

describe('HanziMagic & TonePose pure helpers', () => {
  it('matches tolerant trace stroke segment against local stroke points', () => {
    const strokeMedian: Array<[number, number]> = [
      [100, 100],
      [300, 100],
    ];
    const userPts = [
      { x: 108, y: 112 },
      { x: 205, y: 95 },
      { x: 292, y: 105 },
    ];
    expect(matchHanziTraceStroke(userPts, strokeMedian)).toBe(true);
    expect(matchHanziTraceStroke(userPts.slice().reverse(), strokeMedian)).toBe(false);
    expect(matchHanziTraceStroke(userPts, [[100, 100]])).toBe(false);
    expect(matchHanziTraceStroke([{ x: 100, y: 100 }], strokeMedian)).toBe(false);
  });

  it('matches finger count and Mandarin tone pose accurately', () => {
    expect(advanceToneOrCountMatch({ kind: 'count', count: 3 }, 'fingers_3')).toBe(true);
    expect(advanceToneOrCountMatch({ kind: 'count', count: 3 }, 'fingers_2')).toBe(false);
    expect(advanceToneOrCountMatch({ kind: 'count', count: 3 }, 'tone_3')).toBe(false);
    expect(advanceToneOrCountMatch({ kind: 'tone', tone: 2 }, 'tone_2')).toBe(true);
    expect(advanceToneOrCountMatch({ kind: 'tone', tone: 4 }, 'tone_1')).toBe(false);
    expect(advanceToneOrCountMatch({ kind: 'tone', tone: 2 }, 'fingers_2')).toBe(false);
    expect(advanceToneOrCountMatch({ kind: 'hanzi' }, 'fingers_1')).toBe(false);
  });
});

describe('mountHanziMagic runtime behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('renders Tianzige guide, interactive radical merge, and fallback progression with safe null 2d context', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline missing json')));
    const host = document.createElement('div');
    const { api } = makeMockApi(makeHanziLevel());
    const handle = mountHanziMagic(host, api);

    // Wait for async fetch rejection fallback to render
    await vi.waitFor(() => {
      expect(host.querySelector('[data-fallback-next]')).not.toBeNull();
    });

    expect(api.stage3d.setMode).toHaveBeenCalledWith('backdrop');
    expect(host.querySelector('[data-progress]')?.textContent).toBe('1 / 2');
    expect(host.querySelector('[data-prompt]')?.textContent).toContain('明');
    expect(host.querySelector('[data-tianzige]')).not.toBeNull();

    // Radical puzzle: 日 + 月 = ? -> click merges with sparkle
    const radicalResult = host.querySelector('[data-radical-result]');
    expect(radicalResult?.textContent).toBe('?');
    host.querySelector<HTMLButtonElement>('[data-radical-left]')?.click();
    expect(api.audio.playSfx).toHaveBeenCalledWith('sparkle');
    expect(radicalResult?.textContent).toBe('明');

    // Click fallback button to complete round 1; second click during lock must not double-advance
    const fallbackBtn = host.querySelector<HTMLButtonElement>('[data-fallback-next]')!;
    fallbackBtn.click();
    fallbackBtn.click();
    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');
    expect(api.onComplete).not.toHaveBeenCalled();

    // Advance into round 2 (日 - no radicals)
    await vi.advanceTimersByTimeAsync(950);
    await vi.waitFor(() => {
      expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');
      expect(host.querySelector('[data-fallback-next]')).not.toBeNull();
    });
    expect(host.querySelector<HTMLElement>('[data-radicals]')?.style.display).toBe('none');

    // Complete round 2
    host.querySelector<HTMLButtonElement>('[data-fallback-next]')!.click();
    await vi.advanceTimersByTimeAsync(950);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_magic_pot');

    handle.destroy();
  });

  it('maps medians with padding:16 and advances strokes on trace events even when 2d context is null', async () => {
    const sampleData = {
      strokes: ['M 100 700 L 900 700'],
      // mx=100 -> 16 + (100/1024)*288 = 44.125; my=700 -> 16 + (200/1024)*288 = 72.25
      // mx=900 -> 16 + (900/1024)*288 = 269.125; my=700 -> 72.25
      medians: [
        [
          [100, 700],
          [900, 700],
        ],
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => sampleData,
      })
    );

    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeHanziLevel());
    const handle = mountHanziMagic(host, api);

    await vi.waitFor(() => {
      expect(host.querySelector('[data-writer]')?.children.length).toBeGreaterThan(0);
    });
    expect(host.querySelector('[data-writer] svg')).not.toBeNull();

    const canvas = host.querySelector<HTMLCanvasElement>('[data-trace]')!;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 320,
      bottom: 320,
      width: 320,
      height: 320,
      toJSON: () => ({}),
    });

    // Trace directly along mapped median without clicking radical card first
    input.emit('trace', { x: 44, y: 72, active: true });
    input.emit('trace', { x: 160, y: 72, active: true });
    input.emit('trace', { x: 269, y: 72, active: true });

    expect(api.audio.playSfx).toHaveBeenCalledWith('sparkle');
    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');
    expect(host.querySelector('[data-radical-result]')?.textContent).toBe('明');
    expect(host.querySelectorAll('[data-ink-svg] path').length).toBeGreaterThan(0);
    expect(host.querySelector('[data-pictograph]')?.textContent).toContain('明');

    // Extra trace during lock must not double-advance
    input.emit('trace', { x: 44, y: 72, active: true });
    input.emit('trace', { x: 269, y: 72, active: true });
    expect(api.onComplete).not.toHaveBeenCalled();

    handle.destroy();
    expect(host.children.length).toBe(0);

    // Pending 950ms timer must have been cleared by destroy()
    await vi.advanceTimersByTimeAsync(1500);
    expect(api.onComplete).not.toHaveBeenCalled();
  });

  it('skips air-trace matching while pointerdown is active on [data-writer] and syncs stroke index with quiz onCorrectStroke', async () => {
    const sampleData = {
      strokes: ['M 100 700 L 900 700', 'M 500 800 L 500 200'],
      medians: [
        [
          [100, 700],
          [900, 700],
        ],
        [
          [500, 800],
          [500, 200],
        ],
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => sampleData,
      })
    );

    const quizSpy = vi.spyOn(HanziWriter.prototype, 'quiz');
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeHanziLevel());
    const handle = mountHanziMagic(host, api);

    await vi.waitFor(() => {
      expect(quizSpy).toHaveBeenCalledTimes(1);
    });

    const canvas = host.querySelector<HTMLCanvasElement>('[data-trace]')!;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 320,
      bottom: 320,
      width: 320,
      height: 320,
      toJSON: () => ({}),
    });

    const writerBox = host.querySelector<HTMLElement>('[data-writer]')!;
    writerBox.dispatchEvent(new Event('pointerdown', { bubbles: true }));

    // Trace events while pointer is down on [data-writer] must be ignored by air-trace handler
    input.emit('trace', { x: 44, y: 72, active: true });
    input.emit('trace', { x: 160, y: 72, active: true });
    input.emit('trace', { x: 269, y: 72, active: true });
    expect(api.audio.playSfx).not.toHaveBeenCalledWith('sparkle');

    // Simulate HanziWriter.quiz completing stroke 0 -> fires sparkle once and syncs activeStrokeIdx to 1
    const quizOpts = quizSpy.mock.calls[0]?.[0];
    quizOpts?.onCorrectStroke?.({
      character: '明',
      strokeNum: 0,
      mistakesOnStroke: 0,
      totalMistakes: 0,
      strokesRemaining: 1,
      drawnPath: { pathString: '', points: [] },
      isBackwards: false,
    });
    expect(
      (api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.filter(([s]) => s === 'sparkle')
    ).toHaveLength(1);

    window.dispatchEvent(new Event('pointerup'));

    // Repeating stroke 0 after pointerup must NOT advance stroke 1
    input.emit('trace', { x: 44, y: 72, active: true });
    input.emit('trace', { x: 269, y: 72, active: true });
    input.emit('trace', { x: 269, y: 72, active: false });
    expect(
      (api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.filter(([s]) => s === 'sparkle')
    ).toHaveLength(1);

    // Tracing stroke 1 (x=156.6, y=44 -> y=213) via air-trace completes the round
    input.emit('trace', { x: 157, y: 44, active: true });
    input.emit('trace', { x: 157, y: 213, active: true });
    expect(
      (api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.filter(([s]) => s === 'sparkle')
    ).toHaveLength(2);
    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');

    handle.destroy();
  });

  it('re-anchors multi-stroke air-trace cleanly without active:false between strokes and suppresses trace on board frame border pointerdown', async () => {
    const sampleData = {
      strokes: ['M 100 700 L 900 700', 'M 500 800 L 500 200'],
      medians: [
        [
          [100, 700],
          [900, 700],
        ],
        [
          [500, 800],
          [500, 200],
        ],
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => sampleData,
      })
    );

    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeHanziLevel());
    const handle = mountHanziMagic(host, api);

    await vi.waitFor(() => {
      expect(host.querySelector('[data-writer] svg')).not.toBeNull();
    });

    const canvas = host.querySelector<HTMLCanvasElement>('[data-trace]')!;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 320,
      bottom: 320,
      width: 320,
      height: 320,
      toJSON: () => ({}),
    });

    // Pointerdown on the 360x360 board frame border (outside [data-writer]) must suppress air-trace
    const boardFrame = host.querySelector<HTMLElement>('[data-board-frame]')!;
    boardFrame.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    input.emit('trace', { x: 44, y: 72, active: true });
    input.emit('trace', { x: 269, y: 72, active: true });
    expect(api.audio.playSfx).not.toHaveBeenCalledWith('sparkle');
    window.dispatchEvent(new Event('pointerup'));

    // Continuous air-trace: complete stroke 0, wander past stroke 0 end without emitting active:false, then trace stroke 1
    input.emit('trace', { x: 44, y: 72, active: true });
    input.emit('trace', { x: 269, y: 72, active: true });
    expect(
      (api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.filter(([s]) => s === 'sparkle')
    ).toHaveLength(1);

    // Finger still active=true near stroke 0 end (> 68px from stroke 1 start at (157, 44)), then moves to stroke 1 start and end
    input.emit('trace', { x: 269, y: 72, active: true });
    input.emit('trace', { x: 240, y: 60, active: true });
    input.emit('trace', { x: 157, y: 44, active: true });
    input.emit('trace', { x: 157, y: 213, active: true });

    expect(
      (api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.filter(([s]) => s === 'sparkle')
    ).toHaveLength(2);
    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');

    handle.destroy();
  });
});

describe('mountTonePose runtime behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('renders live hand mirror safely, handles pose events with roundLocked guard, and completes', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeToneCountLevel());
    const handle = mountTonePose(host, api);

    expect(api.stage3d.setMode).toHaveBeenCalledWith('backdrop');
    expect(host.querySelector('[data-progress]')?.textContent).toBe('1 / 2');
    expect(host.querySelector('[data-hand-mirror]')).not.toBeNull();
    // Initially getLatestLandmarks() is null -> zero landmark dots, no crash
    expect(host.querySelectorAll('[data-hand-mirror] circle').length).toBe(0);

    // Feed two frames 300ms apart for stabilized 2-finger detection -> hand mirror draws dots and triggers charge & bounce
    let perfNow = 1000;
    const perfSpy = vi.spyOn(performance, 'now').mockImplementation(() => perfNow);
    const hand2 = makeOpenHandLandmarks(2);
    input.feedHandFrame({
      present: true,
      palm: { x: 0.5, y: 0.6 },
      pointer: { x: 0.4, y: 0.4 },
      pinch: false,
      pinchRatio: 1,
      fist: false,
      open: false,
      velocity: { x: 0, y: 0 },
      scale: 0.25,
      landmarks: hand2,
    });
    expect(host.querySelectorAll('[data-hand-mirror] circle').length).toBe(21);
    expect(host.querySelector('[data-finger-charge]')?.textContent).toContain('2');
    expect(api.audio.playSfx).not.toHaveBeenCalledWith('bounce');

    perfNow += 300;
    vi.advanceTimersByTime(300);
    input.feedHandFrame({
      present: true,
      palm: { x: 0.5, y: 0.6 },
      pointer: { x: 0.4, y: 0.4 },
      pinch: false,
      pinchRatio: 1,
      fist: false,
      open: false,
      velocity: { x: 0, y: 0 },
      scale: 0.25,
      landmarks: hand2,
    });
    perfSpy.mockRestore();
    expect(api.audio.playSfx).toHaveBeenCalledWith('bounce');

    // Matching pose completes round 1; duplicate pose during lock must not double-advance
    input.emit('pose', { kind: 'fingers_3', confidence: 0.9 });
    input.emit('pose', { kind: 'fingers_3', confidence: 0.9 });
    expect(api.audio.playSfx).toHaveBeenCalledWith('sparkle');
    expect(api.onComplete).not.toHaveBeenCalled();

    vi.advanceTimersByTime(750);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');
    expect(host.querySelectorAll('svg path').length).toBeGreaterThan(0);

    // Matching tone pose completes round 2
    input.emit('pose', { kind: 'tone_2', confidence: 0.85 });
    vi.advanceTimersByTime(750);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_hand_gem');

    handle.destroy();
  });

  it('supports jelly fallback buttons, keyboard 1-5/1-4 shortcuts, and cleans up timers on destroy()', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeToneCountLevel());
    const handle = mountTonePose(host, api);

    // Keyboard key '3' completes count=3 round
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
    expect(api.audio.playSfx).toHaveBeenCalledWith('sparkle');

    vi.advanceTimersByTime(750);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');

    // Button fallback completes tone=2 round, then destroy before timer fires
    const toneBtn = host.querySelector<HTMLButtonElement>('[data-pick="tone_2"]')!;
    toneBtn.click();
    expect(api.audio.playSfx).toHaveBeenCalledWith('sparkle');

    const targetCalls = (api.audio.playTarget as ReturnType<typeof vi.fn>).mock.calls.length;
    handle.destroy();
    expect(host.children.length).toBe(0);

    // Timers and listeners must be dead after destroy
    vi.advanceTimersByTime(2000);
    expect(api.onComplete).not.toHaveBeenCalled();
    expect((api.audio.playTarget as ReturnType<typeof vi.fn>).mock.calls.length).toBe(targetCalls);

    input.emit('pose', { kind: 'tone_2', confidence: 0.9 });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));
    expect(api.onComplete).not.toHaveBeenCalled();
  });

  it('gates mismatch bounce SFX by item.kind, throttles repeated bounces >= 700ms, and clears mirror when hand leaves frame', () => {
    const host = document.createElement('div');
    const { api, input } = makeMockApi(makeToneCountLevel());
    const handle = mountTonePose(host, api);

    const bounceCount = () =>
      (api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.filter(([s]) => s === 'bounce')
        .length;

    // Round 1 is count=3: cross-family tone pose must NOT play bounce
    input.emit('pose', { kind: 'tone_1', confidence: 0.9 });
    expect(bounceCount()).toBe(0);

    // Wrong finger count plays bounce once, then throttles within 700ms
    input.emit('pose', { kind: 'fingers_1', confidence: 0.9 });
    expect(bounceCount()).toBe(1);

    vi.advanceTimersByTime(300);
    input.emit('pose', { kind: 'fingers_1', confidence: 0.9 });
    expect(bounceCount()).toBe(1);

    // After >= 700ms cooldown, wrong finger count plays bounce again
    vi.advanceTimersByTime(450);
    input.emit('pose', { kind: 'fingers_1', confidence: 0.9 });
    expect(bounceCount()).toBe(2);

    // Advance to Round 2 (tone=2)
    input.emit('pose', { kind: 'fingers_3', confidence: 0.9 });
    vi.advanceTimersByTime(750);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');

    // Cross-family fingers_5 during tone round must NOT play bounce
    input.emit('pose', { kind: 'fingers_5', confidence: 0.9 });
    expect(bounceCount()).toBe(2);

    // Same-family wrong tone plays bounce (after cooldown)
    vi.advanceTimersByTime(700);
    input.emit('pose', { kind: 'tone_4', confidence: 0.9 });
    expect(bounceCount()).toBe(3);

    // Hand enters then leaves frame -> mirror clears within 250ms
    input.feedHandFrame({
      present: true,
      palm: { x: 0.5, y: 0.6 },
      pointer: { x: 0.4, y: 0.4 },
      pinch: false,
      pinchRatio: 1,
      fist: false,
      open: false,
      velocity: { x: 0, y: 0 },
      scale: 0.25,
      landmarks: makeOpenHandLandmarks(2),
    });
    expect(host.querySelectorAll('[data-hand-mirror] circle').length).toBe(21);

    input.feedHandFrame({
      present: false,
      palm: null,
      pointer: null,
      pinch: false,
      pinchRatio: 1,
      fist: false,
      open: false,
      velocity: { x: 0, y: 0 },
      scale: 0,
    });
    vi.advanceTimersByTime(250);
    expect(host.querySelectorAll('[data-hand-mirror] circle').length).toBe(0);

    handle.destroy();
  });

  it('renders animated trace coach in HanziMagic and live palm-height indicator + animated coach in TonePose', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const hzHost = document.createElement('div');
    const hzMock = makeMockApi(makeHanziLevel());
    const hzHandle = mountHanziMagic(hzHost, hzMock.api);
    await vi.waitFor(() => expect(hzHost.querySelector('[data-fallback-next]')).not.toBeNull());
    expect(hzHost.querySelector('[data-gesture-coach]')?.getAttribute('data-coach-mode')).toBe('trace');
    hzHandle.destroy();

    const toneHost = document.createElement('div');
    const toneMock = makeMockApi(makeToneCountLevel());
    const toneHandle = mountTonePose(toneHost, toneMock.api);
    expect(toneHost.querySelector('[data-gesture-coach]')?.getAttribute('data-coach-mode')).toBe('fingers');

    // Advance to round 2 (tone=2) and check live height tracker moves with palm Y
    toneMock.input.emit('pose', { kind: 'fingers_3', confidence: 0.9 });
    vi.advanceTimersByTime(760);
    expect(toneHost.querySelector('[data-gesture-coach]')?.getAttribute('data-coach-mode')).toBe('tone');
    const dot = toneHost.querySelector<SVGCircleElement>('[data-live-height-dot]');
    expect(dot).not.toBeNull();
    const initialY = Number(dot!.getAttribute('cy'));
    toneMock.input.feedHandFrame({
      present: true,
      palm: { x: 0.5, y: 0.2 },
      pointer: { x: 0.5, y: 0.2 },
      pinch: false,
      pinchRatio: 1,
      fist: false,
      open: true,
      velocity: { x: 0, y: 0 },
      scale: 0.2,
    });
    expect(Number(dot!.getAttribute('cy'))).toBeLessThan(initialY);
    toneHandle.destroy();
  });
});
