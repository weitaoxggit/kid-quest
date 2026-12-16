import type { AgeBand, MasteryEntry } from '../core/Save';

export type HanziUnit = 1 | 2 | 3;

export interface HanziItem {
  id: string;
  char: string;
  pinyin: string;
  unit: HanziUnit;
  sayAudio: string;
  magicAudio: string;
  magicText: string;
  artKey: string;
  pictographHint: string;
}

export interface HanziCombineDef {
  id: string;
  targetChar: string;
  parts: [string, string];
  artKey: string;
  magicAudio: string;
  magicText: string;
}

export interface HanziWordPuzzle {
  id: string;
  word: string;
  fixedChar: string;
  missingChar: string;
  missingFirst: boolean;
  options: string[];
  artKey: string;
  wordAudio: string;
  wordText: string;
}

export type HanziPhase = 'trace' | 'combine' | 'word';

export interface HanziRoundPlan {
  phase: HanziPhase;
  item: HanziItem;
  combine?: HanziCombineDef;
  wordPuzzle?: HanziWordPuzzle;
}

/**
 * 30 curated preschool Chinese characters backed by offline MakeMeAHanzi stroke JSON:
 * - Unit 1 (18): Concrete pictographs (日 月 山 水 火 木 口 人 大 小 马 土 花 雨 云 鱼 鸟 手)
 * - Unit 2 (4): Orientation & time pairs (上 下 早 天)
 * - Unit 3 (8): Associative compound Hanzi (林 森 明 休 鲜 好 尖 看)
 */
