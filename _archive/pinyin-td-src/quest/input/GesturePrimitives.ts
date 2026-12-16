export interface Point2D {
  x: number;
  y: number;
}

export type GestureZone = 'left' | 'center' | 'right';

export interface SliceSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number;
}

export type PoseKind =
  | 'fingers_1'
  | 'fingers_2'
  | 'fingers_3'
  | 'fingers_4'
  | 'fingers_5'
  | 'tone_1'
  | 'tone_2'
  | 'tone_3'
  | 'tone_4'
  | 'open_palm'
  | 'fist';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Ergonomic coordinate mapping centered slightly below camera midpoint (x=0.50, y=0.56)
 * with soft-knee edge compression so outer corners stay reachable without shoulder fatigue.
 */
export function applyErgonomicMap(
  nx: number,
  ny: number,
  gain = 1.7,
  profile: 'menu' | 'scene' = 'menu'
): Point2D {
  const effGain = profile === 'scene' ? Math.max(1.05, gain * 0.8) : gain;
  const xCenter = 0.5;
  const yCenter = 0.56;
  const spanX = 0.86;
  const spanY = 0.82;
  const bend = (delta: number) => {
    const sign = delta < 0 ? -1 : 1;
    const abs = Math.abs(delta);
    const k = abs <= 0.42 ? abs : 0.42 + ((abs - 0.42) * 0.58) / (0.58 + (abs - 0.42));
    return clamp01(0.5 + sign * k);
  };
  return {
    x: bend(((nx - xCenter) / spanX) * effGain),
    y: bend(((ny - yCenter) / spanY) * effGain),
  };
}

/** Partition screen horizontally into Left / Center / Right gross-motor lanes with hysteresis. */
export function resolveZoneWithHysteresis(nx: number, prev: GestureZone | null): GestureZone {
  if (prev === 'left') {
    if (nx < 0.38) return 'left';
    return nx > 0.68 ? 'right' : 'center';
  }
  if (prev === 'right') {
    if (nx > 0.62) return 'right';
    return nx < 0.32 ? 'left' : 'center';
  }
  if (prev === 'center') {
    if (nx < 0.3) return 'left';
    if (nx > 0.7) return 'right';
    return 'center';
  }
  if (nx < 0.34) return 'left';
  if (nx > 0.66) return 'right';
  return 'center';
}

/** Requires sustained multi-frame stability before firing finger-count pose to stop transition chatter. */
export class FingerStabilityTracker {
  private candidate: 0 | 1 | 2 | 3 | 4 | 5 = 0;
  private sinceMs = 0;
  private emitted = false;
  private mismatchFrames = 0;

  constructor(private readonly holdMs = 280) {}

  reset(): void {
    this.candidate = 0;
    this.sinceMs = 0;
    this.emitted = false;
    this.mismatchFrames = 0;
  }

  update(
    count: 0 | 1 | 2 | 3 | 4 | 5,
    nowMs: number
  ): { stableCount: 0 | 1 | 2 | 3 | 4 | 5; progress: number; triggered: boolean } {
    if (count === 0) {
      this.mismatchFrames += 1;
      if (this.mismatchFrames >= 2 || this.candidate === 0) {
        this.reset();
        return { stableCount: 0, progress: 0, triggered: false };
      }
      const progress = Math.min(1, Math.max(0, (nowMs - this.sinceMs) / this.holdMs));
      return { stableCount: this.candidate, progress, triggered: false };
    }

    if (this.candidate === 0) {
      this.candidate = count;
      this.sinceMs = nowMs;
      this.emitted = false;
      this.mismatchFrames = 0;
      return { stableCount: count, progress: 0, triggered: false };
    }

    if (count === this.candidate) {
      this.mismatchFrames = 0;
      const progress = Math.min(1, Math.max(0, (nowMs - this.sinceMs) / this.holdMs));
      let triggered = false;
      if (!this.emitted && progress >= 1) {
        this.emitted = true;
        triggered = true;
      }
      return { stableCount: this.candidate, progress, triggered };
    }

    this.mismatchFrames += 1;
    if (this.mismatchFrames >= 2) {
      this.candidate = count;
      this.sinceMs = nowMs;
      this.emitted = false;
      this.mismatchFrames = 0;
      return { stableCount: count, progress: 0, triggered: false };
    }
    const progress = Math.min(1, Math.max(0, (nowMs - this.sinceMs) / this.holdMs));
    return { stableCount: this.candidate, progress, triggered: false };
  }
}

