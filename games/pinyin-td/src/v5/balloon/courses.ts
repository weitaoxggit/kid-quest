import { marked } from './pinyin';
import { pinyinSource, type PinyinVoice } from '../audio/PinyinVoice';

type Stop = { key: string; picture?: string; word?: string };
export type Course = { name: string; stops: Stop[] };

const tones = ['ma', 'a', 'o', 'e', 'i', 'u', 'v', 'ba', 'tu'];
export const courses: Course[] = [
  {
    name: '小动物',
    stops: [
      { key: 'mao1', picture: 'sticker_cat', word: 'cat' },
      { key: 'hu2', picture: 'prop_fox', word: 'fox' },
      { key: 'ma3', picture: 'hz_horse', word: 'horse' },
      { key: 'tu4', picture: 'sticker_rabbit', word: 'rabbit' },
    ],
  },
  {
    name: '去郊游',
    stops: [
      { key: 'shan1', picture: 'hz_mountain', word: 'mountain' },
      { key: 'yun2', picture: 'prop_cloud', word: 'cloud' },
      { key: 'shui3', picture: 'hz_water', word: 'water' },
      { key: 'mu4', picture: 'hz_tree', word: 'tree' },
    ],
  },
  { name: '练三声', stops: ['a3', 'ma3', 'ba3', 'tu3'].map(key => ({ key })) },
  ...tones.map(base => ({
    name: marked(base, 0),
    stops: [1, 2, 3, 4].map(tone => ({ key: base + tone })),
  })),
];

// 以整组为单位选音，避免缺某一声时中途换人。
export function lessonVoice(course: Course, preferred: PinyinVoice): PinyinVoice {
  return course.stops.every(({ key }) => pinyinSource(preferred, key)) ? preferred : 'ai';
}
