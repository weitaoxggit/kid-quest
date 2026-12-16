export type AgeBand = 'junior' | 'middle' | 'senior';
export type QualityMode = 'auto' | 'high' | 'tv';

export const DEFAULT_GESTURE_GAIN = 1.7;

export interface AgeProfileConfig {
  label: string;
  optionCount: number;
  itemLimit: number;
  speechRate: number;
  zoneHoldMs: number;
}

export const AGE_PROFILES: Record<AgeBand, AgeProfileConfig> = {
  junior: {
    label: '小班 3–4 岁（听音拍一拍）',
    optionCount: 2,
    itemLimit: 3,
    speechRate: 0.88,
    zoneHoldMs: 420,
  },
  middle: {
    label: '中班 4–5 岁（拼读与启蒙）',
    optionCount: 3,
    itemLimit: 4,
    speechRate: 0.96,
    zoneHoldMs: 320,
  },
  senior: {
    label: '大班 5–6 岁（组字与跟读）',
    optionCount: 4,
    itemLimit: 5,
    speechRate: 1.0,
    zoneHoldMs: 280,
  },
};

export interface QuestSave {
  v: 3;
  ageBand: AgeBand;
  soundOn: boolean;
  musicOn: boolean;
  gestureOn: boolean;
  gestureGain: number;
  unlockAllLevels: boolean;
  qualityMode: QualityMode;
  dewDrops: number;
  stickers: string[];
  clearedLevels: Record<string, { stars: number; bestAt: number }>;
  speakCountToday: { date: string; count: number };
}

const KEY_V3 = 'kidquest.save.v3';
const KEY_V2 = 'kidquest.kid.v2';
const KEY_V1 = 'kidquest.save.v1';

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function clampGestureGain(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_GESTURE_GAIN;
  return Math.min(2.4, Math.max(1.0, Math.round(raw * 10) / 10));
}

function normalizeAgeBand(raw: unknown): AgeBand {
  if (raw === 'junior' || raw === 'middle' || raw === 'senior') return raw;
  if (raw === 'grade1') return 'senior';
  return 'middle';
}

export function defaultQuestSave(): QuestSave {
  return {
    v: 3,
    ageBand: 'middle',
    soundOn: true,
    musicOn: true,
    gestureOn: true,
    gestureGain: DEFAULT_GESTURE_GAIN,
    unlockAllLevels: false,
    qualityMode: 'auto',
    dewDrops: 0,
    stickers: [],
    clearedLevels: {},
    speakCountToday: { date: todayStr(), count: 0 },
  };
}

function getStore(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadQuestSave(storage?: Storage): QuestSave {
  const store = getStore(storage);
  const base = defaultQuestSave();
  if (!store) return base;
  try {
    const raw3 = store.getItem(KEY_V3);
    if (raw3) {
      const p = JSON.parse(raw3) as Partial<QuestSave>;
      const save: QuestSave = {
        ...base,
        ...p,
        v: 3,
        ageBand: normalizeAgeBand(p.ageBand),
        gestureOn: typeof p.gestureOn === 'boolean' ? p.gestureOn : true,
        gestureGain: clampGestureGain(p.gestureGain),
        stickers: Array.isArray(p.stickers) ? [...new Set(p.stickers)] : [],
        clearedLevels: { ...(p.clearedLevels ?? {}) },
        speakCountToday:
          p.speakCountToday && p.speakCountToday.date === todayStr()
            ? { date: todayStr(), count: p.speakCountToday.count || 0 }
            : { date: todayStr(), count: 0 },
      };
      return save;
    }

    const raw2 = store.getItem(KEY_V2);
    if (raw2) {
      const p = JSON.parse(raw2) as {
        level?: string;
        stickers?: string[];
        settings?: { voice?: boolean; gesture?: boolean; music?: boolean };
      };
      const migrated: QuestSave = {
        ...base,
        ageBand: normalizeAgeBand(p.level),
        soundOn: p.settings?.voice ?? true,
        musicOn: p.settings?.music ?? true,
        gestureOn: p.settings?.gesture ?? true,
        gestureGain: DEFAULT_GESTURE_GAIN,
        stickers: Array.isArray(p.stickers) ? [...new Set(p.stickers)] : [],
      };
      saveQuestSave(migrated, store);
      return migrated;
    }

    const raw1 = store.getItem(KEY_V1);
    if (raw1) {
      const p = JSON.parse(raw1) as {
        settings?: { level?: string; voiceOn?: boolean; gestureOn?: boolean; gestureGain?: number };
      };
      const migrated: QuestSave = {
        ...base,
        ageBand: normalizeAgeBand(p.settings?.level),
        soundOn: p.settings?.voiceOn ?? true,
        gestureOn: p.settings?.gestureOn ?? true,
        gestureGain: clampGestureGain(p.settings?.gestureGain),
      };
      saveQuestSave(migrated, store);
      return migrated;
    }
  } catch {
    return base;
  }
  return base;
}

export function saveQuestSave(save: QuestSave, storage?: Storage): void {
  const store = getStore(storage);
  if (!store) return;
  try {
    store.setItem(KEY_V3, JSON.stringify(save));
  } catch {
    /* ignore quota errors */
  }
}

export function updateQuestSave(mutator: (draft: QuestSave) => void, storage?: Storage): QuestSave {
  const save = loadQuestSave(storage);
  mutator(save);
  saveQuestSave(save, storage);
  return save;
}

export function recordLevelClear(
  levelId: string,
  stars: number,
  rewardSticker?: string,
  dew = 15,
  storage?: Storage
): QuestSave {
  return updateQuestSave((draft) => {
    const prev = draft.clearedLevels[levelId]?.stars ?? 0;
    draft.clearedLevels[levelId] = {
      stars: Math.max(prev, Math.max(1, Math.min(3, stars))),
      bestAt: Date.now(),
    };
    draft.dewDrops += Math.max(0, dew);
    if (rewardSticker && !draft.stickers.includes(rewardSticker)) {
      draft.stickers.push(rewardSticker);
    }
  }, storage);
}

export function recordSpeakOnce(storage?: Storage): QuestSave {
  return updateQuestSave((draft) => {
    const d = todayStr();
    if (draft.speakCountToday.date !== d) {
      draft.speakCountToday = { date: d, count: 1 };
    } else {
      draft.speakCountToday.count += 1;
    }
  }, storage);
}
