import { describe, expect, it, vi } from 'vitest';
import { exitApplication } from './AppShell';
import { AGE_PROFILES, defaultQuestSave, loadQuestSave, recordLevelClear, recordSpeakOnce, saveQuestSave } from './SaveStore';
import {
  CURRICULUM_LEVELS,
  checkFusionMatch,
  getItemsForAge,
  getLevelById,
  levelsForSubject,
  resolveTokenAudioId,
} from './CurriculumRegistry';

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('SaveStore v3', () => {
  it('migrates v2 save settings and stickers cleanly', () => {
    const storage = makeMemoryStorage({
      'kidquest.kid.v2': JSON.stringify({
        v: 2,
        level: 'senior',
        stickers: ['fox', 'sun'],
        settings: { voice: true, gesture: true, music: false },
      }),
    });
    const loaded = loadQuestSave(storage);
    expect(loaded.v).toBe(3);
    expect(loaded.ageBand).toBe('senior');
    expect(loaded.musicOn).toBe(false);
    expect(loaded.gestureOn).toBe(true);
    expect(loaded.stickers).toEqual(['fox', 'sun']);
  });

  it('records level clear stars, dew drops, sticker without duplicates', () => {
    const storage = makeMemoryStorage();
    saveQuestSave(loadQuestSave(storage), storage);
    const s1 = recordLevelClear('py-1', 2, 'sticker_a', 15, storage);
    const s2 = recordLevelClear('py-1', 3, 'sticker_a', 10, storage);
    expect(s2.clearedLevels['py-1'].stars).toBe(3);
    expect(s2.dewDrops).toBe(25);
    expect(s2.stickers).toEqual(['sticker_a']);
    const s3 = recordSpeakOnce(storage);
    expect(s3.speakCountToday.count).toBe(1);
    expect(s1.v).toBe(3);
  });

  it('defaults gestureOn to true and gestureGain to 1.7 with clamping', () => {
    const storage = makeMemoryStorage();
    const def = defaultQuestSave();
    expect(def.gestureOn).toBe(true);
    expect(def.gestureGain).toBe(1.7);

    const loaded = loadQuestSave(storage);
    expect(loaded.gestureOn).toBe(true);
    expect(loaded.gestureGain).toBe(1.7);

    saveQuestSave({ ...loaded, gestureGain: 9.9 }, storage);
    expect(loadQuestSave(storage).gestureGain).toBe(2.4);
  });
});

describe('CurriculumRegistry', () => {
  it('covers all 4 subjects and all 9 ECE scenes', () => {
    const subjects = new Set(CURRICULUM_LEVELS.map((l) => l.subject));
    const scenes = new Set(CURRICULUM_LEVELS.map((l) => l.scene));
    expect(subjects).toEqual(new Set(['pinyin', 'hanzi', 'english', 'arcade']));
    expect(scenes).toEqual(
      new Set(['defense', 'slice', 'hanzi', 'catch', 'tone', 'whack', 'memory', 'shadow', 'bubble'])
    );
  });

  it('filters levels and item count cleanly across junior, middle, and senior age bands', () => {
    for (const sub of ['pinyin', 'hanzi', 'english', 'arcade'] as const) {
      expect(levelsForSubject(sub, 'junior').length).toBeGreaterThanOrEqual(1);
    }
    const junPinyin = levelsForSubject('pinyin', 'junior');
    const midPinyin = levelsForSubject('pinyin', 'middle');
    const senPinyin = levelsForSubject('pinyin', 'senior');
    expect(midPinyin.length).toBeGreaterThan(junPinyin.length);
    expect(senPinyin.length).toBeGreaterThanOrEqual(midPinyin.length);

    const sampleLvl = getLevelById('py-1')!;
    expect(getItemsForAge(sampleLvl, 'junior').length).toBe(AGE_PROFILES.junior.itemLimit);
    expect(getItemsForAge(sampleLvl, 'middle').length).toBe(AGE_PROFILES.middle.itemLimit);
    expect(getItemsForAge(sampleLvl, 'senior').length).toBe(5);

    expect(resolveTokenAudioId('b')).toBe('phonics_py_init_b');
    expect(resolveTokenAudioId('氵')).toBe('phonics_hz_rad_shui');
  });

  it('validates fusion pair regardless of card selection order', () => {
    const pair = { left: 'm', right: 'ā', result: 'mā', illustrationId: 'mom' };
    expect(checkFusionMatch(pair, 'm', 'ā')).toBe(true);
    expect(checkFusionMatch(pair, 'ā', 'm')).toBe(true);
    expect(checkFusionMatch(pair, 'p', 'ā')).toBe(false);
  });
});

describe('AppShell exitApplication', () => {
  it('invokes Electron desktop quitApp bridge when present', async () => {
    const quitApp = vi.fn().mockResolvedValue(undefined);
    (window as unknown as { kidDesktop?: { isDesktop: boolean; quitApp: () => Promise<void> } }).kidDesktop = {
      isDesktop: true,
      quitApp,
    };
    try {
      const mode = await exitApplication();
      expect(mode).toBe('desktop');
      expect(quitApp).toHaveBeenCalledTimes(1);
    } finally {
      delete (window as unknown as { kidDesktop?: unknown }).kidDesktop;
    }
  });

  it('invokes Capacitor App.exitApp when running on TV shell', async () => {
    const exitApp = vi.fn().mockResolvedValue(undefined);
    (window as unknown as { Capacitor?: { Plugins?: { App?: { exitApp: () => Promise<void> } } } }).Capacitor = {
      Plugins: { App: { exitApp } },
    };
    try {
      const mode = await exitApplication();
      expect(mode).toBe('capacitor');
      expect(exitApp).toHaveBeenCalledTimes(1);
    } finally {
      delete (window as unknown as { Capacitor?: unknown }).Capacitor;
    }
  });

  it('exits fullscreen when active in browser and falls back cleanly otherwise', async () => {
    const exitFullscreen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.body });
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFullscreen });
    try {
      expect(await exitApplication()).toBe('fullscreen');
      expect(exitFullscreen).toHaveBeenCalledTimes(1);

      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
      expect(await exitApplication()).toBe('browser');
    } finally {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    }
  });
});
