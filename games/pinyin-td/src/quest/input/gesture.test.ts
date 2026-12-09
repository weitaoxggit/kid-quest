import { describe, expect, it, vi } from 'vitest';
import { HandTracker, type HandFrame } from '../../app/motion/HandTracker';
import {
  alignStrokeDirection,
  applyErgonomicMap,
  classifyToneTrajectory,
  detectFingerCount,
  FingerStabilityTracker,
  resolveZoneWithHysteresis,
  segmentCircleIntersect,
  ToneSegmentDetector,
} from './GesturePrimitives';
import { InputRouter } from './InputRouter';

const mockDetectForVideo = vi.fn();
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: {
    forVisionTasks: vi.fn().mockResolvedValue({}),
  },
  HandLandmarker: {
    createFromOptions: vi.fn().mockResolvedValue({
      detectForVideo: mockDetectForVideo,
      close: vi.fn(),
    }),
  },
}));

function makeHandLandmarks(extended: {
  thumb?: boolean;
  index?: boolean;
  middle?: boolean;
  ring?: boolean;
  pinky?: boolean;
}) {
  const pts = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7 }));
  pts[0] = { x: 0.5, y: 0.9 }; // wrist
  // Thumb: 2 -> 3 -> 4
  pts[2] = { x: 0.45, y: 0.8 };
  pts[3] = { x: 0.41, y: 0.75 };
  pts[4] = extended.thumb ? { x: 0.30, y: 0.72 } : { x: 0.48, y: 0.76 };
  // Index: 5(mcp) 6(pip) 8(tip)
  pts[5] = { x: 0.45, y: 0.7 };
  pts[6] = { x: 0.45, y: 0.58 };
  pts[8] = extended.index ? { x: 0.45, y: 0.35 } : { x: 0.45, y: 0.68 };
  // Middle: 9, 10, 12
  pts[9] = { x: 0.5, y: 0.68 };
  pts[10] = { x: 0.5, y: 0.56 };
  pts[12] = extended.middle ? { x: 0.5, y: 0.32 } : { x: 0.5, y: 0.67 };
  // Ring: 13, 14, 16
  pts[13] = { x: 0.55, y: 0.7 };
  pts[14] = { x: 0.55, y: 0.58 };
  pts[16] = extended.ring ? { x: 0.55, y: 0.36 } : { x: 0.55, y: 0.68 };
  // Pinky: 17, 18, 20
  pts[17] = { x: 0.6, y: 0.72 };
  pts[18] = { x: 0.6, y: 0.62 };
  pts[20] = extended.pinky ? { x: 0.6, y: 0.42 } : { x: 0.6, y: 0.70 };
  return pts;
}

