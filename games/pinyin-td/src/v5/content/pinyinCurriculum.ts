import type { AgeBand } from '../core/Save';
import type { ToneNumber } from '../learn/TonePath';

export type PhonemeCategory = 'initial' | 'final' | 'whole';
export type FinalKind = 'single' | 'compound' | 'nasal';

export interface PinyinPhoneme {
  id: string;
  glyph: string;
  spokenText: string;
  category: PhonemeCategory;
  finalKind?: FinalKind;
  unitId: number;
  sayAudio: string;
  rhymeAudio: string;
  rhymeText: string;
  motif: string;
  confusables: string[];
}

export interface PinyinUnitDef {
  id: number;
  badge: string;
  label: string;
  minAgeBand: AgeBand;
  phonemeIds: string[];
}

export interface WordSoundItem {
  id: string;
  phonemeId: string;
  unitId: number;
  word: string;
  artKey: string;
  promptAudio: string;
  sayAudio: string;
}

export interface CarriageChoice {
  label: string;
  rawFinal: string;
  audio: string;
}

export interface BlendItem {
  id: string;
  unitId: number;
  initial: string;
  medial?: string;
  final: string;
  tone: 1 | 2 | 3 | 4;
  markedFinal: string;
  syllable: string;
  markedSyllable: string;
  wordHint: string;
  artKey: string;
  initialAudio: string;
  medialAudio?: string;
  finalAudio: string;
  syllableAudio: string;
  wordAudio?: string;
  distractorFinals: CarriageChoice[];
  isJqxU?: boolean;
}

export interface WordTrainPair {
  id: string;
  word: string;
  artKey: string;
  wordAudio: string;
  parts: [BlendItem, BlendItem];
}

export interface ToneContrastVariant {
  tone: ToneNumber;
  marked: string;
  word: string;
  artKey: string;
  audioPath: string;
  wordAudio: string;
  wordText: string;
}

export interface ToneContrastGroup {
  id: string;
  baseSyllable: string;
  variants: ToneContrastVariant[];
}

const init = (
  glyph: string,
  unitId: number,
  motif: string,
  rhymeText: string,
  confusables: string[]
): PinyinPhoneme => ({
  id: `init_${glyph}`,
  glyph,
  spokenText: glyph,
  category: 'initial',
  unitId,
  sayAudio: `phonics/py_init_${glyph}.mp3`,
  rhymeAudio: `tts-v5/v5_py_rhyme_${glyph}.mp3`,
  rhymeText,
  motif,
  confusables,
});

const fin = (
  key: string,
  glyph: string,
  finalKind: FinalKind,
  unitId: number,
  motif: string,
  rhymeText: string,
  audioFile: string,
  confusables: string[]
): PinyinPhoneme => ({
  id: `fin_${key}`,
  glyph,
  spokenText: glyph,
  category: 'final',
  finalKind,
  unitId,
  sayAudio: `phonics/${audioFile}`,
  rhymeAudio: `tts-v5/v5_py_rhyme_${key}.mp3`,
  rhymeText,
  motif,
  confusables,
});

const whole = (
  glyph: string,
  motif: string,
  rhymeText: string,
  confusables: string[]
): PinyinPhoneme => ({
  id: `whole_${glyph}`,
  glyph,
  spokenText: glyph,
  category: 'whole',
  unitId: 7,
  sayAudio: `phonics/py_whole_${glyph}.mp3`,
  rhymeAudio: `tts-v5/v5_py_rhyme_${glyph}.mp3`,
  rhymeText,
  motif,
  confusables,
});

/**
 * Full 63-phoneme Mandarin Pinyin Curriculum (23 initials + 24 finals + 16 whole syllables).
 */
