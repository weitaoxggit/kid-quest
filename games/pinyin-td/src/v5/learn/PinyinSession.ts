import {
  PHONEME_BY_ID,
  PINYIN_PHONEMES,
  PINYIN_UNITS,
  THREE_LETTER_BLENDS,
  TONE_CONTRAST_GROUPS,
  TWO_LETTER_BLENDS,
  WORD_SOUND_ITEMS,
  WORD_TRAIN_PAIRS,
  type BlendItem,
  type PinyinPhoneme,
  type ToneContrastVariant,
  type WordSoundItem,
  type WordTrainPair,
} from '../content/pinyinCurriculum';
import { TONE_ITEMS, type ToneItem } from '../content/toneItems';
import type { AgeBand, MasteryEntry } from '../core/Save';
import type { ToneNumber } from './TonePath';

export type FeedPhase = 'intro' | 'contrast' | 'word';

export interface FeedRoundPlan {
  phase: FeedPhase;
  target: PinyinPhoneme;
  options: PinyinPhoneme[];
  wordClue?: WordSoundItem;
  showMnemonicBadge: boolean;
}

export type TrainPhase = 'two' | 'rule_or_three' | 'word_train';

export interface TrainRoundPlan {
  phase: TrainPhase;
  item: BlendItem;
  pair?: WordTrainPair;
}

export type TonePhase = 'warmup' | 'pick' | 'meaning';

export interface ToneRoundPlan {
  phase: TonePhase;
  item: ToneItem;
  laneTones: ToneNumber[];
  contrastVariant?: ToneContrastVariant;
}

/**
 * Compute currently unlocked Pinyin unit (1..9):
 * Advances when >=70% of current unit's phonemes reach Leitner box >= 2.
 */
export function unlockedPinyinUnit(mastery: Record<string, MasteryEntry>): number {
  let unlocked = 1;
  for (const unit of PINYIN_UNITS) {
    if (unit.id >= 9) break;
    if (!unit.phonemeIds.length) continue;
    const mastered = unit.phonemeIds.filter((id) => (mastery[id]?.box ?? 0) >= 2).length;
    if (mastered / unit.phonemeIds.length >= 0.7) {
      unlocked = unit.id + 1;
    } else {
      break;
    }
  }
  return unlocked;
}

/** Pick default active unit appropriate for the child's age band and mastery. */
export function activePinyinUnit(
  mastery: Record<string, MasteryEntry>,
  ageBand: AgeBand,
  override?: number
): number {
  const cap = ageBand === '3-4' ? 3 : ageBand === '4-5' ? 8 : 9;
  if (override && override >= 1 && override <= 9) return override;
  return Math.min(cap, unlockedPinyinUnit(mastery));
}

/**
 * Apply the canonical Mandarin spelling rule:
 * "小ü见到 j q x y，擦掉眼泪笑嘻嘻（去掉两点还念ü）"
 */
export function applyJqxUStripRule(
  initial: string,
  markedFinal: string
): { display: string; stripped: boolean } {
  const needsStrip = initial === 'j' || initial === 'q' || initial === 'x' || initial === 'y';
  if (!needsStrip) {
    return { display: `${initial}${markedFinal}`, stripped: false };
  }
  const map: Record<string, string> = {
    ü: 'u',
    ǖ: 'ū',
    ǘ: 'ú',
    ǚ: 'ǔ',
    ǜ: 'ù',
  };
  let replaced = markedFinal;
  let stripped = false;
  for (const [from, to] of Object.entries(map)) {
    if (replaced.includes(from)) {
      replaced = replaced.split(from).join(to);
      stripped = true;
    }
  }
  return { display: `${initial}${replaced}`, stripped };
}

function shuffleWith<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function sortWeakestFirst(
  list: PinyinPhoneme[],
  mastery: Record<string, MasteryEntry>,
  rng: () => number
): PinyinPhoneme[] {
  const randomized = shuffleWith(list, rng);
  return randomized.sort((a, b) => {
    const ma = mastery[a.id];
    const mb = mastery[b.id];
    const ba = ma?.box ?? -1;
    const bb = mb?.box ?? -1;
    if (ba !== bb) return ba - bb;
    return (ma?.last ?? 0) - (mb?.last ?? 0);
  });
}

/**
 * Build 6-round 3-phase FeedGulu session:
 * - Rounds 1-2 (intro): New/weak phonemes from target unit with mnemonic art & gentle options
 * - Rounds 3-4 (contrast): Confusable twins (b/p/d/q, zh/z, n/l, an/ang)
 * - Rounds 5-6 (word): Word-picture clue -> find matching initial/phoneme
 */
