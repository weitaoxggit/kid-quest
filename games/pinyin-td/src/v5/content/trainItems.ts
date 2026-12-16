export interface TrainItem {
  id: string;
  initial: string;
  final: string;
  syllable: string;
  initialAudio: string;
  finalAudio: string;
  syllableAudio: string;
  /** Fun 3D Fluent illustration associated with this syllable */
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
  syllableAudio: string,
  artKey: string,
  spokenHint: string,
  distractorFinals: string[]
): TrainItem => ({
  id: `train_${initial}${final}`,
  initial,
  final,
  syllable: `${initial}${final}`,
  initialAudio: `phonics/py_init_${initial}.mp3`,
  finalAudio: audioForFinal(final),
  syllableAudio: `phonics/${syllableAudio}`,
  artKey,
  spokenHint,
  distractorFinals,
});

/**
 * 12 verified two-letter Pinyin blending items (100% backed by local public/audio/phonics/*.mp3).
 */
export const TRAIN_ITEMS: TrainItem[] = [
  mk('b', 'a', 'py_ba1.mp3', 'food_banana', 'ba', ['o', 'u']),
  mk('b', 'o', 'py_bo1.mp3', 'tr_wave', 'bo', ['a', 'i']),
  mk('p', 'a', 'py_pa1.mp3', 'hz_mountain', 'pa', ['o', 'u']),
  mk('p', 'o', 'py_po1.mp3', 'hz_water', 'po', ['a', 'e']),
  mk('m', 'a', 'py_ma1.mp3', 'hz_horse', 'ma', ['o', 'i']),
  mk('m', 'o', 'py_mo1.mp3', 'tr_mushroom', 'mo', ['a', 'u']),
  mk('f', 'a', 'py_fa1.mp3', 'tr_flower', 'fa', ['o', 'u']),
  mk('d', 'a', 'py_da1.mp3', 'hz_elephant', 'da', ['e', 'i']),
  mk('t', 'a', 'py_ta1.mp3', 'hz_tree', 'ta', ['o', 'u']),
  mk('n', 'i', 'py_ni1.mp3', 'hz_person', 'ni', ['a', 'u']),
  mk('l', 'a', 'py_la1.mp3', 'tr_music', 'la', ['i', 'o']),
  mk('g', 'u', 'py_gu1.mp3', 'tr_drum', 'gu', ['a', 'e']),
  mk('j', 'i', 'py_ji1.mp3', 'hz_chick', 'ji', ['a', 'u']),
  mk('q', 'i', 'py_qi1.mp3', 'sticker_rainbow', 'qi', ['a', 'o']),
  mk('x', 'i', 'py_xi1.mp3', 'food_watermelon', 'xi', ['a', 'u']),
];
