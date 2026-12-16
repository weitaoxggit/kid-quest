import {
  toneMatchedFinalAudio,
  TWO_LETTER_BLENDS,
  type BlendItem,
} from './pinyinCurriculum';

export type TrainItem = BlendItem;

const FINAL_AUDIO: Record<string, string> = {
  a: 'phonics/py_a.mp3',
  o: 'phonics/py_o.mp3',
  e: 'phonics/py_e.mp3',
  i: 'phonics/py_i.mp3',
  u: 'phonics/py_u.mp3',
  ü: 'phonics/py_v.mp3',
};

export function audioForFinal(f: string, tone?: 1 | 2 | 3 | 4): string {
  if (tone) return toneMatchedFinalAudio(f, tone);
  return FINAL_AUDIO[f] ?? toneMatchedFinalAudio(f, 1);
}

/** Re-export full expanded two-letter blends (36 items including compound/nasal & j/q/x+ü). */
export const TRAIN_ITEMS: TrainItem[] = TWO_LETTER_BLENDS;
