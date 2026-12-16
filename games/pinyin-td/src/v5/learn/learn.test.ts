import { describe, expect, it, vi } from 'vitest';
import type { MasteryEntry } from '../core/Save';
import { FEED_ITEMS } from '../content/feedItems';
import { currentTier, pickDistractors, pickSession, recordAnswer, type LearnItem } from './Mastery';
import { IdleTimer, Scaffold } from './Scaffold';

const mk = (id: string, tier: 1 | 2 | 3): LearnItem => ({
  id,
  tier,
  kind: tier === 1 ? 'food' : tier === 2 ? 'initial' : 'final',
  display: id,
  artKey: 'food_apple',
  promptAudio: 'tts-v5/v5_want_apple.mp3',
  sayAudio: 'tts-v5/v5_food_apple.mp3',
  spokenText: id,
});

describe('v5/learn/Mastery', () => {
  const pool: LearnItem[] = [
    mk('a1', 1),
    mk('a2', 1),
    mk('a3', 1),
    mk('a4', 1),
    mk('a5', 1),
    mk('a6', 1),
    mk('b1', 2),
    mk('b2', 2),
    mk('b3', 2),
    mk('c1', 3),
  ];

  it('starts at tier 1 and advances when >=70% of current tier items reach box >=2', () => {
    const m: Record<string, MasteryEntry> = {};
    expect(currentTier(pool, m)).toBe(1);

    // 4/6 = 66.7% -> still tier 1
    for (const id of ['a1', 'a2', 'a3', 'a4']) {
      m[id] = { box: 2, seen: 2, last: 100 };
    }
    expect(currentTier(pool, m)).toBe(1);

    // 5/6 = 83.3% -> advances to tier 2!
    m.a5 = { box: 2, seen: 2, last: 100 };
    expect(currentTier(pool, m)).toBe(2);

    // 3/3 tier 2 mastered -> advances to tier 3!
    for (const id of ['b1', 'b2', 'b3']) {
      m[id] = { box: 3, seen: 4, last: 200 };
    }
    expect(currentTier(pool, m)).toBe(3);
  });

  it('updates Leitner boxes cleanly (clamped 0..4, no promotion when hinted)', () => {
    const m: Record<string, MasteryEntry> = {};
    recordAnswer(m, 'a1', { correct: true, hinted: false, now: 100 });
    expect(m.a1.box).toBe(1);
    expect(m.a1.seen).toBe(1);

    // Hinted correct answer does NOT increase box
    recordAnswer(m, 'a1', { correct: true, hinted: true, now: 200 });
    expect(m.a1.box).toBe(1);
    expect(m.a1.seen).toBe(2);

    // Wrong answer drops box down to floor 0
    recordAnswer(m, 'a1', { correct: false, hinted: false, now: 300 });
    expect(m.a1.box).toBe(0);
    recordAnswer(m, 'a1', { correct: false, hinted: false, now: 400 });
    expect(m.a1.box).toBe(0);

    // Cap at 4
    for (let i = 0; i < 8; i++) {
      recordAnswer(m, 'a1', { correct: true, hinted: false, now: 500 + i });
    }
    expect(m.a1.box).toBe(4);
  });

  it('picks a deduplicated 5-item session prioritizing weak items and oldest reviews', () => {
    const m: Record<string, MasteryEntry> = {
      a1: { box: 0, seen: 2, last: 500 }, // weak
      a2: { box: 1, seen: 1, last: 400 }, // weak
      a3: { box: 3, seen: 4, last: 100 }, // mastered, oldest
      a4: { box: 3, seen: 4, last: 900 }, // mastered, recent
    };
    const session = pickSession(pool, m, { size: 5, now: 1000, rng: () => 0.1 });
    expect(session).toHaveLength(5);
    const ids = session.map((x) => x.id);
    expect(new Set(ids).size).toBe(5);
    // Weak items a1, a2 and oldest review a3 should be included
    expect(ids).toContain('a1');
    expect(ids).toContain('a2');
    expect(ids).toContain('a3');
  });

  it('picks distractors from the same tier without duplicating target', () => {
    const target = FEED_ITEMS[0]!;
    const dist = pickDistractors(FEED_ITEMS, target, 2, () => 0.42);
    expect(dist).toHaveLength(2);
    expect(dist.every((d) => d.tier === target.tier && d.id !== target.id)).toBe(true);
    expect(new Set(dist.map((d) => d.id)).size).toBe(2);
  });
});

describe('v5/learn/Scaffold & IdleTimer', () => {
  it('progresses gently through retry -> highlight -> demo and resets cleanly', () => {
    const sc = new Scaffold();
    expect(sc.hadHint).toBe(false);
    expect(sc.miss()).toBe('retry');
    expect(sc.hadHint).toBe(false);
    expect(sc.miss()).toBe('highlight');
    expect(sc.hadHint).toBe(true);
    expect(sc.miss()).toBe('demo');
    expect(sc.miss()).toBe('demo');
    sc.reset();
    expect(sc.misses).toBe(0);
    expect(sc.hadHint).toBe(false);
  });

  it('fires IdleTimer after timeout and resets on poke/stop', () => {
    const cb = vi.fn();
    const timer = new IdleTimer(6000, cb);
    timer.step(3000);
    expect(cb).not.toHaveBeenCalled();
    timer.poke();
    timer.step(4000);
    expect(cb).not.toHaveBeenCalled();
    timer.step(2000);
    expect(cb).toHaveBeenCalledTimes(1);
    timer.stop();
    timer.step(10000);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
