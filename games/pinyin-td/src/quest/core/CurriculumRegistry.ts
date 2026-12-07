import type { AgeBand } from './SaveStore';

export type SubjectKey = 'pinyin' | 'hanzi' | 'english' | 'arcade';
export type SceneKey = 'defense' | 'slice' | 'hanzi' | 'catch' | 'tone';

export interface FusionPair {
  left: string;
  right: string;
  result: string;
  meaning?: string;
  illustrationId: string;
}

export interface CurriculumItem {
  id: string;
  kind: 'fusion' | 'choice' | 'hanzi' | 'catch' | 'tone' | 'count';
  promptText: string;
  promptAudioId: string;
  targetAudioId: string;
  targetValue: string;
  distractors?: string[];
  fusion?: FusionPair;
  hanzi?: {
    char: string;
    pinyin: string;
    radicals?: [string, string];
    mnemonic: string;
  };
  tone?: 1 | 2 | 3 | 4;
  count?: number;
  illustrationId: string;
}

export interface CurriculumLevel {
  id: string;
  subject: SubjectKey;
  scene: SceneKey;
  order: number;
  minAge: AgeBand;
  title: string;
  badgeText: string;
  tagText: string;
  rewardSticker: string;
  items: CurriculumItem[];
}

export const CURRICULUM_HANZI_CHARS = [
  '日', '月', '水', '火', '山', '木', '口', '人', '手', '目', '田', '土',
  '大', '小', '上', '下', '天', '地', '云', '雨', '风', '花', '鸟', '鱼',
  '明', '清', '李', '妈', '好', '休', '林', '森', '鲜', '早', '尖', '看',
  '叶', '晴', '河', '苗', '男', '羊', '马', '青', '子', '女',
] as const;

