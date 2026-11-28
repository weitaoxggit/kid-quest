/**
 * 本地存档：星星、设置、错题本。
 * 存储介质：localStorage（浏览器 / Tauri / Capacitor WebView 通用）。
 */

export interface WrongEntry {
  qid: string;
  at: number;
}

export type KidLevel = 'middle' | 'senior' | 'grade1';

export interface SaveData {
  stars: Record<string, number>;
  settings: {
    level: KidLevel;
    voiceOn: boolean;
    gestureOn: boolean;
    dailyMinutes: number;
    parentPin: string;
  };
  wrongBook: WrongEntry[];
}

const KEY = 'kidquest.save.v1';

const DEFAULTS: SaveData = {
  stars: {},
  settings: {
    level: 'middle',
    voiceOn: true,
    gestureOn: false,
    dailyMinutes: 20,
    parentPin: '',
  },
  wrongBook: [],
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...structuredClone(DEFAULTS),
      ...parsed,
      settings: { ...DEFAULTS.settings, ...(parsed.settings ?? {}) },
      stars: { ...(parsed.stars ?? {}) },
      wrongBook: parsed.wrongBook ?? [],
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function updateSave(mutator: (data: SaveData) => void): SaveData {
  const data = loadSave();
  mutator(data);
  localStorage.setItem(KEY, JSON.stringify(data));
  return data;
}

export function addStars(game: string, count: number): number {
  let total = 0;
  updateSave((d) => {
    d.stars[game] = (d.stars[game] ?? 0) + count;
    total = d.stars[game];
  });
  return total;
}

export function addWrong(qid: string): void {
  updateSave((d) => {
    d.wrongBook.push({ qid, at: Date.now() });
    if (d.wrongBook.length > 200) d.wrongBook.splice(0, d.wrongBook.length - 200);
  });
}
