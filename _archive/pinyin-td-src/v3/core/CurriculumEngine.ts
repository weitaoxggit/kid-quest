import { V3_AGE_PROFILES, type AgeBand, type IslandId, type V3Save } from './SaveStore';
import { ISLANDS, V3_LEVELS, type IslandDef, type V3LevelDef, type V3RoundItem } from '../data/islands';

export type { IslandDef, V3LevelDef, V3RoundItem };

const AGE_RANK: Record<AgeBand, number> = {
  junior: 0,
  middle: 1,
  senior: 2,
};

export function getIsland(id: IslandId): IslandDef {
  return ISLANDS.find((i) => i.id === id) ?? ISLANDS[0]!;
}

export function getLevelsForIsland(island: IslandId): V3LevelDef[] {
  return V3_LEVELS.filter((l) => l.island === island).sort((a, b) => a.order - b.order);
}

export function getLevelById(id: string): V3LevelDef | undefined {
  return V3_LEVELS.find((l) => l.id === id);
}

/**
 * Determine whether a level node on the S-curve map is unlocked:
 * - Level 1 of every island is ALWAYS open so toddlers can freely explore any world.
 * - Subsequent nodes unlock sequentially once the previous node is cleared (or if unlockAllLevels is on).
 */
export function isLevelUnlocked(level: V3LevelDef, save: V3Save): boolean {
  if (save.unlockAllLevels || level.order <= 1) return true;
  const siblings = getLevelsForIsland(level.island);
  const prev = siblings.find((s) => s.order === level.order - 1);
  if (!prev) return true;
  return (save.clearedLevels[prev.id] ?? 0) > 0;
}

export function isAgeRecommended(level: V3LevelDef, age: AgeBand): boolean {
  return AGE_RANK[level.minAge] <= AGE_RANK[age];
}

/**
 * Select and prioritize round items for the given child age band:
 * - Previously missed items (`weakItems`) are gently surfaced first for spaced reinforcement.
 * - Round count respects `V3_AGE_PROFILES[age].roundsPerLevel`.
 */
export function buildSessionItems(level: V3LevelDef, save: V3Save): V3RoundItem[] {
  const limit = V3_AGE_PROFILES[save.ageBand].roundsPerLevel;
  const scored = level.items.map((item, idx) => ({
    item,
    idx,
    weight: save.weakItems[item.id] ?? 0,
  }));
  scored.sort((a, b) => b.weight - a.weight || a.idx - b.idx);
  return scored.slice(0, Math.min(limit, scored.length)).map((s) => s.item);
}

/** Compute island completion ratio and next playable level node. */
export function getIslandStats(
  island: IslandId,
  save: V3Save
): { cleared: number; total: number; stars: number; nextLevel: V3LevelDef } {
  const levels = getLevelsForIsland(island);
  let cleared = 0;
  let stars = 0;
  let nextLevel = levels[0]!;
  for (const lvl of levels) {
    const s = save.clearedLevels[lvl.id] ?? 0;
    if (s > 0) {
      cleared += 1;
      stars += s;
    } else if (nextLevel === levels[0] && cleared > 0) {
      nextLevel = lvl;
    }
  }
  if (cleared > 0 && cleared < levels.length) {
    nextLevel = levels.find((l) => (save.clearedLevels[l.id] ?? 0) === 0) ?? levels[0]!;
  }
  return { cleared, total: levels.length, stars, nextLevel };
}

/**
 * Gentle 3-step toddler error scaffold:
 * 1st miss -> soft wobble + "再试一次"
 * 2nd miss -> target glows brightly + pulse
 * 3rd miss -> Doudou demonstrates & auto-advances without ever punishing
 */
export type ScaffoldStage = 'retry' | 'hint' | 'demo';

export class GentleScaffold {
  private misses = 0;

  reset(): void {
    this.misses = 0;
  }

  getMisses(): number {
    return this.misses;
  }

  recordMiss(): ScaffoldStage {
    this.misses += 1;
    if (this.misses === 1) return 'retry';
    if (this.misses === 2) return 'hint';
    return 'demo';
  }
}