describe('GesturePrimitives', () => {
  it('detects segment-circle intersection to prevent fast slice tunneling', () => {
    expect(segmentCircleIntersect(0, 100, 300, 100, 150, 110, 30)).toBe(true);
    expect(segmentCircleIntersect(0, 100, 300, 100, 150, 200, 30)).toBe(false);
    expect(segmentCircleIntersect(200, 100, 300, 100, 100, 100, 30)).toBe(false);
    // zero-length segment guard
    expect(segmentCircleIntersect(100, 100, 100, 100, 110, 100, 15)).toBe(true);
    expect(segmentCircleIntersect(100, 100, 100, 100, 200, 100, 15)).toBe(false);
  });

  it('counts 0 to 5 extended fingers accurately from 21 landmarks', () => {
    expect(detectFingerCount([])).toBe(0);
    expect(detectFingerCount(makeHandLandmarks({}))).toBe(0);
    expect(detectFingerCount(makeHandLandmarks({ index: true }))).toBe(1);
    expect(detectFingerCount(makeHandLandmarks({ index: true, middle: true }))).toBe(2);
    expect(detectFingerCount(makeHandLandmarks({ index: true, middle: true, ring: true }))).toBe(3);
    expect(detectFingerCount(makeHandLandmarks({ index: true, middle: true, ring: true, pinky: true }))).toBe(4);
    expect(detectFingerCount(makeHandLandmarks({ thumb: true, index: true, middle: true, ring: true, pinky: true }))).toBe(5);
  });

  it('classifies Mandarin 4 tone vertical trajectories (y=0 top, y=1 bottom)', () => {
    expect(classifyToneTrajectory([])).toBeNull();
    expect(classifyToneTrajectory([{ y: 0.4, t: 0 }, { y: 0.41, t: 200 }, { y: 0.39, t: 450 }])).toBe(1);
    expect(classifyToneTrajectory([{ y: 0.7, t: 0 }, { y: 0.5, t: 200 }, { y: 0.3, t: 450 }])).toBe(2);
    expect(classifyToneTrajectory([{ y: 0.45, t: 0 }, { y: 0.72, t: 220 }, { y: 0.38, t: 460 }])).toBe(3);
    expect(classifyToneTrajectory([{ y: 0.28, t: 0 }, { y: 0.52, t: 200 }, { y: 0.76, t: 420 }])).toBe(4);
  });

  it('aligns tolerant stroke tracing against target vector', () => {
    const stroke = [{ x: 100, y: 120 }, { x: 180, y: 115 }, { x: 290, y: 122 }];
    expect(alignStrokeDirection([], { x: 95, y: 120 }, { x: 300, y: 120 }, 45)).toBe(false);
    expect(alignStrokeDirection(stroke, { x: 95, y: 120 }, { x: 300, y: 120 }, 45)).toBe(true);
    expect(alignStrokeDirection(stroke.slice().reverse(), { x: 95, y: 120 }, { x: 300, y: 120 }, 45)).toBe(false);
  });

  it('requires horizontal sweep for Tone 1 (rejects idle hold) and handles 1.1s Tone 3 ∨ without premature Tone 4', () => {
    const det = new ToneSegmentDetector();
    // Standing totally still for 900ms must NEVER pass tone 1
    for (let t = 0; t <= 900; t += 100) {
      expect(det.push(0.5, 0.5, 0, 1000 + t)).toBeNull();
    }

    // Sweeping horizontally flat -> tone 1
    det.reset();
    const emitted1: number[] = [];
    for (let i = 0; i <= 5; i += 1) {
      const r = det.push(0.32 + i * 0.06, 0.42, 0.5, 2000 + i * 70);
      if (r) emitted1.push(r);
    }
    expect(emitted1).toContain(1);

    // 1.1s ∨ stroke (dip down for 600ms, then rise up for 500ms) must emit ONLY 3, never premature 4
    det.reset();
    const emitted: number[] = [];
    const pts = [
      { y: 0.42, v: 0.4, dt: 0 },
      { y: 0.55, v: 0.5, dt: 180 },
      { y: 0.72, v: 0.5, dt: 360 },
      { y: 0.76, v: 0.45, dt: 560 },
      { y: 0.58, v: 0.5, dt: 780 },
      { y: 0.40, v: 0.4, dt: 1020 },
    ];
    for (const p of pts) {
      const r = det.push(0.3 + p.dt / 2200, p.y, p.v, 4000 + p.dt);
      if (r) emitted.push(r);
    }
    expect(emitted).toEqual([3]);
  });

  it('debounces finger counts via FingerStabilityTracker and maps ergonomic coordinates softly', () => {
    const tracker = new FingerStabilityTracker(280);
    expect(tracker.update(2, 1000)).toEqual({ stableCount: 2, progress: 0, triggered: false });
    // Single jitter frame to 1 does not wipe progress
    expect(tracker.update(1, 1140).stableCount).toBe(2);
    expect(tracker.update(2, 1290)).toEqual({ stableCount: 2, progress: 1, triggered: true });
    // Subsequent steady hold does not double trigger
    expect(tracker.update(2, 1500).triggered).toBe(false);

    const center = applyErgonomicMap(0.5, 0.56, 1.7, 'menu');
    expect(center.x).toBeCloseTo(0.5, 3);
    expect(center.y).toBeCloseTo(0.5, 3);
    expect(resolveZoneWithHysteresis(0.25, null)).toBe('left');
    expect(resolveZoneWithHysteresis(0.36, 'left')).toBe('left');
    expect(resolveZoneWithHysteresis(0.5, 'left')).toBe('center');
    expect(resolveZoneWithHysteresis(0.75, 'center')).toBe('right');
  });
});

