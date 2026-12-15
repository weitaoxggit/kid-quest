/** 豆豆岛存档 v2（从旧版 kidquest.save.v1 迁移年龄/语音/手势设置） */
export type Level = 'middle' | 'senior';

export interface KidSave {
  v: 2;
  level: Level;
  stickers: string[];
  plays: Record<string, number>;
  settings: { voice: boolean; gesture: boolean; music: boolean };
  /** 已看过的示范，避免每次都演示 */
  seen: string[];
  day: string;
  minutes: number;
  /** 声音森林闯关进度：已通关的关卡编号 */
  forest: { cleared: number[] };
  /** 形状沙滩闯关进度 */
  beach: { cleared: number[] };
}

const KEY = 'kidquest.kid.v2';
const OLD_KEY = 'kidquest.save.v1';

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function defaults(): KidSave {
  return {
    v: 2,
    level: 'middle',
    stickers: [],
    plays: {},
    settings: { voice: true, gesture: false, music: true },
    seen: [],
    day: today(),
    minutes: 0,
    forest: { cleared: [] },
    beach: { cleared: [] },
  };
}

export function loadKidSave(): KidSave {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<KidSave>;
      const base = defaults();
      const save: KidSave = {
        ...base,
        ...p,
        settings: { ...base.settings, ...(p.settings ?? {}) },
        stickers: Array.isArray(p.stickers) ? p.stickers : [],
        plays: { ...(p.plays ?? {}) },
        seen: Array.isArray(p.seen) ? p.seen : [],
        forest: {
          cleared: Array.isArray(p.forest?.cleared) ? p.forest.cleared : [],
        },
        beach: {
          cleared: Array.isArray(p.beach?.cleared) ? p.beach.cleared : [],
        },
      };
      if (save.day !== today()) {
        save.day = today();
        save.minutes = 0;
      }
      return save;
    }
    // 从 v1 迁移：只带走年龄、语音、手势
    const old = localStorage.getItem(OLD_KEY);
    if (old) {
      const p = JSON.parse(old) as {
        settings?: { level?: string; voiceOn?: boolean; gestureOn?: boolean };
      };
      const base = defaults();
      const level = p.settings?.level;
      if (level === 'senior' || level === 'grade1') base.level = 'senior';
      if (p.settings?.voiceOn === false) base.settings.voice = false;
      if (p.settings?.gestureOn === true) base.settings.gesture = true;
      localStorage.setItem(KEY, JSON.stringify(base));
      return base;
    }
  } catch {
    /* ignore */
  }
  return defaults();
}

export function saveKid(save: KidSave): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* ignore */
  }
}

export function updateKid(mut: (s: KidSave) => void): KidSave {
  const s = loadKidSave();
  mut(s);
  saveKid(s);
  return s;
}

export function addSticker(id: string): boolean {
  let added = false;
  updateKid((s) => {
    if (!s.stickers.includes(id)) {
      s.stickers.push(id);
      added = true;
    }
  });
  return added;
}

export function markSeen(id: string): void {
  updateKid((s) => {
    if (!s.seen.includes(id)) s.seen.push(id);
  });
}

export function hasSeen(id: string): boolean {
  return loadKidSave().seen.includes(id);
}

export function countPlays(game: string): number {
  return loadKidSave().plays[game] ?? 0;
}

/** 记录声音森林关卡通关 */
export function markForestCleared(id: number): void {
  updateKid((s) => {
    if (!s.forest) s.forest = { cleared: [] };
    if (!s.forest.cleared.includes(id)) s.forest.cleared.push(id);
  });
}

/** 记录形状沙滩关卡通关 */
export function markBeachCleared(id: number): void {
  updateKid((s) => {
    if (!s.beach) s.beach = { cleared: [] };
    if (!s.beach.cleared.includes(id)) s.beach.cleared.push(id);
  });
}

export function addPlay(game: string, minutes: number): void {
  updateKid((s) => {
    s.plays[game] = (s.plays[game] ?? 0) + 1;
    s.minutes = Math.round((s.minutes + minutes) * 10) / 10;
  });
}
