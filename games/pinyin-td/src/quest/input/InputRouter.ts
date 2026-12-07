import type { HandFrame } from '../../app/motion/HandTracker';
import {
  classifyToneTrajectory,
  detectFingerCount,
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
  pose: { kind: PoseKind; confidence: number };
  speak: { transcript: string };
  back: undefined;
}

type Handler<T> = (payload: T) => void;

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
  private toneSamples: Array<{ y: number; t: number }> = [];
  private lastToneEmitAt = 0;
  private stageSize: { width: number; height: number };

  constructor(stageSize = { width: 1920, height: 1080 }) {
    this.stageSize = {
      width: Math.max(1, stageSize.width),
      height: Math.max(1, stageSize.height),
    };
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

  private mapNormalizedToStage(nx: number, ny: number): Point2D {
    // 1.5x 居中增益，减少孩子摆臂幅度
    const gx = Math.max(0, Math.min(1, (nx - 0.5) * 1.5 + 0.5));
    const gy = Math.max(0, Math.min(1, (ny - 0.5) * 1.5 + 0.5));
    return { x: gx * this.stageSize.width, y: gy * this.stageSize.height };
  }

  feedHandFrame(frame: HandFrame): void {
    const now = performance.now();
    if (!frame.present || !frame.palm) {
      this.prevHandPointer = null;
      this.toneSamples = [];
      this.latestLandmarks = null;
      this.fistSince = null;
      this.fistFired = false;
      if (this.wasPinch) {
        this.wasPinch = false;
        this.emit('pinchEnd', { x: this.stageSize.width / 2, y: this.stageSize.height / 2 });
      }
      return;
    }

    this.latestLandmarks = frame.landmarks ?? null;
    const rawPt = frame.pointer ?? frame.palm;
    const pt = this.mapNormalizedToStage(rawPt.x, rawPt.y);

    this.emit('pointerMove', pt);
    this.emit('steer', { normalizedX: Math.max(0, Math.min(1, (frame.palm.x - 0.5) * 1.5 + 0.5)) });
    this.emit('trace', { x: pt.x, y: pt.y, active: !frame.fist });

    if (this.prevHandPointer) {
      const dist = Math.hypot(pt.x - this.prevHandPointer.x, pt.y - this.prevHandPointer.y);
      const speed = Math.hypot(frame.velocity.x, frame.velocity.y);
      if (dist > 14 && (speed > 0.32 || dist > 38)) {
        this.emit('slice', {
          x1: this.prevHandPointer.x,
          y1: this.prevHandPointer.y,
          x2: pt.x,
          y2: pt.y,
          speed: Math.max(speed, dist / 24),
        });
      }
    }
    this.prevHandPointer = pt;

    if (frame.pinch && !this.wasPinch) {
      this.wasPinch = true;
      this.emit('pinchStart', pt);
    } else if (!frame.pinch && this.wasPinch) {
      this.wasPinch = false;
      this.emit('pinchEnd', pt);
    }

    if (frame.fist) {
      if (this.fistSince === null) this.fistSince = now;
      if (!this.fistFired && now - this.fistSince >= 1100) {
        this.fistFired = true;
        this.emit('pose', { kind: 'fist', confidence: 0.9 });
        this.emit('back', undefined);
      }
    } else {
      this.fistSince = null;
      this.fistFired = false;
    }

    if (frame.open) {
      this.emit('pose', { kind: 'open_palm', confidence: 0.85 });
    }

    if (frame.landmarks && frame.landmarks.length >= 21) {
      const count = detectFingerCount(frame.landmarks);
      if (count >= 1 && count <= 5) {
        this.emit('pose', { kind: `fingers_${count}` as PoseKind, confidence: 0.85 });
      }
    }

    // 声调轨迹滑动窗口（最近 650ms）
    this.toneSamples.push({ y: frame.palm.y, t: now });
    this.toneSamples = this.toneSamples.filter((s) => now - s.t <= 650);
    if (now - this.lastToneEmitAt > 420 && this.toneSamples.length >= 6) {
      const tone = classifyToneTrajectory(this.toneSamples);
      if (tone) {
        this.lastToneEmitAt = now;
        this.emit('pose', { kind: `tone_${tone}` as PoseKind, confidence: 0.8 });
      }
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
      this.emit('pointerMove', pt);
      this.emit('steer', { normalizedX: Math.max(0, Math.min(1, pt.x / this.stageSize.width)) });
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
      this.pointerDown = true;
      const pt = toStage(e.clientX, e.clientY);
      this.prevDomPointer = pt;
      this.emit('pinchStart', pt);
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
