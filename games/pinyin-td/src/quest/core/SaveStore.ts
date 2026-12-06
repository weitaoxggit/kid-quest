export type AgeBand = 'middle' | 'senior';
export type QualityMode = 'auto' | 'high' | 'tv';

export interface QuestSave {
  v: 3;
  ageBand: AgeBand;
  soundOn: boolean;
  musicOn: boolean;
  gestureOn: boolean;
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

export function defaultQuestSave(): QuestSave {
  return {
    v: 3,
    ageBand: 'middle',
    soundOn: true,
    musicOn: true,
    gestureOn: false,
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
        ageBand: p.level === 'senior' ? 'senior' : 'middle',
        soundOn: p.settings?.voice ?? true,
        musicOn: p.settings?.music ?? true,
        gestureOn: p.settings?.gesture ?? false,
        stickers: Array.isArray(p.stickers) ? [...new Set(p.stickers)] : [],
      };
      saveQuestSave(migrated, store);
      return migrated;
    }

    const raw1 = store.getItem(KEY_V1);
    if (raw1) {
      const p = JSON.parse(raw1) as { settings?: { level?: string; voiceOn?: boolean; gestureOn?: boolean } };
      const migrated: QuestSave = {
        ...base,
        ageBand: p.settings?.level === 'senior' || p.settings?.level === 'grade1' ? 'senior' : 'middle',
        soundOn: p.settings?.voiceOn ?? true,
        gestureOn: p.settings?.gestureOn ?? false,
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
