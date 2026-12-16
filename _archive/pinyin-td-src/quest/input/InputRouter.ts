import type { HandFrame } from '../../app/motion/HandTracker';
import {
  applyErgonomicMap,
  detectFingerCount,
  FingerStabilityTracker,
  resolveZoneWithHysteresis,
  ToneSegmentDetector,
  type GestureZone,
  type Point2D,
  type PoseKind,
  type SliceSegment,
} from './GesturePrimitives';

export interface InputEventMap {
  pointerMove: Point2D;
  pinchStart: Point2D;
  pinchEnd: Point2D;
  slice: SliceSegment;
  steer: { normalizedX: number };
  trace: { x: number; y: number; active: boolean };
  zone: { zone: GestureZone; normalizedX: number; normalizedY: number };
  pat: { zone: GestureZone; speed: number };
  fingerHoldProgress: { count: 0 | 1 | 2 | 3 | 4 | 5; progress: number };
  pose: { kind: PoseKind; confidence: number };
  speak: { transcript: string };
  handFrame: HandFrame;
  fistProgress: { progress: number };
  swipe: { dir: 'left' | 'right' };
  back: undefined;
}

type Handler<T> = (payload: T) => void;

const SWIPE_WINDOW_MS = 340;
const SWIPE_COOLDOWN_MS = 620;
const SWIPE_MIN_RATIO = 0.14;
const FIST_RETURN_MS = 1200;

/** 统一输入路由器：整合手势帧与 DOM 指针事件，分发为标准化玩法输入事件 */
export class InputRouter {
  private listeners = new Map<keyof InputEventMap, Set<Handler<never>>>();
  private prevHandPointer: Point2D | null = null;
  private prevDomPointer: Point2D | null = null;
  private wasPinch = false;
  private fistSince: number | null = null;
  private fistFired = false;
  private pointerDown = false;
  private latestLandmarks: ReadonlyArray<{ x: number; y: number }> | null = null;
  private fingerTracker = new FingerStabilityTracker(280);
  private toneDetector = new ToneSegmentDetector();
  private prevZone: GestureZone | null = null;
  private prevPatY: number | null = null;
  private patCooldownUntil = 0;
  private swipeSamples: Array<{ x: number; y: number; t: number }> = [];
  private swipeCooldownUntil = 0;
  private gain = 1.7;
  private ergonomicProfile: 'menu' | 'scene' = 'menu';
  private stageSize: { width: number; height: number };

  constructor(stageSize = { width: 1920, height: 1080 }, gain = 1.7) {
    this.stageSize = {
      width: Math.max(1, stageSize.width),
      height: Math.max(1, stageSize.height),
    };
    this.setGain(gain);
  }

  setErgonomicProfile(profile: 'menu' | 'scene'): void {
    this.ergonomicProfile = profile;
  }

  getErgonomicProfile(): 'menu' | 'scene' {
    return this.ergonomicProfile;
  }

  setGain(gain: number): void {
    if (!Number.isFinite(gain)) return;
    this.gain = Math.min(2.4, Math.max(1.0, gain));
  }

  getGain(): number {
    return this.gain;
  }

  setStageSize(width: number, height: number): void {
    this.stageSize = { width: Math.max(1, width), height: Math.max(1, height) };
  }

  getLatestLandmarks(): ReadonlyArray<{ x: number; y: number }> | null {
    return this.latestLandmarks;
  }