/**
 * Dynamic Mandarin tone gesture segment detector (up to 1.4s arc):
 * - Tone 1 (flat): requires explicit horizontal sweep (standing idle never triggers Tone 1!)
 * - Tone 3 (∨ dip-and-rise): waits for dip completion before judging so downward phase never fires false Tone 4.
 */
export class ToneSegmentDetector {
  private samples: Array<{ x: number; y: number; t: number }> = [];
  private lastEmitAt = -Infinity;
  private stillSince: number | null = null;

  reset(): void {
    this.samples = [];
    this.stillSince = null;
  }

  push(x: number, y: number, speed: number, nowMs: number): 1 | 2 | 3 | 4 | null {
    const prev = this.samples[this.samples.length - 1];
    const stepMove = prev ? Math.hypot(x - prev.x, y - prev.y) : 0;

    if (this.samples.length > 0 && speed < 0.12 && stepMove < 0.02) {
      let minArcY = this.samples[0]!.y;
      let maxArcY = minArcY;
      for (const s of this.samples) {
        if (s.y < minArcY) minArcY = s.y;
        if (s.y > maxArcY) maxArcY = s.y;
      }
      if (maxArcY - minArcY < 0.08) {
        this.samples = [{ x, y, t: nowMs }];
        this.stillSince = nowMs;
        return null;
      }
    }

    this.samples.push({ x, y, t: nowMs });
    this.samples = this.samples.filter((s) => nowMs - s.t <= 1400);

    if (speed < 0.16 && stepMove < 0.015) {
      if (this.stillSince === null) this.stillSince = nowMs;
    } else {
      this.stillSince = null;
    }

    if (this.samples.length < 4 || nowMs - this.lastEmitAt < 440) {
      return null;
    }

    const first = this.samples[0]!;
    const last = this.samples[this.samples.length - 1]!;
    const dur = last.t - first.t;
    let minY = first.y;
    let maxY = first.y;
    let maxIdx = 0;
    let minX = first.x;
    let maxX = first.x;
    let totalDist = 0;

    for (let i = 0; i < this.samples.length; i += 1) {
      const s = this.samples[i]!;
      if (s.y < minY) minY = s.y;
      if (s.y > maxY) {
        maxY = s.y;
        maxIdx = i;
      }
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (i > 0) {
        totalDist += Math.hypot(s.x - this.samples[i - 1]!.x, s.y - this.samples[i - 1]!.y);
      }
    }

    const spanX = maxX - minX;
    const netDx = Math.abs(last.x - first.x);
    const rangeY = maxY - minY;
    const netDy = last.y - first.y;

    if (totalDist < 0.14) return null;

    const consume = (tone: 1 | 2 | 3 | 4) => {
      this.lastEmitAt = nowMs;
      this.samples = [{ x, y, t: nowMs }];
      this.stillSince = null;
      return tone;
    };

    // 1) 三声：明显先下沉（在中间段）再显著回升
    if (
      maxIdx > 0 &&
      maxIdx < this.samples.length - 1 &&
      maxY - first.y >= 0.1 &&
      maxY - last.y >= 0.1
    ) {
      return consume(3);
    }

    // 2) 一声：有清晰横向平推位移，且垂直波动平稳
    if (spanX >= 0.16 && rangeY < 0.11 && Math.abs(netDy) < 0.09 && dur >= 220) {
      return consume(1);
    }

    // 3) 二声：明显向上抬升（不回折）
    if (netDy <= -0.17 && last.y <= minY + 0.05 && dur >= 240) {
      return consume(2);
    }

    // 4) 四声：明显向下划动，须在停顿收手或充分滑窗后判定，以免误伤三声前半段下沉
    const pausedAfterDrop = this.stillSince !== null && nowMs - this.stillSince >= 130;
    if (netDy >= 0.17 && maxY - last.y < 0.05 && (pausedAfterDrop || dur >= 820)) {
      return consume(4);
    }

    return null;
  }
}