export const CURRICULUM_LEVELS: CurriculumLevel[] = [
  // ================= 拼音大冒险 =================
  {
    id: 'py-1',
    subject: 'pinyin',
    scene: 'defense',
    order: 1,
    minAge: 'middle',
    title: '单韵母与声母 b p m f',
    badgeText: 'm + ā',
    tagText: '入门练习',
    rewardSticker: 'sticker_pea_hero',
    items: [
      {
        id: 'py1-ba',
        kind: 'fusion',
        promptText: '拼出 bā（八）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_ba1',
        targetValue: 'bā',
        distractors: ['p', 'o'],
        fusion: { left: 'b', right: 'ā', result: 'bā', meaning: '八', illustrationId: 'eight' },
        illustrationId: 'eight',
      },
      {
        id: 'py1-ma',
        kind: 'fusion',
        promptText: '拼出 mā（妈）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_ma1',
        targetValue: 'mā',
        distractors: ['f', 'o'],
        fusion: { left: 'm', right: 'ā', result: 'mā', meaning: '妈妈', illustrationId: 'mom' },
        illustrationId: 'mom',
      },
      {
        id: 'py1-pa',
        kind: 'fusion',
        promptText: '拼出 pā（趴）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_pa1',
        targetValue: 'pā',
        distractors: ['b', 'e'],
        fusion: { left: 'p', right: 'ā', result: 'pā', meaning: '趴着', illustrationId: 'bear' },
        illustrationId: 'bear',
      },
      {
        id: 'py1-bo',
        kind: 'fusion',
        promptText: '拼出 bō（波）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_bo1',
        targetValue: 'bō',
        distractors: ['m', 'ā'],
        fusion: { left: 'b', right: 'ō', result: 'bō', meaning: '水波', illustrationId: 'wave' },
        illustrationId: 'wave',
      },
      {
        id: 'py1-fa',
        kind: 'fusion',
        promptText: '拼出 fā（发）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_fa1',
        targetValue: 'fā',
        distractors: ['m', 'ō'],
        fusion: { left: 'f', right: 'ā', result: 'fā', meaning: '花发芽', illustrationId: 'flower' },
        illustrationId: 'flower',
      },
    ],
  },
  {
    id: 'py-2',
    subject: 'pinyin',
    scene: 'slice',
    order: 2,
    minAge: 'middle',
    title: '果园切音果：a o e i u ü',
    badgeText: 'a · o · e',
    tagText: '挥手切水果',
    rewardSticker: 'sticker_apple_slice',
    items: [
      { id: 'pys-a', kind: 'choice', promptText: '切出韵母 a', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_a', targetValue: 'a', distractors: ['o', 'e'], illustrationId: 'apple' },
      { id: 'pys-o', kind: 'choice', promptText: '切出韵母 o', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_o', targetValue: 'o', distractors: ['a', 'u'], illustrationId: 'orange' },
      { id: 'pys-e', kind: 'choice', promptText: '切出韵母 e', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_e', targetValue: 'e', distractors: ['i', 'a'], illustrationId: 'goose' },
      { id: 'pys-i', kind: 'choice', promptText: '切出韵母 i', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_i', targetValue: 'i', distractors: ['u', 'ü'], illustrationId: 'strawberry' },
      { id: 'pys-u', kind: 'choice', promptText: '切出韵母 u', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_u', targetValue: 'u', distractors: ['ü', 'o'], illustrationId: 'watermelon' },
    ],
  },
  {
    id: 'py-3',
    subject: 'pinyin',
    scene: 'tone',
    order: 3,
    minAge: 'middle',
    title: '声调魔法过山车',
    badgeText: 'ā · á · ǎ · à',
    tagText: '手势划声调',
    rewardSticker: 'sticker_tone_coaster',
    items: [
      { id: 'pyt-1', kind: 'tone', promptText: '一声 ā 平平飞', promptAudioId: 'guide_tone', targetAudioId: 'phonics_py_a1', targetValue: 'ā', tone: 1, illustrationId: 'sun' },
      { id: 'pyt-2', kind: 'tone', promptText: '二声 á 往上爬', promptAudioId: 'guide_tone', targetAudioId: 'phonics_py_a2', targetValue: 'á', tone: 2, illustrationId: 'mountain' },
      { id: 'pyt-3', kind: 'tone', promptText: '三声 ǎ 拐个弯', promptAudioId: 'guide_tone', targetAudioId: 'phonics_py_a3', targetValue: 'ǎ', tone: 3, illustrationId: 'valley' },
      { id: 'pyt-4', kind: 'tone', promptText: '四声 à 往下冲', promptAudioId: 'guide_tone', targetAudioId: 'phonics_py_a4', targetValue: 'à', tone: 4, illustrationId: 'slide' },
    ],
  },
  {
    id: 'py-4',
    subject: 'pinyin',
    scene: 'defense',
    order: 4,
    minAge: 'senior',
    title: 'd t n l 与三拼音节进阶',
    badgeText: 'g + u + ā',
    tagText: '大班进阶',
    rewardSticker: 'sticker_melon_knight',
    items: [
      { id: 'py4-da', kind: 'fusion', promptText: '拼出 dā（搭）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_da1', targetValue: 'dā', distractors: ['t', 'ī'], fusion: { left: 'd', right: 'ā', result: 'dā', meaning: '搭积木', illustrationId: 'blocks' }, illustrationId: 'blocks' },
      { id: 'py4-ta', kind: 'fusion', promptText: '拼出 tā（他）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ta1', targetValue: 'tā', distractors: ['d', 'ū'], fusion: { left: 't', right: 'ā', result: 'tā', meaning: '他', illustrationId: 'boy' }, illustrationId: 'boy' },
      { id: 'py4-ni', kind: 'fusion', promptText: '拼出 nī（妮）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ni1', targetValue: 'nī', distractors: ['l', 'ā'], fusion: { left: 'n', right: 'ī', result: 'nī', meaning: '小妮', illustrationId: 'girl' }, illustrationId: 'girl' },
      { id: 'py4-gua', kind: 'fusion', promptText: '三拼 guā（西瓜）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_gua1', targetValue: 'guā', distractors: ['k', 'uō'], fusion: { left: 'g', right: 'uā', result: 'guā', meaning: '西瓜', illustrationId: 'watermelon' }, illustrationId: 'watermelon' },
      { id: 'py4-hua', kind: 'fusion', promptText: '三拼 huā（花朵）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_hua1', targetValue: 'huā', distractors: ['g', 'iā'], fusion: { left: 'h', right: 'uā', result: 'huā', meaning: '花朵', illustrationId: 'flower' }, illustrationId: 'flower' },
    ],
  },

  // ================= 汉字魔法屋 =================
  {
    id: 'hz-1',
    subject: 'hanzi',
    scene: 'hanzi',
    order: 1,
    minAge: 'middle',
    title: '象形基础字：日月山水',
    badgeText: '日 · 月 · 水',
    tagText: '指尖描红',
    rewardSticker: 'sticker_sun_brush',
    items: [
      { id: 'hz1-sun', kind: 'hanzi', promptText: '写一写：日', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_ri', targetValue: '日', hanzi: { char: '日', pinyin: 'rì', mnemonic: '圆圆红太阳，中间一横亮堂堂' }, illustrationId: 'sun' },
      { id: 'hz1-moon', kind: 'hanzi', promptText: '写一写：月', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_yue', targetValue: '月', hanzi: { char: '月', pinyin: 'yuè', mnemonic: '弯弯小月牙，挂在夜空中' }, illustrationId: 'moon' },
      { id: 'hz1-water', kind: 'hanzi', promptText: '写一写：水', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_shui', targetValue: '水', hanzi: { char: '水', pinyin: 'shuǐ', mnemonic: '中间小溪流，两边溅水花' }, illustrationId: 'water' },
      { id: 'hz1-mountain', kind: 'hanzi', promptText: '写一写：山', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_shan', targetValue: '山', hanzi: { char: '山', pinyin: 'shān', mnemonic: '三座小山峰，中间高高耸' }, illustrationId: 'mountain' },
    ],
  },
  {
    id: 'hz-1b',
    subject: 'hanzi',
    scene: 'hanzi',
    order: 2,
    minAge: 'middle',
    title: '象形基础字：火木口人',
    badgeText: '火 · 木 · 人',
    tagText: '指尖描红',
    rewardSticker: 'sticker_magic_pot',
    items: [
      { id: 'hz1b-fire', kind: 'hanzi', promptText: '写一写：火', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_huo', targetValue: '火', hanzi: { char: '火', pinyin: 'huǒ', mnemonic: '一点一撇跳火苗，中间大大一个人' }, illustrationId: 'sun' },
      { id: 'hz1b-wood', kind: 'hanzi', promptText: '写一写：木', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_mu', targetValue: '木', hanzi: { char: '木', pinyin: 'mù', mnemonic: '横像树枝竖像干，撇捺张开是树根' }, illustrationId: 'tree' },
      { id: 'hz1b-mouth', kind: 'hanzi', promptText: '写一写：口', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_kou', targetValue: '口', hanzi: { char: '口', pinyin: 'kǒu', mnemonic: '方方正正一张嘴，唱歌说话全靠它' }, illustrationId: 'bear' },
      { id: 'hz1b-person', kind: 'hanzi', promptText: '写一写：人', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_ren', targetValue: '人', hanzi: { char: '人', pinyin: 'rén', mnemonic: '一撇一捺迈开腿，堂堂正正小大人' }, illustrationId: 'boy' },
    ],
  },
  {
    id: 'hz-2',
    subject: 'hanzi',
    scene: 'defense',
    order: 3,
    minAge: 'senior',
    title: '偏旁合体守护战',
    badgeText: '氵 + 青',
    tagText: '偏旁组字',
    rewardSticker: 'sticker_splash_leaf',
    items: [
      { id: 'hz2-qing', kind: 'fusion', promptText: '合出“清”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_qing', targetValue: '清', distractors: ['木', '日'], fusion: { left: '氵', right: '青', result: '清', meaning: '清水', illustrationId: 'water' }, illustrationId: 'water' },
      { id: 'hz2-ming', kind: 'fusion', promptText: '合出“明”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_ming', targetValue: '明', distractors: ['氵', '木'], fusion: { left: '日', right: '月', result: '明', meaning: '明亮', illustrationId: 'sun' }, illustrationId: 'sun' },
      { id: 'hz2-li', kind: 'fusion', promptText: '合出“李”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_li', targetValue: '李', distractors: ['女', '青'], fusion: { left: '木', right: '子', result: '李', meaning: '李子', illustrationId: 'plum' }, illustrationId: 'plum' },
      { id: 'hz2-ma', kind: 'fusion', promptText: '合出“妈”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_ma', targetValue: '妈', distractors: ['木', '月'], fusion: { left: '女', right: '马', result: '妈', meaning: '妈妈', illustrationId: 'mom' }, illustrationId: 'mom' },
      { id: 'hz2-lin', kind: 'fusion', promptText: '合出“林”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_lin', targetValue: '林', distractors: ['日', '氵'], fusion: { left: '木', right: '木', result: '林', meaning: '树林', illustrationId: 'tree' }, illustrationId: 'tree' },
    ],
  },
  {
    id: 'hz-3',
    subject: 'hanzi',
    scene: 'hanzi',
    order: 4,
    minAge: 'senior',
    title: '魔法偏旁合体与描红',
    badgeText: '日 + 月 = 明',
    tagText: '组字+笔顺',
    rewardSticker: 'sticker_magic_pot',
    items: [
      { id: 'hz3-ming', kind: 'hanzi', promptText: '变出并描红：明', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_ming', targetValue: '明', hanzi: { char: '明', pinyin: 'míng', radicals: ['日', '月'], mnemonic: '太阳和月亮一起照，变成明亮的明' }, illustrationId: 'sun' },
      { id: 'hz3-hao', kind: 'hanzi', promptText: '变出并描红：好', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_hao', targetValue: '好', hanzi: { char: '好', pinyin: 'hǎo', radicals: ['女', '子'], mnemonic: '妈妈抱着宝宝，真是好呀' }, illustrationId: 'mom' },
      { id: 'hz3-lin', kind: 'hanzi', promptText: '变出并描红：林', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_lin', targetValue: '林', hanzi: { char: '林', pinyin: 'lín', radicals: ['木', '木'], mnemonic: '两棵小树站一起，变成树林的林' }, illustrationId: 'tree' },
      { id: 'hz3-xian', kind: 'hanzi', promptText: '变出并描红：鲜', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_xian', targetValue: '鲜', hanzi: { char: '鲜', pinyin: 'xiān', radicals: ['鱼', '羊'], mnemonic: '小鱼和小羊炖汤，味道真新鲜' }, illustrationId: 'fish' },
    ],
  },

  // ================= 英语小森林 =================
  {
    id: 'en-1',
    subject: 'english',
    scene: 'catch',
    order: 1,
    minAge: 'middle',
    title: '英语水果与动物词接接乐',
    badgeText: 'apple · cat',
    tagText: '平移接词',
    rewardSticker: 'sticker_gulu_fruit',
    items: [
      { id: 'en1-apple', kind: 'catch', promptText: '接住 Apple（苹果）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_apple', targetValue: 'apple', distractors: ['banana', 'dog'], illustrationId: 'apple' },
      { id: 'en1-banana', kind: 'catch', promptText: '接住 Banana（香蕉）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_banana', targetValue: 'banana', distractors: ['cat', 'apple'], illustrationId: 'banana' },
      { id: 'en1-cat', kind: 'catch', promptText: '接住 Cat（小猫）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['fish', 'duck'], illustrationId: 'cat' },
      { id: 'en1-dog', kind: 'catch', promptText: '接住 Dog（小狗）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_dog', targetValue: 'dog', distractors: ['rabbit', 'apple'], illustrationId: 'dog' },
      { id: 'en1-fish', kind: 'catch', promptText: '接住 Fish（小鱼）', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_fish', targetValue: 'fish', distractors: ['cat', 'banana'], illustrationId: 'fish' },
    ],
  },
  {
    id: 'en-2',
    subject: 'english',
    scene: 'defense',
    order: 2,
    minAge: 'senior',
    title: '英语 CVC 拼读大作战',
    badgeText: 'c + at',
    tagText: '拼词进阶',
    rewardSticker: 'sticker_cat_guard',
    items: [
      { id: 'en2-cat', kind: 'fusion', promptText: '拼出单词 cat', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['d', 'og'], fusion: { left: 'c', right: 'at', result: 'cat', meaning: '小猫', illustrationId: 'cat' }, illustrationId: 'cat' },
      { id: 'en2-dog', kind: 'fusion', promptText: '拼出单词 dog', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_dog', targetValue: 'dog', distractors: ['c', 'at'], fusion: { left: 'd', right: 'og', result: 'dog', meaning: '小狗', illustrationId: 'dog' }, illustrationId: 'dog' },
      { id: 'en2-sun', kind: 'fusion', promptText: '拼出单词 sun', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_sun', targetValue: 'sun', distractors: ['b', 'ed'], fusion: { left: 's', right: 'un', result: 'sun', meaning: '太阳', illustrationId: 'sun' }, illustrationId: 'sun' },
      { id: 'en2-bed', kind: 'fusion', promptText: '拼出单词 bed', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_bed', targetValue: 'bed', distractors: ['s', 'un'], fusion: { left: 'b', right: 'ed', result: 'bed', meaning: '小床', illustrationId: 'bed' }, illustrationId: 'bed' },
    ],
  },
  {
    id: 'en-3',
    subject: 'english',
    scene: 'slice',
    order: 3,
    minAge: 'middle',
    title: '果园切切英文字母',
    badgeText: 'A · B · C',
    tagText: '字母听音',
    rewardSticker: 'sticker_abc_juice',
    items: [
      { id: 'en3-a', kind: 'choice', promptText: '切出字母 A', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_A', targetValue: 'A', distractors: ['B', 'C'], illustrationId: 'apple' },
      { id: 'en3-b', kind: 'choice', promptText: '切出字母 B', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_B', targetValue: 'B', distractors: ['D', 'A'], illustrationId: 'banana' },
      { id: 'en3-c', kind: 'choice', promptText: '切出字母 C', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_C', targetValue: 'C', distractors: ['O', 'B'], illustrationId: 'cat' },
      { id: 'en3-d', kind: 'choice', promptText: '切出字母 D', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_D', targetValue: 'D', distractors: ['B', 'E'], illustrationId: 'dog' },
    ],
  },

  // ================= 体感游乐场 =================
  {
    id: 'arc-1',
    subject: 'arcade',
    scene: 'tone',
    order: 1,
    minAge: 'middle',
    title: '伸手指魔法数数 1–5',
    badgeText: '1 · 2 · 3',
    tagText: '比手指认数',
    rewardSticker: 'sticker_hand_gem',
    items: [
      { id: 'arc1-1', kind: 'count', promptText: '伸出 1 根手指（One）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_one', targetValue: '1', count: 1, illustrationId: 'duck' },
      { id: 'arc1-2', kind: 'count', promptText: '伸出 2 根手指（Two）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_two', targetValue: '2', count: 2, illustrationId: 'rabbit' },
      { id: 'arc1-3', kind: 'count', promptText: '伸出 3 根手指（Three）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_three', targetValue: '3', count: 3, illustrationId: 'cat' },
      { id: 'arc1-4', kind: 'count', promptText: '伸出 4 根手指（Four）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_four', targetValue: '4', count: 4, illustrationId: 'apple' },
      { id: 'arc1-5', kind: 'count', promptText: '伸出 5 根手指（Five）', promptAudioId: 'guide_fingers', targetAudioId: 'phonics_en_five', targetValue: '5', count: 5, illustrationId: 'star' },
    ],
  },
  {
    id: 'arc-2',
    subject: 'arcade',
    scene: 'catch',
    order: 2,
    minAge: 'middle',
    title: '中文高频词：接住小动物',
    badgeText: '小猫 · 小鸭',
    tagText: '双语词汇',
    rewardSticker: 'sticker_cloud_balloon',
    items: [
      { id: 'arc2-cat', kind: 'catch', promptText: '接住“小猫”', promptAudioId: 'guide_catch', targetAudioId: 'q_name_cat', targetValue: '小猫', distractors: ['小狗', '青蛙'], illustrationId: 'cat' },
      { id: 'arc2-dog', kind: 'catch', promptText: '接住“小狗”', promptAudioId: 'guide_catch', targetAudioId: 'q_name_dog', targetValue: '小狗', distractors: ['小兔', '小鱼'], illustrationId: 'dog' },
      { id: 'arc2-duck', kind: 'catch', promptText: '接住“小鸭”', promptAudioId: 'guide_catch', targetAudioId: 'q_name_duck', targetValue: '小鸭', distractors: ['小熊', '小猪'], illustrationId: 'duck' },
      { id: 'arc2-frog', kind: 'catch', promptText: '接住“青蛙”', promptAudioId: 'guide_catch', targetAudioId: 'q_name_frog', targetValue: '青蛙', distractors: ['小鱼', '小猫'], illustrationId: 'frog' },
    ],
  },
];

export function levelsForSubject(subject: SubjectKey, age: AgeBand): CurriculumLevel[] {
  return CURRICULUM_LEVELS.filter((l) => l.subject === subject && (age === 'senior' || l.minAge === 'middle')).sort(
    (a, b) => a.order - b.order
  );
}

export function getLevelById(id: string): CurriculumLevel | undefined {
  return CURRICULUM_LEVELS.find((l) => l.id === id);
}

export function checkFusionMatch(pair: FusionPair, a: string, b: string): boolean {
  return (pair.left === a && pair.right === b) || (pair.left === b && pair.right === a);
}

export function getItemsForAge(level: CurriculumLevel, age: AgeBand): CurriculumItem[] {
  return age === 'middle' ? level.items.slice(0, 4) : level.items;
}
