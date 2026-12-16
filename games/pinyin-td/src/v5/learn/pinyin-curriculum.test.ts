import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyJqxUStripRule,
  buildFeedPinyinSession,
  buildTonePinyinSession,
  buildTrainPinyinSession,
  unlockedPinyinUnit,
} from './PinyinSession';
import {
  PINYIN_PHONEMES,
  PINYIN_UNITS,
  THREE_LETTER_BLENDS,
  TONE_CONTRAST_GROUPS,
  TWO_LETTER_BLENDS,
  WORD_SOUND_ITEMS,
  WORD_TRAIN_PAIRS,
} from '../content/pinyinCurriculum';
import type { MasteryEntry } from '../core/Save';

describe('pinyinCurriculum completeness', () => {
  it('covers all 23 initials, 24 finals, and 16 whole syllables (63 unique phonemes)', () => {
    const initials = PINYIN_PHONEMES.filter((p) => p.category === 'initial');
    const finals = PINYIN_PHONEMES.filter((p) => p.category === 'final');
    const wholes = PINYIN_PHONEMES.filter((p) => p.category === 'whole');

    expect(initials.map((p) => p.glyph)).toEqual([
      'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
      'g', 'k', 'h', 'j', 'q', 'x',
      'zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'y', 'w',
    ]);
    expect(finals.map((p) => p.glyph)).toEqual([
      'a', 'o', 'e', 'i', 'u', 'ü',
      'ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 'üe', 'er',
      'an', 'en', 'in', 'un', 'ün',
      'ang', 'eng', 'ing', 'ong',
    ]);
    expect(wholes.map((p) => p.glyph)).toEqual([
      'zhi', 'chi', 'shi', 'ri', 'zi', 'ci', 'si',
      'yi', 'wu', 'yu', 'ye', 'yue', 'yuan', 'yin', 'yun', 'ying',
    ]);
    expect(PINYIN_PHONEMES).toHaveLength(63);
    expect(new Set(PINYIN_PHONEMES.map((p) => p.id)).size).toBe(63);
  });

  it('defines 9 structured units plus rich blending, 3-letter, word-pair, and tone-contrast pools', () => {
    expect(PINYIN_UNITS).toHaveLength(9);
    expect(TWO_LETTER_BLENDS.length).toBeGreaterThanOrEqual(24);
    expect(THREE_LETTER_BLENDS.length).toBeGreaterThanOrEqual(10);
    expect(WORD_TRAIN_PAIRS.length).toBeGreaterThanOrEqual(4);
    expect(WORD_SOUND_ITEMS.length).toBeGreaterThanOrEqual(16);
    expect(TONE_CONTRAST_GROUPS.length).toBeGreaterThanOrEqual(3);
  });

  it('verifies every curriculum audio path and artKey exists on disk with zero missing assets', () => {
    const publicDir = resolve(__dirname, '../../../public');
    const manifest = JSON.parse(readFileSync(resolve(publicDir, 'assets/v5/manifest.json'), 'utf8')) as {
      assets: Record<string, string>;
    };
    const audioPaths = new Set<string>();
    const artKeys = new Set<string>();

    for (const p of PINYIN_PHONEMES) {
      audioPaths.add(p.sayAudio);
      audioPaths.add(p.rhymeAudio);
    }
    for (const w of WORD_SOUND_ITEMS) {
      audioPaths.add(w.promptAudio);
      audioPaths.add(w.sayAudio);
      artKeys.add(w.artKey);
    }
    for (const b of [...TWO_LETTER_BLENDS, ...THREE_LETTER_BLENDS]) {
      audioPaths.add(b.initialAudio);
      if (b.medialAudio) audioPaths.add(b.medialAudio);
      audioPaths.add(b.finalAudio);
      audioPaths.add(b.syllableAudio);
      if (b.wordAudio) audioPaths.add(b.wordAudio);
      for (const d of b.distractorFinals) audioPaths.add(d.audio);
      artKeys.add(b.artKey);
    }
    for (const pair of WORD_TRAIN_PAIRS) {
      audioPaths.add(pair.wordAudio);
      artKeys.add(pair.artKey);
    }
    for (const g of TONE_CONTRAST_GROUPS) {
      for (const v of g.variants) {
        audioPaths.add(v.audioPath);
        audioPaths.add(v.wordAudio);
        artKeys.add(v.artKey);
      }
    }

    const missingAudio = [...audioPaths].filter((rel) => !existsSync(resolve(publicDir, 'audio', rel)));
    const missingArt = [...artKeys].filter((k) => !(k in manifest.assets));
    expect(missingAudio).toEqual([]);
    expect(missingArt).toEqual([]);
  });
});

