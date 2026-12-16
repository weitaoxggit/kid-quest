import type { AgeBand, QualityMode } from '../../quest/core/SaveStore';

export type { AgeBand, QualityMode };
export type IslandId = 'forest' | 'valley' | 'orchard' | 'bay' | 'discovery';

export const PET_STAGE_THRESHOLDS = [0, 3, 8, 15, 24] as const;
export type PetStage = 0 | 1 | 2 | 3 | 4; // 0: 蛋, 1: 裂纹蛋, 2: 小萌怪, 3: 成长怪, 4: 彩虹王冠怪

export interface V3AgeProfile {
  label: string;
  shortLabel: string;
  optionCount: 2 | 3 | 4;
  roundsPerLevel: number;
  speechRate: number;
  dwellLargeMs: number;
  zoneHoldMs: number;
  idleCoachMs: number;
}

export const V3_AGE_PROFILES: Record<AgeBand, V3AgeProfile> = {
  junior: {
    label: '小班 3–4 岁（听音拍拍乐）',
    shortLabel: '3–4 岁',
    optionCount: 2,
    roundsPerLevel: 3,
    speechRate: 0.88,
    dwellLargeMs: 420,
    zoneHoldMs: 420,
    idleCoachMs: 5500,
  },
  middle: {
    label: '中班 4–5 岁（绘本大冒险）',
    shortLabel: '4–5 岁',
    optionCount: 3,
    roundsPerLevel: 4,
    speechRate: 0.96,
    dwellLargeMs: 340,
    zoneHoldMs: 320,
    idleCoachMs: 6500,
  },
  senior: {
    label: '大班 5–6 岁（拼读与数理）',
    shortLabel: '5–6 岁',
    optionCount: 4,
    roundsPerLevel: 5,
    speechRate: 1.0,
    dwellLargeMs: 300,
    zoneHoldMs: 280,
    idleCoachMs: 7500,
  },
};

export interface V3Save {
  v: 4;
  ageBand: AgeBand;
  soundOn: boolean;
  musicOn: boolean;
  gestureOn: boolean;
  gestureGain: number;
  unlockAllLevels: boolean;
  qualityMode: QualityMode;
  activeIsland: IslandId;
  energyFruits: number;
  petFedCount: number;
  petStage: PetStage;
  stickers: string[];
  openedChests: string[];
  clearedLevels: Record<string, number>;
  speakToday: { date: string; count: number };
  speakTotal: number;
  weakItems: Record<string, number>;
}

const KEY_V4 = 'kidquest.v4';
const KEY_V3 = 'kidquest.v3';
const KEY_V2 = 'kidquest.v2';
const KEY_V1 = 'kidquest.save.v1';

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function clampGain(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1.6;
  return Math.min(2.2, Math.max(1.1, Math.round(raw * 10) / 10));
}

function normalizeAge(raw: unknown): AgeBand {
  if (raw === 'junior' || raw === 'middle' || raw === 'senior') return raw;
  if (raw === 'grade1') return 'senior';
  return 'middle';
}

function normalizeIsland(raw: unknown): IslandId {
  if (raw === 'forest' || raw === 'valley' || raw === 'orchard' || raw === 'bay' || raw === 'discovery') {
    return raw;
  }
  return 'forest';
}

export function computePetStage(fedCount: number): PetStage {
  let stage: PetStage = 0;
  for (let i = 0; i < PET_STAGE_THRESHOLDS.length; i += 1) {
    if (fedCount >= PET_STAGE_THRESHOLDS[i]!) stage = i as PetStage;
  }
  return stage;
}

export function defaultV3Save(): V3Save {
  return {
    v: 4,
    ageBand: 'middle',
    soundOn: true,
    musicOn: true,
    gestureOn: true,
    gestureGain: 1.6,
    unlockAllLevels: false,
    qualityMode: 'auto',
    activeIsland: 'forest',
    energyFruits: 1,
    petFedCount: 0,
    petStage: 0,
    stickers: [],
    openedChests: [],
    clearedLevels: {},
    speakToday: { date: todayStr(), count: 0 },
    speakTotal: 0,
    weakItems: {},
  };
}

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveV3(data: V3Save, storage?: Storage): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    store.setItem(KEY_V4, JSON.stringify(data));
  } catch {
    /* ignore quota errors */
  }
}

