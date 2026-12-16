import type { Point2D } from '../ui/DragController';

export type ToneNumber = 1 | 2 | 3 | 4;

export interface ToneSample extends Point2D {
  /** Tangent angle in radians for tilting the sliding mascot naturally */
  angle: number;
  /** Normalized pitch height: 0 (low) .. 1 (high) */
  normHeight: number;
}

export interface ToneLaneRect {
  x0: number;
  x1: number;
  yTop: number;
  yBot: number;
}

export const FULL_TONE_LANE: ToneLaneRect = {
  x0: 430,
  x1: 1480,
  yTop: 400,
  yBot: 745,
};

function quadBezier(p0: Point2D, p1: Point2D, p2: Point2D, t: number): Point2D {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

function rawLanePoint(tone: ToneNumber, lane: ToneLaneRect, t: number): Point2D {
  const ct = Math.max(0, Math.min(1, t));
  const h = lane.yBot - lane.yTop;
  switch (tone) {
    case 1:
      // Tone 1 (一声平 —): high level flight with tiny joyful arch
      return {
        x: lane.x0 + (lane.x1 - lane.x0) * ct,
        y: lane.yTop + h * 0.1 - Math.sin(ct * Math.PI) * Math.min(10, h * 0.04),
      };
    case 2:
      // Tone 2 (二声扬 ╱): rising hill from low-left to high-right
      return quadBezier(
        { x: lane.x0, y: lane.yBot - h * 0.08 },
        { x: lane.x0 + (lane.x1 - lane.x0) * 0.52, y: lane.yBot - h * 0.32 },
        { x: lane.x1, y: lane.yTop + h * 0.04 },
        ct
      );
    case 3:
      // Tone 3 (三声拐弯 ∨): dip deep into cozy valley then climb back up!
      return quadBezier(
        { x: lane.x0, y: lane.yTop + h * 0.3 },
        { x: lane.x0 + (lane.x1 - lane.x0) * 0.5, y: lane.yBot + h * 0.65 },
        { x: lane.x1, y: lane.yTop + h * 0.14 },
        ct
      );
    case 4:
      // Tone 4 (四声降 ╲): thrilling downhill slide from high-left to low-right!
      return quadBezier(
        { x: lane.x0, y: lane.yTop + h * 0.04 },
        { x: lane.x0 + (lane.x1 - lane.x0) * 0.5, y: lane.yTop + h * 0.34 },
        { x: lane.x1, y: lane.yBot - h * 0.06 },
        ct
      );
  }
}

export function pointAtLaneT(tone: ToneNumber, lane: ToneLaneRect, t: number): ToneSample {
  const ct = Math.max(0, Math.min(1, t));
  const p = rawLanePoint(tone, lane, ct);
  const pNext = rawLanePoint(tone, lane, Math.min(1, ct + 0.02));
  const pPrev = rawLanePoint(tone, lane, Math.max(0, ct - 0.02));
  const angle = Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x);
  const span = Math.max(1, lane.yBot - lane.yTop);
  const normHeight = Math.max(0, Math.min(1, (lane.yBot - p.y) / span));
  return { x: p.x, y: p.y, angle, normHeight };
}

export function sampleLaneCurve(tone: ToneNumber, lane: ToneLaneRect, steps = 40): ToneSample[] {
  const out: ToneSample[] = [];
  for (let i = 0; i <= steps; i++) {
    out.push(pointAtLaneT(tone, lane, i / steps));
  }
  return out;
}

export function projectAlongLane(
  pt: Point2D,
  tone: ToneNumber,
  lane: ToneLaneRect,
  currentT: number,
  corridorPx = 150
): number {
  const minT = Math.max(0, currentT);
  const maxT = Math.min(1, minT + 0.24);
  let bestT = minT;
  let bestDist = Infinity;
  const samples = 24;
  for (let i = 0; i <= samples; i++) {
    const t = minT + ((maxT - minT) * i) / samples;
    const sp = rawLanePoint(tone, lane, t);
    const d = Math.hypot(pt.x - sp.x, pt.y - sp.y);
    if (d <= corridorPx && d < bestDist) {
      bestDist = d;
      bestT = t;
    }
  }
  return bestDist <= corridorPx ? Math.max(currentT, bestT) : currentT;
}

export function pointAtT(tone: ToneNumber, t: number): ToneSample {
  return pointAtLaneT(tone, FULL_TONE_LANE, t);
}

export function sampleToneCurve(tone: ToneNumber, steps = 40): ToneSample[] {
  return sampleLaneCurve(tone, FULL_TONE_LANE, steps);
}

/**
 * Forgiving magnetic projection along a tone slide curve:
 * - Searches forward within `[currentT, min(1, currentT + 0.24)]` so kids must follow the curve
 * - Generous `corridorPx` (default 150) keeps sliding silky even with wobbly 3-year-old fingers
 */
export function projectAlongTone(
  pt: Point2D,
  tone: ToneNumber,
  currentT: number,
  corridorPx = 150
): number {
  return projectAlongLane(pt, tone, FULL_TONE_LANE, currentT, corridorPx);
}