export function buildFeedPinyinSession(opts: {
  unitId: number;
  ageBand: AgeBand;
  mastery: Record<string, MasteryEntry>;
  optionCount: number;
  rng?: () => number;
}): FeedRoundPlan[] {
  const rng = opts.rng ?? Math.random;
  const effectiveUnit = opts.unitId >= 8 ? Math.min(4, opts.unitId - 5) : opts.unitId;
  const unit = PINYIN_UNITS.find((u) => u.id === effectiveUnit) ?? PINYIN_UNITS[0]!;
  const unitPhonemes = unit.phonemeIds
    .map((id) => PHONEME_BY_ID[id])
    .filter((p): p is PinyinPhoneme => Boolean(p));

  const eligiblePool = PINYIN_PHONEMES.filter((p) => p.unitId <= Math.max(2, effectiveUnit));
  const prioritized = sortWeakestFirst(unitPhonemes, opts.mastery, rng);
  const showBadge = opts.ageBand !== '5-6';

  const pickOptions = (target: PinyinPhoneme, count: number, preferConfusables: boolean): PinyinPhoneme[] => {
    const chosen: PinyinPhoneme[] = [target];
    const used = new Set<string>([target.id]);
    if (preferConfusables) {
      for (const cid of shuffleWith(target.confusables, rng)) {
        if (chosen.length >= count) break;
        const p = PHONEME_BY_ID[cid];
        if (p && !used.has(p.id)) {
          used.add(p.id);
          chosen.push(p);
        }
      }
    }
    const sameCategory = shuffleWith(
      eligiblePool.filter((p) => p.category === target.category && !used.has(p.id)),
      rng
    );
    for (const p of sameCategory) {
      if (chosen.length >= count) break;
      used.add(p.id);
      chosen.push(p);
    }
    for (const p of shuffleWith(PINYIN_PHONEMES, rng)) {
      if (chosen.length >= count) break;
      if (!used.has(p.id)) {
        used.add(p.id);
        chosen.push(p);
      }
    }
    return shuffleWith(chosen, rng);
  };

  const out: FeedRoundPlan[] = [];

  // Phase 1: Intro (2 steps)
  for (let i = 0; i < 2; i++) {
    const target = prioritized[i % prioritized.length]!;
    out.push({
      phase: 'intro',
      target,
      options: pickOptions(target, Math.min(2, opts.optionCount), false),
      showMnemonicBadge: true,
    });
  }

  // Phase 2: Confusable Twins Contrast (2 steps)
  const contrastCandidates = prioritized.filter((p) => p.confusables.length > 0);
  const cPool = contrastCandidates.length ? contrastCandidates : prioritized;
  for (let i = 0; i < 2; i++) {
    const target = cPool[(i + 1) % cPool.length] ?? cPool[0]!;
    out.push({
      phase: 'contrast',
      target,
      options: pickOptions(target, opts.optionCount, true),
      showMnemonicBadge: showBadge,
    });
  }

  // Phase 3: Word-Sound Linking (2 steps)
  const unitWords = WORD_SOUND_ITEMS.filter((w) => w.unitId <= Math.max(3, effectiveUnit));
  const wordPool = shuffleWith(unitWords.length >= 2 ? unitWords : WORD_SOUND_ITEMS, rng);
  for (let i = 0; i < 2; i++) {
    const clue = wordPool[i % wordPool.length]!;
    const target = PHONEME_BY_ID[clue.phonemeId] ?? prioritized[0]!;
    out.push({
      phase: 'word',
      target,
      options: pickOptions(target, opts.optionCount, true),
      wordClue: clue,
      showMnemonicBadge: true,
    });
  }

  return out;
}

/**
 * Build 5-round 3-phase TrainBlend session:
 * - Rounds 1-2 ('two'): Two-letter bumper blending
 * - Rounds 3-4 ('rule_or_three'): j/q/x+ü dot-strip magic + 3-letter medial blending (4-6 yrs)
 * - Round 5 ('word_train'): 2-syllable compound word train finale
 */
