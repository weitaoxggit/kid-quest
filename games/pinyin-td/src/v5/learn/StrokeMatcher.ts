import type { Point2D } from '../ui/DragController';

export interface BoardRect {
  x: number;
  y: number;
  size: number;
}

/**
 * Convert MakeMeAHanzi stroke medians (1024x1024 coordinate space where Y=900 is top, Y=-124 is bottom)
 * into screen-space polylines nicely padded inside the wooden magic drawing board.
 */
export function normalizeHanziMedians(
  medians: number[][][],
  board: BoardRect,
  paddingRatio = 0.14
): Point2D[][] {
  const pad = board.size * paddingRatio;
  const inner = board.size - pad * 2;
  const scale = inner / 1024;
  return medians.map((stroke) =>
    stroke.map(([mx, my]) => ({
      x: board.x + pad + (mx ?? 0) * scale,
      // MakeMeAHanzi Y runs upward from -124 (bottom) to 900 (top)
      y: board.y + pad + (900 - (my ?? 0)) * scale,
    }))
  );
}

/** Sample a polyline evenly at normalized progress t in [0, 1]. */
export function samplePolyline(pts: readonly Point2D[], t: number): Point2D {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0]!;
  const ct = Math.max(0, Math.min(1, t));
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.y - pts[i]!.y);
    segLens.push(l);
    total += l;
  }
  if (total <= 0.001) return pts[0]!;
  const target = ct * total;
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    const l = segLens[i]!;
    if (acc + l >= target || i === segLens.length - 1) {
      const local = l > 0.001 ? Math.min(1, (target - acc) / l) : 1;
      const a = pts[i]!;
      const b = pts[i + 1]!;
      return { x: a.x + (b.x - a.x) * local, y: a.y + (b.y - a.y) * local };
    }
    acc += l;
  }
  return pts[pts.length - 1]!;
}

/**
 * Forgiving preschool stroke progress matcher:
 * - Advances monotonically along the stroke polyline if finger stays within `corridorPx` (default 130px)
 * - Caps forward step window to 0.42 so children trace the whole stroke smoothly without skipping
 */
export function advanceStrokeProgress(
  pt: Point2D,
  stroke: readonly Point2D[],
  currentT: number,
  corridorPx = 130
): number {
  if (stroke.length < 2) return 1;
  const minT = Math.max(0, currentT);
  const maxT = Math.min(1, minT + 0.28);
  let bestT = minT;
  let bestDist = Infinity;
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = minT + ((maxT - minT) * i) / steps;
    const sp = samplePolyline(stroke, t);
    const d = Math.hypot(pt.x - sp.x, pt.y - sp.y);
    if (d <= corridorPx && d < bestDist) {
      bestDist = d;
      bestT = t;
    }
  }
  return bestDist <= corridorPx ? Math.max(currentT, bestT) : currentT;
}