export const PINYIN_PHONEMES: PinyinPhoneme[] = [
  // Unit 1: 6 Single Finals (单韵母)
  fin('a', 'a', 'single', 1, 'mouth_open', '张大嘴巴 a a a，公鸡喔喔叫呀！', 'py_a.mp3', ['fin_o', 'fin_e']),
  fin('o', 'o', 'single', 1, 'rooster', '嘴巴圆圆 o o o，公鸡打鸣喔喔啼！', 'py_o.mp3', ['fin_a', 'fin_e']),
  fin('e', 'e', 'single', 1, 'goose', '嘴巴扁扁 e e e，白鹅游在水面上！', 'py_e.mp3', ['fin_o', 'fin_a']),
  fin('i', 'i', 'single', 1, 'clothes', '牙齿对齐 i i i，小小衣服真整齐！', 'py_i.mp3', ['fin_u', 'fin_v']),
  fin('u', 'u', 'single', 1, 'crow', '嘴巴翘起 u u u，小乌鸦在树上住！', 'py_u.mp3', ['fin_i', 'fin_v']),
  fin('v', 'ü', 'single', 1, 'fish_whistle', '嘴吹口哨 ü ü ü，小鱼吐泡真淘气！', 'py_v.mp3', ['fin_u', 'fin_i']),

  // Unit 2: Lip & Tongue Initials (b p m f, d t n l) + b/p/d/q & n/l contrast
  init('b', 2, 'radio_right_bottom', '右下半圆 b b b，拿着收音听广播！', ['init_d', 'init_p', 'init_q']),
  init('p', 2, 'bowl_right_top', '右上半圆 p p p，端起小盆来泼水！', ['init_q', 'init_b', 'init_d']),
  init('m', 2, 'twin_gates', '两个门洞 m m m，蒙上眼睛摸一摸！', ['init_n', 'init_f']),
  init('f', 2, 'cane_up', '一根拐杖 f f f，弯弯手杖真神气！', ['init_t', 'init_l']),
  init('d', 2, 'hoof_left_bottom', '左下半圆 d d d，小马跑步得得得！', ['init_b', 'init_q', 'init_p']),
  init('t', 2, 'umbrella_down', '伞柄朝下 t t t，小伞撑开遮雨滴！', ['init_f', 'init_l']),
  init('n', 2, 'single_gate', '一个门洞 n n n，小小拱门进门啦！', ['init_l', 'init_m']),
  init('l', 2, 'stick', '一根小棍 l l l，手里拿着小木棍！', ['init_n', 'init_t']),

  // Unit 3: Velar & Palatal Initials (g k h, j q x)
  init('g', 3, 'dove_9', '9字加弯 g g g，小白鸽子飞上天！', ['init_q', 'init_k']),
  init('k', 3, 'tadpole', '水草蝌蚪 k k k，小小蝌蚪摆尾巴！', ['init_h', 'init_g']),
  init('h', 3, 'chair', '一把椅子 h h h，坐在上面喝水啦！', ['init_n', 'init_k']),
  init('j', 3, 'rooster_dot', '竖弯加点 j j j，小小公鸡拍翅膀！', ['init_q', 'init_x']),
  init('q', 3, 'balloon_left_top', '左上半圆 q q q，彩色气球飞上天！', ['init_p', 'init_d', 'init_g']),
  init('x', 3, 'melon_x', '一个大叉 x x x，切开甜甜大西瓜！', ['init_j', 'init_q']),

  // Unit 4: Retroflex, Sibilant & Semivowel Initials (zh ch sh r, z c s, y w)
  init('zh', 4, 'curled_chair', '翘起舌尖 zh zh zh，坐着小椅织毛衣！', ['init_z', 'init_ch']),
  init('ch', 4, 'curled_eat', '翘起舌尖 ch ch ch，大口吃着甜果子！', ['init_c', 'init_zh']),
  init('sh', 4, 'curled_lion', '翘起舌尖 sh sh sh，森林里面小狮子！', ['init_s', 'init_r']),
  init('r', 4, 'sprout_sun', '翘起舌尖 r r r，红红太阳升起来！', ['init_l', 'init_sh']),
  init('z', 4, 'flat_write', '平舌写字 z z z，坐好写个数字二！', ['init_zh', 'init_c']),
  init('c', 4, 'flat_hedgehog', '平舌刺猬 c c c，背着苹果小刺猬！', ['init_ch', 'init_s']),
  init('s', 4, 'flat_silk', '平舌吐丝 s s s，春蚕宝宝吐银丝！', ['init_sh', 'init_c']),
  init('y', 4, 'fork_tree', '树杈大 y y y，像棵小树站得直！', ['init_w', 'fin_i']),
  init('w', 4, 'roof_w', '屋顶大 w w w，小鸟屋顶歇一歇！', ['init_y', 'fin_u']),

  // Unit 5: Compound & Special Finals (ai ei ui, ao ou iu, ie üe er)
  fin('ai', 'ai', 'compound', 5, 'slide_ai', 'a 滑向 i 变成 ai，挨着一起真亲密！', 'py_ai1.mp3', ['fin_ei', 'fin_ao']),
  fin('ei', 'ei', 'compound', 5, 'slide_ei', 'e 滑向 i 变成 ei，用力砍柴 ei ei ei！', 'py_ei1.mp3', ['fin_ie', 'fin_ai']),
  fin('ui', 'ui', 'compound', 5, 'scarf', 'u 滑向 i 变成 ui，戴上温暖小围巾！', 'py_ui1.mp3', ['fin_iu', 'fin_ei']),
  fin('ao', 'ao', 'compound', 5, 'coat', 'a 滑向 o 变成 ao，穿好厚厚棉袄啦！', 'py_ao1.mp3', ['fin_ou', 'fin_ai']),
  fin('ou', 'ou', 'compound', 5, 'lotus', 'o 滑向 u 变成 ou，水中漂着小莲藕！', 'py_ou1.mp3', ['fin_ao', 'fin_iu']),
  fin('iu', 'iu', 'compound', 5, 'mailbox', 'i 滑向 u 变成 iu，邮筒里面寄信件！', 'py_iu1.mp3', ['fin_ui', 'fin_ou']),
  fin('ie', 'ie', 'compound', 5, 'leaf', 'i 滑向 e 变成 ie，绿绿树叶随风飘！', 'py_ie1.mp3', ['fin_ei', 'fin_ve']),
  fin('ve', 'üe', 'compound', 5, 'crescent', 'ü 滑向 e 变成 üe，弯弯月亮挂天边！', 'py_ve1.mp3', ['fin_ie', 'fin_v']),
  fin('er', 'er', 'compound', 5, 'ear', '特殊韵母 er er er，摸摸小小两只耳！', 'py_er2.mp3', ['fin_e', 'fin_en']),

  // Unit 6: Front & Back Nasal Finals (an en in un ün vs ang eng ing ong)
  fin('an', 'an', 'nasal', 6, 'gate_arch', '前鼻音 an an an，雄伟天安门前看！', 'py_an1.mp3', ['fin_ang', 'fin_en']),
  fin('en', 'en', 'nasal', 6, 'doorbell', '前鼻音 en en en，轻轻摁响小门铃！', 'py_en1.mp3', ['fin_eng', 'fin_an']),
  fin('in', 'in', 'nasal', 6, 'drink', '前鼻音 in in in，喝口饮料凉丝丝！', 'py_in1.mp3', ['fin_ing', 'fin_un']),
  fin('un', 'un', 'nasal', 6, 'warm_cup', '前鼻音 un un un，温温热热喝汤啦！', 'py_un1.mp3', ['fin_vn', 'fin_ong']),
  fin('vn', 'ün', 'nasal', 6, 'cloud', '前鼻音 ün ün ün，软软飘着小白云！', 'py_vn1.mp3', ['fin_un', 'fin_in']),
  fin('ang', 'ang', 'nasal', 6, 'sun_bright', '后鼻音 ang ang ang，太阳晒得亮堂堂！', 'py_ang1.mp3', ['fin_an', 'fin_eng']),
  fin('eng', 'eng', 'nasal', 6, 'lamp', '后鼻音 eng eng eng，小小台灯放光芒！', 'py_eng1.mp3', ['fin_en', 'fin_ang']),
  fin('ing', 'ing', 'nasal', 6, 'eagle', '后鼻音 ing ing ing，老鹰展翅飞得高！', 'py_ing1.mp3', ['fin_in', 'fin_ong']),
  fin('ong', 'ong', 'nasal', 6, 'clock', '后鼻音 ong ong ong，叮咚响起小闹钟！', 'py_ong1.mp3', ['fin_un', 'fin_eng']),

  // Unit 7: 16 Whole Syllables (整体认读音节)
  whole('zhi', 'curled_chair', '整体认读 zhi zhi zhi，直接读出不用拼！', ['whole_zi', 'whole_chi']),
  whole('chi', 'curled_eat', '整体认读 chi chi chi，大口吃着脆苹果！', ['whole_ci', 'whole_shi']),
  whole('shi', 'curled_lion', '整体认读 shi shi shi，森林威风小狮子！', ['whole_si', 'whole_ri']),
  whole('ri', 'sprout_sun', '整体认读 ri ri ri，红红太阳晒大地！', ['whole_shi', 'whole_zi']),
  whole('zi', 'flat_write', '整体认读 zi zi zi，写完汉字笑眯眯！', ['whole_zhi', 'whole_ci']),
  whole('ci', 'flat_hedgehog', '整体认读 ci ci ci，圆滚滚的小刺猬！', ['whole_chi', 'whole_si']),
  whole('si', 'flat_silk', '整体认读 si si si，蚕宝宝呀吐长丝！', ['whole_shi', 'whole_zi']),
  whole('yi', 'clothes', '整体认读 yi yi yi，穿好整洁新衣裳！', ['whole_wu', 'whole_yu']),
  whole('wu', 'house', '整体认读 wu wu wu，暖暖木头小房屋！', ['whole_yi', 'whole_yu']),
  whole('yu', 'fish_whistle', '整体认读 yu yu yu，快乐游着小金鱼！', ['whole_wu', 'whole_yue']),
  whole('ye', 'leaf', '整体认读 ye ye ye，大大椰子树叶飘！', ['whole_yue', 'whole_yi']),
  whole('yue', 'crescent', '整体认读 yue yue yue，月亮弯弯像小船！', ['whole_ye', 'whole_yuan']),
  whole('yuan', 'balloon_round', '整体认读 yuan yuan yuan，圆圆气球飘上天！', ['whole_yue', 'whole_yun']),
  whole('yin', 'drink', '整体认读 yin yin yin，树下乘凉绿荫荫！', ['whole_ying', 'whole_yun']),
  whole('yun', 'cloud', '整体认读 yun yun yun，蓝天飘着棉花云！', ['whole_yin', 'whole_yu']),
  whole('ying', 'eagle', '整体认读 ying ying ying，老鹰飞过蓝蓝天！', ['whole_yin', 'whole_yun']),
];