describe('InputRouter', () => {
  it('emits steer, slice, pinch, zone, pat, and stabilized pose events from HandFrame sequence', () => {
    let nowMs = 1000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    try {
      const router = new InputRouter({ width: 1920, height: 1080 });
      const steerFn = vi.fn();
      const sliceFn = vi.fn();
      const pinchFn = vi.fn();
      const poseFn = vi.fn();
      const zoneFn = vi.fn();
      const patFn = vi.fn();
      const holdFn = vi.fn();
      router.on('steer', steerFn);
      router.on('slice', sliceFn);
      router.on('pinchStart', pinchFn);
      router.on('pose', poseFn);
      router.on('zone', zoneFn);
      router.on('pat', patFn);
      router.on('fingerHoldProgress', holdFn);

      const landmarks = makeHandLandmarks({ index: true, middle: true });

      router.feedHandFrame({
        present: true,
        palm: { x: 0.2, y: 0.5 },
        pointer: { x: 0.2, y: 0.5 },
        pinch: false,
        pinchRatio: 0.7,
        fist: false,
        open: true,
        velocity: { x: 0, y: 0 },
        scale: 0.15,
        landmarks,
      });
      expect(router.getLatestLandmarks()).toBe(landmarks);
      expect(zoneFn).toHaveBeenCalledWith(expect.objectContaining({ zone: 'left' }));
      expect(poseFn).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'fingers_2' }));

      nowMs += 300;
      router.feedHandFrame({
        present: true,
        palm: { x: 0.45, y: 0.58 },
        pointer: { x: 0.45, y: 0.58 },
        pinch: true,
        pinchRatio: 0.2,
        fist: false,
        open: false,
        velocity: { x: 1.5, y: 0.8 },
        scale: 0.15,
        landmarks,
      });

      expect(holdFn).toHaveBeenCalledWith({ count: 2, progress: 1 });
      expect(poseFn).toHaveBeenCalledWith({ kind: 'fingers_2', confidence: 0.9 });
      expect(steerFn).toHaveBeenCalled();
      expect(sliceFn).toHaveBeenCalled();
      expect(pinchFn).toHaveBeenCalled();
      expect(patFn).toHaveBeenCalled();
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('attaches and detaches DOM pointer listeners cleanly without leaks', () => {
    const router = new InputRouter({ width: 1000, height: 500 });
    const el = document.createElement('div');
    el.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 500, height: 250, right: 500, bottom: 250, x: 0, y: 0, toJSON: () => {} }) as DOMRect;

    const pinchStart = vi.fn();
    const slice = vi.fn();
    const pinchEnd = vi.fn();
    router.on('pinchStart', pinchStart);
    router.on('slice', slice);
    router.on('pinchEnd', pinchEnd);

    const detach = router.attachDom(el);
    el.dispatchEvent(new MouseEvent('pointerdown', { clientX: 50, clientY: 50, bubbles: true }));
    el.dispatchEvent(new MouseEvent('pointermove', { clientX: 150, clientY: 50, bubbles: true }));
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 150, clientY: 50, bubbles: true }));

    expect(pinchStart).toHaveBeenCalledWith({ x: 100, y: 100 });
    expect(slice).toHaveBeenCalledTimes(1);
    expect(pinchEnd).toHaveBeenCalledWith({ x: 300, y: 100 });

    detach();
    pinchStart.mockClear();
    pinchEnd.mockClear();
    el.dispatchEvent(new MouseEvent('pointerdown', { clientX: 50, clientY: 50, bubbles: true }));
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 50, clientY: 50, bubbles: true }));
    expect(pinchStart).not.toHaveBeenCalled();
    expect(pinchEnd).not.toHaveBeenCalled();
  });

  it('does not synthesize duplicate pinchStart/pat when DOM pointerdown targets a button control', () => {
    const router = new InputRouter({ width: 1000, height: 500 });
    const root = document.createElement('div');
    const btn = document.createElement('button');
    root.appendChild(btn);
    root.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 500, height: 250, right: 500, bottom: 250, x: 0, y: 0, toJSON: () => {} }) as DOMRect;

    const pinchStart = vi.fn();
    const pat = vi.fn();
    router.on('pinchStart', pinchStart);
    router.on('pat', pat);

    const detach = router.attachDom(root);
    btn.dispatchEvent(new MouseEvent('pointerdown', { clientX: 50, clientY: 50, bubbles: true }));
    expect(pinchStart).not.toHaveBeenCalled();
    expect(pat).not.toHaveBeenCalled();

    root.dispatchEvent(new MouseEvent('pointerdown', { clientX: 50, clientY: 50, bubbles: true }));
    expect(pinchStart).toHaveBeenCalledTimes(1);
    expect(pat).toHaveBeenCalledTimes(1);
    detach();
  });

  it('emits back event after sustained fist and clears pinch on hand loss', () => {
    let nowMs = 1000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    try {
      const router = new InputRouter({ width: 1920, height: 1080 });
      const backFn = vi.fn();
      const pinchEndFn = vi.fn();
      router.on('back', backFn);
      router.on('pinchEnd', pinchEndFn);

      const baseFrame = {
        present: true,
        palm: { x: 0.5, y: 0.5 },
        pointer: { x: 0.5, y: 0.5 },
        pinch: true,
        pinchRatio: 0.2,
        fist: true,
        open: false,
        velocity: { x: 0, y: 0 },
        scale: 0.15,
      };

      router.feedHandFrame(baseFrame);
      expect(backFn).not.toHaveBeenCalled();

      nowMs += 1250;
      router.feedHandFrame(baseFrame);
      expect(backFn).toHaveBeenCalledTimes(1);

      // Hand lost while pinching should emit pinchEnd and clear landmarks
      router.feedHandFrame({
        present: false,
        palm: null,
        pointer: null,
        pinch: false,
        pinchRatio: 1,
        fist: false,
        open: false,
        velocity: { x: 0, y: 0 },
        scale: 0.15,
      });
      expect(pinchEndFn).toHaveBeenCalledTimes(1);
      expect(router.getLatestLandmarks()).toBeNull();
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('isolates DOM pointer history from hand pointer history so cross-source moves never emit fake slice', () => {
    const router = new InputRouter({ width: 1000, height: 500 });
    const el = document.createElement('div');
    el.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => {} }) as DOMRect;

    const slice = vi.fn();
    router.on('slice', slice);
    const detach = router.attachDom(el);

    el.dispatchEvent(new MouseEvent('pointerdown', { clientX: 100, clientY: 100, bubbles: true }));
    el.dispatchEvent(new MouseEvent('pointermove', { clientX: 120, clientY: 100, bubbles: true }));
    expect(slice).toHaveBeenCalledTimes(1);
    slice.mockClear();

    // First hand frame far away from mouse pointer must NOT bridge with DOM pointer into a fake slice
    router.feedHandFrame({
      present: true,
      palm: { x: 0.85, y: 0.85 },
      pointer: { x: 0.85, y: 0.85 },
      pinch: false,
      pinchRatio: 1,
      fist: false,
      open: true,
      velocity: { x: 0, y: 0 },
      scale: 0.2,
    });
    expect(slice).not.toHaveBeenCalled();

    // Subsequent DOM move should bridge only with previous DOM pointer (120, 100), not hand pointer
    el.dispatchEvent(new MouseEvent('pointermove', { clientX: 140, clientY: 100, bubbles: true }));
    expect(slice).toHaveBeenCalledTimes(1);
    expect(slice.mock.calls[0][0]).toMatchObject({ x1: 120, y1: 100, x2: 140, y2: 100 });

    detach();
  });

  it('clears toneSamples on hand loss so stale Y samples do not misclassify subsequent poses, and requires horizontal move for tone_1', () => {
    let nowMs = 1000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    try {
      const router = new InputRouter({ width: 1920, height: 1080 });
      const poses: string[] = [];
      router.on('pose', (p) => poses.push(p.kind));

      // Feed 5 ascending Y samples (y: 0.8 -> 0.4)
      for (let i = 0; i < 5; i += 1) {
        nowMs += 40;
        router.feedHandFrame({
          present: true,
          palm: { x: 0.5, y: 0.8 - i * 0.1 },
          pointer: { x: 0.5, y: 0.8 - i * 0.1 },
          pinch: false,
          pinchRatio: 1,
          fist: false,
          open: false,
          velocity: { x: 0, y: -1 },
          scale: 0.2,
        });
      }

      // Brief hand loss
      nowMs += 40;
      router.feedHandFrame({
        present: false,
        palm: null,
        pointer: null,
        pinch: false,
        pinchRatio: 1,
        fist: false,
        open: false,
        velocity: { x: 0, y: 0 },
        scale: 0.2,
      });

      // Clear any tone_2 emitted before hand loss so we assert cleanly post-loss
      poses.length = 0;

      // Standing completely motionless at y=0.4 must NOT pass tone_1
      for (let i = 0; i < 5; i += 1) {
        nowMs += 60;
        router.feedHandFrame({
          present: true,
          palm: { x: 0.5, y: 0.4 },
          pointer: { x: 0.5, y: 0.4 },
          pinch: false,
          pinchRatio: 1,
          fist: false,
          open: false,
          velocity: { x: 0, y: 0 },
          scale: 0.2,
        });
      }
      expect(poses).not.toContain('tone_1');

      // Explicit flat horizontal sweep across y = 0.4 emits tone_1 and NOT tone_2
      for (let i = 0; i < 6; i += 1) {
        nowMs += 55;
        router.feedHandFrame({
          present: true,
          palm: { x: 0.35 + i * 0.05, y: 0.4 },
          pointer: { x: 0.35 + i * 0.05, y: 0.4 },
          pinch: false,
          pinchRatio: 1,
          fist: false,
          open: false,
          velocity: { x: 0.6, y: 0 },
          scale: 0.2,
        });
      }

      expect(poses).toContain('tone_1');
      expect(poses).not.toContain('tone_2');
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('resets pointerDown on window pointercancel in attachDom', () => {
    const router = new InputRouter({ width: 1000, height: 500 });
    const el = document.createElement('div');
    el.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => {} }) as DOMRect;

    const pinchEnd = vi.fn();
    const slice = vi.fn();
    const trace = vi.fn();
    router.on('pinchEnd', pinchEnd);
    router.on('slice', slice);
    router.on('trace', trace);

    const detach = router.attachDom(el);
    el.dispatchEvent(new MouseEvent('pointerdown', { clientX: 50, clientY: 50, bubbles: true }));
    window.dispatchEvent(new Event('pointercancel'));

    expect(pinchEnd).toHaveBeenCalledTimes(1);
    expect(trace).toHaveBeenLastCalledWith(expect.objectContaining({ active: false }));

    slice.mockClear();
    trace.mockClear();
    el.dispatchEvent(new MouseEvent('pointermove', { clientX: 250, clientY: 50, bubbles: true }));
    expect(slice).not.toHaveBeenCalled();
    expect(trace).not.toHaveBeenCalled();

    detach();
  });

  it('uses stable palm for pointerMove with 92% crop + gain, keeps pointer for trace, and emits fistProgress & swipe', () => {
    let nowMs = 1000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    try {
      const router = new InputRouter({ width: 1000, height: 1000 });
      router.setGain(2.0);
      const moves: Array<{ x: number; y: number }> = [];
      const traces: Array<{ x: number; y: number }> = [];
      const fistProgs: number[] = [];
      const swipes: string[] = [];

      router.on('pointerMove', (pt) => moves.push(pt));
      router.on('trace', (t) => traces.push({ x: t.x, y: t.y }));
      router.on('fistProgress', (p) => fistProgs.push(p.progress));
      router.on('swipe', (s) => swipes.push(s.dir));

      // Palm steady at center, noisy index pointer far away -> pointerMove stays centered, trace follows index pointer
      router.feedHandFrame({
        present: true,
        palm: { x: 0.5, y: 0.5 },
        pointer: { x: 0.85, y: 0.25 },
        pinch: false,
        pinchRatio: 1,
        fist: false,
        open: true,
        velocity: { x: 0, y: 0 },
        scale: 0.2,
      });
      expect(moves[0].x).toBeCloseTo(500, 0);
      expect(traces[0].x).toBeGreaterThan(800);

      // Sustained fist emits increasing fistProgress and resets to 0 on release
      nowMs += 550;
      router.feedHandFrame({
        present: true,
        palm: { x: 0.5, y: 0.5 },
        pointer: { x: 0.5, y: 0.5 },
        pinch: false,
        pinchRatio: 1,
        fist: true,
        open: false,
        velocity: { x: 0, y: 0 },
        scale: 0.2,
      });
      nowMs += 550;
      router.feedHandFrame({
        present: true,
        palm: { x: 0.5, y: 0.5 },
        pointer: { x: 0.5, y: 0.5 },
        pinch: false,
        pinchRatio: 1,
        fist: true,
        open: false,
        velocity: { x: 0, y: 0 },
        scale: 0.2,
      });
      expect(fistProgs.some((p) => p > 0.4 && p < 1)).toBe(true);

      // Fast rightward hand swipe across 4 frames emits swipe: 'right'
      const xs = [0.3, 0.42, 0.55, 0.72];
      for (const x of xs) {
        nowMs += 40;
        router.feedHandFrame({
          present: true,
          palm: { x, y: 0.5 },
          pointer: { x, y: 0.5 },
          pinch: false,
          pinchRatio: 1,
          fist: false,
          open: true,
          velocity: { x: 1.6, y: 0 },
          scale: 0.2,
        });
      }
      expect(swipes).toContain('right');
    } finally {
      nowSpy.mockRestore();
    }
  });
});

