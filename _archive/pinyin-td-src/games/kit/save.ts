/**
 * 本地存档：星星、设置、错题本。
 * 存储介质：localStorage（浏览器 / Tauri / Capacitor WebView 通用）。
 */

export interface WrongEntry {
  qid: string;
  at: number;
}

export type KidLevel = 'junior' | 'middle' | 'senior' | 'grade1';

export interface SpeakStats {
  /** YYYY-MM-DD */
  day: string;
  /** 今天开口次数 */
  count: number;
  /** 累计开口次数 */
  total: number;
}

export interface SaveData {
  stars: Record<string, number>;
  settings: {
    level: KidLevel;
    voiceOn: boolean;
    gestureOn: boolean;
    /** 手势灵敏度（屏幕映射增益）：1.3 稳、1.7 默认、2.1 快 */
    gestureGain: number;
    dailyMinutes: number;
    parentPin: string;
  };
  wrongBook: WrongEntry[];
  /** 开口练习统计 */
  speak: SpeakStats;
}

const KEY = 'kidquest.save.v1';

const DEFAULTS: SaveData = {
  stars: {},
  settings: {
    level: 'middle',
    voiceOn: true,
    gestureOn: false,
    gestureGain: 1.7,
    dailyMinutes: 20,
    parentPin: '',
  },
  wrongBook: [],
  speak: { day: '', count: 0, total: 0 },
};

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const speak = parsed.speak ?? { day: '', count: 0, total: 0 };
    return {
      ...structuredClone(DEFAULTS),
      ...parsed,
      settings: { ...DEFAULTS.settings, ...(parsed.settings ?? {}) },
      stars: { ...(parsed.stars ?? {}) },
      wrongBook: parsed.wrongBook ?? [],
      speak: { day: speak.day ?? '', count: speak.count ?? 0, total: speak.total ?? 0 },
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

/** 记一次开口（跨天自动清零当日） */
export function addSpeak(n = 1): SpeakStats {
  let stats: SpeakStats = { day: '', count: 0, total: 0 };
  updateSave((d) => {
    const today = todayKey();
    if (d.speak.day !== today) {
      d.speak.day = today;
      d.speak.count = 0;
    }
    d.speak.count += n;
    d.speak.total += n;
    stats = { ...d.speak };
  });
  return stats;
}

export function todaySpeak(): number {
  const s = loadSave().speak;
  return s.day === todayKey() ? s.count : 0;
}
