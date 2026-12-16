import { describe, expect, it } from 'vitest';
import {
  advanceStrokeProgress,
  normalizeHanziMedians,
} from './StrokeMatcher';
import {
  pointAtLaneT,
  pointAtT,
  projectAlongLane,
  projectAlongTone,
  sampleLaneCurve,
  sampleToneCurve,
} from './TonePath';

describe('v5/learn/TonePath', () => {
  it('models the 4 Mandarin tone height contours accurately', () => {
    // Tone 1: high & flat
    const t1Start = pointAtT(1, 0);
    const t1End = pointAtT(1, 1);
    expect(Math.abs(t1Start.y - t1End.y)).toBeLessThan(15);
    expect(t1Start.normHeight).toBeGreaterThan(0.75);

    // Tone 2: rising (y decreases in screen coords, normHeight increases)
    expect(pointAtT(2, 1).normHeight).toBeGreaterThan(pointAtT(2, 0).normHeight + 0.5);

    // Tone 3: dips down at middle then rises
    const t3Mid = pointAtT(3, 0.5);
    expect(t3Mid.normHeight).toBeLessThan(pointAtT(3, 0).normHeight - 0.3);
    expect(t3Mid.normHeight).toBeLessThan(pointAtT(3, 1).normHeight - 0.3);

    // Tone 4: falling (high to low)
    expect(pointAtT(4, 0).normHeight).toBeGreaterThan(pointAtT(4, 1).normHeight + 0.5);
  });

  it('projects finger movement monotonically forward along slide with forgiving corridor', () => {
    const pts = sampleToneCurve(3, 20);
    let progress = 0;
    for (const p of pts) {
      // Simulate wobbly toddler finger offset by 45px
      progress = projectAlongTone({ x: p.x, y: p.y + 45 }, 3, progress, 150);
    }
    expect(progress).toBeGreaterThanOrEqual(0.95);

    // Jumping directly from start to far end cannot cheat the middle curve
    const cheated = projectAlongTone(pointAtT(3, 1), 3, 0, 150);
    expect(cheated).toBe(0);
  });

  it('supports compact multi-track lane curves for listening discrimination', () => {
    const lane = { x0: 460, x1: 1460, yTop: 280, yBot: 430 };
    const curve2 = sampleLaneCurve(2, lane, 16);
    expect(curve2).toHaveLength(17);
    expect(curve2[0]!.y).toBeGreaterThan(curve2[16]!.y);
    for (const p of curve2) {
      expect(p.x).toBeGreaterThanOrEqual(lane.x0 - 2);
      expect(p.x).toBeLessThanOrEqual(lane.x1 + 2);
      expect(p.y).toBeGreaterThanOrEqual(lane.yTop - 25);
      expect(p.y).toBeLessThanOrEqual(lane.yBot + 25);
    }

    let pLane = 0;
    for (const pt of curve2) {
      pLane = projectAlongLane(pt, 2, lane, pLane, 90);
    }
    expect(pLane).toBeGreaterThanOrEqual(0.95);
    expect(pointAtLaneT(1, lane, 0.5).normHeight).toBeGreaterThan(0.7);
  });
});

describe('v5/learn/StrokeMatcher', () => {
  it('normalizes MakeMeAHanzi Y-flipped coordinates into board screen box', () => {
    // MakeMeAHanzi uses 1024x1024 with Y=900 near top and Y=-124 near bottom
    const norm = normalizeHanziMedians(
      [[[100, 800], [900, 100]]],
      { x: 600, y: 200, size: 600 }
    );
    expect(norm).toHaveLength(1);
    const [p0, p1] = norm[0]!;
    expect(p0!.x).toBeLessThan(p1!.x);
    expect(p0!.y).toBeLessThan(p1!.y); // Top of character maps to smaller screen Y!
  });

  it('advances preschool stroke progress forgivingly and completes at >=82%', () => {
    const stroke = [
      { x: 700, y: 300 },
      { x: 900, y: 300 },
      { x: 1100, y: 300 },
    ];
    let prog = 0;
    // Far outside corridor -> ignored
    prog = advanceStrokeProgress({ x: 700, y: 600 }, stroke, prog, 130);
    expect(prog).toBe(0);

    // Wobbly child trace within 60px of horizontal stroke
    for (const x of [720, 820, 920, 1020, 1090]) {
      prog = advanceStrokeProgress({ x, y: 350 }, stroke, prog, 130);
    }
    expect(prog).toBeGreaterThanOrEqual(0.9);
  });
});
