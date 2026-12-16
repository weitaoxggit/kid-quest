export interface HanziItem {
  id: string;
  char: string;
  pinyin: string;
  /** Verified offline phonics audio in public/audio/phonics/ */
  sayAudio: string;
  /** Warm transformation narration in public/audio/tts-v5/ */
  magicAudio: string;
  magicText: string;
  /** 3D Fluent illustration that the written Hanzi transforms into! */
  artKey: string;
}

/**
 * 12 classic 2–4 stroke Chinese pictographs (all backed by offline MakeMeAHanzi JSON in public/data/hanzi/).
 */
export const HANZI_ITEMS: HanziItem[] = [
  { id: 'hz_ri', char: '日', pinyin: 'rì', sayAudio: 'phonics/hz_ri.mp3', magicAudio: 'tts-v5/v5_hz_ri.mp3', magicText: '日！圆圆的太阳公公出来啦！', artKey: 'hz_sun' },
  { id: 'hz_yue', char: '月', pinyin: 'yuè', sayAudio: 'phonics/hz_yue.mp3', magicAudio: 'tts-v5/v5_hz_yue.mp3', magicText: '月！弯弯的月亮挂在天上！', artKey: 'hz_moon' },
  { id: 'hz_shan', char: '山', pinyin: 'shān', sayAudio: 'phonics/hz_shan.mp3', magicAudio: 'tts-v5/v5_hz_shan.mp3', magicText: '山！高高的大山连在一起！', artKey: 'hz_mountain' },
  { id: 'hz_shui', char: '水', pinyin: 'shuǐ', sayAudio: 'phonics/hz_shui.mp3', magicAudio: 'tts-v5/v5_hz_shui.mp3', magicText: '水！清清凉凉的小水滴！', artKey: 'hz_water' },
  { id: 'hz_huo', char: '火', pinyin: 'huǒ', sayAudio: 'phonics/hz_huo.mp3', magicAudio: 'tts-v5/v5_hz_huo.mp3', magicText: '火！暖暖的小火苗跳起来啦！', artKey: 'hz_fire' },
  { id: 'hz_mu', char: '木', pinyin: 'mù', sayAudio: 'phonics/hz_mu.mp3', magicAudio: 'tts-v5/v5_hz_mu.mp3', magicText: '木！长成一棵大树啦！', artKey: 'hz_tree' },
  { id: 'hz_kou', char: '口', pinyin: 'kǒu', sayAudio: 'phonics/hz_kou.mp3', magicAudio: 'tts-v5/v5_hz_kou.mp3', magicText: '口！张开嘴巴笑哈哈！', artKey: 'hz_mouth' },
  { id: 'hz_ren', char: '人', pinyin: 'rén', sayAudio: 'phonics/hz_ren.mp3', magicAudio: 'tts-v5/v5_hz_ren.mp3', magicText: '人！两条腿稳稳地站着！', artKey: 'hz_person' },
  { id: 'hz_da', char: '大', pinyin: 'dà', sayAudio: 'phonics/hz_da.mp3', magicAudio: 'tts-v5/v5_hz_da.mp3', magicText: '大！张开双臂，像大象一样大！', artKey: 'hz_elephant' },
  { id: 'hz_xiao', char: '小', pinyin: 'xiǎo', sayAudio: 'phonics/hz_xiao.mp3', magicAudio: 'tts-v5/v5_hz_xiao.mp3', magicText: '小！一只小小嫩黄鸡！', artKey: 'hz_chick' },
  { id: 'hz_ma', char: '马', pinyin: 'mǎ', sayAudio: 'phonics/hz_ma.mp3', magicAudio: 'tts-v5/v5_hz_ma.mp3', magicText: '马！哒哒哒，小马跑过来啦！', artKey: 'hz_horse' },
  { id: 'hz_tu', char: '土', pinyin: 'tǔ', sayAudio: 'phonics/hz_tu.mp3', magicAudio: 'tts-v5/v5_hz_tu.mp3', magicText: '土！泥土里长出绿绿的小芽啦！', artKey: 'hz_seedling' },
];
