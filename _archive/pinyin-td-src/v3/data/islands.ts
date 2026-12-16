import type { AgeBand, IslandId } from '../core/SaveStore';

export type MinigameTemplateId =
  | 'feed_monster'
  | 'bubble_speak'
  | 'slide_blend'
  | 'whack_mole'
  | 'shadow_guess'
  | 'memory_pair'
  | 'hanzi_trace'
  | 'finger_pick'
  | 'balance_scale'
  | 'pattern_train'
  | 'shape_castle'
  | 'tilt_maze'
  | 'fruit_slice'
  | 'steer_drive'
  | 'clap_rhythm';

export interface IslandDef {
  id: IslandId;
  name: string;
  subtitle: string;
  heroArt: string;
  skyTop: string;
  skyBottom: string;
  groundColor: string;
  accentColor: string;
  introAudioId: string;
}

export interface V3RoundItem {
  id: string;
  /** Short spoken/visual prompt (optional for zero-text mode, used as TTS fallback) */
  promptText: string;
  /** Verified AUDIO_MANIFEST key for scene/round intro or clue */
  promptAudioId: string;
  /** Verified AUDIO_MANIFEST key for the exact target sound/word */
  targetAudioId: string;
  /** Target answer token */
  targetValue: string;
  /** Distractor tokens (sliced dynamically by AgeBand optionCount) */
  distractors?: string[];
  /** Primary artwork ID (Artwork.ts + optional Fluent 3D PNG) */
  artId: string;
  /** Distractor artwork IDs when visual options differ from text tokens */
  distractorArts?: string[];
  /** Optional fusion pair for slide_blend */
  fusion?: {
    left: string;
    right: string;
    result: string;
    leftAudioId: string;
    rightAudioId: string;
    meaning: string;
  };
  /** Optional Hanzi stroke metadata */
  hanzi?: {
    char: string;
    pinyin: string;
    mnemonic: string;
  };
  /** Optional math / counting / balance metadata */
  math?: {
    target: number;
    leftA?: number;
    missingB?: number;
  };
  /** Optional pattern sequence for pattern_train */
  pattern?: {
    sequence: string[]; // artIds with '?' at missing slot
    answerArt: string;
    choices: string[];
  };
  /** Optional shape id for shape_castle */
  shape?: 'circle' | 'square' | 'triangle' | 'star' | 'heart' | 'diamond';
  /** Optional poem/rhythm beat tokens for clap_rhythm */
  beats?: string[];
  /** Optional spoken aliases for ASR */
  speakAliases?: string[];
}

export interface V3LevelDef {
  id: string;
  island: IslandId;
  order: number;
  template: MinigameTemplateId;
  minAge: AgeBand;
  title: string;
  /** Short gesture badge icon label */
  gestureHint: 'tap_pat' | 'speak' | 'slide' | 'trace' | 'fingers' | 'tilt' | 'slice' | 'steer' | 'clap';
  nodeArt: string;
  rewardStickerId: string;
  milestoneChest?: boolean;
  /** S-curve normalized position (0..100%) inside WorldMapScene */
  mapPos: { x: number; y: number };
  items: V3RoundItem[];
}

export const ISLANDS: IslandDef[] = [
  {
    id: 'forest',
    name: '声音森林',
    subtitle: '听声音 · 喂怪兽 · 学拼读',
    heroArt: 'tree',
    skyTop: '#BEEBFF',
    skyBottom: '#EBF9FF',
    groundColor: '#7FD17A',
    accentColor: '#FF8A4C',
    introAudioId: 'forest',
  },
  {
    id: 'valley',
    name: '魔法字谷',
    subtitle: '象形字 · 写笔顺 · 读古诗',
    heroArt: 'mountain',
    skyTop: '#FFDDB7',
    skyBottom: '#FFF5E1',
    groundColor: '#98D47D',
    accentColor: '#E55B64',
    introAudioId: 'story',
  },
  {
    id: 'orchard',
    name: '彩虹果园',
    subtitle: '伸手指 · 玩天平 · 找规律',
    heroArt: 'apple',
    skyTop: '#C9F0FF',
    skyBottom: '#FFF8DF',
    groundColor: '#8EDB6C',
    accentColor: '#FFB72B',
    introAudioId: 'lets_go',
  },
  {
    id: 'bay',
    name: '奇趣图形湾',
    subtitle: '搭沙堡 · 滚迷宫 · 找朋友',
    heroArt: 'star',
    skyTop: '#AEE4FF',
    skyBottom: '#E6F7FF',
    groundColor: '#F7D98C',
    accentColor: '#3BA3EC',
    introAudioId: 'beach',
  },
  {
    id: 'discovery',
    name: '奇幻探索岛',
    subtitle: '切音果 · 开小车 · 音乐会',
    heroArt: 'rocket',
    skyTop: '#D4D2FF',
    skyBottom: '#F2EEFF',
    groundColor: '#76CFA6',
    accentColor: '#8B63E6',
    introAudioId: 'hi',
  },
];

/**
 * 5 Themed Islands × 6 Adventure Nodes = 30 Progressive Levels.
 * Every promptAudioId / targetAudioId / fusion audioId is verified against AUDIO_MANIFEST.
 * Map node Y positions keep the bottom-left Doudou dock area (x < 42%, y > 68%) clear on 1280x800/720p.
 */
