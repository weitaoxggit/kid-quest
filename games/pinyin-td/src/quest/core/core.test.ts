import { describe, expect, it } from 'vitest';
import { loadQuestSave, recordLevelClear, recordSpeakOnce, saveQuestSave } from './SaveStore';
import {
  CURRICULUM_LEVELS,
  checkFusionMatch,
  getItemsForAge,
  getLevelById,
  levelsForSubject,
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
});

describe('CurriculumRegistry', () => {
  it('covers all 4 subjects and all 5 scenes', () => {
    const subjects = new Set(CURRICULUM_LEVELS.map((l) => l.subject));
    const scenes = new Set(CURRICULUM_LEVELS.map((l) => l.scene));
    expect(subjects).toEqual(new Set(['pinyin', 'hanzi', 'english', 'arcade']));
    expect(scenes).toEqual(new Set(['defense', 'slice', 'hanzi', 'catch', 'tone']));
  });

  it('filters levels and item count by age band', () => {
    const midPinyin = levelsForSubject('pinyin', 'middle');
    const senPinyin = levelsForSubject('pinyin', 'senior');
    expect(midPinyin.length).toBeGreaterThan(0);
    expect(senPinyin.length).toBeGreaterThanOrEqual(midPinyin.length);
    const first = getLevelById(midPinyin[0].id)!;
    expect(getItemsForAge(first, 'middle').length).toBeLessThanOrEqual(4);
  });

  it('validates fusion pair regardless of card selection order', () => {
    const pair = { left: 'm', right: 'ā', result: 'mā', illustrationId: 'mom' };
    expect(checkFusionMatch(pair, 'm', 'ā')).toBe(true);
    expect(checkFusionMatch(pair, 'ā', 'm')).toBe(true);
    expect(checkFusionMatch(pair, 'p', 'ā')).toBe(false);
  });
});