describe('PinyinSession pedagogy & 3-phase flow', () => {
  it('applies the j/q/x/y + ü dot-stripping rule accurately', () => {
    expect(applyJqxUStripRule('j', 'ü')).toEqual({ display: 'ju', stripped: true });
    expect(applyJqxUStripRule('q', 'ǖ')).toEqual({ display: 'qū', stripped: true });
    expect(applyJqxUStripRule('x', 'ǘ')).toEqual({ display: 'xú', stripped: true });
    expect(applyJqxUStripRule('y', 'ǚ')).toEqual({ display: 'yǔ', stripped: true });
    expect(applyJqxUStripRule('l', 'ǘ')).toEqual({ display: 'lǘ', stripped: false });
    expect(applyJqxUStripRule('n', 'ǚ')).toEqual({ display: 'nǚ', stripped: false });
  });

  it('advances unlocked unit when >=70% of current unit phonemes reach Leitner box >= 2', () => {
    const empty: Record<string, MasteryEntry> = {};
    expect(unlockedPinyinUnit(empty)).toBe(1);

    const mastery: Record<string, MasteryEntry> = {};
    for (const pid of PINYIN_UNITS[0]!.phonemeIds) {
      mastery[pid] = { box: 2, seen: 2, last: 100 };
    }
    expect(unlockedPinyinUnit(mastery)).toBe(2);
  });

  it('builds a 6-step 3-phase FeedGulu session with confusable contrast distractors', () => {
    const session = buildFeedPinyinSession({
      unitId: 2,
      ageBand: '4-5',
      mastery: {},
      optionCount: 3,
    });
    expect(session).toHaveLength(6);
    expect(session.slice(0, 2).map((s) => s.phase)).toEqual(['intro', 'intro']);
    expect(session.slice(2, 4).map((s) => s.phase)).toEqual(['contrast', 'contrast']);
    expect(session.slice(4, 6).map((s) => s.phase)).toEqual(['word', 'word']);

    for (const step of session) {
      expect(step.options.some((o) => o.id === step.target.id)).toBe(true);
    }
    // Contrast phase should prefer confusable neighbors like b/p/d/q
    const contrast = session[2]!;
    expect(contrast.options.length).toBe(3);
  });

  it('builds a 3-phase TrainBlend session supporting j/q/x+ü, 3-letter blending, and word pairs', () => {
    const sessionUnit9 = buildTrainPinyinSession({
      unitId: 9,
      ageBand: '5-6',
      mastery: {},
    });
    expect(sessionUnit9).toHaveLength(5);
    expect(sessionUnit9[0]!.phase).toBe('two');
    expect(sessionUnit9[2]!.phase).toBe('rule_or_three');
    expect(sessionUnit9.some((r) => Boolean(r.item.medial))).toBe(true);
    expect(sessionUnit9[4]!.phase).toBe('word_train');
    expect(sessionUnit9[4]!.pair?.parts).toHaveLength(2);

    // 3-4 yr keeps accessible two-letter blending without complex 3-letter hurdle
    const session34 = buildTrainPinyinSession({
      unitId: 8,
      ageBand: '3-4',
      mastery: {},
    });
    expect(session34.every((r) => !r.item.medial)).toBe(true);
  });

  it('builds a 3-phase ToneSlide session covering warmup, multi-track pick, and meaning contrast', () => {
    const session = buildTonePinyinSession({
      ageBand: '4-5',
      mastery: {},
    });
    expect(session).toHaveLength(5);
    expect(session.slice(0, 2).map((r) => r.phase)).toEqual(['warmup', 'warmup']);
    expect(session.slice(2, 4).map((r) => r.phase)).toEqual(['pick', 'pick']);
    expect(session[4]!.phase).toBe('meaning');
    expect(session[2]!.laneTones.length).toBeGreaterThanOrEqual(2);
    expect(session[2]!.laneTones).toContain(session[2]!.item.tone);
    expect(session[4]!.contrastVariant).toBeDefined();
  });
});
