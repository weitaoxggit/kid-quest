export interface StickerDef {
  id: string;
  artKey: string;
  spokenName: string;
}

export const STICKER_CATALOG: StickerDef[] = [
  { id: 'sticker_star', artKey: 'sticker_star', spokenName: '亮晶晶的小星星' },
  { id: 'sticker_rainbow', artKey: 'sticker_rainbow', spokenName: '七色彩虹' },
  { id: 'sticker_panda', artKey: 'sticker_panda', spokenName: '胖嘟嘟的小熊猫' },
  { id: 'sticker_unicorn', artKey: 'sticker_unicorn', spokenName: '魔法独角兽' },
  { id: 'sticker_butterfly', artKey: 'sticker_butterfly', spokenName: '会跳舞的小蝴蝶' },
  { id: 'sticker_sun', artKey: 'sticker_sun', spokenName: '笑眯眯的太阳公公' },
  { id: 'sticker_cat', artKey: 'sticker_cat', spokenName: '喵喵小花猫' },
  { id: 'sticker_dog', artKey: 'sticker_dog', spokenName: '汪汪小狗狗' },
  { id: 'sticker_duck', artKey: 'sticker_duck', spokenName: '嘎嘎小黄鸭' },
  { id: 'sticker_rabbit', artKey: 'sticker_rabbit', spokenName: '蹦蹦跳的小白兔' },
  { id: 'sticker_bear', artKey: 'sticker_bear', spokenName: '软绵绵的小泰迪熊' },
  { id: 'sticker_rocket', artKey: 'sticker_rocket', spokenName: '飞向太空的小火箭' },
];

export function pickNextSticker(owned: string[]): StickerDef {
  const set = new Set(owned);
  const unowned = STICKER_CATALOG.find((s) => !set.has(s.id));
  if (unowned) return unowned;
  return STICKER_CATALOG[owned.length % STICKER_CATALOG.length]!;
}