export const PHONEME_BY_ID: Record<string, PinyinPhoneme> = Object.fromEntries(
  PINYIN_PHONEMES.map((p) => [p.id, p])
);

export const PINYIN_UNITS: PinyinUnitDef[] = [
  {
    id: 1,
    badge: 'a o e',
    label: '单元 1 · 单韵母乐园',
    minAgeBand: '3-4',
    phonemeIds: ['fin_a', 'fin_o', 'fin_e', 'fin_i', 'fin_u', 'fin_v'],
  },
  {
    id: 2,
    badge: 'b p d q',
    label: '单元 2 · 唇舌声母与防混',
    minAgeBand: '3-4',
    phonemeIds: ['init_b', 'init_p', 'init_m', 'init_f', 'init_d', 'init_t', 'init_n', 'init_l'],
  },
  {
    id: 3,
    badge: 'g k j q',
    label: '单元 3 · 舌根与舌面音',
    minAgeBand: '3-4',
    phonemeIds: ['init_g', 'init_k', 'init_h', 'init_j', 'init_q', 'init_x'],
  },
  {
    id: 4,
    badge: 'zh z y',
    label: '单元 4 · 平翘舌与 y w',
    minAgeBand: '4-5',
    phonemeIds: ['init_zh', 'init_ch', 'init_sh', 'init_r', 'init_z', 'init_c', 'init_s', 'init_y', 'init_w'],
  },
  {
    id: 5,
    badge: 'ai ui ao',
    label: '单元 5 · 复韵母滑梯家族',
    minAgeBand: '4-5',
    phonemeIds: ['fin_ai', 'fin_ei', 'fin_ui', 'fin_ao', 'fin_ou', 'fin_iu', 'fin_ie', 'fin_ve', 'fin_er'],
  },
  {
    id: 6,
    badge: 'an ang',
    label: '单元 6 · 前后鼻韵母',
    minAgeBand: '5-6',
    phonemeIds: ['fin_an', 'fin_en', 'fin_in', 'fin_un', 'fin_vn', 'fin_ang', 'fin_eng', 'fin_ing', 'fin_ong'],
  },
  {
    id: 7,
    badge: 'zhi yi',
    label: '单元 7 · 整体认读 16 音节',
    minAgeBand: '4-5',
    phonemeIds: [
      'whole_zhi', 'whole_chi', 'whole_shi', 'whole_ri', 'whole_zi', 'whole_ci', 'whole_si',
      'whole_yi', 'whole_wu', 'whole_yu', 'whole_ye', 'whole_yue', 'whole_yuan', 'whole_yin', 'whole_yun', 'whole_ying',
    ],
  },
  {
    id: 8,
    badge: 'b+a jū',
    label: '单元 8 · 两拼与 ü 去点魔法',
    minAgeBand: '3-4',
    phonemeIds: ['init_b', 'init_m', 'init_d', 'init_t', 'init_j', 'init_q', 'init_x'],
  },
  {
    id: 9,
    badge: 'g-u-a',
    label: '单元 9 · 三拼音节大火箭',
    minAgeBand: '5-6',
    phonemeIds: ['init_g', 'init_k', 'init_h', 'init_j', 'init_q', 'init_x', 'init_d', 'init_l'],
  },
];

