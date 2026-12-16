export type AgeBand = '3-4' | '4-5' | '5-6';

export interface AgeProfile {
  ageBand: AgeBand;
  label: string;
  optionCount: number;
  showPictureHint: boolean;
  speechRate: number;
}

export const AGE_PROFILES: Record<AgeBand, AgeProfile> = {
  '3-4': {
    ageBand: '3-4',
    label: '3–4 岁 · 启蒙',
    optionCount: 2,
    showPictureHint: true,
    speechRate: 0.9,
  },
  '4-5': {
    ageBand: '4-5',
    label: '4–5 岁 · 进阶',
    optionCount: 3,
    showPictureHint: true,
    speechRate: 0.96,
  },
  '5-6': {
    ageBand: '5-6',
    label: '5–6 岁 · 挑战',
    optionCount: 3,
    showPictureHint: false,
    speechRate: 1.0,
  },
};

export interface MasteryEntry {
  /** Leitner box 0..4 */
  box: number;
  /** Total appearances */
  seen: number;
  /** Last timestamp (ms) */
  last: number;
}

export interface StickerPlacement {
  id: string;
  x: number;
  y: number;
}

export interface V5Save {
  version: 1;
  ageBand: AgeBand;
  soundOn: boolean;
  musicOn: boolean;
  gestureOn: boolean;
  gestureGuided: boolean;
  voiceOn: boolean;
  playMinutesLimit: number;
  /** Optional parent-selected practice tier (undefined = automatic Leitner progression) */
  tierOverride?: 1 | 2 | 3;
  /** Optional parent/kid-selected Pinyin unit (1..9, undefined = automatic Leitner progression) */
  pinyinUnitOverride?: number;
  mastery: Record<string, MasteryEntry>;
  stickers: string[];
  stickerStage: StickerPlacement[];
  levelStars: Record<string, number>;
}

export const SAVE_KEY = 'kidquest.v5.save';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function createDefaultSave(): V5Save {
  return {
    version: 1,
    ageBand: '4-5',
    soundOn: true,
    musicOn: true,
    gestureOn: false,
    gestureGuided: false,
    voiceOn: false,
    playMinutesLimit: 15,
    mastery: {},
    stickers: [],
    stickerStage: [],
    levelStars: {},
  };
}

function isAgeBand(v: unknown): v is AgeBand {
  return v === '3-4' || v === '4-5' || v === '5-6';
}

export function loadSave(storage: StorageLike | null = defaultStorage()): V5Save {
  const fallback = createDefaultSave();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<V5Save> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const mastery: Record<string, MasteryEntry> = {};
    if (parsed.mastery && typeof parsed.mastery === 'object') {
      for (const [k, v] of Object.entries(parsed.mastery)) {
        if (v && typeof v === 'object') {
          mastery[k] = {
            box: Math.max(0, Math.min(4, Math.floor(Number(v.box) || 0))),
            seen: Math.max(0, Math.floor(Number(v.seen) || 0)),
            last: Math.max(0, Number(v.last) || 0),
          };
        }
      }
    }

    const levelStars: Record<string, number> = {};
    if (parsed.levelStars && typeof parsed.levelStars === 'object') {
      for (const [k, v] of Object.entries(parsed.levelStars)) {
        const n = Math.floor(Number(v) || 0);
        if (n > 0) levelStars[k] = Math.min(3, n);
      }
    }

    const tierOverride =
      parsed.tierOverride === 1 || parsed.tierOverride === 2 || parsed.tierOverride === 3
        ? parsed.tierOverride
        : undefined;

    const rawUnit = Number(parsed.pinyinUnitOverride);
    const pinyinUnitOverride =
      Number.isInteger(rawUnit) && rawUnit >= 1 && rawUnit <= 9 ? rawUnit : undefined;

    return {
      version: 1,
      ageBand: isAgeBand(parsed.ageBand) ? parsed.ageBand : fallback.ageBand,
      soundOn: typeof parsed.soundOn === 'boolean' ? parsed.soundOn : true,
      musicOn: typeof parsed.musicOn === 'boolean' ? parsed.musicOn : true,
      gestureOn: typeof parsed.gestureOn === 'boolean' ? parsed.gestureOn : false,
      gestureGuided: typeof parsed.gestureGuided === 'boolean' ? parsed.gestureGuided : false,
      voiceOn: typeof parsed.voiceOn === 'boolean' ? parsed.voiceOn : false,
      playMinutesLimit:
        typeof parsed.playMinutesLimit === 'number' && parsed.playMinutesLimit >= 5
          ? Math.min(60, Math.round(parsed.playMinutesLimit))
          : fallback.playMinutesLimit,
      tierOverride,
      pinyinUnitOverride,
      mastery,
      stickers: Array.isArray(parsed.stickers)
        ? parsed.stickers.filter((s): s is string => typeof s === 'string')
        : [],
      stickerStage: Array.isArray(parsed.stickerStage)
        ? parsed.stickerStage
            .filter(
              (p): p is StickerPlacement =>
                Boolean(p) &&
                typeof p === 'object' &&
                typeof p.id === 'string' &&
                Number.isFinite(Number(p.x)) &&
                Number.isFinite(Number(p.y))
            )
            .map((p) => ({
              id: p.id,
              x: Math.max(180, Math.min(1740, Math.round(Number(p.x)))),
              y: Math.max(180, Math.min(820, Math.round(Number(p.y)))),
            }))
        : [],
      levelStars,
    };
  } catch {
    return fallback;
  }
}

export function writeSave(save: V5Save, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota / private-mode storage errors silently
  }
}

export function resetSave(storage: StorageLike | null = defaultStorage()): V5Save {
  try {
    storage?.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
  return createDefaultSave();
}
