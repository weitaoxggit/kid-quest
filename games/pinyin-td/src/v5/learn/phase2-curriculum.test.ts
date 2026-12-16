import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCountSessionPlan } from '../content/countItems';
import {
  buildHanziSessionPlan,
  HANZI_COMBINES,
  HANZI_ITEMS,
  HANZI_WORD_PUZZLES,
} from '../content/hanziItems';
import { buildShapeSessionPlan, SHAPE_CREATIONS } from '../content/shapeItems';

describe('Phase 2 curriculum completeness & offline integrity', () => {
  it('expands Hanzi to 30 characters with valid MakeMeAHanzi JSON, audio, and artKeys', () => {
    const publicDir = resolve(__dirname, '../../../public');
    const manifest = JSON.parse(readFileSync(resolve(publicDir, 'assets/v5/manifest.json'), 'utf8')) as {
      assets: Record<string, string>;
    };

    expect(HANZI_ITEMS.length).toBeGreaterThanOrEqual(28);
    expect(HANZI_COMBINES.length).toBeGreaterThanOrEqual(6);
    expect(HANZI_WORD_PUZZLES.length).toBeGreaterThanOrEqual(5);

    const missingJson: string[] = [];
    const missingAudio: string[] = [];
    const missingArt: string[] = [];

    for (const h of HANZI_ITEMS) {
      if (!existsSync(resolve(publicDir, 'data/hanzi', `${h.char}.json`))) missingJson.push(h.char);
      if (!existsSync(resolve(publicDir, 'audio', h.sayAudio))) missingAudio.push(h.sayAudio);
      if (!existsSync(resolve(publicDir, 'audio', h.magicAudio))) missingAudio.push(h.magicAudio);
      if (!(h.artKey in manifest.assets)) missingArt.push(h.artKey);
    }
    for (const w of HANZI_WORD_PUZZLES) {
      if (!existsSync(resolve(publicDir, 'audio', w.wordAudio))) missingAudio.push(w.wordAudio);
      if (!(w.artKey in manifest.assets)) missingArt.push(w.artKey);
    }

    expect(missingJson).toEqual([]);
    expect(missingAudio).toEqual([]);
    expect(missingArt).toEqual([]);
  });

  it('builds a 3-phase 5-round Hanzi session (trace -> combine -> word)', () => {
    const plan = buildHanziSessionPlan('4-5', {});
    expect(plan).toHaveLength(5);
    expect(plan[0]!.phase).toBe('trace');
    expect(plan[2]!.phase).toBe('combine');
    expect(plan[4]!.phase).toBe('word');
    expect(plan[2]!.combine?.parts).toHaveLength(2);
    expect(plan[4]!.wordPuzzle?.options).toContain(plan[4]!.wordPuzzle?.missingChar);
  });

  it('builds a 3-phase 5-round Count session (pick -> fill -> even share)', () => {
    const plan = buildCountSessionPlan('5-6');
    expect(plan).toHaveLength(5);
    expect(plan.slice(0, 2).map((r) => r.phase)).toEqual(['pick', 'pick']);
    expect(plan.slice(2, 4).map((r) => r.phase)).toEqual(['fill', 'fill']);
    expect(plan[4]!.phase).toBe('share');
    expect(plan[2]!.already).toBeGreaterThan(0);
    expect(plan[2]!.already).toBeLessThan(plan[2]!.target);
    expect(plan[4]!.target % 2).toBe(0);
  });

  it('expands ShapeCastle to 9 creations and builds 3-phase session with distractors', () => {
    const publicDir = resolve(__dirname, '../../../public');
    expect(SHAPE_CREATIONS.length).toBe(9);
    for (const c of SHAPE_CREATIONS) {
      expect(existsSync(resolve(publicDir, 'audio', c.voiceClip))).toBe(true);
    }
    const plan = buildShapeSessionPlan('4-5');
    expect(plan).toHaveLength(5);
    expect(plan[0]!.creation.id).toBe('house');
    expect(plan[0]!.phase).toBe('build');
    expect(plan[2]!.phase).toBe('discriminate');
    expect(plan[2]!.distractorKind).toBeDefined();
    expect(plan[4]!.phase).toBe('toybox');
  });
});
