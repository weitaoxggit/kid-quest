import { describe, expect, it } from 'vitest';
import {
  advanceStrokeProgress,
  normalizeHanziMedians,
} from './StrokeMatcher';
import { pointAtT, projectAlongTone, sampleToneCurve } from './TonePath';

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