/** 线段与圆碰撞判定（防止快速挥手穿透目标） */
export function segmentCircleIntersect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): boolean {
  if (r < 0) return false;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(cx - x1, cy - y1) <= r;
  }
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(cx - px, cy - py) <= r;
}

/** 根据 MediaPipe 21 关节点统计伸出手指数量 (0-5) */
export function detectFingerCount(landmarks: ReadonlyArray<Point2D>): 0 | 1 | 2 | 3 | 4 | 5 {
  if (landmarks.length < 21) return 0;
  const wrist = landmarks[0];
  let count = 0;

  // 拇指：比较指尖(4)到小指根(17)与指关节(3)到(17)的距离比，适配左右手与不同朝向
  const pinkyMcp = landmarks[17];
  const thumbTipDist = Math.hypot(landmarks[4].x - pinkyMcp.x, landmarks[4].y - pinkyMcp.y);
  const thumbIpDist = Math.hypot(landmarks[3].x - pinkyMcp.x, landmarks[3].y - pinkyMcp.y);
  if (thumbTipDist > thumbIpDist * 1.18) count += 1;

  // 食指(8/6)、中指(12/10)、无名指(16/14)、小指(20/18)：指尖距手腕显著大于第二关节距手腕
  const pairs: ReadonlyArray<readonly [number, number]> = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  for (const [tipIdx, pipIdx] of pairs) {
    const tipDist = Math.hypot(landmarks[tipIdx].x - wrist.x, landmarks[tipIdx].y - wrist.y);
    const pipDist = Math.hypot(landmarks[pipIdx].x - wrist.x, landmarks[pipIdx].y - wrist.y);
    if (tipDist > pipDist * 1.16) count += 1;
  }
  return count as 0 | 1 | 2 | 3 | 4 | 5;
}

/** 四声调垂直轨迹分类器（y=0 为画面顶部，y=1 为底部） */
export function classifyToneTrajectory(
  samples: ReadonlyArray<{ y: number; t: number }>
): 1 | 2 | 3 | 4 | null {
  if (samples.length < 3) return null;
  const first = samples[0].y;
  const last = samples[samples.length - 1].y;
  let minY = first;
  let maxY = first;
  let maxIdx = 0;
  for (let i = 0; i < samples.length; i += 1) {
    if (samples[i].y < minY) minY = samples[i].y;
    if (samples[i].y > maxY) {
      maxY = samples[i].y;
      maxIdx = i;
    }
  }
  const range = maxY - minY;
  const netDelta = last - first; // 负数表示向上，正数表示向下

  // 三声：中间先明显下沉 (maxY 在中间段) 再回升
  if (
    maxIdx > 0 &&
    maxIdx < samples.length - 1 &&
    maxY - first >= 0.12 &&
    maxY - last >= 0.12
  ) {
    return 3;
  }
  // 一声：高度变化平稳
  if (range < 0.12 && Math.abs(netDelta) < 0.1) {
    return 1;
  }
  // 二声：总体明显向上（y 变小）
  if (netDelta <= -0.16) {
    return 2;
  }
  // 四声：总体明显向下（y 变大）
  if (netDelta >= 0.16) {
    return 4;
  }
  return null;
}

/** 幼儿宽容描红方向对齐（支持手部轻微抖动） */
export function alignStrokeDirection(
  points: ReadonlyArray<Point2D>,
  startPt: Point2D,
  endPt: Point2D,
  tolerancePx = 56
): boolean {
  if (points.length < 2) return false;
  const p0 = points[0];
  const p1 = points[points.length - 1];
  const dStart = Math.hypot(p0.x - startPt.x, p0.y - startPt.y);
  const dEnd = Math.hypot(p1.x - endPt.x, p1.y - endPt.y);
  if (dStart > tolerancePx || dEnd > tolerancePx) return false;

  const targetDx = endPt.x - startPt.x;
  const targetDy = endPt.y - startPt.y;
  const userDx = p1.x - p0.x;
  const userDy = p1.y - p0.y;
  const tLen = Math.hypot(targetDx, targetDy);
  const uLen = Math.hypot(userDx, userDy);
  if (tLen < 1 || uLen < tLen * 0.45) return false;

  const cos = (targetDx * userDx + targetDy * userDy) / (tLen * uLen);
  return cos >= 0.45;
}