export const HANZI_ITEMS: HanziItem[] = [
  // Unit 1: Pictographs (18)
  { id: 'hz_ri', char: '日', pinyin: 'rì', unit: 1, sayAudio: 'phonics/hz_ri.mp3', magicAudio: 'tts-v5/v5_hz_ri.mp3', magicText: '日！圆圆的太阳公公出来啦！', artKey: 'hz_sun', pictographHint: 'sun' },
  { id: 'hz_yue', char: '月', pinyin: 'yuè', unit: 1, sayAudio: 'phonics/hz_yue.mp3', magicAudio: 'tts-v5/v5_hz_yue.mp3', magicText: '月！弯弯的月亮挂在天上！', artKey: 'hz_moon', pictographHint: 'moon' },
  { id: 'hz_shan', char: '山', pinyin: 'shān', unit: 1, sayAudio: 'phonics/hz_shan.mp3', magicAudio: 'tts-v5/v5_hz_shan.mp3', magicText: '山！高高的大山连在一起！', artKey: 'hz_mountain', pictographHint: 'mountain' },
  { id: 'hz_shui', char: '水', pinyin: 'shuǐ', unit: 1, sayAudio: 'phonics/hz_shui.mp3', magicAudio: 'tts-v5/v5_hz_shui.mp3', magicText: '水！清清凉凉的小水滴！', artKey: 'hz_water', pictographHint: 'water' },
  { id: 'hz_huo', char: '火', pinyin: 'huǒ', unit: 1, sayAudio: 'phonics/hz_huo.mp3', magicAudio: 'tts-v5/v5_hz_huo.mp3', magicText: '火！暖暖的小火苗跳起来啦！', artKey: 'hz_fire', pictographHint: 'fire' },
  { id: 'hz_mu', char: '木', pinyin: 'mù', unit: 1, sayAudio: 'phonics/hz_mu.mp3', magicAudio: 'tts-v5/v5_hz_mu.mp3', magicText: '木！长成一棵大树啦！', artKey: 'hz_tree', pictographHint: 'tree' },
  { id: 'hz_kou', char: '口', pinyin: 'kǒu', unit: 1, sayAudio: 'phonics/hz_kou.mp3', magicAudio: 'tts-v5/v5_hz_kou.mp3', magicText: '口！张开嘴巴笑哈哈！', artKey: 'hz_mouth', pictographHint: 'mouth' },
  { id: 'hz_ren', char: '人', pinyin: 'rén', unit: 1, sayAudio: 'phonics/hz_ren.mp3', magicAudio: 'tts-v5/v5_hz_ren.mp3', magicText: '人！两条腿稳稳地站着！', artKey: 'hz_person', pictographHint: 'person' },
  { id: 'hz_da', char: '大', pinyin: 'dà', unit: 1, sayAudio: 'phonics/hz_da.mp3', magicAudio: 'tts-v5/v5_hz_da.mp3', magicText: '大！张开双臂，像大象一样大！', artKey: 'hz_elephant', pictographHint: 'big' },
  { id: 'hz_xiao', char: '小', pinyin: 'xiǎo', unit: 1, sayAudio: 'phonics/hz_xiao.mp3', magicAudio: 'tts-v5/v5_hz_xiao.mp3', magicText: '小！一只小小嫩黄鸡！', artKey: 'hz_chick', pictographHint: 'small' },
  { id: 'hz_ma', char: '马', pinyin: 'mǎ', unit: 1, sayAudio: 'phonics/hz_ma.mp3', magicAudio: 'tts-v5/v5_hz_ma.mp3', magicText: '马！哒哒哒，小马跑过来啦！', artKey: 'hz_horse', pictographHint: 'horse' },
  { id: 'hz_tu', char: '土', pinyin: 'tǔ', unit: 1, sayAudio: 'phonics/hz_tu.mp3', magicAudio: 'tts-v5/v5_hz_tu.mp3', magicText: '土！泥土里长出绿绿的小芽啦！', artKey: 'hz_seedling', pictographHint: 'soil' },
  { id: 'hz_hua', char: '花', pinyin: 'huā', unit: 1, sayAudio: 'tts-v5/v5_say_hua.mp3', magicAudio: 'tts-v5/v5_hz_hua.mp3', magicText: '花！春天来了，小红花开啦！', artKey: 'tr_flower', pictographHint: 'flower' },
  { id: 'hz_yu2', char: '雨', pinyin: 'yǔ', unit: 1, sayAudio: 'tts-v5/v5_say_yu2.mp3', magicAudio: 'tts-v5/v5_hz_yu2.mp3', magicText: '雨！哗啦啦，小雨滴落下来啦！', artKey: 'prop_cloud', pictographHint: 'rain' },
  { id: 'hz_yun', char: '云', pinyin: 'yún', unit: 1, sayAudio: 'tts-v5/v5_say_yun.mp3', magicAudio: 'tts-v5/v5_hz_yun.mp3', magicText: '云！白白的云朵在天上飘呀飘！', artKey: 'prop_cloud', pictographHint: 'cloud' },
  { id: 'hz_fish', char: '鱼', pinyin: 'yú', unit: 1, sayAudio: 'tts-v5/v5_say_fish.mp3', magicAudio: 'tts-v5/v5_hz_fish.mp3', magicText: '鱼！小鱼在水里自由自在游！', artKey: 'tr_wave', pictographHint: 'fish' },
  { id: 'hz_niao', char: '鸟', pinyin: 'niǎo', unit: 1, sayAudio: 'tts-v5/v5_say_niao.mp3', magicAudio: 'tts-v5/v5_hz_niao.mp3', magicText: '鸟！叽叽喳喳，小鸟飞上树梢！', artKey: 'sticker_duck', pictographHint: 'bird' },
  { id: 'hz_shou', char: '手', pinyin: 'shǒu', unit: 1, sayAudio: 'tts-v5/v5_say_shou.mp3', magicAudio: 'tts-v5/v5_hz_shou.mp3', magicText: '手！伸出可爱的小手拍一拍！', artKey: 'prop_hand', pictographHint: 'hand' },

  // Unit 2: Orientation & sky (4)
  { id: 'hz_shang', char: '上', pinyin: 'shàng', unit: 2, sayAudio: 'tts-v5/v5_say_shang.mp3', magicAudio: 'tts-v5/v5_hz_shang.mp3', magicText: '上！坐上小火箭飞到高高的上面！', artKey: 'sticker_rocket', pictographHint: 'up' },
  { id: 'hz_xia', char: '下', pinyin: 'xià', unit: 2, sayAudio: 'tts-v5/v5_say_xia.mp3', magicAudio: 'tts-v5/v5_hz_xia.mp3', magicText: '下！顺着滑梯滑到下面来！', artKey: 'tr_wave', pictographHint: 'down' },
  { id: 'hz_zao', char: '早', pinyin: 'zǎo', unit: 2, sayAudio: 'tts-v5/v5_say_zao.mp3', magicAudio: 'tts-v5/v5_hz_zao.mp3', magicText: '早！太阳升起来，小朋友早安！', artKey: 'sticker_sun', pictographHint: 'sun' },
  { id: 'hz_tian', char: '天', pinyin: 'tiān', unit: 2, sayAudio: 'tts-v5/v5_say_tian.mp3', magicAudio: 'tts-v5/v5_hz_tian.mp3', magicText: '天！蓝蓝的天空挂着彩虹！', artKey: 'sticker_rainbow', pictographHint: 'sky' },

  // Unit 3: Associative Compound Hanzi (8)
  { id: 'hz_lin', char: '林', pinyin: 'lín', unit: 3, sayAudio: 'tts-v5/v5_say_lin.mp3', magicAudio: 'tts-v5/v5_hz_lin.mp3', magicText: '林！两棵大树在一起，变成小树林！', artKey: 'hz_tree', pictographHint: 'tree' },
  { id: 'hz_sen', char: '森', pinyin: 'sēn', unit: 3, sayAudio: 'tts-v5/v5_say_sen.mp3', magicAudio: 'tts-v5/v5_hz_sen.mp3', magicText: '森！三棵大树在一起，是大大大森林！', artKey: 'hz_tree', pictographHint: 'tree' },
  { id: 'hz_ming', char: '明', pinyin: 'míng', unit: 3, sayAudio: 'tts-v5/v5_say_ming.mp3', magicAudio: 'tts-v5/v5_hz_ming.mp3', magicText: '明！太阳和月亮在一起，天空真明亮！', artKey: 'hz_sun', pictographHint: 'sun' },
  { id: 'hz_xiu', char: '休', pinyin: 'xiū', unit: 3, sayAudio: 'tts-v5/v5_say_xiu.mp3', magicAudio: 'tts-v5/v5_hz_xiu.mp3', magicText: '休！人靠在大树旁休息一会儿！', artKey: 'hz_person', pictographHint: 'person' },
  { id: 'hz_xian', char: '鲜', pinyin: 'xiān', unit: 3, sayAudio: 'tts-v5/v5_say_xian.mp3', magicAudio: 'tts-v5/v5_hz_xian.mp3', magicText: '鲜！小鱼和小羊在一起，味道真鲜美！', artKey: 'food_egg', pictographHint: 'fish' },
  { id: 'hz_hao', char: '好', pinyin: 'hǎo', unit: 3, sayAudio: 'tts-v5/v5_say_hao.mp3', magicAudio: 'tts-v5/v5_hz_hao.mp3', magicText: '好！妈妈抱着小宝宝，多美好呀！', artKey: 'sticker_star', pictographHint: 'star' },
  { id: 'hz_jian', char: '尖', pinyin: 'jiān', unit: 3, sayAudio: 'tts-v5/v5_say_jian.mp3', magicAudio: 'tts-v5/v5_hz_jian.mp3', magicText: '尖！上面小下面大，尖尖的小山峰！', artKey: 'hz_mountain', pictographHint: 'mountain' },
  { id: 'hz_kan', char: '看', pinyin: 'kàn', unit: 3, sayAudio: 'tts-v5/v5_say_kan.mp3', magicAudio: 'tts-v5/v5_hz_kan.mp3', magicText: '看！把手搭在眼睛上，看看远方！', artKey: 'prop_hand', pictographHint: 'hand' },
];