export const WORD_SOUND_ITEMS: WordSoundItem[] = [
  { id: 'ws_wave', phonemeId: 'init_b', unitId: 2, word: '波浪', artKey: 'tr_wave', promptAudio: 'tts-v5/v5_py_find_wave.mp3', sayAudio: 'phonics/py_init_b.mp3' },
  { id: 'ws_apple', phonemeId: 'init_p', unitId: 2, word: '苹果', artKey: 'food_apple', promptAudio: 'tts-v5/v5_py_find_apple.mp3', sayAudio: 'phonics/py_init_p.mp3' },
  { id: 'ws_grape', phonemeId: 'init_p', unitId: 2, word: '葡萄', artKey: 'food_grape', promptAudio: 'tts-v5/v5_py_find_grape.mp3', sayAudio: 'phonics/py_init_p.mp3' },
  { id: 'ws_horse', phonemeId: 'init_m', unitId: 2, word: '小马', artKey: 'hz_horse', promptAudio: 'tts-v5/v5_py_find_horse.mp3', sayAudio: 'phonics/py_init_m.mp3' },
  { id: 'ws_cat', phonemeId: 'init_m', unitId: 2, word: '小猫', artKey: 'sticker_cat', promptAudio: 'tts-v5/v5_py_find_cat.mp3', sayAudio: 'phonics/py_init_m.mp3' },
  { id: 'ws_house', phonemeId: 'init_f', unitId: 2, word: '房子', artKey: 'prop_house', promptAudio: 'tts-v5/v5_py_find_house.mp3', sayAudio: 'phonics/py_init_f.mp3' },
  { id: 'ws_rabbit', phonemeId: 'init_t', unitId: 2, word: '兔子', artKey: 'sticker_rabbit', promptAudio: 'tts-v5/v5_py_find_rabbit.mp3', sayAudio: 'phonics/py_init_t.mp3' },
  { id: 'ws_peach', phonemeId: 'init_t', unitId: 2, word: '桃子', artKey: 'food_peach', promptAudio: 'tts-v5/v5_py_find_peach.mp3', sayAudio: 'phonics/py_init_t.mp3' },
  { id: 'ws_pear', phonemeId: 'init_l', unitId: 2, word: '梨子', artKey: 'food_pear', promptAudio: 'tts-v5/v5_py_find_pear.mp3', sayAudio: 'phonics/py_init_l.mp3' },
  { id: 'ws_dog', phonemeId: 'init_g', unitId: 3, word: '小狗', artKey: 'sticker_dog', promptAudio: 'tts-v5/v5_py_find_dog.mp3', sayAudio: 'phonics/py_init_g.mp3' },
  { id: 'ws_drum', phonemeId: 'init_g', unitId: 3, word: '小鼓', artKey: 'tr_drum', promptAudio: 'tts-v5/v5_py_find_drum.mp3', sayAudio: 'phonics/py_init_g.mp3' },
  { id: 'ws_carrot', phonemeId: 'init_h', unitId: 3, word: '胡萝卜', artKey: 'food_carrot', promptAudio: 'tts-v5/v5_py_find_carrot.mp3', sayAudio: 'phonics/py_init_h.mp3' },
  { id: 'ws_flower', phonemeId: 'init_h', unitId: 3, word: '花朵', artKey: 'tr_flower', promptAudio: 'tts-v5/v5_py_find_flower.mp3', sayAudio: 'phonics/py_init_h.mp3' },
  { id: 'ws_fire', phonemeId: 'init_h', unitId: 3, word: '火苗', artKey: 'hz_fire', promptAudio: 'tts-v5/v5_py_find_fire.mp3', sayAudio: 'phonics/py_init_h.mp3' },
  { id: 'ws_chick', phonemeId: 'init_j', unitId: 3, word: '小鸡', artKey: 'hz_chick', promptAudio: 'tts-v5/v5_py_find_chick.mp3', sayAudio: 'phonics/py_init_j.mp3' },
  { id: 'ws_watermelon', phonemeId: 'init_x', unitId: 3, word: '西瓜', artKey: 'food_watermelon', promptAudio: 'tts-v5/v5_py_find_watermelon.mp3', sayAudio: 'phonics/py_init_x.mp3' },
  { id: 'ws_star', phonemeId: 'init_x', unitId: 3, word: '星星', artKey: 'sticker_star', promptAudio: 'tts-v5/v5_py_find_star.mp3', sayAudio: 'phonics/py_init_x.mp3' },
  { id: 'ws_mountain', phonemeId: 'init_sh', unitId: 4, word: '大山', artKey: 'hz_mountain', promptAudio: 'tts-v5/v5_py_find_mountain.mp3', sayAudio: 'phonics/py_init_sh.mp3' },
  { id: 'ws_water', phonemeId: 'init_sh', unitId: 4, word: '水滴', artKey: 'hz_water', promptAudio: 'tts-v5/v5_py_find_water.mp3', sayAudio: 'phonics/py_init_sh.mp3' },
  { id: 'ws_strawberry', phonemeId: 'init_c', unitId: 4, word: '草莓', artKey: 'food_strawberry', promptAudio: 'tts-v5/v5_py_find_strawberry.mp3', sayAudio: 'phonics/py_init_c.mp3' },
  { id: 'ws_duck', phonemeId: 'init_y', unitId: 4, word: '小鸭', artKey: 'sticker_duck', promptAudio: 'tts-v5/v5_py_find_duck.mp3', sayAudio: 'phonics/py_init_y.mp3' },
  { id: 'ws_moon', phonemeId: 'whole_yue', unitId: 7, word: '月亮', artKey: 'hz_moon', promptAudio: 'tts-v5/v5_py_find_moon.mp3', sayAudio: 'phonics/py_whole_yue.mp3' },
  { id: 'ws_cloud', phonemeId: 'whole_yun', unitId: 7, word: '白云', artKey: 'prop_cloud', promptAudio: 'tts-v5/v5_py_find_cloud.mp3', sayAudio: 'phonics/py_whole_yun.mp3' },
  { id: 'ws_sun', phonemeId: 'whole_ri', unitId: 7, word: '太阳', artKey: 'hz_sun', promptAudio: 'tts-v5/v5_py_find_sun.mp3', sayAudio: 'phonics/py_whole_ri.mp3' },
];

