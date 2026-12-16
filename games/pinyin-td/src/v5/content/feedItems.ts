import type { LearnItem } from '../learn/Mastery';

const food = (id: string, name: string, artKey: string): LearnItem => ({
  id: `food_${id}`,
  tier: 1,
  kind: 'food',
  display: name,
  artKey,
  promptAudio: `tts-v5/v5_want_${id}.mp3`,
  sayAudio: `tts-v5/v5_food_${id}.mp3`,
  spokenText: name,
});

const initial = (letter: string): LearnItem => ({
  id: `init_${letter}`,
  tier: 2,
  kind: 'initial',
  display: letter,
  badgeText: letter,
  artKey: 'prop_cookie_blank',
  promptAudio: `phonics/py_init_${letter}.mp3`,
  sayAudio: `phonics/py_init_${letter}.mp3`,
  spokenText: letter,
});

const final = (id: string, label: string, audioFile: string): LearnItem => ({
  id: `fin_${id}`,
  tier: 3,
  kind: 'final',
  display: label,
  badgeText: label,
  artKey: 'prop_cookie_blank',
  promptAudio: `phonics/${audioFile}`,
  sayAudio: `phonics/${audioFile}`,
  spokenText: label,
});

/**
 * 3-tier progressive curriculum for "Feed Gulu":
 * - Tier 1: High-recognition daily foods (listening + vocabulary)
 * - Tier 2: 14 Pinyin initials printed on clay butter cookies
 * - Tier 3: 10 Pinyin finals printed on clay butter cookies
 */
export const FEED_ITEMS: LearnItem[] = [
  // Tier 1 (12 items)
  food('apple', '苹果', 'food_apple'),
  food('banana', '香蕉', 'food_banana'),
  food('orange', '橘子', 'food_orange'),
  food('strawberry', '草莓', 'food_strawberry'),
  food('watermelon', '西瓜', 'food_watermelon'),
  food('grape', '葡萄', 'food_grape'),
  food('peach', '桃子', 'food_peach'),
  food('carrot', '胡萝卜', 'food_carrot'),
  food('egg', '鸡蛋', 'food_egg'),
  food('pear', '梨子', 'food_pear'),
  food('bread', '面包', 'food_bread'),
  food('milk', '牛奶', 'food_milk'),

  // Tier 2: Initials (14 items, all backed by verified public/audio/phonics/py_init_*.mp3)
  initial('b'),
  initial('p'),
  initial('m'),
  initial('f'),
  initial('d'),
  initial('t'),
  initial('n'),
  initial('l'),
  initial('g'),
  initial('k'),
  initial('h'),
  initial('j'),
  initial('q'),
  initial('x'),

  // Tier 3: Finals (10 items, all backed by verified public/audio/phonics/py_*.mp3)
  final('a', 'a', 'py_a.mp3'),
  final('o', 'o', 'py_o.mp3'),
  final('e', 'e', 'py_e.mp3'),
  final('i', 'i', 'py_i.mp3'),
  final('u', 'u', 'py_u.mp3'),
  final('v', 'ü', 'py_v.mp3'),
  final('ai', 'ai', 'py_ai1.mp3'),
  final('ei', 'ei', 'py_ei1.mp3'),
  final('ao', 'ao', 'py_ao1.mp3'),
  final('ou', 'ou', 'py_ou1.mp3'),
];
