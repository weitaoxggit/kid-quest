import { describe, expect, it } from 'vitest';
import { PINYIN_PHONEMES, PINYIN_UNITS } from '../content/pinyinCurriculum';
import { getMnemonicHintSpec, getToneBadgeSpec } from './PinyinArtBadge';
import { computeUnitMenuLayout } from './UnitSelectorPill';

describe('PinyinArtBadge metadata & tone flag specs', () => {
  it('provides mnemonic hint specs for every single one of the 63 phonemes', () => {
    for (const p of PINYIN_PHONEMES) {
      const spec = getMnemonicHintSpec(p.id);
      expect(spec.glyph).toBe(p.glyph);
      expect(spec.motif.length).toBeGreaterThan(0);
      expect(spec.accent).toBeGreaterThan(0);
    }
  });

  it('provides distinct path geometries for all 4 Mandarin tones', () => {
    const t1 = getToneBadgeSpec(1);
    const t2 = getToneBadgeSpec(2);
    const t3 = getToneBadgeSpec(3);
    const t4 = getToneBadgeSpec(4);
    expect(t1.points.length).toBeGreaterThanOrEqual(2);
    expect(t2.points[t2.points.length - 1]!.y).toBeLessThan(t2.points[0]!.y);
    expect(t3.points.length).toBe(3);
    expect(t4.points[t4.points.length - 1]!.y).toBeGreaterThan(t4.points[0]!.y);
  });
});

describe('UnitSelectorPill layout', () => {
  it('lays out all 9 unit bubbles cleanly within 1920x1080 without overlapping HUD edges', () => {
    const positions = computeUnitMenuLayout(PINYIN_UNITS.length);
    expect(positions).toHaveLength(9);
    for (const pos of positions) {
      expect(pos.x).toBeGreaterThanOrEqual(220);
      expect(pos.x).toBeLessThanOrEqual(1700);
      expect(pos.y).toBeGreaterThanOrEqual(190);
      expect(pos.y).toBeLessThanOrEqual(360);
    }
  });
});