export const HANZI_COMBINES: HanziCombineDef[] = [
  { id: 'cb_lin', targetChar: '林', parts: ['木', '木'], artKey: 'hz_tree', magicAudio: 'tts-v5/v5_hz_lin.mp3', magicText: '林！两棵大树在一起，变成小树林！' },
  { id: 'cb_ming', targetChar: '明', parts: ['日', '月'], artKey: 'hz_sun', magicAudio: 'tts-v5/v5_hz_ming.mp3', magicText: '明！太阳和月亮在一起，天空真明亮！' },
  { id: 'cb_xiu', targetChar: '休', parts: ['人', '木'], artKey: 'hz_person', magicAudio: 'tts-v5/v5_hz_xiu.mp3', magicText: '休！人靠在大树旁休息一会儿！' },
  { id: 'cb_sen', targetChar: '森', parts: ['木', '林'], artKey: 'hz_tree', magicAudio: 'tts-v5/v5_hz_sen.mp3', magicText: '森！三棵大树在一起，是大大大森林！' },
  { id: 'cb_xian', targetChar: '鲜', parts: ['鱼', '羊'], artKey: 'food_egg', magicAudio: 'tts-v5/v5_hz_xian.mp3', magicText: '鲜！小鱼和小羊在一起，味道真鲜美！' },
  { id: 'cb_hao', targetChar: '好', parts: ['女', '子'], artKey: 'sticker_star', magicAudio: 'tts-v5/v5_hz_hao.mp3', magicText: '好！妈妈抱着小宝宝，多美好呀！' },
  { id: 'cb_jian', targetChar: '尖', parts: ['小', '大'], artKey: 'hz_mountain', magicAudio: 'tts-v5/v5_hz_jian.mp3', magicText: '尖！上面小下面大，尖尖的小山峰！' },
  { id: 'cb_kan', targetChar: '看', parts: ['手', '目'], artKey: 'prop_hand', magicAudio: 'tts-v5/v5_hz_kan.mp3', magicText: '看！把手搭在眼睛上，看看远方！' },
];

