import type { MasteryEntry } from '../core/Save';

export type LearnTier = 1 | 2 | 3;

export interface LearnItem {
  id: string;
  tier: LearnTier;
  kind: 'food' | 'initial' | 'final';
  display: string;
  artKey: string;
  /** Audio played when Gulu asks for this item */
  promptAudio: string;
  /** Short pronunciation played on reinforcement / hint */
  sayAudio: string;
  /** Spoken fallback text for SpeechSynthesis */
  spokenText: string;
  /** Printed on cookie frosting for pinyin tiers */
  badgeText?: string;
}

/** Determine active tier (1..3): unlocks next tier once >=70% of current tier items reach box >=2. */
export function currentTier(
  items: LearnItem[],
  mastery: Record<string, MasteryEntry>
): LearnTier {
  const tiers: LearnTier[] = [1, 2, 3];
  let unlocked: LearnTier = 1;
  for (const t of tiers) {
    if (t === 3) break;
    const tierItems = items.filter((i) => i.tier === t);
    if (!tierItems.length) continue;
    const mastered = tierItems.filter((i) => (mastery[i.id]?.box ?? 0) >= 2).length;
    if (mastered / tierItems.length >= 0.7) {
      unlocked = (t + 1) as LearnTier;
    } else {
      break;
    }
  }
  return unlocked;
}

/** Update Leitner box (0..4) for an item. Hinted answers record exposure without advancing box. */
export function recordAnswer(
  mastery: Record<string, MasteryEntry>,
  id: string,
  opts: { correct: boolean; hinted: boolean; now: number }
): MasteryEntry {
  const prev = mastery[id] ?? { box: 0, seen: 0, last: 0 };
  let nextBox = prev.box;
  if (opts.correct) {
    if (!opts.hinted) nextBox = Math.min(4, prev.box + 1);
  } else {
    nextBox = Math.max(0, prev.box - 1);
  }
  const updated: MasteryEntry = {
    box: nextBox,
    seen: prev.seen + 1,
    last: opts.now,
  };
  mastery[id] = updated;
  return updated;
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/**
 * Pick a deduplicated session of `size` items (default 5):
 * - Up to 3 weak/unmastered items (seen > 0 & box <= 1) or brand-new items in active tier
 * - Remaining slots filled with spaced-repetition reviews sorted by oldest `last`
 * - Falls back to active tier unseen items so a full session is always produced.
 */
export function pickSession(
  items: LearnItem[],
  mastery: Record<string, MasteryEntry>,
  opts: { size: number; now: number; tierOverride?: LearnTier; rng?: () => number }
): LearnItem[] {
  const rng = opts.rng ?? Math.random;
  const activeTier = opts.tierOverride ?? currentTier(items, mastery);
  const eligible = items.filter((i) => i.tier <= activeTier);
  const activePool = items.filter((i) => i.tier === activeTier);

  const chosen: LearnItem[] = [];
  const used = new Set<string>();
  const add = (it: LearnItem) => {
    if (used.has(it.id) || chosen.length >= opts.size) return;
    used.add(it.id);
    chosen.push(it);
  };

  // 1. Weak items in active tier first, then earlier tiers (box <= 1)
  const weak = eligible
    .filter((i) => {
      const m = mastery[i.id];
      return m && m.seen > 0 && m.box <= 1;
    })
    .sort((a, b) => {
      if ((a.tier === activeTier) !== (b.tier === activeTier)) {
        return a.tier === activeTier ? -1 : 1;
      }
      const ma = mastery[a.id]!;
      const mb = mastery[b.id]!;
      if (ma.box !== mb.box) return ma.box - mb.box;
      return ma.last - mb.last;
    });

  // 2. Unseen items in active tier
  const unseen = shuffle(
    activePool.filter((i) => !mastery[i.id] || mastery[i.id]!.seen === 0),
    rng
  );

  // Reserve 4 slots for active-tier learning/weak focus and up to 1 slot for cross-tier review
  const focusQuota = Math.min(activeTier > 1 ? 4 : 3, opts.size);
  for (const w of weak) {
    if (chosen.length >= focusQuota) break;
    add(w);
  }
  for (const u of unseen) {
    if (chosen.length >= focusQuota) break;
    add(u);
  }

  // 3. Spaced-repetition reviews (box >= 2), oldest first
  const reviews = eligible
    .filter((i) => !used.has(i.id) && (mastery[i.id]?.box ?? 0) >= 2)
    .sort((a, b) => (mastery[a.id]?.last ?? 0) - (mastery[b.id]?.last ?? 0));
  for (const r of reviews) {
    if (chosen.length >= opts.size) break;
    add(r);
  }

  // 4. Top up from remaining active-tier items, then any eligible
  for (const u of unseen) add(u);
  for (const it of shuffle(eligible, rng)) add(it);

  const result = shuffle(chosen, rng);
  // Lead with an active-tier item so advancing tiers immediately showcases the new content
  const firstActiveIdx = result.findIndex((i) => i.tier === activeTier);
  if (firstActiveIdx > 0) {
    const tmp = result[0]!;
    result[0] = result[firstActiveIdx]!;
    result[firstActiveIdx] = tmp;
  }
  return result;
}

/** Select `count` same-tier distractors that never duplicate the target. */
export function pickDistractors(
  items: LearnItem[],
  target: LearnItem,
  count: number,
  rng: () => number = Math.random
): LearnItem[] {
  const candidates = items.filter((i) => i.tier === target.tier && i.id !== target.id);
  return shuffle(candidates, rng).slice(0, count);
}
