export interface StickerDef {
  id: string;
  artKey: string;
  spokenName: string;
  sayAudio: string;
  isFood?: boolean;
}

export const STICKER_CATALOG: StickerDef[] = [
  { id: 'sticker_star', artKey: 'sticker_star', spokenName: '亮晶晶的小星星', sayAudio: 'tts-v5/v5_st_star.mp3' },
  { id: 'sticker_rainbow', artKey: 'sticker_rainbow', spokenName: '七色彩虹', sayAudio: 'tts-v5/v5_st_rainbow.mp3' },
  { id: 'sticker_panda', artKey: 'sticker_panda', spokenName: '胖嘟嘟的小熊猫', sayAudio: 'tts-v5/v5_st_panda.mp3' },
  { id: 'sticker_unicorn', artKey: 'sticker_unicorn', spokenName: '魔法独角兽', sayAudio: 'tts-v5/v5_st_unicorn.mp3' },
  { id: 'sticker_butterfly', artKey: 'sticker_butterfly', spokenName: '会跳舞的小蝴蝶', sayAudio: 'tts-v5/v5_st_butterfly.mp3' },
  { id: 'sticker_sun', artKey: 'sticker_sun', spokenName: '笑眯眯的太阳公公', sayAudio: 'tts-v5/v5_st_sun.mp3' },
  { id: 'sticker_cat', artKey: 'sticker_cat', spokenName: '喵喵小花猫', sayAudio: 'tts-v5/v5_st_cat.mp3' },
  { id: 'sticker_dog', artKey: 'sticker_dog', spokenName: '汪汪小狗狗', sayAudio: 'tts-v5/v5_st_dog.mp3' },
  { id: 'sticker_duck', artKey: 'sticker_duck', spokenName: '嘎嘎小黄鸭', sayAudio: 'tts-v5/v5_st_duck.mp3' },
  { id: 'sticker_rabbit', artKey: 'sticker_rabbit', spokenName: '蹦蹦跳的小白兔', sayAudio: 'tts-v5/v5_st_rabbit.mp3' },
  { id: 'sticker_bear', artKey: 'sticker_bear', spokenName: '软绵绵的小泰迪熊', sayAudio: 'tts-v5/v5_st_bear.mp3' },
  { id: 'sticker_rocket', artKey: 'sticker_rocket', spokenName: '飞向太空的小火箭', sayAudio: 'tts-v5/v5_st_rocket.mp3' },
  { id: 'sticker_fox', artKey: 'prop_fox', spokenName: '聪明小狐狸豆豆', sayAudio: 'tts-v5/v5_st_fox.mp3' },
  { id: 'sticker_apple', artKey: 'food_apple', spokenName: '红红脆脆的大苹果', sayAudio: 'tts-v5/v5_st_apple.mp3', isFood: true },
  { id: 'sticker_watermelon', artKey: 'food_watermelon', spokenName: '凉凉甜甜的大西瓜', sayAudio: 'tts-v5/v5_st_watermelon.mp3', isFood: true },
  { id: 'sticker_flower', artKey: 'tr_flower', spokenName: '漂亮的小红花', sayAudio: 'tts-v5/v5_st_flower.mp3' },
  { id: 'sticker_drum', artKey: 'tr_drum', spokenName: '咚咚咚的小花鼓', sayAudio: 'tts-v5/v5_st_drum.mp3' },
  { id: 'sticker_tree', artKey: 'hz_tree', spokenName: '高高的大树', sayAudio: 'tts-v5/v5_st_tree.mp3' },
];

export function pickNextSticker(owned: string[]): StickerDef {
  const set = new Set(owned);
  const unowned = STICKER_CATALOG.find((s) => !set.has(s.id));
  if (unowned) return unowned;
  return STICKER_CATALOG[owned.length % STICKER_CATALOG.length]!;
}
