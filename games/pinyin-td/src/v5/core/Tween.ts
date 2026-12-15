export type EaseFn = (t: number) => number;

export const Ease = {
  linear: (t: number) => t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inQuad: (t: number) => t * t,
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  },
} as const;

export interface TweenOptions {
  duration: number;
  ease?: EaseFn;
  delay?: number;
  onUpdate?: (progress: number) => void;
}

interface ActiveTween {
  target: Record<string, number>;
  keys: string[];
  from: Record<string, number>;
  to: Record<string, number>;
  started: boolean;
  delay: number;
  elapsed: number;
  duration: number;
  ease: EaseFn;
  onUpdate?: (progress: number) => void;
  resolve: () => void;
  cancelled: boolean;
}

export type NumericKeys<T> = {
  [K in keyof T]: T[K] extends number ? K : never;
}[keyof T];

/** Deterministic, dependency-free tween engine stepped by Pixi Ticker or unit tests. */
export class TweenManager {
  private active: ActiveTween[] = [];

  to<T extends object>(
    target: T,
    props: Partial<Record<NumericKeys<T>, number>>,
    opts: TweenOptions
  ): Promise<void> {
    const rec = target as unknown as Record<string, number>;
    const keys = Object.keys(props).filter((k) => typeof (props as Record<string, unknown>)[k] === 'number');
    const toMap: Record<string, number> = {};
    for (const k of keys) {
      toMap[k] = (props as Record<string, number>)[k]!;
    }
    const duration = Math.max(1, opts.duration);
    return new Promise<void>((resolve) => {
      this.active.push({
        target: rec,
        keys,
        from: {},
        to: toMap,
        started: false,
        delay: Math.max(0, opts.delay ?? 0),
        elapsed: 0,
        duration,
        ease: opts.ease ?? Ease.outQuad,
        onUpdate: opts.onUpdate,
        resolve,
        cancelled: false,
      });
    });
  }

  wait(ms: number): Promise<void> {
    return this.to({}, {}, { duration: Math.max(1, ms) });
  }

  cancelTarget(target: object): void {
    const rec = target as Record<string, number>;
    for (const tw of this.active) {
      if (tw.target === rec && !tw.cancelled) {
        tw.cancelled = true;
        tw.resolve();
      }
    }
    this.active = this.active.filter((t) => !t.cancelled);
  }

  cancelAll(): void {
    const copy = this.active;
    this.active = [];
    for (const tw of copy) {
      tw.cancelled = true;
      tw.resolve();
    }
  }

  step(dtMs: number): void {
    if (!this.active.length) return;
    const clamped = Math.max(0, Math.min(dtMs, 100));
    const done: ActiveTween[] = [];
    for (const tw of this.active) {
      if (tw.cancelled) continue;
      if (tw.delay > 0) {
        tw.delay -= clamped;
        if (tw.delay > 0) continue;
        // Start immediately on the next step or use remaining delta cleanly
        const overflow = -tw.delay;
        tw.delay = 0;
        if (overflow <= 0) continue;
        tw.elapsed += overflow;
      } else {
        tw.elapsed += clamped;
      }
      if (!tw.started) {
        tw.started = true;
        for (const k of tw.keys) {
          tw.from[k] = Number(tw.target[k] ?? 0);
        }
      }
      const raw = Math.min(1, tw.elapsed / tw.duration);
      const eased = tw.ease(raw);
      for (const k of tw.keys) {
        tw.target[k] = tw.from[k]! + (tw.to[k]! - tw.from[k]!) * eased;
      }
      tw.onUpdate?.(raw);
      if (raw >= 1) {
        for (const k of tw.keys) {
          tw.target[k] = tw.to[k]!;
        }
        tw.cancelled = true;
        done.push(tw);
      }
    }
    if (done.length) {
      this.active = this.active.filter((t) => !t.cancelled);
      for (const tw of done) tw.resolve();
    }
  }

  get count(): number {
    return this.active.length;
  }
}

export const tweens = new TweenManager();
