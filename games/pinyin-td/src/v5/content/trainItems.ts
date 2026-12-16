export interface TrainItem {
  id: string;
  initial: string;
  final: string;
  /** Unmarked syllable key (e.g. 'ma') */
  syllable: string;
  /** Tone-marked display syllable shown on the fused celebration banner (e.g. 'mǎ') */
  markedSyllable: string;
  /** Real Chinese word represented by the 3D illustration (e.g. '小马') */
  wordHint: string;
  initialAudio: string;
  /** Tone-matched native human vowel recording for authentic Chinese blending (m + ǎ -> mǎ!) */
  finalAudio: string;
  /** Tone-matched native human fused syllable recording */
  syllableAudio: string;
  /** Fun 3D Fluent illustration matching the exact syllable & tone */
  artKey: string;
  spokenHint: string;
  /** Distractor vowels to show on the other train carriages */
  distractorFinals: string[];
}

const FINAL_AUDIO: Record<string, string> = {
  a: 'phonics/py_a.mp3',
  o: 'phonics/py_o.mp3',
  e: 'phonics/py_e.mp3',
  i: 'phonics/py_i.mp3',
  u: 'phonics/py_u.mp3',
};

export function audioForFinal(f: string): string {
  return FINAL_AUDIO[f] ?? 'phonics/py_a.mp3';
}

const mk = (
  initial: string,
  final: string,
  tone: 1 | 2 | 3 | 4,
  markedSyllable: string,
  wordHint: string,
  artKey: string,
  distractorFinals: string[]
): TrainItem => ({
  id: `train_${initial}${final}`,
  initial,
  final,
  syllable: `${initial}${final}`,
  markedSyllable,
  wordHint,
  initialAudio: `phonics/py_init_${initial}.mp3`,
  finalAudio: `phonics/py_${final}${tone}.mp3`,
  syllableAudio: `phonics/py_${initial}${final}${tone}.mp3`,
  artKey,
  spokenHint: wordHint,
  distractorFinals,
});

/**
 * 15 textbook-accurate Mandarin two-letter blending items:
 * Every single item matches Initial + Tone-Matched Final -> Exact Fused Syllable + Exact 3D Picture,
 * 100% backed by authentic native Mandarin human recordings in public/audio/phonics/*.mp3!
 */
export const TRAIN_ITEMS: TrainItem[] = [
  mk('b', 'o', 1, 'bō', '波浪', 'tr_wave', ['a', 'i']),
  mk('p', 'o', 1, 'pō', '泼水', 'hz_water', ['a', 'e']),
  mk('p', 'a', 2, 'pá', '爬山', 'hz_mountain', ['o', 'u']),
  mk('m', 'a', 3, 'mǎ', '小马', 'hz_horse', ['o', 'i']),
  mk('m', 'o', 2, 'mó', '蘑菇', 'tr_mushroom', ['a', 'u']),
  mk('m', 'u', 4, 'mù', '木头', 'hz_tree', ['a', 'o']),
  mk('f', 'a', 1, 'fā', '发芽', 'hz_seedling', ['o', 'u']),
  mk('d', 'a', 4, 'dà', '大象', 'hz_elephant', ['e', 'i']),
  mk('t', 'u', 4, 'tù', '兔子', 'sticker_rabbit', ['a', 'o']),
  mk('n', 'i', 3, 'nǐ', '你好', 'hz_person', ['a', 'u']),
  mk('l', 'i', 2, 'lí', '梨子', 'food_pear', ['a', 'o']),
  mk('g', 'u', 3, 'gǔ', '小鼓', 'tr_drum', ['a', 'e']),
  mk('j', 'i', 1, 'jī', '小鸡', 'hz_chick', ['a', 'u']),
  mk('q', 'i', 1, 'qī', '七色彩虹', 'sticker_rainbow', ['a', 'o']),
  mk('x', 'i', 1, 'xī', '西瓜', 'food_watermelon', ['a', 'u']),
];