export const V3_LEVELS: V3LevelDef[] = [
  // ===================== 1. 声音森林 (forest) =====================
  {
    id: 'forest-1',
    island: 'forest',
    order: 1,
    template: 'feed_monster',
    minAge: 'junior',
    title: '听叫声喂咕噜',
    gestureHint: 'tap_pat',
    nodeArt: 'cat',
    rewardStickerId: 'cat',
    mapPos: { x: 13, y: 42 },
    items: [
      { id: 'f1-cat', promptText: '喵喵，喂小猫', promptAudioId: 'feed_intro', targetAudioId: 'q_snd_cat', targetValue: '小猫', distractors: ['小狗', '小鸭', '青蛙'], artId: 'cat', distractorArts: ['dog', 'duck', 'frog'] },
      { id: 'f1-dog', promptText: '汪汪，喂小狗', promptAudioId: 'feed_intro', targetAudioId: 'q_snd_dog', targetValue: '小狗', distractors: ['小猫', '小猪', '小兔'], artId: 'dog', distractorArts: ['cat', 'pig', 'rabbit'] },
      { id: 'f1-duck', promptText: '嘎嘎，喂小鸭', promptAudioId: 'feed_intro', targetAudioId: 'q_snd_duck', targetValue: '小鸭', distractors: ['小鱼', '小熊', '小猫'], artId: 'duck', distractorArts: ['fish', 'bear', 'cat'] },
      { id: 'f1-frog', promptText: '呱呱，喂青蛙', promptAudioId: 'feed_intro', targetAudioId: 'q_snd_frog', targetValue: '青蛙', distractors: ['小鸭', '小狗', '小兔'], artId: 'frog', distractorArts: ['duck', 'dog', 'rabbit'] },
      { id: 'f1-pig', promptText: '哼哼，喂小猪', promptAudioId: 'feed_intro', targetAudioId: 'q_snd_pig', targetValue: '小猪', distractors: ['小熊', '小猫', '小鱼'], artId: 'pig', distractorArts: ['bear', 'cat', 'fish'] },
    ],
  },
  {
    id: 'forest-2',
    island: 'forest',
    order: 2,
    template: 'whack_mole',
    minAge: 'junior',
    title: '韵母拍拍鼠',
    gestureHint: 'tap_pat',
    nodeArt: 'apple',
    rewardStickerId: 'apple',
    mapPos: { x: 28, y: 26 },
    items: [
      { id: 'f2-a', promptText: '拍出韵母 ā', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_a', targetValue: 'a', distractors: ['o', 'e', 'i'], artId: 'apple' },
      { id: 'f2-o', promptText: '拍出韵母 ō', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_o', targetValue: 'o', distractors: ['a', 'u', 'e'], artId: 'orange' },
      { id: 'f2-e', promptText: '拍出韵母 ē', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_e', targetValue: 'e', distractors: ['o', 'a', 'i'], artId: 'goose' },
      { id: 'f2-i', promptText: '拍出韵母 ī', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_i', targetValue: 'i', distractors: ['u', 'a', 'o'], artId: 'strawberry' },
      { id: 'f2-u', promptText: '拍出韵母 ū', promptAudioId: 'guide_whack', targetAudioId: 'phonics_py_u', targetValue: 'u', distractors: ['i', 'ü', 'e'], artId: 'watermelon' },
    ],
  },
  {
    id: 'forest-3',
    island: 'forest',
    order: 3,
    template: 'bubble_speak',
    minAge: 'junior',
    title: '动物名字吹泡泡',
    gestureHint: 'speak',
    nodeArt: 'rabbit',
    rewardStickerId: 'rabbit',
    milestoneChest: true,
    mapPos: { x: 44, y: 52 },
    items: [
      { id: 'f3-cat', promptText: '跟我读：小猫', promptAudioId: 'guide_bubble', targetAudioId: 'q_name_cat', targetValue: '小猫', artId: 'cat' },
      { id: 'f3-dog', promptText: '跟我读：小狗', promptAudioId: 'guide_bubble', targetAudioId: 'q_name_dog', targetValue: '小狗', artId: 'dog' },
      { id: 'f3-rabbit', promptText: '跟我读：小兔', promptAudioId: 'guide_bubble', targetAudioId: 'q_name_rabbit', targetValue: '小兔', artId: 'rabbit' },
      { id: 'f3-bear', promptText: '跟我读：小熊', promptAudioId: 'guide_bubble', targetAudioId: 'q_name_bear', targetValue: '小熊', artId: 'bear' },
      { id: 'f3-fish', promptText: '跟我读：小鱼', promptAudioId: 'guide_bubble', targetAudioId: 'q_name_fish', targetValue: '小鱼', artId: 'fish' },
    ],
  },
  {
    id: 'forest-4',
    island: 'forest',
    order: 4,
    template: 'slide_blend',
    minAge: 'middle',
    title: '滑滑梯拼读 b p m f',
    gestureHint: 'slide',
    nodeArt: 'flower',
    rewardStickerId: 'flower',
    mapPos: { x: 59, y: 28 },
    items: [
      { id: 'f4-ba', promptText: '拼一拼 b + ā', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ba1', targetValue: 'bā', distractors: ['p', 'ō'], artId: 'star', fusion: { left: 'b', right: 'ā', result: 'bā', leftAudioId: 'phonics_py_init_b', rightAudioId: 'phonics_py_a1', meaning: '八' } },
      { id: 'f4-ma', promptText: '拼一拼 m + ā', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ma1', targetValue: 'mā', distractors: ['f', 'ō'], artId: 'flower', fusion: { left: 'm', right: 'ā', result: 'mā', leftAudioId: 'phonics_py_init_m', rightAudioId: 'phonics_py_a1', meaning: '妈妈' } },
      { id: 'f4-pa', promptText: '拼一拼 p + ā', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_pa1', targetValue: 'pā', distractors: ['b', 'ē'], artId: 'bear', fusion: { left: 'p', right: 'ā', result: 'pā', leftAudioId: 'phonics_py_init_p', rightAudioId: 'phonics_py_a1', meaning: '趴着' } },
      { id: 'f4-bo', promptText: '拼一拼 b + ō', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_bo1', targetValue: 'bō', distractors: ['m', 'ā'], artId: 'wave', fusion: { left: 'b', right: 'ō', result: 'bō', leftAudioId: 'phonics_py_init_b', rightAudioId: 'phonics_py_o1', meaning: '水波' } },
      { id: 'f4-fa', promptText: '拼一拼 f + ā', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_fa1', targetValue: 'fā', distractors: ['p', 'ō'], artId: 'tree', fusion: { left: 'f', right: 'ā', result: 'fā', leftAudioId: 'phonics_py_init_f', rightAudioId: 'phonics_py_a1', meaning: '发芽' } },
    ],
  },
  {
    id: 'forest-5',
    island: 'forest',
    order: 5,
    template: 'bubble_speak',
    minAge: 'middle',
    title: '拼读声波泡泡',
    gestureHint: 'speak',
    nodeArt: 'watermelon',
    rewardStickerId: 'watermelon',
    mapPos: { x: 74, y: 52 },
    items: [
      { id: 'f5-ba', promptText: '大声读：bā', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_ba1', targetValue: 'bā', artId: 'star' },
      { id: 'f5-ma', promptText: '大声读：mā', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_ma1', targetValue: 'mā', artId: 'flower' },
      { id: 'f5-gua', promptText: '大声读：guā', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_gua1', targetValue: 'guā', artId: 'watermelon' },
      { id: 'f5-hua', promptText: '大声读：huā', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_hua1', targetValue: 'huā', artId: 'flower' },
      { id: 'f5-da', promptText: '大声读：dā', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_py_da1', targetValue: 'dā', artId: 'train' },
    ],
  },
  {
    id: 'forest-6',
    island: 'forest',
    order: 6,
    template: 'slide_blend',
    minAge: 'senior',
    title: '三拼音节大挑战',
    gestureHint: 'slide',
    nodeArt: 'wave',
    rewardStickerId: 'wave',
    milestoneChest: true,
    mapPos: { x: 87, y: 30 },
    items: [
      { id: 'f6-da', promptText: '拼出 dā', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_da1', targetValue: 'dā', distractors: ['t', 'ī'], artId: 'train', fusion: { left: 'd', right: 'ā', result: 'dā', leftAudioId: 'phonics_py_init_d', rightAudioId: 'phonics_py_a1', meaning: '搭积木' } },
      { id: 'f6-ta', promptText: '拼出 tā', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ta1', targetValue: 'tā', distractors: ['d', 'ū'], artId: 'bear', fusion: { left: 't', right: 'ā', result: 'tā', leftAudioId: 'phonics_py_init_t', rightAudioId: 'phonics_py_a1', meaning: '他' } },
      { id: 'f6-ni', promptText: '拼出 nī', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_ni1', targetValue: 'nī', distractors: ['l', 'ā'], artId: 'rabbit', fusion: { left: 'n', right: 'ī', result: 'nī', leftAudioId: 'phonics_py_init_n', rightAudioId: 'phonics_py_i1', meaning: '小妮' } },
      { id: 'f6-gua', promptText: '三拼 guā', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_gua1', targetValue: 'guā', distractors: ['k', 'ō'], artId: 'watermelon', fusion: { left: 'g', right: 'uā', result: 'guā', leftAudioId: 'phonics_py_init_g', rightAudioId: 'phonics_py_wa1', meaning: '西瓜' } },
      { id: 'f6-hua', promptText: '三拼 huā', promptAudioId: 'guide_fusion_pinyin', targetAudioId: 'phonics_py_hua1', targetValue: 'huā', distractors: ['g', 'ā'], artId: 'flower', fusion: { left: 'h', right: 'uā', result: 'huā', leftAudioId: 'phonics_py_init_h', rightAudioId: 'phonics_py_wa1', meaning: '花朵' } },
    ],
  },

  // ===================== 2. 魔法字谷 (valley) =====================
  {
    id: 'valley-1',
    island: 'valley',
    order: 1,
    template: 'shadow_guess',
    minAge: 'junior',
    title: '象形影子猜一猜',
    gestureHint: 'tap_pat',
    nodeArt: 'sun',
    rewardStickerId: 'sun',
    mapPos: { x: 13, y: 44 },
    items: [
      { id: 'v1-ri', promptText: '猜一猜：日', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_ri', targetValue: '日', distractors: ['月', '山', '水'], artId: 'sun' },
      { id: 'v1-yue', promptText: '猜一猜：月', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_yue', targetValue: '月', distractors: ['日', '水', '火'], artId: 'moon' },
      { id: 'v1-shui', promptText: '猜一猜：水', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_shui', targetValue: '水', distractors: ['山', '火', '木'], artId: 'water' },
      { id: 'v1-shan', promptText: '猜一猜：山', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_shan', targetValue: '山', distractors: ['木', '月', '日'], artId: 'mountain' },
      { id: 'v1-huo', promptText: '猜一猜：火', promptAudioId: 'guide_shadow', targetAudioId: 'phonics_hz_huo', targetValue: '火', distractors: ['水', '木', '山'], artId: 'fire' },
    ],
  },
  {
    id: 'valley-2',
    island: 'valley',
    order: 2,
    template: 'hanzi_trace',
    minAge: 'middle',
    title: '空中描红：日月山水',
    gestureHint: 'trace',
    nodeArt: 'moon',
    rewardStickerId: 'moon',
    mapPos: { x: 28, y: 26 },
    items: [
      { id: 'v2-ri', promptText: '写一写：日', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_ri', targetValue: '日', artId: 'sun', hanzi: { char: '日', pinyin: 'rì', mnemonic: '圆圆红太阳，中间有一横' } },
      { id: 'v2-yue', promptText: '写一写：月', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_yue', targetValue: '月', artId: 'moon', hanzi: { char: '月', pinyin: 'yuè', mnemonic: '弯弯小月牙，两横像云彩' } },
      { id: 'v2-shan', promptText: '写一写：山', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_shan', targetValue: '山', artId: 'mountain', hanzi: { char: '山', pinyin: 'shān', mnemonic: '三座小山峰，中间最高耸' } },
      { id: 'v2-shui', promptText: '写一写：水', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_shui', targetValue: '水', artId: 'water', hanzi: { char: '水', pinyin: 'shuǐ', mnemonic: '中间小溪流，两边溅水花' } },
    ],
  },
  {
    id: 'valley-3',
    island: 'valley',
    order: 3,
    template: 'memory_pair',
    minAge: 'middle',
    title: '自然字宝宝翻翻乐',
    gestureHint: 'tap_pat',
    nodeArt: 'fire',
    rewardStickerId: 'fire',
    milestoneChest: true,
    mapPos: { x: 44, y: 52 },
    items: [
      { id: 'v3-ri', promptText: '太阳：日', promptAudioId: 'guide_memory', targetAudioId: 'phonics_hz_ri', targetValue: '日', artId: 'sun' },
      { id: 'v3-yue', promptText: '月亮：月', promptAudioId: 'guide_memory', targetAudioId: 'phonics_hz_yue', targetValue: '月', artId: 'moon' },
      { id: 'v3-shui', promptText: '水流：水', promptAudioId: 'guide_memory', targetAudioId: 'phonics_hz_shui', targetValue: '水', artId: 'water' },
      { id: 'v3-mu', promptText: '大树：木', promptAudioId: 'guide_memory', targetAudioId: 'phonics_hz_mu', targetValue: '木', artId: 'tree' },
    ],
  },
  {
    id: 'valley-4',
    island: 'valley',
    order: 4,
    template: 'hanzi_trace',
    minAge: 'middle',
    title: '空中描红：火木口人',
    gestureHint: 'trace',
    nodeArt: 'tree',
    rewardStickerId: 'tree',
    mapPos: { x: 59, y: 28 },
    items: [
      { id: 'v4-huo', promptText: '写一写：火', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_huo', targetValue: '火', artId: 'fire', hanzi: { char: '火', pinyin: 'huǒ', mnemonic: '两点跳火苗，中间一个人' } },
      { id: 'v4-mu', promptText: '写一写：木', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_mu', targetValue: '木', artId: 'tree', hanzi: { char: '木', pinyin: 'mù', mnemonic: '横像树枝竖像干，撇捺是树根' } },
      { id: 'v4-kou', promptText: '写一写：口', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_kou', targetValue: '口', artId: 'bear', hanzi: { char: '口', pinyin: 'kǒu', mnemonic: '方方正正一张嘴，唱歌全靠它' } },
      { id: 'v4-ren', promptText: '写一写：人', promptAudioId: 'guide_trace', targetAudioId: 'phonics_hz_ren', targetValue: '人', artId: 'sun', hanzi: { char: '人', pinyin: 'rén', mnemonic: '一撇一捺迈开腿，站稳小大人' } },
    ],
  },
  {
    id: 'valley-5',
    island: 'valley',
    order: 5,
    template: 'slide_blend',
    minAge: 'senior',
    title: '魔法偏旁合体锅',
    gestureHint: 'slide',
    nodeArt: 'water',
    rewardStickerId: 'water',
    mapPos: { x: 74, y: 52 },
    items: [
      { id: 'v5-ming', promptText: '日 + 月 = 明', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_ming', targetValue: '明', distractors: ['氵', '木'], artId: 'sun', fusion: { left: '日', right: '月', result: '明', leftAudioId: 'phonics_hz_ri', rightAudioId: 'phonics_hz_yue', meaning: '明亮' } },
      { id: 'v5-qing', promptText: '氵 + 青 = 清', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_qing', targetValue: '清', distractors: ['木', '日'], artId: 'water', fusion: { left: '氵', right: '青', result: '清', leftAudioId: 'phonics_hz_rad_shui', rightAudioId: 'phonics_hz_qing', meaning: '清水' } },
      { id: 'v5-lin', promptText: '木 + 木 = 林', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_lin', targetValue: '林', distractors: ['日', '氵'], artId: 'tree', fusion: { left: '木', right: '木', result: '林', leftAudioId: 'phonics_hz_mu', rightAudioId: 'phonics_hz_mu', meaning: '树林' } },
      { id: 'v5-hao', promptText: '女 + 子 = 好', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_hao', targetValue: '好', distractors: ['木', '月'], artId: 'flower', fusion: { left: '女', right: '子', result: '好', leftAudioId: 'phonics_hz_rad_nv', rightAudioId: 'phonics_hz_rad_zi', meaning: '真好' } },
      { id: 'v5-xian', promptText: '鱼 + 羊 = 鲜', promptAudioId: 'guide_fusion_hanzi', targetAudioId: 'phonics_hz_xian', targetValue: '鲜', distractors: ['日', '木'], artId: 'fish', fusion: { left: '鱼', right: '羊', result: '鲜', leftAudioId: 'phonics_hz_rad_yu', rightAudioId: 'phonics_hz_rad_yang', meaning: '新鲜' } },
    ],
  },
  {
    id: 'valley-6',
    island: 'valley',
    order: 6,
    template: 'clap_rhythm',
    minAge: 'senior',
    title: '拍手读古诗·自然韵',
    gestureHint: 'clap',
    nodeArt: 'cloud',
    rewardStickerId: 'cloud',
    milestoneChest: true,
    mapPos: { x: 87, y: 30 },
    items: [
      { id: 'v6-p1', promptText: '拍手念：日 月 山 水', promptAudioId: 'story', targetAudioId: 'phonics_hz_ri', targetValue: '日月山水', artId: 'sun', beats: ['日', '月', '山', '水'] },
      { id: 'v6-p2', promptText: '拍手念：天 地 云 雨', promptAudioId: 'story', targetAudioId: 'phonics_hz_yun', targetValue: '天地云雨', artId: 'cloud', beats: ['天', '地', '云', '雨'] },
      { id: 'v6-p3', promptText: '拍手念：大 小 上 下', promptAudioId: 'story', targetAudioId: 'phonics_hz_da', targetValue: '大小上下', artId: 'mountain', beats: ['大', '小', '上', '下'] },
      { id: 'v6-p4', promptText: '拍手念：火 木 口 人', promptAudioId: 'story', targetAudioId: 'phonics_hz_huo', targetValue: '火木口人', artId: 'fire', beats: ['火', '木', '口', '人'] },
    ],
  },

  // ===================== 3. 彩虹果园 (orchard) =====================
  {
    id: 'orchard-1',
    island: 'orchard',
    order: 1,
    template: 'finger_pick',
    minAge: 'junior',
    title: '伸手指摘苹果 1–3',
    gestureHint: 'fingers',
    nodeArt: 'apple',
    rewardStickerId: 'apple',
    mapPos: { x: 13, y: 42 },
    items: [
      { id: 'o1-1', promptText: '摘 1 个苹果', promptAudioId: 'guide_fingers', targetAudioId: 'num_1', targetValue: '1', artId: 'apple', math: { target: 1 } },
      { id: 'o1-2', promptText: '摘 2 个苹果', promptAudioId: 'guide_fingers', targetAudioId: 'num_2', targetValue: '2', artId: 'apple', math: { target: 2 } },
      { id: 'o1-3', promptText: '摘 3 个苹果', promptAudioId: 'guide_fingers', targetAudioId: 'num_3', targetValue: '3', artId: 'apple', math: { target: 3 } },
      { id: 'o1-2b', promptText: '摘 2 个橙子', promptAudioId: 'guide_fingers', targetAudioId: 'num_2', targetValue: '2', artId: 'orange', math: { target: 2 } },
    ],
  },
  {
    id: 'orchard-2',
    island: 'orchard',
    order: 2,
    template: 'finger_pick',
    minAge: 'junior',
    title: '伸手指摘果子 1–5',
    gestureHint: 'fingers',
    nodeArt: 'strawberry',
    rewardStickerId: 'strawberry',
    mapPos: { x: 28, y: 26 },
    items: [
      { id: 'o2-2', promptText: '摘 2 颗草莓', promptAudioId: 'guide_fingers', targetAudioId: 'num_2', targetValue: '2', artId: 'strawberry', math: { target: 2 } },
      { id: 'o2-4', promptText: '摘 4 颗草莓', promptAudioId: 'guide_fingers', targetAudioId: 'num_4', targetValue: '4', artId: 'strawberry', math: { target: 4 } },
      { id: 'o2-5', promptText: '摘 5 根香蕉', promptAudioId: 'guide_fingers', targetAudioId: 'num_5', targetValue: '5', artId: 'banana', math: { target: 5 } },
      { id: 'o2-3', promptText: '摘 3 个桃子', promptAudioId: 'guide_fingers', targetAudioId: 'num_3', targetValue: '3', artId: 'peach', math: { target: 3 } },
    ],
  },
  {
    id: 'orchard-3',
    island: 'orchard',
    order: 3,
    template: 'pattern_train',
    minAge: 'middle',
    title: '糖果规律小火车',
    gestureHint: 'tap_pat',
    nodeArt: 'train',
    rewardStickerId: 'train',
    milestoneChest: true,
    mapPos: { x: 44, y: 52 },
    items: [
      { id: 'o3-1', promptText: '下一节放什么水果？', promptAudioId: 'pick', targetAudioId: 'word_apple', targetValue: 'apple', artId: 'apple', pattern: { sequence: ['apple', 'banana', 'apple', '?'], answerArt: 'banana', choices: ['banana', 'apple', 'orange'] } },
      { id: 'o3-2', promptText: '找出规律放上车！', promptAudioId: 'pick', targetAudioId: 'word_cat', targetValue: 'cat', artId: 'cat', pattern: { sequence: ['cat', 'dog', 'cat', '?'], answerArt: 'dog', choices: ['dog', 'cat', 'duck'] } },
      { id: 'o3-3', promptText: '太阳月亮排排队！', promptAudioId: 'pick', targetAudioId: 'phonics_hz_ri', targetValue: 'sun', artId: 'sun', pattern: { sequence: ['sun', 'moon', 'sun', '?'], answerArt: 'moon', choices: ['moon', 'sun', 'star'] } },
      { id: 'o3-4', promptText: 'AAB 糖果车厢！', promptAudioId: 'pick', targetAudioId: 'word_grape', targetValue: 'grape', artId: 'grape', pattern: { sequence: ['strawberry', 'strawberry', 'orange', 'strawberry', 'strawberry', '?'], answerArt: 'orange', choices: ['orange', 'strawberry', 'apple'] } },
    ],
  },
  {
    id: 'orchard-4',
    island: 'orchard',
    order: 4,
    template: 'balance_scale',
    minAge: 'middle',
    title: '小兔天平凑一凑（5 以内）',
    gestureHint: 'fingers',
    nodeArt: 'peach',
    rewardStickerId: 'peach',
    mapPos: { x: 59, y: 28 },
    items: [
      { id: 'o4-1', promptText: '1 加几等于 3？', promptAudioId: 'pick', targetAudioId: 'num_2', targetValue: '2', artId: 'apple', math: { target: 3, leftA: 1, missingB: 2 } },
      { id: 'o4-2', promptText: '2 加几等于 4？', promptAudioId: 'pick', targetAudioId: 'num_2', targetValue: '2', artId: 'orange', math: { target: 4, leftA: 2, missingB: 2 } },
      { id: 'o4-3', promptText: '2 加几等于 5？', promptAudioId: 'pick', targetAudioId: 'num_3', targetValue: '3', artId: 'strawberry', math: { target: 5, leftA: 2, missingB: 3 } },
      { id: 'o4-4', promptText: '1 加几等于 5？', promptAudioId: 'pick', targetAudioId: 'num_4', targetValue: '4', artId: 'peach', math: { target: 5, leftA: 1, missingB: 4 } },
    ],
  },
  {
    id: 'orchard-5',
    island: 'orchard',
    order: 5,
    template: 'balance_scale',
    minAge: 'senior',
    title: '小兔天平大挑战（10 以内）',
    gestureHint: 'tap_pat',
    nodeArt: 'grape',
    rewardStickerId: 'grape',
    mapPos: { x: 74, y: 52 },
    items: [
      { id: 'o5-1', promptText: '3 加几等于 6？', promptAudioId: 'pick', targetAudioId: 'num_3', targetValue: '3', artId: 'apple', math: { target: 6, leftA: 3, missingB: 3 } },
      { id: 'o5-2', promptText: '4 加几等于 7？', promptAudioId: 'pick', targetAudioId: 'num_3', targetValue: '3', artId: 'banana', math: { target: 7, leftA: 4, missingB: 3 } },
      { id: 'o5-3', promptText: '5 加几等于 8？', promptAudioId: 'pick', targetAudioId: 'num_3', targetValue: '3', artId: 'grape', math: { target: 8, leftA: 5, missingB: 3 } },
      { id: 'o5-4', promptText: '5 加几等于 9？', promptAudioId: 'pick', targetAudioId: 'num_4', targetValue: '4', artId: 'watermelon', math: { target: 9, leftA: 5, missingB: 4 } },
      { id: 'o5-5', promptText: '6 加几等于 10？', promptAudioId: 'pick', targetAudioId: 'num_4', targetValue: '4', artId: 'orange', math: { target: 10, leftA: 6, missingB: 4 } },
    ],
  },
  {
    id: 'orchard-6',
    island: 'orchard',
    order: 6,
    template: 'whack_mole',
    minAge: 'senior',
    title: '听音拍数字 1–10',
    gestureHint: 'tap_pat',
    nodeArt: 'candy',
    rewardStickerId: 'candy',
    milestoneChest: true,
    mapPos: { x: 87, y: 30 },
    items: [
      { id: 'o6-3', promptText: '拍出数字 3', promptAudioId: 'guide_whack', targetAudioId: 'num_3', targetValue: '3', distractors: ['5', '2', '8'], artId: 'candy' },
      { id: 'o6-6', promptText: '拍出数字 6', promptAudioId: 'guide_whack', targetAudioId: 'num_6', targetValue: '6', distractors: ['9', '4', '2'], artId: 'apple' },
      { id: 'o6-7', promptText: '拍出数字 7', promptAudioId: 'guide_whack', targetAudioId: 'num_7', targetValue: '7', distractors: ['1', '4', '9'], artId: 'orange' },
      { id: 'o6-8', promptText: '拍出数字 8', promptAudioId: 'guide_whack', targetAudioId: 'num_8', targetValue: '8', distractors: ['3', '6', '10'], artId: 'strawberry' },
      { id: 'o6-10', promptText: '拍出数字 10', promptAudioId: 'guide_whack', targetAudioId: 'num_10', targetValue: '10', distractors: ['1', '7', '5'], artId: 'star' },
    ],
  },

  // ===================== 4. 奇趣图形湾 (bay) =====================
  {
    id: 'bay-1',
    island: 'bay',
    order: 1,
    template: 'shape_castle',
    minAge: 'junior',
    title: '阳光形状沙堡',
    gestureHint: 'tap_pat',
    nodeArt: 'star',
    rewardStickerId: 'star',
    mapPos: { x: 13, y: 44 },
    items: [
      { id: 'b1-circle', promptText: '把圆形放进沙堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'circle', artId: 'sun', shape: 'circle' },
      { id: 'b1-square', promptText: '把正方形放进沙堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'square', artId: 'chest', shape: 'square' },
      { id: 'b1-tri', promptText: '把三角形放进沙堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'triangle', artId: 'mountain', shape: 'triangle' },
      { id: 'b1-star', promptText: '把五角星放进沙堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'star', artId: 'star', shape: 'star' },
    ],
  },
  {
    id: 'bay-2',
    island: 'bay',
    order: 2,
    template: 'shadow_guess',
    minAge: 'junior',
    title: '镜子湖动物剪影',
    gestureHint: 'tap_pat',
    nodeArt: 'duck',
    rewardStickerId: 'duck',
    mapPos: { x: 28, y: 26 },
    items: [
      { id: 'b2-cat', promptText: '影子是谁？小猫', promptAudioId: 'guide_shadow', targetAudioId: 'q_name_cat', targetValue: '小猫', distractors: ['小狗', '小鸭', '青蛙'], artId: 'cat', distractorArts: ['dog', 'duck', 'frog'] },
      { id: 'b2-rabbit', promptText: '影子是谁？小兔', promptAudioId: 'guide_shadow', targetAudioId: 'q_name_rabbit', targetValue: '小兔', distractors: ['小熊', '小猪', '小鱼'], artId: 'rabbit', distractorArts: ['bear', 'pig', 'fish'] },
      { id: 'b2-fish', promptText: '影子是谁？小鱼', promptAudioId: 'guide_shadow', targetAudioId: 'q_name_fish', targetValue: '小鱼', distractors: ['小鸭', '小猫', '青蛙'], artId: 'fish', distractorArts: ['duck', 'cat', 'frog'] },
      { id: 'b2-bear', promptText: '影子是谁？小熊', promptAudioId: 'guide_shadow', targetAudioId: 'q_name_bear', targetValue: '小熊', distractors: ['小猪', '小兔', '小狗'], artId: 'bear', distractorArts: ['pig', 'rabbit', 'dog'] },
    ],
  },
  {
    id: 'bay-3',
    island: 'bay',
    order: 3,
    template: 'memory_pair',
    minAge: 'middle',
    title: '小动物翻翻找朋友',
    gestureHint: 'tap_pat',
    nodeArt: 'frog',
    rewardStickerId: 'frog',
    milestoneChest: true,
    mapPos: { x: 44, y: 52 },
    items: [
      { id: 'b3-cat', promptText: '小猫', promptAudioId: 'guide_memory', targetAudioId: 'q_name_cat', targetValue: '小猫', artId: 'cat' },
      { id: 'b3-dog', promptText: '小狗', promptAudioId: 'guide_memory', targetAudioId: 'q_name_dog', targetValue: '小狗', artId: 'dog' },
      { id: 'b3-duck', promptText: '小鸭', promptAudioId: 'guide_memory', targetAudioId: 'q_name_duck', targetValue: '小鸭', artId: 'duck' },
      { id: 'b3-frog', promptText: '青蛙', promptAudioId: 'guide_memory', targetAudioId: 'q_name_frog', targetValue: '青蛙', artId: 'frog' },
    ],
  },
  {
    id: 'bay-4',
    island: 'bay',
    order: 4,
    template: 'tilt_maze',
    minAge: 'middle',
    title: '掌心滚球迷宫',
    gestureHint: 'tilt',
    nodeArt: 'chest',
    rewardStickerId: 'chest',
    mapPos: { x: 59, y: 28 },
    items: [
      { id: 'b4-apple', promptText: '滚到苹果宝箱！', promptAudioId: 'lets_go', targetAudioId: 'word_apple', targetValue: '苹果', artId: 'apple', distractorArts: ['banana', 'orange'] },
      { id: 'b4-star', promptText: '滚到星星宝箱！', promptAudioId: 'lets_go', targetAudioId: 'phonics_en_star', targetValue: '星星', artId: 'star', distractorArts: ['moon', 'cloud'] },
      { id: 'b4-fish', promptText: '滚到小鱼宝箱！', promptAudioId: 'lets_go', targetAudioId: 'q_name_fish', targetValue: '小鱼', artId: 'fish', distractorArts: ['duck', 'frog'] },
      { id: 'b4-cat', promptText: '滚到小猫宝箱！', promptAudioId: 'lets_go', targetAudioId: 'q_name_cat', targetValue: '小猫', artId: 'cat', distractorArts: ['dog', 'pig'] },
    ],
  },
  {
    id: 'bay-5',
    island: 'bay',
    order: 5,
    template: 'shape_castle',
    minAge: 'middle',
    title: '梦幻城堡大建造',
    gestureHint: 'tap_pat',
    nodeArt: 'diamond' in {} ? 'star' : 'trophy',
    rewardStickerId: 'trophy',
    mapPos: { x: 74, y: 52 },
    items: [
      { id: 'b5-heart', promptText: '把爱心放进城堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'heart', artId: 'flower', shape: 'heart' },
      { id: 'b5-diamond', promptText: '把菱形放进城堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'diamond', artId: 'star', shape: 'diamond' },
      { id: 'b5-star', promptText: '把五角星放进城堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'star', artId: 'star', shape: 'star' },
      { id: 'b5-tri', promptText: '把三角形放进城堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'triangle', artId: 'mountain', shape: 'triangle' },
      { id: 'b5-circle', promptText: '把圆形放进城堡', promptAudioId: 'beach_intro', targetAudioId: 'beach_pick', targetValue: 'circle', artId: 'sun', shape: 'circle' },
    ],
  },
  {
    id: 'bay-6',
    island: 'bay',
    order: 6,
    template: 'pattern_train',
    minAge: 'senior',
    title: '空间颜色规律号',
    gestureHint: 'tap_pat',
    nodeArt: 'bus',
    rewardStickerId: 'bus',
    milestoneChest: true,
    mapPos: { x: 87, y: 30 },
    items: [
      { id: 'b6-1', promptText: '按规律找下一辆！', promptAudioId: 'pick', targetAudioId: 'phonics_en_red', targetValue: 'car', artId: 'car', pattern: { sequence: ['car', 'bus', 'rocket', 'car', 'bus', '?'], answerArt: 'rocket', choices: ['rocket', 'car', 'bus'] } },
      { id: 'b6-2', promptText: '找水果三连规律！', promptAudioId: 'pick', targetAudioId: 'phonics_en_apple', targetValue: 'apple', artId: 'apple', pattern: { sequence: ['apple', 'orange', 'grape', 'apple', 'orange', '?'], answerArt: 'grape', choices: ['grape', 'apple', 'banana'] } },
      { id: 'b6-3', promptText: '海洋朋友排排队！', promptAudioId: 'pick', targetAudioId: 'q_name_fish', targetValue: 'fish', artId: 'fish', pattern: { sequence: ['fish', 'duck', 'fish', 'duck', '?'], answerArt: 'fish', choices: ['fish', 'duck', 'frog'] } },
      { id: 'b6-4', promptText: '星空天气规律！', promptAudioId: 'pick', targetAudioId: 'phonics_en_star', targetValue: 'star', artId: 'star', pattern: { sequence: ['sun', 'cloud', 'star', 'sun', 'cloud', '?'], answerArt: 'star', choices: ['star', 'moon', 'sun'] } },
    ],
  },

  // ===================== 5. 奇幻探索岛 (discovery) =====================
  {
    id: 'discovery-1',
    island: 'discovery',
    order: 1,
    template: 'whack_mole',
    minAge: 'junior',
    title: '英语动物拍拍乐',
    gestureHint: 'tap_pat',
    nodeArt: 'dog',
    rewardStickerId: 'dog',
    mapPos: { x: 13, y: 42 },
    items: [
      { id: 'd1-cat', promptText: '拍出 Cat（小猫）', promptAudioId: 'guide_whack', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['dog', 'duck', 'pig'], artId: 'cat', distractorArts: ['dog', 'duck', 'pig'] },
      { id: 'd1-dog', promptText: '拍出 Dog（小狗）', promptAudioId: 'guide_whack', targetAudioId: 'phonics_en_dog', targetValue: 'dog', distractors: ['cat', 'frog', 'bear'], artId: 'dog', distractorArts: ['cat', 'frog', 'bear'] },
      { id: 'd1-duck', promptText: '拍出 Duck（小鸭）', promptAudioId: 'guide_whack', targetAudioId: 'phonics_en_duck', targetValue: 'duck', distractors: ['pig', 'fish', 'cat'], artId: 'duck', distractorArts: ['pig', 'fish', 'cat'] },
      { id: 'd1-bear', promptText: '拍出 Bear（小熊）', promptAudioId: 'guide_whack', targetAudioId: 'phonics_en_bear', targetValue: 'bear', distractors: ['rabbit', 'dog', 'frog'], artId: 'bear', distractorArts: ['rabbit', 'dog', 'frog'] },
    ],
  },
  {
    id: 'discovery-2',
    island: 'discovery',
    order: 2,
    template: 'fruit_slice',
    minAge: 'middle',
    title: '双刃切音果 A–F',
    gestureHint: 'slice',
    nodeArt: 'banana',
    rewardStickerId: 'banana',
    mapPos: { x: 28, y: 26 },
    items: [
      { id: 'd2-a', promptText: '切出字母 A', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_A', targetValue: 'A', distractors: ['B', 'C', 'D'], artId: 'apple' },
      { id: 'd2-b', promptText: '切出字母 B', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_B', targetValue: 'B', distractors: ['A', 'D', 'E'], artId: 'banana' },
      { id: 'd2-c', promptText: '切出字母 C', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_C', targetValue: 'C', distractors: ['E', 'B', 'F'], artId: 'cat' },
      { id: 'd2-e', promptText: '切出字母 E', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_E', targetValue: 'E', distractors: ['F', 'C', 'A'], artId: 'egg' },
      { id: 'd2-f', promptText: '切出字母 F', promptAudioId: 'guide_slice', targetAudioId: 'phonics_en_F', targetValue: 'F', distractors: ['E', 'B', 'D'], artId: 'fish' },
    ],
  },
  {
    id: 'discovery-3',
    island: 'discovery',
    order: 3,
    template: 'steer_drive',
    minAge: 'middle',
    title: '小小驾驶舱·英语路牌',
    gestureHint: 'steer',
    nodeArt: 'car',
    rewardStickerId: 'car',
    milestoneChest: true,
    mapPos: { x: 44, y: 52 },
    items: [
      { id: 'd3-apple', promptText: '开向 Apple！', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_apple', targetValue: 'apple', distractors: ['banana', 'orange'], artId: 'apple', distractorArts: ['banana', 'orange'] },
      { id: 'd3-sun', promptText: '开向 Sun！', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_sun', targetValue: 'sun', distractors: ['star', 'fish'], artId: 'sun', distractorArts: ['star', 'fish'] },
      { id: 'd3-cat', promptText: '开向 Cat！', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['dog', 'duck'], artId: 'cat', distractorArts: ['dog', 'duck'] },
      { id: 'd3-egg', promptText: '开向 Egg！', promptAudioId: 'guide_catch', targetAudioId: 'phonics_en_egg', targetValue: 'egg', distractors: ['apple', 'bed'], artId: 'egg', distractorArts: ['apple', 'bed'] },
    ],
  },
  {
    id: 'discovery-4',
    island: 'discovery',
    order: 4,
    template: 'clap_rhythm',
    minAge: 'middle',
    title: '拍手英语音乐会',
    gestureHint: 'clap',
    nodeArt: 'drum',
    rewardStickerId: 'drum',
    mapPos: { x: 59, y: 28 },
    items: [
      { id: 'd4-1', promptText: '拍手数：One Two Three!', promptAudioId: 'lets_go', targetAudioId: 'phonics_en_one', targetValue: 'One Two Three', artId: 'drum', beats: ['ONE', 'TWO', 'THREE'] },
      { id: 'd4-2', promptText: '拍手唱：Red Blue Green!', promptAudioId: 'lets_go', targetAudioId: 'phonics_en_red', targetValue: 'Red Blue Green', artId: 'star', beats: ['RED', 'BLUE', 'GREEN'] },
      { id: 'd4-3', promptText: '拍手叫：Cat Dog Duck!', promptAudioId: 'lets_go', targetAudioId: 'phonics_en_cat', targetValue: 'Cat Dog Duck', artId: 'cat', beats: ['CAT', 'DOG', 'DUCK'] },
      { id: 'd4-4', promptText: '拍手欢呼：Sun Star Sky!', promptAudioId: 'lets_go', targetAudioId: 'phonics_en_sun', targetValue: 'Sun Star Sky', artId: 'sun', beats: ['SUN', 'STAR', 'YAY!'] },
    ],
  },
  {
    id: 'discovery-5',
    island: 'discovery',
    order: 5,
    template: 'bubble_speak',
    minAge: 'senior',
    title: '英语大声吹泡泡',
    gestureHint: 'speak',
    nodeArt: 'egg',
    rewardStickerId: 'egg',
    mapPos: { x: 74, y: 52 },
    items: [
      { id: 'd5-apple', promptText: '跟我读：Apple', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_apple', targetValue: 'apple', artId: 'apple' },
      { id: 'd5-cat', promptText: '跟我读：Cat', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_cat', targetValue: 'cat', artId: 'cat' },
      { id: 'd5-dog', promptText: '跟我读：Dog', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_dog', targetValue: 'dog', artId: 'dog' },
      { id: 'd5-sun', promptText: '跟我读：Sun', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_sun', targetValue: 'sun', artId: 'sun' },
      { id: 'd5-star', promptText: '跟我读：Star', promptAudioId: 'guide_bubble', targetAudioId: 'phonics_en_star', targetValue: 'star', artId: 'star' },
    ],
  },
  {
    id: 'discovery-6',
    island: 'discovery',
    order: 6,
    template: 'slide_blend',
    minAge: 'senior',
    title: '英语 CVC 魔法拼词',
    gestureHint: 'slide',
    nodeArt: 'rocket',
    rewardStickerId: 'rocket',
    milestoneChest: true,
    mapPos: { x: 87, y: 30 },
    items: [
      { id: 'd6-cat', promptText: '拼出单词 cat', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_cat', targetValue: 'cat', distractors: ['d', 'og'], artId: 'cat', fusion: { left: 'c', right: 'at', result: 'cat', leftAudioId: 'phonics_en_ph_c', rightAudioId: 'phonics_en_ph_at', meaning: '小猫' } },
      { id: 'd6-dog', promptText: '拼出单词 dog', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_dog', targetValue: 'dog', distractors: ['c', 'at'], artId: 'dog', fusion: { left: 'd', right: 'og', result: 'dog', leftAudioId: 'phonics_en_ph_d', rightAudioId: 'phonics_en_ph_og', meaning: '小狗' } },
      { id: 'd6-sun', promptText: '拼出单词 sun', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_sun', targetValue: 'sun', distractors: ['b', 'ed'], artId: 'sun', fusion: { left: 's', right: 'un', result: 'sun', leftAudioId: 'phonics_en_ph_s', rightAudioId: 'phonics_en_ph_un', meaning: '太阳' } },
      { id: 'd6-bed', promptText: '拼出单词 bed', promptAudioId: 'guide_fusion_en', targetAudioId: 'phonics_en_bed', targetValue: 'bed', distractors: ['s', 'un'], artId: 'bed', fusion: { left: 'b', right: 'ed', result: 'bed', leftAudioId: 'phonics_en_ph_b', rightAudioId: 'phonics_en_ph_ed', meaning: '小床' } },
    ],
  },
];