export function loadV3Save(storage?: Storage): V3Save {
  const store = getStorage(storage);
  const base = defaultV3Save();
  if (!store) return base;

  try {
    const raw4 = store.getItem(KEY_V4);
    if (raw4) {
      const p = JSON.parse(raw4) as Partial<V3Save>;
      const fed = typeof p.petFedCount === 'number' && p.petFedCount >= 0 ? Math.floor(p.petFedCount) : 0;
      const today = todayStr();
      return {
        ...base,
        ...p,
        v: 4,
        ageBand: normalizeAge(p.ageBand),
        activeIsland: normalizeIsland(p.activeIsland),
        gestureOn: typeof p.gestureOn === 'boolean' ? p.gestureOn : true,
        gestureGain: clampGain(p.gestureGain),
        energyFruits: typeof p.energyFruits === 'number' && p.energyFruits >= 0 ? Math.floor(p.energyFruits) : 0,
        petFedCount: fed,
        petStage: computePetStage(fed),
        stickers: Array.isArray(p.stickers) ? [...new Set(p.stickers)] : [],
        openedChests: Array.isArray(p.openedChests) ? [...new Set(p.openedChests)] : [],
        clearedLevels: { ...(p.clearedLevels ?? {}) },
        weakItems: { ...(p.weakItems ?? {}) },
        speakToday: p.speakToday?.date === today ? p.speakToday : { date: today, count: 0 },
        speakTotal: typeof p.speakTotal === 'number' ? p.speakTotal : 0,
      };
    }

    // Migrate from v3 (quest)
    const raw3 = store.getItem(KEY_V3);
    if (raw3) {
      const p = JSON.parse(raw3) as {
        ageBand?: string;
        soundOn?: boolean;
        musicOn?: boolean;
        gestureOn?: boolean;
        gestureGain?: number;
        unlockAllLevels?: boolean;
        qualityMode?: QualityMode;
        stickers?: string[];
        clearedLevels?: Record<string, number>;
        speakCountToday?: { date: string; count: number };
      };
      const clearedCount = Object.keys(p.clearedLevels ?? {}).length;
      const migrated: V3Save = {
        ...base,
        ageBand: normalizeAge(p.ageBand),
        soundOn: p.soundOn ?? true,
        musicOn: p.musicOn ?? true,
        gestureOn: p.gestureOn ?? true,
        gestureGain: clampGain(p.gestureGain),
        unlockAllLevels: Boolean(p.unlockAllLevels),
        qualityMode: p.qualityMode ?? 'auto',
        stickers: Array.isArray(p.stickers) ? [...new Set(p.stickers)] : [],
        clearedLevels: { ...(p.clearedLevels ?? {}) },
        energyFruits: Math.max(1, clearedCount),
        speakToday: p.speakCountToday?.date === todayStr() ? p.speakCountToday : { date: todayStr(), count: 0 },
      };
      saveV3(migrated, store);
      return migrated;
    }

    // Migrate from v2 (kid) or v1 (legacy)
    const raw2 = store.getItem(KEY_V2);
    if (raw2) {
      const p = JSON.parse(raw2) as {
        level?: string;
        stickers?: string[];
        settings?: { voice?: boolean; music?: boolean; gesture?: boolean };
      };
      const migrated: V3Save = {
        ...base,
        ageBand: normalizeAge(p.level),
        soundOn: p.settings?.voice ?? true,
        musicOn: p.settings?.music ?? true,
        gestureOn: p.settings?.gesture ?? true,
        stickers: Array.isArray(p.stickers) ? [...new Set(p.stickers)] : [],
      };
      saveV3(migrated, store);
      return migrated;
    }

    const raw1 = store.getItem(KEY_V1);
    if (raw1) {
      const p = JSON.parse(raw1) as {
        settings?: { level?: string; voiceOn?: boolean; gestureOn?: boolean; gestureGain?: number };
      };
      const migrated: V3Save = {
        ...base,
        ageBand: normalizeAge(p.settings?.level),
        soundOn: p.settings?.voiceOn ?? true,
        gestureOn: p.settings?.gestureOn ?? true,
        gestureGain: clampGain(p.settings?.gestureGain),
      };
      saveV3(migrated, store);
      return migrated;
    }
  } catch {
    return base;
  }

  return base;
}

export function updateV3Save(mutator: (draft: V3Save) => void, storage?: Storage): V3Save {
  const cur = loadV3Save(storage);
  mutator(cur);
  cur.petStage = computePetStage(cur.petFedCount);
  saveV3(cur, storage);
  return cur;
}

export function recordV3LevelClear(
  levelId: string,
  stars: number,
  stickerId: string,
  bonusFruits = 1,
  storage?: Storage
): V3Save {
  return updateV3Save((d) => {
    d.clearedLevels[levelId] = Math.max(d.clearedLevels[levelId] ?? 0, Math.max(1, Math.min(3, stars)));
    if (stickerId && !d.stickers.includes(stickerId)) {
      d.stickers.push(stickerId);
    }
    d.energyFruits += Math.max(1, bonusFruits);
  }, storage);
}

export function feedPetFruit(storage?: Storage): { save: V3Save; evolved: boolean; fed: boolean } {
  const before = loadV3Save(storage);
  if (before.energyFruits <= 0) {
    return { save: before, evolved: false, fed: false };
  }
  const prevStage = before.petStage;
  const next = updateV3Save((d) => {
    d.energyFruits = Math.max(0, d.energyFruits - 1);
    d.petFedCount += 1;
  }, storage);
  return { save: next, evolved: next.petStage > prevStage, fed: true };
}

export function recordV3Speak(storage?: Storage): V3Save {
  return updateV3Save((d) => {
    const today = todayStr();
    if (d.speakToday.date !== today) d.speakToday = { date: today, count: 0 };
    d.speakToday.count += 1;
    d.speakTotal += 1;
  }, storage);
}

export function recordWeakItem(itemId: string, delta: 1 | -1, storage?: Storage): V3Save {
  return updateV3Save((d) => {
    const cur = d.weakItems[itemId] ?? 0;
    const next = Math.max(0, Math.min(5, cur + delta));
    if (next === 0) delete d.weakItems[itemId];
    else d.weakItems[itemId] = next;
  }, storage);
}
