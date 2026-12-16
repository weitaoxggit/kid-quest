import type { Point2D } from '../ui/DragController';

export type ToneNumber = 1 | 2 | 3 | 4;

export interface ToneSample extends Point2D {
  /** Tangent angle in radians for tilting the sliding mascot naturally */
  angle: number;
  /** Normalized pitch height: 0 (low) .. 1 (high) */
  normHeight: number;
}

const SLIDE_X0 = 430;
const SLIDE_X1 = 1480;
const Y_HIGH = 400;
const Y_LOW = 745;

function quadBezier(p0: Point2D, p1: Point2D, p2: Point2D, t: number): Point2D {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

function rawPoint(tone: ToneNumber, t: number): Point2D {
  const ct = Math.max(0, Math.min(1, t));
  switch (tone) {
    case 1:
      // Tone 1 (一声平 —): high level flight with tiny joyful arch
      return {
        x: SLIDE_X0 + (SLIDE_X1 - SLIDE_X0) * ct,
        y: 432 - Math.sin(ct * Math.PI) * 10,
      };
    case 2:
      // Tone 2 (二声扬 ╱): rising hill from low-left to high-right
      return quadBezier(
        { x: SLIDE_X0, y: 715 },
        { x: 980, y: 635 },
        { x: SLIDE_X1, y: 405 },
        ct
      );
    case 3:
      // Tone 3 (三声拐弯 ∨): dip deep into cozy valley then climb back up!
      return quadBezier(
        { x: SLIDE_X0, y: 505 },
        { x: 955, y: 975 },
        { x: SLIDE_X1, y: 448 },
        ct
      );
    case 4:
      // Tone 4 (四声降 ╲): thrilling downhill slide from high-left to low-right!
      return quadBezier(
        { x: SLIDE_X0, y: 405 },
        { x: 960, y: 515 },
        { x: SLIDE_X1, y: 725 },
        ct
      );
  }
}

export function pointAtT(tone: ToneNumber, t: number): ToneSample {
  const ct = Math.max(0, Math.min(1, t));
  const p = rawPoint(tone, ct);
  const pNext = rawPoint(tone, Math.min(1, ct + 0.02));
  const pPrev = rawPoint(tone, Math.max(0, ct - 0.02));
  const angle = Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x);
  const normHeight = Math.max(0, Math.min(1, (Y_LOW - p.y) / (Y_LOW - Y_HIGH)));
  return { x: p.x, y: p.y, angle, normHeight };
}

export function sampleToneCurve(tone: ToneNumber, steps = 40): ToneSample[] {
  const out: ToneSample[] = [];
  for (let i = 0; i <= steps; i++) {
    out.push(pointAtT(tone, i / steps));
  }
  return out;
}

/**
 * Forgiving magnetic projection along a tone slide curve:
 * - Searches forward within `[currentT, min(1, currentT + 0.34)]` so kids must follow the curve
 * - Generous `corridorPx` (default 150) keeps sliding silky even with wobbly 3-year-old fingers
 */
export function projectAlongTone(
  pt: Point2D,
  tone: ToneNumber,
  currentT: number,
  corridorPx = 150
): number {
  const minT = Math.max(0, currentT);
  const maxT = Math.min(1, minT + 0.34);
  let bestT = minT;
  let bestDist = Infinity;
  const samples = 24;
  for (let i = 0; i <= samples; i++) {
    const t = minT + ((maxT - minT) * i) / samples;
    const sp = rawPoint(tone, t);
    const d = Math.hypot(pt.x - sp.x, pt.y - sp.y);
    if (d <= corridorPx && d < bestDist) {
      bestDist = d;
      bestT = t;
    }
  }
  return bestDist <= corridorPx ? Math.max(currentT, bestT) : currentT;
}