export function buildTrainPinyinSession(opts: {
  unitId: number;
  ageBand: AgeBand;
  mastery: Record<string, MasteryEntry>;
  rng?: () => number;
}): TrainRoundPlan[] {
  const rng = opts.rng ?? Math.random;
  const sortBlends = (list: BlendItem[]) =>
    shuffleWith(list, rng).sort((a, b) => (opts.mastery[a.id]?.box ?? -1) - (opts.mastery[b.id]?.box ?? -1));

  const regularTwo = sortBlends(TWO_LETTER_BLENDS.filter((b) => !b.isJqxU));
  const jqxItems = sortBlends(TWO_LETTER_BLENDS.filter((b) => b.isJqxU));
  const threeItems = sortBlends(THREE_LETTER_BLENDS);
  const pairs = shuffleWith(WORD_TRAIN_PAIRS, rng);

  const allowThree = opts.ageBand !== '3-4' && opts.unitId >= 9;
  const allowThreeIntro = opts.ageBand === '5-6' || opts.unitId >= 9;

  const out: TrainRoundPlan[] = [
    { phase: 'two', item: regularTwo[0]! },
    { phase: 'two', item: regularTwo[1]! },
  ];

  if (allowThree || allowThreeIntro) {
    out.push({ phase: 'rule_or_three', item: jqxItems[0] ?? regularTwo[2]! });
    out.push({ phase: 'rule_or_three', item: threeItems[0]! });
  } else {
    out.push({ phase: 'rule_or_three', item: jqxItems[0] ?? regularTwo[2]! });
    out.push({ phase: 'rule_or_three', item: regularTwo[3]! });
  }

  const finalPair =
    opts.ageBand === '3-4'
      ? pairs.find((p) => !p.parts[0].medial && !p.parts[1].medial) ?? pairs[0]!
      : pairs[0]!;
  out.push({
    phase: 'word_train',
    item: finalPair.parts[0],
    pair: finalPair,
  });

  return out;
}

/**
 * Build 5-round 3-phase ToneSlide session:
 * - Rounds 1-2 ('warmup'): Single slide contour practice (including ü)
 * - Rounds 3-4 ('pick'): Multi-track listening discrimination (2 tracks 3-4 yr, 3 tracks 4-6 yr)
 * - Round 5 ('meaning'): Homophone tone-meaning reveal (e.g. mā vs mǎ)
 */
export function buildTonePinyinSession(opts: {
  ageBand: AgeBand;
  mastery: Record<string, MasteryEntry>;
  rng?: () => number;
}): ToneRoundPlan[] {
  const rng = opts.rng ?? Math.random;
  const allTones: ToneNumber[] = [1, 2, 3, 4];
  const uItems = TONE_ITEMS.filter((t) => t.vowel === 'ü');
  const otherItems = shuffleWith(
    TONE_ITEMS.filter((t) => t.vowel !== 'ü'),
    rng
  );

  const pickDistractorLanes = (target: ToneNumber, count: number): ToneNumber[] => {
    const others = shuffleWith(
      allTones.filter((t) => t !== target),
      rng
    ).slice(0, count - 1);
    return shuffleWith([target, ...others], rng);
  };

  const laneCount = opts.ageBand === '3-4' ? 2 : 3;
  const warmup1 = uItems[Math.floor(rng() * uItems.length)] ?? otherItems[0]!;
  const warmup2 =
    otherItems.find((i) => i.tone !== warmup1.tone) ?? otherItems[1]!;

  const pick1 =
    otherItems.find((i) => i.id !== warmup1.id && i.id !== warmup2.id) ?? otherItems[2]!;
  const pick2 =
    otherItems.find((i) => i.tone !== pick1.tone && i.id !== warmup1.id && i.id !== warmup2.id) ??
    otherItems[3]!;

  const group = TONE_CONTRAST_GROUPS[Math.floor(rng() * TONE_CONTRAST_GROUPS.length)]!;
  const variant = group.variants[Math.floor(rng() * group.variants.length)]!;
  const meaningItem: ToneItem = {
    id: `tone_meaning_${group.baseSyllable}${variant.tone}`,
    tone: variant.tone,
    vowel: group.baseSyllable,
    marked: variant.marked,
    audioPath: variant.audioPath,
    rhymeAudio: variant.wordAudio,
    rhymeText: variant.wordText,
    slideColor: TONE_ITEMS.find((t) => t.tone === variant.tone)!.slideColor,
    slideShadow: TONE_ITEMS.find((t) => t.tone === variant.tone)!.slideShadow,
  };

  return [
    { phase: 'warmup', item: warmup1, laneTones: [warmup1.tone] },
    { phase: 'warmup', item: warmup2, laneTones: [warmup2.tone] },
    { phase: 'pick', item: pick1, laneTones: pickDistractorLanes(pick1.tone, laneCount) },
    { phase: 'pick', item: pick2, laneTones: pickDistractorLanes(pick2.tone, laneCount) },
    {
      phase: 'meaning',
      item: meaningItem,
      laneTones: shuffleWith(
        group.variants.map((v) => v.tone),
        rng
      ),
      contrastVariant: variant,
    },
  ];
}