const MARKED_VOWEL_MAP: Record<string, [string, string, string, string]> = {
  a: ['ā', 'á', 'ǎ', 'à'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
  ai: ['āi', 'ái', 'ǎi', 'ài'],
  ei: ['ēi', 'éi', 'ěi', 'èi'],
  ui: ['uī', 'uí', 'uǐ', 'uì'],
  ao: ['āo', 'áo', 'ǎo', 'ào'],
  ou: ['ōu', 'óu', 'ǒu', 'òu'],
  iu: ['iū', 'iú', 'iǔ', 'iù'],
  ie: ['iē', 'ié', 'iě', 'iè'],
  üe: ['üē', 'üé', 'üě', 'üè'],
  an: ['ān', 'án', 'ǎn', 'àn'],
  en: ['ēn', 'én', 'ěn', 'èn'],
  in: ['īn', 'ín', 'ǐn', 'ìn'],
  un: ['ūn', 'ún', 'ǔn', 'ùn'],
  ün: ['ǖn', 'ǘn', 'ǚn', 'ǜn'],
  ang: ['āng', 'áng', 'ǎng', 'àng'],
  eng: ['ēng', 'éng', 'ěng', 'èng'],
  ing: ['īng', 'íng', 'ǐng', 'ìng'],
  ua: ['uā', 'uá', 'uǎ', 'uà'],
  uo: ['uō', 'uó', 'uǒ', 'uò'],
  ia: ['iā', 'iá', 'iǎ', 'ià'],
  iao: ['iāo', 'iáo', 'iǎo', 'iào'],
  uai: ['uāi', 'uái', 'uǎi', 'uài'],
  uan: ['uān', 'uán', 'uǎn', 'uàn'],
  uang: ['uāng', 'uáng', 'uǎng', 'uàng'],
};

function audioKeyForBaseFinal(base: string): string {
  if (base === 'ü') return 'v';
  if (base === 'üe') return 've';
  if (base === 'ün') return 'vn';
  return base;
}

export function markedToneFinal(base: string, tone: 1 | 2 | 3 | 4): string {
  const row = MARKED_VOWEL_MAP[base];
  return row ? row[tone - 1]! : base;
}

export function toneMatchedFinalAudio(base: string, tone: 1 | 2 | 3 | 4): string {
  const k = audioKeyForBaseFinal(base);
  return `phonics/py_${k}${tone}.mp3`;
}

const makeChoice = (rawFinal: string, tone: 1 | 2 | 3 | 4): CarriageChoice => ({
  label: markedToneFinal(rawFinal, tone),
  rawFinal,
  audio: toneMatchedFinalAudio(rawFinal, tone),
});

const two = (
  initial: string,
  final: string,
  tone: 1 | 2 | 3 | 4,
  markedSyllable: string,
  wordHint: string,
  artKey: string,
  distractors: string[],
  opts?: { wordAudio?: string; syllableFile?: string }
): BlendItem => {
  const isJqxU = (initial === 'j' || initial === 'q' || initial === 'x') && final === 'ü';
  const sylBase = isJqxU ? `${initial}u` : final === 'ü' ? `${initial}v` : `${initial}${final}`;
  const sylAudioFile = opts?.syllableFile ?? `py_${sylBase}${tone}.mp3`;
  return {
    id: `blend_${sylBase}${tone}`,
    unitId: 8,
    initial,
    final,
    tone,
    markedFinal: markedToneFinal(final, tone),
    syllable: isJqxU ? `${initial}u` : `${initial}${final}`,
    markedSyllable,
    wordHint,
    artKey,
    initialAudio: `phonics/py_init_${initial}.mp3`,
    finalAudio: toneMatchedFinalAudio(final, tone),
    syllableAudio: `phonics/${sylAudioFile}`,
    wordAudio: opts?.wordAudio,
    distractorFinals: distractors.map((d) => makeChoice(d, tone)),
    isJqxU,
  };
};

const three = (
  initial: string,
  medial: string,
  final: string,
  tone: 1 | 2 | 3 | 4,
  markedSyllable: string,
  wordHint: string,
  artKey: string,
  distractors: string[],
  wordAudio?: string
): BlendItem => {
  const syl = `${initial}${medial}${final}`;
  return {
    id: `blend3_${syl}${tone}`,
    unitId: 9,
    initial,
    medial,
    final,
    tone,
    markedFinal: markedToneFinal(final, tone),
    syllable: syl,
    markedSyllable,
    wordHint,
    artKey,
    initialAudio: `phonics/py_init_${initial}.mp3`,
    medialAudio: toneMatchedFinalAudio(medial, 1),
    finalAudio: toneMatchedFinalAudio(final, tone),
    syllableAudio: `phonics/py_${syl}${tone}.mp3`,
    wordAudio,
    distractorFinals: distractors.map((d) => makeChoice(d, tone)),
  };
};

/** 30 rich two-letter blending syllables including compound/nasal finals & j/q/x+ü rule items. */
export const TWO_LETTER_BLENDS: BlendItem[] = [
  two('b', 'o', 1, 'bō', '波浪', 'tr_wave', ['a', 'i']),
  two('b', 'a', 1, 'bā', '八颗星', 'sticker_star', ['o', 'u'], { wordAudio: 'tts-v5/v5_py_word_ba1.mp3' }),
  two('b', 'a', 4, 'bà', '爸爸', 'hz_person', ['o', 'i']),
  two('b', 'i', 3, 'bǐ', '画笔', 'prop_brush', ['a', 'u']),
  two('p', 'o', 1, 'pō', '泼水', 'hz_water', ['a', 'e']),
  two('p', 'a', 2, 'pá', '爬山', 'hz_mountain', ['o', 'u']),
  two('p', 'u', 2, 'pú', '葡萄', 'food_grape', ['a', 'o']),
  two('m', 'a', 1, 'mā', '妈妈', 'hz_person', ['o', 'i'], { wordAudio: 'tts-v5/v5_py_word_ma1.mp3' }),
  two('m', 'a', 3, 'mǎ', '小马', 'hz_horse', ['o', 'i'], { wordAudio: 'tts-v5/v5_py_word_ma3.mp3' }),
  two('m', 'o', 2, 'mó', '蘑菇', 'tr_mushroom', ['a', 'u']),
  two('m', 'u', 4, 'mù', '大树', 'hz_tree', ['a', 'o']),
  two('m', 'ao', 1, 'māo', '小猫', 'sticker_cat', ['ou', 'ai']),
  two('f', 'a', 1, 'fā', '发芽', 'hz_seedling', ['o', 'u']),
  two('f', 'ei', 1, 'fēi', '蝴蝶飞', 'sticker_butterfly', ['ai', 'ui']),
  two('d', 'a', 4, 'dà', '大象', 'hz_elephant', ['e', 'i']),
  two('d', 'an', 4, 'dàn', '鸡蛋', 'food_egg', ['en', 'ang']),
  two('t', 'ao', 2, 'táo', '桃子', 'food_peach', ['ou', 'ao']),
  two('t', 'u', 4, 'tù', '兔子', 'sticker_rabbit', ['a', 'o'], { wordAudio: 'tts-v5/v5_py_word_tu4.mp3' }),
  two('n', 'i', 3, 'nǐ', '你好', 'hz_person', ['a', 'u']),
  two('n', 'ü', 3, 'nǚ', '女孩', 'hz_person', ['u', 'i'], { syllableFile: 'py_nv3.mp3' }),
  two('l', 'i', 2, 'lí', '梨子', 'food_pear', ['a', 'o']),
  two('l', 'ü', 4, 'lǜ', '绿芽', 'hz_seedling', ['u', 'i'], { syllableFile: 'py_lv4.mp3' }),
  two('g', 'u', 3, 'gǔ', '小鼓', 'tr_drum', ['a', 'e']),
  two('g', 'ou', 3, 'gǒu', '小狗', 'sticker_dog', ['ao', 'iu']),
  two('k', 'ou', 3, 'kǒu', '嘴巴', 'hz_mouth', ['ao', 'u']),
  two('h', 'u', 2, 'hú', '狐狸', 'prop_fox', ['a', 'o']),
  two('j', 'i', 1, 'jī', '小鸡', 'hz_chick', ['a', 'u']),
  two('j', 'ü', 2, 'jú', '橘子', 'food_orange', ['u', 'i'], { wordAudio: 'tts-v5/v5_py_word_ju2.mp3' }),
  two('q', 'i', 1, 'qī', '七色彩虹', 'sticker_rainbow', ['a', 'o']),
  two('q', 'ü', 1, 'qū', '弯弯小曲', 'tr_music', ['u', 'i']),
  two('x', 'i', 1, 'xī', '西瓜', 'food_watermelon', ['a', 'u']),
  two('x', 'ü', 1, 'xū', '小胡须', 'sticker_cat', ['u', 'i']),
  two('x', 'ing', 1, 'xīng', '星星', 'sticker_star', ['in', 'ang']),
  two('sh', 'ui', 3, 'shuǐ', '小水滴', 'hz_water', ['ai', 'ei']),
  two('sh', 'an', 1, 'shān', '大山', 'hz_mountain', ['ang', 'en']),
  two('c', 'ao', 3, 'cǎo', '草莓', 'food_strawberry', ['ou', 'ai']),
];

/** 12 three-letter blending syllables (声母 + 介母 + 韵母). */
export const THREE_LETTER_BLENDS: BlendItem[] = [
  three('g', 'u', 'a', 1, 'guā', '西瓜', 'food_watermelon', ['o', 'e'], 'tts-v5/v5_py_word_gua1.mp3'),
  three('g', 'u', 'o', 3, 'guǒ', '苹果', 'food_apple', ['a', 'e'], 'tts-v5/v5_py_word_guo3.mp3'),
  three('h', 'u', 'a', 1, 'huā', '花朵', 'tr_flower', ['o', 'e'], 'tts-v5/v5_py_word_hua1.mp3'),
  three('k', 'u', 'a', 1, 'kuā', '夸夸你', 'sticker_star', ['o', 'e']),
  three('d', 'u', 'o', 3, 'duǒ', '小花朵', 'tr_flower', ['a', 'u'], 'tts-v5/v5_py_word_duo3.mp3'),
  three('t', 'u', 'o', 1, 'tuō', '拖过来', 'tr_wave', ['a', 'u']),
  three('l', 'u', 'o', 2, 'luó', '胡萝卜', 'food_carrot', ['a', 'e'], 'tts-v5/v5_py_word_luo2.mp3'),
  three('j', 'i', 'a', 1, 'jiā', '温馨的家', 'prop_house', ['o', 'e'], 'tts-v5/v5_py_word_jia1.mp3'),
  three('q', 'i', 'a', 1, 'qiā', '掐一朵', 'tr_flower', ['o', 'u']),
  three('q', 'i', 'ao', 2, 'qiáo', '小木桥', 'hz_mountain', ['ou', 'iu']),
  three('x', 'i', 'a', 1, 'xiā', '水里玩', 'hz_water', ['o', 'e']),
  three('x', 'i', 'ao', 3, 'xiǎo', '小鸡', 'hz_chick', ['ou', 'ao'], 'tts-v5/v5_py_word_xiao3.mp3'),
];

/** Multi-syllable word train pairs for TrainBlend Phase 3 climax. */
export const WORD_TRAIN_PAIRS: WordTrainPair[] = [
  {
    id: 'wp_muma',
    word: '木马',
    artKey: 'hz_horse',
    wordAudio: 'tts-v5/v5_hz_ma.mp3',
    parts: [
      two('m', 'u', 4, 'mù', '木', 'hz_tree', ['a', 'o']),
      two('m', 'a', 3, 'mǎ', '马', 'hz_horse', ['o', 'i']),
    ],
  },
  {
    id: 'wp_dashan',
    word: '大山',
    artKey: 'hz_mountain',
    wordAudio: 'tts-v5/v5_hz_shan.mp3',
    parts: [
      two('d', 'a', 4, 'dà', '大', 'hz_elephant', ['e', 'i']),
      two('sh', 'an', 1, 'shān', '山', 'hz_mountain', ['ang', 'en']),
    ],
  },
  {
    id: 'wp_xigua',
    word: '西瓜',
    artKey: 'food_watermelon',
    wordAudio: 'tts-v5/v5_food_watermelon.mp3',
    parts: [
      two('x', 'i', 1, 'xī', '西', 'food_watermelon', ['a', 'u']),
      three('g', 'u', 'a', 1, 'guā', '瓜', 'food_watermelon', ['o', 'e']),
    ],
  },
  {
    id: 'wp_xiaoma',
    word: '小马',
    artKey: 'hz_horse',
    wordAudio: 'tts-v5/v5_py_word_ma3.mp3',
    parts: [
      three('x', 'i', 'ao', 3, 'xiǎo', '小', 'hz_chick', ['ou', 'ao']),
      two('m', 'a', 3, 'mǎ', '马', 'hz_horse', ['o', 'i']),
    ],
  },
  {
    id: 'wp_luobo',
    word: '萝卜',
    artKey: 'food_carrot',
    wordAudio: 'tts-v5/v5_food_carrot.mp3',
    parts: [
      three('l', 'u', 'o', 2, 'luó', '萝', 'food_carrot', ['a', 'e']),
      two('b', 'o', 1, 'bo', '卜', 'food_carrot', ['a', 'i']),
    ],
  },
  {
    id: 'wp_huaduo',
    word: '花朵',
    artKey: 'tr_flower',
    wordAudio: 'tts-v5/v5_py_word_hua1.mp3',
    parts: [
      three('h', 'u', 'a', 1, 'huā', '花', 'tr_flower', ['o', 'e']),
      three('d', 'u', 'o', 3, 'duǒ', '朵', 'tr_flower', ['a', 'u']),
    ],
  },
];

/** Homophone tone-contrast pairs showing how tone shifts real Chinese word meaning! */
export const TONE_CONTRAST_GROUPS: ToneContrastGroup[] = [
  {
    id: 'tc_ma',
    baseSyllable: 'ma',
    variants: [
      { tone: 1, marked: 'mā', word: '妈妈', artKey: 'hz_person', audioPath: 'phonics/py_ma1.mp3', wordAudio: 'tts-v5/v5_py_word_ma1.mp3', wordText: 'mā，亲爱的妈妈！' },
      { tone: 3, marked: 'mǎ', word: '小马', artKey: 'hz_horse', audioPath: 'phonics/py_ma3.mp3', wordAudio: 'tts-v5/v5_py_word_ma3.mp3', wordText: 'mǎ，哒哒跑的小马！' },
    ],
  },
  {
    id: 'tc_ba',
    baseSyllable: 'ba',
    variants: [
      { tone: 1, marked: 'bā', word: '八颗星', artKey: 'sticker_star', audioPath: 'phonics/py_ba1.mp3', wordAudio: 'tts-v5/v5_py_word_ba1.mp3', wordText: 'bā，八颗亮晶晶的星星！' },
      { tone: 2, marked: 'bá', word: '拔萝卜', artKey: 'food_carrot', audioPath: 'phonics/py_ba2.mp3', wordAudio: 'tts-v5/v5_py_word_ba2.mp3', wordText: 'bá，用力拔起大萝卜！' },
    ],
  },
  {
    id: 'tc_tu',
    baseSyllable: 'tu',
    variants: [
      { tone: 3, marked: 'tǔ', word: '泥土', artKey: 'hz_seedling', audioPath: 'phonics/py_tu3.mp3', wordAudio: 'tts-v5/v5_py_word_tu3.mp3', wordText: 'tǔ，泥土里长出嫩芽！' },
      { tone: 4, marked: 'tù', word: '兔子', artKey: 'sticker_rabbit', audioPath: 'phonics/py_tu4.mp3', wordAudio: 'tts-v5/v5_py_word_tu4.mp3', wordText: 'tù，蹦蹦跳的小兔子！' },
    ],
  },
  {
    id: 'tc_yi',
    baseSyllable: 'yi',
    variants: [
      { tone: 1, marked: 'yī', word: '衣服', artKey: 'sticker_bear', audioPath: 'phonics/py_i1.mp3', wordAudio: 'tts-v5/v5_py_word_yi1.mp3', wordText: 'yī，漂漂亮亮的新衣服！' },
      { tone: 3, marked: 'yǐ', word: '椅子', artKey: 'prop_house', audioPath: 'phonics/py_i3.mp3', wordAudio: 'tts-v5/v5_py_word_yi3.mp3', wordText: 'yǐ，舒服坐着的小椅子！' },
    ],
  },
];