describe('HandTracker', () => {
  it('emits mirrored landmarks and throttles inference at >= 66ms in lowPower mode', async () => {
    const frames: HandFrame[] = [];
    const states: string[] = [];
    let nowMs = 1000;
    let fakeVideoTime = 0.1;
    const rafQueue: FrameRequestCallback[] = [];

    const rawLandmarks = makeHandLandmarks({ index: true, middle: true });
    mockDetectForVideo.mockReset();
    mockDetectForVideo.mockReturnValue({ landmarks: [rawLandmarks] });

    const origMediaDevices = navigator.mediaDevices;
    const origCreateElement = document.createElement.bind(document);
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const fakeVideo = {
      playsInline: false,
      muted: false,
      autoplay: false,
      srcObject: null as unknown,
      readyState: 4,
      get currentTime() {
        return fakeVideoTime;
      },
      play: vi.fn().mockResolvedValue(undefined),
    } as unknown as HTMLVideoElement;

    const createElSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'video') return fakeVideo;
      return origCreateElement(tag);
    });

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
    });

    const tracker = new HandTracker(
      {
        onFrame: (f) => frames.push(f),
        onState: (s) => states.push(s),
      },
      { lowPower: true }
    );

    try {
      await tracker.start();
      expect(states).toContain('ready');
      expect(frames).toHaveLength(1);
      expect(frames[0].present).toBe(true);
      expect(frames[0].landmarks).toHaveLength(21);
      expect(frames[0].landmarks![0].x).toBeCloseTo(1 - rawLandmarks[0].x, 6);
      expect(frames[0].landmarks![0].y).toBeCloseTo(rawLandmarks[0].y, 6);
      expect(frames[0].landmarks![8].x).toBeCloseTo(1 - rawLandmarks[8].x, 6);

      // 30ms later (< 66ms) with a new video frame -> should be throttled
      nowMs += 30;
      fakeVideoTime = 0.2;
      rafQueue.pop()?.(nowMs);
      expect(mockDetectForVideo).toHaveBeenCalledTimes(1);

      // Another 40ms later (total 70ms >= 66ms) -> should run inference
      nowMs += 40;
      fakeVideoTime = 0.3;
      rafQueue.pop()?.(nowMs);
      expect(mockDetectForVideo).toHaveBeenCalledTimes(2);
      expect(frames).toHaveLength(2);
    } finally {
      tracker.stop();
      rafSpy.mockRestore();
      cancelSpy.mockRestore();
      nowSpy.mockRestore();
      createElSpy.mockRestore();
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
    }
  });

  it('stops resolved MediaStream tracks and never emits ready if stop() is called while getUserMedia() is pending', async () => {
    const states: string[] = [];
    const trackStop = vi.fn();
    let resolveStream!: (s: MediaStream) => void;
    const pendingStream = new Promise<MediaStream>((resolve) => {
      resolveStream = resolve;
    });

    const origMediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockReturnValue(pendingStream),
      },
    });

    const tracker = new HandTracker({
      onFrame: vi.fn(),
      onState: (s) => states.push(s),
    });

    try {
      const startPromise = tracker.start();
      expect(tracker.getState()).toBe('loading');

      tracker.stop();
      expect(tracker.getState()).toBe('idle');

      resolveStream({
        getTracks: () => [{ stop: trackStop } as unknown as MediaStreamTrack],
      } as unknown as MediaStream);
      await startPromise;

      expect(trackStop).toHaveBeenCalledTimes(1);
      expect(states).not.toContain('ready');
      expect(tracker.getState()).toBe('idle');
    } finally {
      tracker.stop();
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
    }
  });

  it('does not throttle the initial lowPower frame even when performance.now() < 66ms', async () => {
    const frames: HandFrame[] = [];
    let nowMs = 10;
    const fakeVideoTime = 0.1;
    const rawLandmarks = makeHandLandmarks({ index: true });
    mockDetectForVideo.mockReset();
    mockDetectForVideo.mockReturnValue({ landmarks: [rawLandmarks] });

    const origMediaDevices = navigator.mediaDevices;
    const origCreateElement = document.createElement.bind(document);
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const fakeVideo = {
      playsInline: false,
      muted: false,
      autoplay: false,
      srcObject: null as unknown,
      readyState: 4,
      get currentTime() {
        return fakeVideoTime;
      },
      play: vi.fn().mockResolvedValue(undefined),
    } as unknown as HTMLVideoElement;

    const createElSpy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'video') return fakeVideo;
      return origCreateElement(tag);
    });

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
    });

    const tracker = new HandTracker(
      { onFrame: (f) => frames.push(f), onState: vi.fn() },
      { lowPower: true }
    );

    try {
      await tracker.start();
      expect(mockDetectForVideo).toHaveBeenCalledTimes(1);
      expect(frames).toHaveLength(1);
    } finally {
      tracker.stop();
      rafSpy.mockRestore();
      cancelSpy.mockRestore();
      nowSpy.mockRestore();
      createElSpy.mockRestore();
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
    }
  });
});