export const HANZI_WORD_PUZZLES: HanziWordPuzzle[] = [
  { id: 'hw_huoshan', word: '火山', fixedChar: '火', missingChar: '山', missingFirst: false, options: ['山', '水', '木'], artKey: 'hz_mountain', wordAudio: 'tts-v5/v5_hz_w_huoshan.mp3', wordText: '火山！冒着小火苗的大火山！' },
  { id: 'hw_xiaoma', word: '小马', fixedChar: '小', missingChar: '马', missingFirst: false, options: ['马', '鸟', '鱼'], artKey: 'hz_horse', wordAudio: 'tts-v5/v5_hz_w_xiaoma.mp3', wordText: '小马！哒哒跑的可爱小马！' },
  { id: 'hw_xiayu', word: '下雨', fixedChar: '下', missingChar: '雨', missingFirst: false, options: ['雨', '云', '火'], artKey: 'prop_cloud', wordAudio: 'tts-v5/v5_hz_w_xiayu.mp3', wordText: '下雨！云朵下面落小雨滴啦！' },
  { id: 'hw_senlin', word: '森林', fixedChar: '森', missingChar: '林', missingFirst: false, options: ['林', '山', '土'], artKey: 'hz_tree', wordAudio: 'tts-v5/v5_hz_w_senlin.mp3', wordText: '森林！大树好多好多的大森林！' },
  { id: 'hw_mingtian', word: '明天', fixedChar: '明', missingChar: '天', missingFirst: false, options: ['天', '月', '水'], artKey: 'hz_sun', wordAudio: 'tts-v5/v5_hz_w_mingtian.mp3', wordText: '明天！太阳和月亮轮流上班！' },
  { id: 'hw_dayu', word: '大鱼', fixedChar: '大', missingChar: '鱼', missingFirst: false, options: ['鱼', '鸟', '马'], artKey: 'tr_wave', wordAudio: 'tts-v5/v5_hz_w_dayu.mp3', wordText: '大鱼！海里游来一条大鱼！' },
];

function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Build 5-round 3-phase Hanzi session:
 * - Rounds 1-2 ('trace'): Pictograph tracing with subtle silhouette overlay
 * - Rounds 3-4 ('combine'): Merge two radical/character cards -> compound character!
 * - Round 5 ('word'): Match missing character to build a 2-character Chinese word
 */
export function buildHanziSessionPlan(
  ageBand: AgeBand,
  mastery: Record<string, MasteryEntry>,
  rng: () => number = Math.random
): HanziRoundPlan[] {
  const tracePool = shuffle(
    HANZI_ITEMS.filter((h) => h.unit <= (ageBand === '3-4' ? 1 : 2)),
    rng
  ).sort((a, b) => (mastery[a.id]?.box ?? -1) - (mastery[b.id]?.box ?? -1));

  const combines = shuffle(HANZI_COMBINES, rng);
  const words = shuffle(HANZI_WORD_PUZZLES, rng);

  const byChar = Object.fromEntries(HANZI_ITEMS.map((h) => [h.char, h]));
  const c0 = combines[0]!;
  const c1 = combines[1]!;
  const w0 = words[0]!;
  const wTargetItem = byChar[w0.missingChar] ?? tracePool[2]!;

  return [
    { phase: 'trace', item: tracePool[0]! },
    { phase: 'trace', item: tracePool[1]! },
    { phase: 'combine', item: byChar[c0.targetChar]!, combine: c0 },
    { phase: 'combine', item: byChar[c1.targetChar]!, combine: c1 },
    {
      phase: 'word',
      item: wTargetItem,
      wordPuzzle: {
        ...w0,
        options: w0.options.slice(0, ageBand === '3-4' ? 2 : 3),
      },
    },
  ];
}