  on<K extends keyof InputEventMap>(event: K, fn: Handler<InputEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn as Handler<never>);
    return () => {
      set?.delete(fn as Handler<never>);
    };
  }

  emit<K extends keyof InputEventMap>(event: K, payload: InputEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    for (const fn of Array.from(set)) {
      (fn as Handler<InputEventMap[K]>)(payload);
    }
  }

  private mapNormalizedToStage(nx: number, ny: number): Point2D & { nx: number; ny: number } {
    const mapped = applyErgonomicMap(nx, ny, this.gain, this.ergonomicProfile);
    return {
      nx: mapped.x,
      ny: mapped.y,
      x: mapped.x * this.stageSize.width,
      y: mapped.y * this.stageSize.height,
    };
  }

  feedHandFrame(frame: HandFrame): void {
    const now = performance.now();
    this.emit('handFrame', frame);

    if (!frame.present || !frame.palm) {
      this.prevHandPointer = null;
      this.prevPatY = null;
      this.prevZone = null;
      this.swipeSamples = [];
      this.toneDetector.reset();
      this.fingerTracker.reset();
      this.emit('fingerHoldProgress', { count: 0, progress: 0 });
      this.latestLandmarks = null;
      if (this.fistSince !== null || this.fistFired) {
        this.emit('fistProgress', { progress: 0 });
      }
      this.fistSince = null;
      this.fistFired = false;
      if (this.wasPinch) {
        this.wasPinch = false;
        this.emit('pinchEnd', { x: this.stageSize.width / 2, y: this.stageSize.height / 2 });
      }
      return;
    }

    this.latestLandmarks = frame.landmarks ?? null;
    // 光标/捏合/接物使用稳态中指根 palm，隔空写字使用局部就位食指尖 pointer
    const palmMapped = this.mapNormalizedToStage(frame.palm.x, frame.palm.y);
    const pt: Point2D = { x: palmMapped.x, y: palmMapped.y };
    const traceSrc = frame.pointer ?? frame.palm;
    const traceMapped = this.mapNormalizedToStage(traceSrc.x, traceSrc.y);

    this.emit('pointerMove', pt);
    this.emit('steer', { normalizedX: palmMapped.nx });
    this.emit('trace', { x: traceMapped.x, y: traceMapped.y, active: !frame.fist });

    const zone = resolveZoneWithHysteresis(palmMapped.nx, this.prevZone);
    this.prevZone = zone;
    this.emit('zone', { zone, normalizedX: palmMapped.nx, normalizedY: palmMapped.ny });

    const handSpeed = Math.hypot(frame.velocity.x, frame.velocity.y);
    const dyPat = this.prevPatY !== null ? frame.palm.y - this.prevPatY : 0;
    this.prevPatY = frame.palm.y;
    if (now >= this.patCooldownUntil && ((dyPat > 0.032 && frame.velocity.y > 0.42) || handSpeed > 0.85)) {
      this.patCooldownUntil = now + 340;
      this.emit('pat', { zone, speed: Math.max(handSpeed, Math.abs(dyPat) * 20) });
    }

    if (this.prevHandPointer) {
      const dist = Math.hypot(pt.x - this.prevHandPointer.x, pt.y - this.prevHandPointer.y);
      if (dist > 12 && (handSpeed > 0.28 || dist > 32)) {
        this.emit('slice', {
          x1: this.prevHandPointer.x,
          y1: this.prevHandPointer.y,
          x2: pt.x,
          y2: pt.y,
          speed: Math.max(handSpeed, dist / 24),
        });
      }
    }
    this.prevHandPointer = pt;

    // 快速左右甩手检测（用于大厅/选关页切换）
    if (now >= this.swipeCooldownUntil && handSpeed >= 0.52) {
      this.swipeSamples.push({ x: pt.x, y: pt.y, t: now });
      while (this.swipeSamples.length && now - this.swipeSamples[0]!.t > SWIPE_WINDOW_MS) {
        this.swipeSamples.shift();
      }
      if (this.swipeSamples.length >= 4) {
        const first = this.swipeSamples[0]!;
        const last = this.swipeSamples[this.swipeSamples.length - 1]!;
        const dx = last.x - first.x;
        const dy = last.y - first.y;
        if (Math.abs(dx) > this.stageSize.width * SWIPE_MIN_RATIO && Math.abs(dx) > Math.abs(dy) * 1.1) {
          this.swipeSamples = [];
          this.swipeCooldownUntil = now + SWIPE_COOLDOWN_MS;
          this.emit('swipe', { dir: dx > 0 ? 'right' : 'left' });
        }
      }
    } else if (handSpeed < 0.52) {
      this.swipeSamples = [];
    }

    if (frame.pinch && !this.wasPinch) {
      this.wasPinch = true;
      this.emit('pinchStart', pt);
    } else if (!frame.pinch && this.wasPinch) {
      this.wasPinch = false;
      this.emit('pinchEnd', pt);
    }

    if (frame.fist) {
      if (this.fistSince === null) this.fistSince = now;
      const progress = Math.min(1, (now - this.fistSince) / FIST_RETURN_MS);
      this.emit('fistProgress', { progress });
      if (!this.fistFired && progress >= 1) {
        this.fistFired = true;
        this.emit('pose', { kind: 'fist', confidence: 0.9 });
        this.emit('back', undefined);
      }
    } else {
      if (this.fistSince !== null || this.fistFired) {
        this.emit('fistProgress', { progress: 0 });
      }
      this.fistSince = null;
      this.fistFired = false;
    }

    if (frame.open) {
      this.emit('pose', { kind: 'open_palm', confidence: 0.85 });
    }

    if (frame.landmarks && frame.landmarks.length >= 21) {
      const rawCount = detectFingerCount(frame.landmarks);
      const stable = this.fingerTracker.update(rawCount, now);
      this.emit('fingerHoldProgress', { count: stable.stableCount, progress: stable.progress });
      if (stable.triggered && stable.stableCount >= 1 && stable.stableCount <= 5) {
        this.emit('pose', { kind: `fingers_${stable.stableCount}` as PoseKind, confidence: 0.9 });
      }
    }

    // 声调动态弧线检测（需完整位移轨迹，杜绝静止白送一声与三声半途误报错）
    const tone = this.toneDetector.push(frame.palm.x, frame.palm.y, handSpeed, now);
    if (tone) {
      this.emit('pose', { kind: `tone_${tone}` as PoseKind, confidence: 0.86 });
    }
  }

  attachDom(root: HTMLElement): () => void {
    const toStage = (clientX: number, clientY: number): Point2D => {
      const rect = root.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      return {
        x: ((clientX - rect.left) / w) * this.stageSize.width,
        y: ((clientY - rect.top) / h) * this.stageSize.height,
      };
    };

    const onMove = (e: PointerEvent) => {
      const pt = toStage(e.clientX, e.clientY);
      const nx = Math.max(0, Math.min(1, pt.x / this.stageSize.width));
      const ny = Math.max(0, Math.min(1, pt.y / this.stageSize.height));
      this.emit('pointerMove', pt);
      this.emit('steer', { normalizedX: nx });
      const zone = resolveZoneWithHysteresis(nx, this.prevZone);
      this.prevZone = zone;
      this.emit('zone', { zone, normalizedX: nx, normalizedY: ny });
      if (this.pointerDown) {
        this.emit('trace', { x: pt.x, y: pt.y, active: true });
        if (this.prevDomPointer) {
          const dist = Math.hypot(pt.x - this.prevDomPointer.x, pt.y - this.prevDomPointer.y);
          if (dist > 6) {
            this.emit('slice', {
              x1: this.prevDomPointer.x,
              y1: this.prevDomPointer.y,
              x2: pt.x,
              y2: pt.y,
              speed: Math.min(3, dist / 20),
            });
          }
        }
      }
      this.prevDomPointer = pt;
    };

    const onDown = (e: PointerEvent) => {
      // 点击按钮/表单控件走原生 DOM click，绝不额外合成 pinchStart/pat 造成“点一下变双击取消”或误触返回后顺带答题
      if (e.target instanceof Element && e.target.closest('button, [role="button"], input, select, a')) {
        return;
      }
      this.pointerDown = true;
      const pt = toStage(e.clientX, e.clientY);
      const nx = Math.max(0, Math.min(1, pt.x / this.stageSize.width));
      const ny = Math.max(0, Math.min(1, pt.y / this.stageSize.height));
      const zone = resolveZoneWithHysteresis(nx, this.prevZone);
      this.prevZone = zone;
      this.prevDomPointer = pt;
      this.emit('zone', { zone, normalizedX: nx, normalizedY: ny });
      this.emit('pinchStart', pt);
      this.emit('pat', { zone, speed: 1.2 });
      this.emit('trace', { x: pt.x, y: pt.y, active: true });
    };

    const onUp = (e: PointerEvent | Event) => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      const pe = e as Partial<PointerEvent>;
      const pt =
        typeof pe.clientX === 'number' &&
        Number.isFinite(pe.clientX) &&
        typeof pe.clientY === 'number' &&
        Number.isFinite(pe.clientY)
          ? toStage(pe.clientX, pe.clientY)
          : (this.prevDomPointer ?? { x: this.stageSize.width / 2, y: this.stageSize.height / 2 });
      this.prevDomPointer = null;
      this.emit('pinchEnd', pt);
      this.emit('trace', { x: pt.x, y: pt.y, active: false });
    };

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    return () => {
      this.pointerDown = false;
      this.prevDomPointer = null;
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }
}
