import { AGE_PROFILES, type AgeBand } from './SaveStore';

export type SubjectKey = 'pinyin' | 'hanzi' | 'english' | 'arcade';
export type SceneKey =
  | 'defense'
  | 'slice'
  | 'hanzi'
  | 'catch'
  | 'tone'
  | 'whack'
  | 'memory'
  | 'shadow'
  | 'bubble';

export interface FusionPair {
  left: string;
  right: string;
  result: string;
  meaning?: string;
  illustrationId: string;
  leftAudioId?: string;
  rightAudioId?: string;
}

export interface CurriculumItem {
  id: string;
  kind: 'fusion' | 'choice' | 'hanzi' | 'catch' | 'tone' | 'count' | 'whack' | 'memory' | 'shadow' | 'bubble';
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
  clueText?: string;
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

const TOKEN_AUDIO_MAP: Record<string, string> = {
  b: 'phonics_py_init_b',
  p: 'phonics_py_init_p',
  m: 'phonics_py_init_m',
  f: 'phonics_py_init_f',
  d: 'phonics_py_init_d',
  t: 'phonics_py_init_t',
  n: 'phonics_py_init_n',
  l: 'phonics_py_init_l',
  g: 'phonics_py_init_g',
  k: 'phonics_py_init_k',
  h: 'phonics_py_init_h',
  j: 'phonics_py_init_j',
  q: 'phonics_py_init_q',
  x: 'phonics_py_init_x',
  a: 'phonics_py_a1',
  ā: 'phonics_py_a1',
  á: 'phonics_py_a2',
  ǎ: 'phonics_py_a3',
  à: 'phonics_py_a4',
  o: 'phonics_py_o1',
  ō: 'phonics_py_o1',
  e: 'phonics_py_e1',
  ē: 'phonics_py_e1',
  i: 'phonics_py_i1',
  ī: 'phonics_py_i1',
  u: 'phonics_py_u1',
  ū: 'phonics_py_u1',
  ü: 'phonics_py_v1',
  ǖ: 'phonics_py_v1',
  uā: 'phonics_py_wa1',
  uō: 'phonics_py_o1',
  iā: 'phonics_py_a1',
  ai: 'phonics_py_ai1',
  ei: 'phonics_py_ei1',
  ao: 'phonics_py_ao1',
  ou: 'phonics_py_ou1',
  bā: 'phonics_py_ba1',
  mā: 'phonics_py_ma1',
  pā: 'phonics_py_pa1',
  bō: 'phonics_py_bo1',
  fā: 'phonics_py_fa1',
  dā: 'phonics_py_da1',
  tā: 'phonics_py_ta1',
  nī: 'phonics_py_ni1',
  guā: 'phonics_py_gua1',
  huā: 'phonics_py_hua1',
  '氵': 'phonics_hz_rad_shui',
  青: 'phonics_hz_qing',
  日: 'phonics_hz_ri',
  月: 'phonics_hz_yue',
  水: 'phonics_hz_shui',
  山: 'phonics_hz_shan',
  火: 'phonics_hz_huo',
  木: 'phonics_hz_mu',
  口: 'phonics_hz_kou',
  人: 'phonics_hz_ren',
  大: 'phonics_hz_da',
  小: 'phonics_hz_xiao',
  上: 'phonics_hz_shang',
  下: 'phonics_hz_xia',
  天: 'phonics_hz_tian',
  土: 'phonics_hz_tu',
  云: 'phonics_hz_yun',
  雨: 'phonics_hz_yu',
  子: 'phonics_hz_rad_zi',
  女: 'phonics_hz_rad_nv',
  马: 'phonics_hz_rad_ma',
  鱼: 'phonics_hz_rad_yu',
  羊: 'phonics_hz_rad_yang',
  清: 'phonics_hz_qing',
  明: 'phonics_hz_ming',
  李: 'phonics_hz_li',
  妈: 'phonics_hz_ma',
  林: 'phonics_hz_lin',
  好: 'phonics_hz_hao',
  鲜: 'phonics_hz_xian',
  c: 'phonics_en_ph_c',
  s: 'phonics_en_ph_s',
  at: 'phonics_en_ph_at',
  og: 'phonics_en_ph_og',
  un: 'phonics_en_ph_un',
  ed: 'phonics_en_ph_ed',
  A: 'phonics_en_A',
  B: 'phonics_en_B',
  C: 'phonics_en_C',
  D: 'phonics_en_D',
  E: 'phonics_en_E',
  F: 'phonics_en_F',
  G: 'phonics_en_G',
  H: 'phonics_en_H',
  apple: 'phonics_en_apple',
  banana: 'phonics_en_banana',
  cat: 'phonics_en_cat',
  dog: 'phonics_en_dog',
  fish: 'phonics_en_fish',
  sun: 'phonics_en_sun',
  bed: 'phonics_en_bed',
  egg: 'phonics_en_egg',
  bear: 'phonics_en_bear',
  duck: 'phonics_en_duck',
  pig: 'phonics_en_pig',
  frog: 'phonics_en_frog',
  rabbit: 'phonics_en_rabbit',
  star: 'phonics_en_star',
  red: 'phonics_en_red',
  blue: 'phonics_en_blue',
  green: 'phonics_en_green',
  小猫: 'q_name_cat',
  小狗: 'q_name_dog',
  小鸭: 'q_name_duck',
  青蛙: 'q_name_frog',
  小猪: 'q_name_pig',
  小兔: 'q_name_rabbit',
  小鱼: 'q_name_fish',
  小熊: 'q_name_bear',
  太阳: 'phonics_hz_ri',
  月亮: 'phonics_hz_yue',
  山峰: 'phonics_hz_shan',
  流水: 'phonics_hz_shui',
  火焰: 'phonics_hz_huo',
  大树: 'phonics_hz_mu',
};

/** Resolve an exact audio manifest ID for a single phoneme, radical, English chunk, or word token. */
export function resolveTokenAudioId(token: string, item?: CurriculumItem): string | undefined {
  if (token === item?.targetValue) return item.targetAudioId;
  if (token === item?.fusion?.left && item.fusion.leftAudioId) return item.fusion.leftAudioId;
  if (token === item?.fusion?.right && item.fusion.rightAudioId) return item.fusion.rightAudioId;
  return TOKEN_AUDIO_MAP[token];
}

export const CURRICULUM_HANZI_CHARS = [
  '日', '月', '水', '火', '山', '木', '口', '人', '田', '土',
  '大', '小', '上', '下', '天', '地', '云', '雨', '风', '花', '鸟', '鱼',
  '明', '清', '李', '妈', '好', '休', '林', '森', '鲜', '早', '尖', '看',
  '叶', '晴', '河', '苗', '男', '羊', '马', '青', '子', '女',
] as const;

export const CURRICULUM_LEVELS: CurriculumLevel[] = [
  // ================= 拼音大冒险 (pinyin) =================
  {
    id: 'py-j1',
    subject: 'pinyin',
    scene: 'whack',
    order: 1,
    minAge: 'junior',
    title: '听音拍拍韵母：a o e i',
    badgeText: 'a · o · e',
    tagText: '小班拍地鼠',
    rewardSticker: 'sticker_whack_mole',
    items: [
      { id: 'pyj-a', kind: 'whack', promptText: '拍出韵母 ā', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_a', targetValue: 'a', distractors: ['o', 'e'], clueText: '张大嘴巴 ā ā ā', illustrationId: 'apple' },
      { id: 'pyj-o', kind: 'whack', promptText: '拍出韵母 ō', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_o', targetValue: 'o', distractors: ['a', 'i'], clueText: '嘴巴圆圆 ō ō ō', illustrationId: 'orange' },
      { id: 'pyj-e', kind: 'whack', promptText: '拍出韵母 ē', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_e', targetValue: 'e', distractors: ['o', 'u'], clueText: '扁扁嘴巴 ē ē ē', illustrationId: 'goose' },
      { id: 'pyj-i', kind: 'whack', promptText: '拍出韵母 ī', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_i', targetValue: 'i', distractors: ['u', 'a'], clueText: '牙齿对齐 ī ī ī', illustrationId: 'strawberry' },
    ],
  },
  {
    id: 'py-1',
    subject: 'pinyin',
    scene: 'defense',
    order: 2,
    minAge: 'middle',
    title: '滑滑梯拼读：b p m f',
    badgeText: 'b + ā',
    tagText: '滑梯合体',
    rewardSticker: 'sticker_pea_hero',
    items: [
      { id: 'py1-ba', kind: 'fusion', promptText: '拼出 bā（八）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ba1', targetValue: 'bā', distractors: ['p', 'o'], fusion: { left: 'b', right: 'ā', result: 'bā', meaning: '八', illustrationId: 'eight', leftAudioId: 'phonics_py_init_b', rightAudioId: 'phonics_py_a1' }, illustrationId: 'eight' },
      { id: 'py1-ma', kind: 'fusion', promptText: '拼出 mā（妈）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ma1', targetValue: 'mā', distractors: ['f', 'o'], fusion: { left: 'm', right: 'ā', result: 'mā', meaning: '妈妈', illustrationId: 'mom', leftAudioId: 'phonics_py_init_m', rightAudioId: 'phonics_py_a1' }, illustrationId: 'mom' },
      { id: 'py1-pa', kind: 'fusion', promptText: '拼出 pā（趴）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_pa1', targetValue: 'pā', distractors: ['b', 'e'], fusion: { left: 'p', right: 'ā', result: 'pā', meaning: '趴着', illustrationId: 'bear', leftAudioId: 'phonics_py_init_p', rightAudioId: 'phonics_py_a1' }, illustrationId: 'bear' },
      { id: 'py1-bo', kind: 'fusion', promptText: '拼出 bō（波）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_bo1', targetValue: 'bō', distractors: ['m', 'ā'], fusion: { left: 'b', right: 'ō', result: 'bō', meaning: '水波', illustrationId: 'wave', leftAudioId: 'phonics_py_init_b', rightAudioId: 'phonics_py_o1' }, illustrationId: 'wave' },
      { id: 'py1-fa', kind: 'fusion', promptText: '拼出 fā（发）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_fa1', targetValue: 'fā', distractors: ['m', 'ō'], fusion: { left: 'f', right: 'ā', result: 'fā', meaning: '花发芽', illustrationId: 'flower', leftAudioId: 'phonics_py_init_f', rightAudioId: 'phonics_py_a1' }, illustrationId: 'flower' },
    ],
  },
  {
    id: 'py-2',
    subject: 'pinyin',
    scene: 'slice',
    order: 3,
    minAge: 'middle',
    title: '果园切音果：a o e i u ü',
    badgeText: 'a · o · e',
    tagText: '挥手切水果',
    rewardSticker: 'sticker_apple_slice',
    items: [
      { id: 'pys-a', kind: 'choice', promptText: '切出韵母 ā', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_a', targetValue: 'a', distractors: ['o', 'e'], illustrationId: 'apple' },
      { id: 'pys-o', kind: 'choice', promptText: '切出韵母 ō', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_o', targetValue: 'o', distractors: ['a', 'u'], illustrationId: 'orange' },
      { id: 'pys-e', kind: 'choice', promptText: '切出韵母 ē', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_e', targetValue: 'e', distractors: ['i', 'a'], illustrationId: 'goose' },
      { id: 'pys-i', kind: 'choice', promptText: '切出韵母 ī', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_i', targetValue: 'i', distractors: ['u', 'ü'], illustrationId: 'strawberry' },
      { id: 'pys-u', kind: 'choice', promptText: '切出韵母 ū', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_u', targetValue: 'u', distractors: ['ü', 'o'], illustrationId: 'watermelon' },
      { id: 'pys-v', kind: 'choice', promptText: '切出韵母 ǖ', promptAudioId: 'guide_slice', targetAudioId: 'phonics_py_v', targetValue: 'ü', distractors: ['u', 'i'], illustrationId: 'fish' },
    ],
  },
  {
    id: 'py-3',
    subject: 'pinyin',
    scene: 'tone',
    order: 4,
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
    scene: 'bubble',
    order: 5,
    minAge: 'middle',
    title: '声波泡泡跟读：bā mā dā',
    badgeText: '🎤 bā · huā',
    tagText: '听读吹泡泡',
    rewardSticker: 'sticker_bubble_pop',
    items: [
      { id: 'pyb-ba', kind: 'bubble', promptText: '大声读出：bā（八）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_ba1', targetValue: 'bā', fusion: { left: 'b', right: 'ā', result: 'bā', meaning: '八', illustrationId: 'eight', leftAudioId: 'phonics_py_init_b', rightAudioId: 'phonics_py_a1' }, illustrationId: 'eight' },
      { id: 'pyb-ma', kind: 'bubble', promptText: '大声读出：mā（妈）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_ma1', targetValue: 'mā', fusion: { left: 'm', right: 'ā', result: 'mā', meaning: '妈妈', illustrationId: 'mom', leftAudioId: 'phonics_py_init_m', rightAudioId: 'phonics_py_a1' }, illustrationId: 'mom' },
      { id: 'pyb-bo', kind: 'bubble', promptText: '大声读出：bō（波）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_bo1', targetValue: 'bō', fusion: { left: 'b', right: 'ō', result: 'bō', meaning: '水波', illustrationId: 'wave', leftAudioId: 'phonics_py_init_b', rightAudioId: 'phonics_py_o1' }, illustrationId: 'wave' },
      { id: 'pyb-hua', kind: 'bubble', promptText: '大声读出：huā（花）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_hua1', targetValue: 'huā', fusion: { left: 'h', right: 'uā', result: 'huā', meaning: '花朵', illustrationId: 'flower', leftAudioId: 'phonics_py_init_h', rightAudioId: 'phonics_py_wa1' }, illustrationId: 'flower' },
    ],
  },
  {
    id: 'py-5',
    subject: 'pinyin',
    scene: 'defense',
    order: 6,
    minAge: 'senior',
    title: 'd t n l 与三拼音节进阶',
    badgeText: 'g + uā = guā',
    tagText: '大班三拼',
    rewardSticker: 'sticker_melon_knight',
    items: [
      { id: 'py5-da', kind: 'fusion', promptText: '拼出 dā（搭）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_da1', targetValue: 'dā', distractors: ['t', 'ī'], fusion: { left: 'd', right: 'ā', result: 'dā', meaning: '搭积木', illustrationId: 'blocks', leftAudioId: 'phonics_py_init_d', rightAudioId: 'phonics_py_a1' }, illustrationId: 'blocks' },
      { id: 'py5-ta', kind: 'fusion', promptText: '拼出 tā（他）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ta1', targetValue: 'tā', distractors: ['d', 'ū'], fusion: { left: 't', right: 'ā', result: 'tā', meaning: '他', illustrationId: 'boy', leftAudioId: 'phonics_py_init_t', rightAudioId: 'phonics_py_a1' }, illustrationId: 'boy' },
      { id: 'py5-ni', kind: 'fusion', promptText: '拼出 nī（妮）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ni1', targetValue: 'nī', distractors: ['l', 'ā'], fusion: { left: 'n', right: 'ī', result: 'nī', meaning: '小妮', illustrationId: 'girl', leftAudioId: 'phonics_py_init_n', rightAudioId: 'phonics_py_i1' }, illustrationId: 'girl' },
      { id: 'py5-gua', kind: 'fusion', promptText: '三拼 guā（西瓜）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_gua1', targetValue: 'guā', distractors: ['k', 'uō'], fusion: { left: 'g', right: 'uā', result: 'guā', meaning: '西瓜', illustrationId: 'watermelon', leftAudioId: 'phonics_py_init_g', rightAudioId: 'phonics_py_wa1' }, illustrationId: 'watermelon' },
      { id: 'py5-hua', kind: 'fusion', promptText: '三拼 huā（花朵）', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_hua1', targetValue: 'huā', distractors: ['g', 'iā'], fusion: { left: 'h', right: 'uā', result: 'huā', meaning: '花朵', illustrationId: 'flower', leftAudioId: 'phonics_py_init_h', rightAudioId: 'phonics_py_wa1' }, illustrationId: 'flower' },
    ],
  },
  {
    id: 'py-6',
    subject: 'pinyin',
    scene: 'memory',
    order: 7,
    minAge: 'senior',
    title: '音图找朋友：拼读翻翻乐',
    badgeText: 'bā ↔ 8',
    tagText: '双卡配对',
    rewardSticker: 'sticker_memory_pair',
    items: [
      { id: 'pym-ba', kind: 'memory', promptText: '找朋友：bā', promptAudioId: 'guide_memory', targetAudioId: 'phonics_py_ba1', targetValue: 'bā', illustrationId: 'eight' },
      { id: 'pym-gua', kind: 'memory', promptText: '找朋友：guā', promptAudioId: 'guide_memory', targetAudioId: 'phonics_py_gua1', targetValue: 'guā', illustrationId: 'watermelon' },
      { id: 'pym-hua', kind: 'memory', promptText: '找朋友：huā', promptAudioId: 'guide_memory', targetAudioId: 'phonics_py_hua1', targetValue: 'huā', illustrationId: 'flower' },
      { id: 'pym-ma', kind: 'memory', promptText: '找朋友：mā', promptAudioId: 'guide_memory', targetAudioId: 'phonics_py_ma1', targetValue: 'mā', illustrationId: 'mom' },
    ],
  },

  // ================= 汉字魔法屋 (hanzi) =================
  {
    id: 'hz-j1',
    subject: 'hanzi',
    scene: 'shadow',
    order: 1,
    minAge: 'junior',
    title: '象形影子猜一猜',
    badgeText: '☀ → 日',
    tagText: '小班象形猜',
    rewardSticker: 'sticker_shadow_star',
    items: [
      { id: 'hzj-ri', kind: 'shadow', promptText: '猜一猜：日', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_ri', targetValue: '日', distractors: ['月', '山'], clueText: '圆圆红太阳，中间有一横', illustrationId: 'sun' },
      { id: 'hzj-yue', kind: 'shadow', promptText: '猜一猜：月', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_yue', targetValue: '月', distractors: ['日', '水'], clueText: '弯弯小月牙，挂在夜空中', illustrationId: 'moon' },
      { id: 'hzj-shui', kind: 'shadow', promptText: '猜一猜：水', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_shui', targetValue: '水', distractors: ['山', '火'], clueText: '中间小溪流，两边溅水花', illustrationId: 'water' },
      { id: 'hzj-shan', kind: 'shadow', promptText: '猜一猜：山', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_shan', targetValue: '山', distractors: ['木', '月'], clueText: '三座小山峰，中间高高耸', illustrationId: 'mountain' },
    ],
  },
  {
    id: 'hz-1',
    subject: 'hanzi',
    scene: 'hanzi',
    order: 2,
    minAge: 'middle',
    title: '象形基础字：日月山水',
    badgeText: '日 · 月 · 水',
    tagText: '象形+描红',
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
    order: 3,
    minAge: 'middle',
    title: '象形基础字：火木口人',
    badgeText: '火 · 木 · 人',
    tagText: '象形+描红',
    rewardSticker: 'sticker_magic_pot',
    items: [
      { id: 'hz1b-fire', kind: 'hanzi', promptText: '写一写：火', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_huo', targetValue: '火', hanzi: { char: '火', pinyin: 'huǒ', mnemonic: '一点一撇跳火苗，中间大大一个人' }, illustrationId: 'fire' },
      { id: 'hz1b-wood', kind: 'hanzi', promptText: '写一写：木', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_mu', targetValue: '木', hanzi: { char: '木', pinyin: 'mù', mnemonic: '横像树枝竖像干，撇捺张开是树根' }, illustrationId: 'tree' },
      { id: 'hz1b-mouth', kind: 'hanzi', promptText: '写一写：口', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_kou', targetValue: '口', hanzi: { char: '口', pinyin: 'kǒu', mnemonic: '方方正正一张嘴，唱歌说话全靠它' }, illustrationId: 'bear' },
      { id: 'hz1b-person', kind: 'hanzi', promptText: '写一写：人', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_ren', targetValue: '人', hanzi: { char: '人', pinyin: 'rén', mnemonic: '一撇一捺迈开腿，堂堂正正小大人' }, illustrationId: 'boy' },
    ],
  },
  {
    id: 'hz-m2',
    subject: 'hanzi',
    scene: 'memory',
    order: 4,
    minAge: 'middle',
    title: '自然字宝宝翻翻乐',
    badgeText: '火 · 木 · 雨',
    tagText: '音形记忆',
    rewardSticker: 'sticker_memory_pair',
    items: [
      { id: 'hzm-ri', kind: 'memory', promptText: '找到太阳：日', promptAudioId: 'guide_memory', targetAudioId: 'phonics_hz_ri', targetValue: '日', illustrationId: 'sun' },
      { id: 'hzm-yue', kind: 'memory', promptText: '找到月亮：月', promptAudioId: 'guide_memory', targetAudioId: 'phonics_hz_yue', targetValue: '月', illustrationId: 'moon' },
      { id: 'hzm-shui', kind: 'memory', promptText: '找到小水滴：水', promptAudioId: 'guide_memory', targetAudioId: 'phonics_hz_shui', targetValue: '水', illustrationId: 'water' },
      { id: 'hzm-mu', kind: 'memory', promptText: '找到大树：木', promptAudioId: 'guide_memory', targetAudioId: 'phonics_hz_mu', targetValue: '木', illustrationId: 'tree' },
    ],
  },
  {
    id: 'hz-2',
    subject: 'hanzi',
    scene: 'defense',
    order: 5,
    minAge: 'senior',
    title: '偏旁合体守护战',
    badgeText: '氵 + 青',
    tagText: '偏旁组字',
    rewardSticker: 'sticker_splash_leaf',
    items: [
      { id: 'hz2-qing', kind: 'fusion', promptText: '合出“清”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_qing', targetValue: '清', distractors: ['木', '日'], fusion: { left: '氵', right: '青', result: '清', meaning: '清水', illustrationId: 'water', leftAudioId: 'phonics_hz_rad_shui', rightAudioId: 'phonics_hz_qing' }, illustrationId: 'water' },
      { id: 'hz2-ming', kind: 'fusion', promptText: '合出“明”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_ming', targetValue: '明', distractors: ['氵', '木'], fusion: { left: '日', right: '月', result: '明', meaning: '明亮', illustrationId: 'sun', leftAudioId: 'phonics_hz_ri', rightAudioId: 'phonics_hz_yue' }, illustrationId: 'sun' },
      { id: 'hz2-li', kind: 'fusion', promptText: '合出“李”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_li', targetValue: '李', distractors: ['女', '青'], fusion: { left: '木', right: '子', result: '李', meaning: '李子', illustrationId: 'plum', leftAudioId: 'phonics_hz_mu', rightAudioId: 'phonics_hz_rad_zi' }, illustrationId: 'plum' },
      { id: 'hz2-ma', kind: 'fusion', promptText: '合出“妈”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_ma', targetValue: '妈', distractors: ['木', '月'], fusion: { left: '女', right: '马', result: '妈', meaning: '妈妈', illustrationId: 'mom', leftAudioId: 'phonics_hz_rad_nv', rightAudioId: 'phonics_hz_rad_ma' }, illustrationId: 'mom' },
      { id: 'hz2-lin', kind: 'fusion', promptText: '合出“林”字', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_lin', targetValue: '林', distractors: ['日', '氵'], fusion: { left: '木', right: '木', result: '林', meaning: '树林', illustrationId: 'tree', leftAudioId: 'phonics_hz_mu', rightAudioId: 'phonics_hz_mu' }, illustrationId: 'tree' },
    ],
  },
  {
    id: 'hz-3',
    subject: 'hanzi',
    scene: 'hanzi',
    order: 6,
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
  {
    id: 'hz-4',
    subject: 'hanzi',
    scene: 'whack',
    order: 7,
    minAge: 'senior',
    title: '听音拍反义字：大小上下',
    badgeText: '大 · 小 · 上',
    tagText: '反应拍拍乐',
    rewardSticker: 'sticker_whack_mole',
    items: [
      { id: 'hz4-da', kind: 'whack', promptText: '拍出汉字：大', promptAudioId: 'guide_whack', targetAudioId: 'phonics_hz_da', targetValue: '大', distractors: ['小', '下'], illustrationId: 'bear' },
      { id: 'hz4-xiao', kind: 'whack', promptText: '拍出汉字：小', promptAudioId: 'guide_whack', targetAudioId: 'phonics_hz_xiao', targetValue: '小', distractors: ['大', '上'], illustrationId: 'fish' },
      { id: 'hz4-shang', kind: 'whack', promptText: '拍出汉字：上', promptAudioId: 'guide_whack', targetAudioId: 'phonics_hz_shang', targetValue: '上', distractors: ['下', '小'], illustrationId: 'sun' },
      { id: 'hz4-xia', kind: 'whack', promptText: '拍出汉字：下', promptAudioId: 'guide_whack', targetAudioId: 'phonics_hz_xia', targetValue: '下', distractors: ['上', '大'], illustrationId: 'water' },
    ],
  },

  // ================= 英语小森林 (english) =================
  {
    id: 'en-j1',
    subject: 'english',
    scene: 'whack',
    order: 1,
    minAge: 'junior',
    title: '动物单词拍拍鼠',
    badgeText: 'cat · duck',
    tagText: '小班听音拍',
    rewardSticker: 'sticker_whack_mole',
    items: [
      { id: 'enj-cat', kind: 'whack', promptText: '拍出 Cat（小猫）', promptAudioId: 'guide_whack', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['dog', 'duck'], illustrationId: 'cat' },
      { id: 'enj-duck', kind: 'whack', promptText: '拍出 Duck（小鸭）', promptAudioId: 'guide_whack', targetAudioId: 'phonics_en_duck', targetValue: 'duck', distractors: ['frog', 'cat'], illustrationId: 'duck' },
      { id: 'enj-bear', kind: 'whack', promptText: '拍出 Bear（小熊）', promptAudioId: 'guide_whack', targetAudioId: 'phonics_en_bear', targetValue: 'bear', distractors: ['pig', 'dog'], illustrationId: 'bear' },
      { id: 'enj-pig', kind: 'whack', promptText: '拍出 Pig（小猪）', promptAudioId: 'guide_whack', targetAudioId: 'phonics_en_pig', targetValue: 'pig', distractors: ['frog', 'duck'], illustrationId: 'pig' },
    ],
  },
  {
    id: 'en-1',
    subject: 'english',
    scene: 'catch',
    order: 2,
    minAge: 'middle',
    title: '英语水果与动物接接乐',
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
    id: 'en-m3',
    subject: 'english',
    scene: 'memory',
    order: 3,
    minAge: 'middle',
    title: '英语词图翻翻找朋友',
    badgeText: 'star · egg',
    tagText: '词图配对',
    rewardSticker: 'sticker_memory_pair',
    items: [
      { id: 'enm-apple', kind: 'memory', promptText: '找朋友：apple', promptAudioId: 'guide_memory', targetAudioId: 'phonics_en_apple', targetValue: 'apple', illustrationId: 'apple' },
      { id: 'enm-cat', kind: 'memory', promptText: '找朋友：cat', promptAudioId: 'guide_memory', targetAudioId: 'phonics_en_cat', targetValue: 'cat', illustrationId: 'cat' },
      { id: 'enm-star', kind: 'memory', promptText: '找朋友：star', promptAudioId: 'guide_memory', targetAudioId: 'phonics_en_star', targetValue: 'star', illustrationId: 'star' },
      { id: 'enm-duck', kind: 'memory', promptText: '找朋友：duck', promptAudioId: 'guide_memory', targetAudioId: 'phonics_en_duck', targetValue: 'duck', illustrationId: 'duck' },
    ],
  },
  {
    id: 'en-3',
    subject: 'english',
    scene: 'slice',
    order: 4,
    minAge: 'middle',
    title: '果园切切英文字母 A–H',
    badgeText: 'A · B · E · F',
    tagText: '字母听音',
    rewardSticker: 'sticker_abc_juice',
    items: [
      { id: 'en3-a', kind: 'choice', promptText: '切出字母 A', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_A', targetValue: 'A', distractors: ['B', 'C'], illustrationId: 'apple' },
      { id: 'en3-b', kind: 'choice', promptText: '切出字母 B', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_B', targetValue: 'B', distractors: ['D', 'A'], illustrationId: 'banana' },
      { id: 'en3-c', kind: 'choice', promptText: '切出字母 C', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_C', targetValue: 'C', distractors: ['E', 'B'], illustrationId: 'cat' },
      { id: 'en3-e', kind: 'choice', promptText: '切出字母 E', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_E', targetValue: 'E', distractors: ['F', 'B'], illustrationId: 'egg' },
      { id: 'en3-f', kind: 'choice', promptText: '切出字母 F', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_F', targetValue: 'F', distractors: ['E', 'D'], illustrationId: 'fish' },
    ],
  },
  {
    id: 'en-2',
    subject: 'english',
    scene: 'defense',
    order: 5,
    minAge: 'senior',
    title: '英语 CVC 拼读大作战',
    badgeText: 'c + at',
    tagText: '拼词进阶',
    rewardSticker: 'sticker_cat_guard',
    items: [
      { id: 'en2-cat', kind: 'fusion', promptText: '拼出单词 cat', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['d', 'og'], fusion: { left: 'c', right: 'at', result: 'cat', meaning: '小猫', illustrationId: 'cat', leftAudioId: 'phonics_en_ph_c', rightAudioId: 'phonics_en_ph_at' }, illustrationId: 'cat' },
      { id: 'en2-dog', kind: 'fusion', promptText: '拼出单词 dog', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_dog', targetValue: 'dog', distractors: ['c', 'at'], fusion: { left: 'd', right: 'og', result: 'dog', meaning: '小狗', illustrationId: 'dog', leftAudioId: 'phonics_en_ph_d', rightAudioId: 'phonics_en_ph_og' }, illustrationId: 'dog' },
      { id: 'en2-sun', kind: 'fusion', promptText: '拼出单词 sun', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_sun', targetValue: 'sun', distractors: ['b', 'ed'], fusion: { left: 's', right: 'un', result: 'sun', meaning: '太阳', illustrationId: 'sun', leftAudioId: 'phonics_en_ph_s', rightAudioId: 'phonics_en_ph_un' }, illustrationId: 'sun' },
      { id: 'en2-bed', kind: 'fusion', promptText: '拼出单词 bed', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_bed', targetValue: 'bed', distractors: ['s', 'un'], fusion: { left: 'b', right: 'ed', result: 'bed', meaning: '小床', illustrationId: 'bed', leftAudioId: 'phonics_en_ph_b', rightAudioId: 'phonics_en_ph_ed' }, illustrationId: 'bed' },
    ],
  },
  {
    id: 'en-4',
    subject: 'english',
    scene: 'bubble',
    order: 6,
    minAge: 'senior',
    title: '英语大声泡泡跟读',
    badgeText: '🎤 apple · sun',
    tagText: '声波跟读',
    rewardSticker: 'sticker_bubble_pop',
    items: [
      { id: 'enb-apple', kind: 'bubble', promptText: '跟我读：Apple（苹果）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_apple', targetValue: 'apple', illustrationId: 'apple' },
      { id: 'enb-cat', kind: 'bubble', promptText: '跟我读：Cat（小猫）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_cat', targetValue: 'cat', illustrationId: 'cat' },
      { id: 'enb-dog', kind: 'bubble', promptText: '跟我读：Dog（小狗）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_dog', targetValue: 'dog', illustrationId: 'dog' },
      { id: 'enb-sun', kind: 'bubble', promptText: '跟我读：Sun（太阳）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_sun', targetValue: 'sun', illustrationId: 'sun' },
    ],
  },

  // ================= 体感游乐场 (arcade) =================
  {
    id: 'arc-j1',
    subject: 'arcade',
    scene: 'shadow',
    order: 1,
    minAge: 'junior',
    title: '听叫声猜影子动物',
    badgeText: '喵喵 · 汪汪',
    tagText: '小班听猜',
    rewardSticker: 'sticker_shadow_star',
    items: [
      { id: 'arcj-cat', kind: 'shadow', promptText: '喵喵——是谁呀？', promptAudioId: 'guide_shadow', targetAudioId: 'q_snd_cat', targetValue: '小猫', distractors: ['小狗', '小鸭'], clueText: '喵喵叫，爱吃小鱼干', illustrationId: 'cat' },
      { id: 'arcj-dog', kind: 'shadow', promptText: '汪汪——是谁呀？', promptAudioId: 'guide_shadow', targetAudioId: 'q_snd_dog', targetValue: '小狗', distractors: ['小猫', '青蛙'], clueText: '汪汪叫，摇摇小尾巴', illustrationId: 'dog' },
      { id: 'arcj-duck', kind: 'shadow', promptText: '嘎嘎——是谁呀？', promptAudioId: 'guide_shadow', targetAudioId: 'q_snd_duck', targetValue: '小鸭', distractors: ['小猪', '小狗'], clueText: '嘎嘎叫，爱在水里游', illustrationId: 'duck' },
      { id: 'arcj-frog', kind: 'shadow', promptText: '呱呱——是谁呀？', promptAudioId: 'guide_shadow', targetAudioId: 'q_snd_frog', targetValue: '青蛙', distractors: ['小鸭', '小兔'], clueText: '呱呱跳，坐在荷叶上', illustrationId: 'frog' },
    ],
  },
  {
    id: 'arc-1',
    subject: 'arcade',
    scene: 'tone',
    order: 2,
    minAge: 'junior',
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
    order: 3,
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
  {
    id: 'arc-3',
    subject: 'arcade',
    scene: 'bubble',
    order: 4,
    minAge: 'senior',
    title: '大声泡泡秀：高频词跟读',
    badgeText: '🎤 太阳 · 月亮',
    tagText: '亲子跟读',
    rewardSticker: 'sticker_bubble_pop',
    items: [
      { id: 'arc3-ri', kind: 'bubble', promptText: '大声读出：日（太阳）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_hz_ri', targetValue: '日', illustrationId: 'sun' },
      { id: 'arc3-yue', kind: 'bubble', promptText: '大声读出：月（月亮）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_hz_yue', targetValue: '月', illustrationId: 'moon' },
      { id: 'arc3-shui', kind: 'bubble', promptText: '大声读出：水（清水）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_hz_shui', targetValue: '水', illustrationId: 'water' },
      { id: 'arc3-shan', kind: 'bubble', promptText: '大声读出：山（高山）', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_hz_shan', targetValue: '山', illustrationId: 'mountain' },
    ],
  },
];

const AGE_RANK: Record<AgeBand, number> = {
  junior: 0,
  middle: 1,
  senior: 2,
};

export function levelsForSubject(subject: SubjectKey, age: AgeBand): CurriculumLevel[] {
  const rank = AGE_RANK[age] ?? 1;
  return CURRICULUM_LEVELS.filter((l) => l.subject === subject && AGE_RANK[l.minAge] <= rank).sort(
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
  return level.items.slice(0, AGE_PROFILES[age]?.itemLimit ?? level.items.length);
}
