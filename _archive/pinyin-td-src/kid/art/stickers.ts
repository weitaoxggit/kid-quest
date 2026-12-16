/** 贴纸本图鉴：12 枚原创小图，统一描边 */
import { C, STROKE, svg } from './palette';

export interface StickerDef {
  id: string;
  name: string;
  art: string;
}

const s = `stroke="${C.cocoa}" stroke-width="${STROKE}" stroke-linejoin="round" stroke-linecap="round"`;

function a(body: string): string {
  return svg('0 0 120 120', body, 'sticker-art');
}

export const STICKERS: StickerDef[] = [
  {
    id: 'star',
    name: '小星星',
    art: a(`<path d="M60 12l14 30 33 4-24 23 6 33-29-16-29 16 6-33-24-23 33-4z" fill="${C.mustard}" ${s}/>`),
  },
  {
    id: 'leaf',
    name: '小叶子',
    art: a(`<path d="M24 96C24 54 52 22 98 20c4 46-26 76-68 76Z" fill="${C.leaf}" ${s}/>
      <path d="M32 88C50 66 70 48 92 32" fill="none" ${s}/>`),
  },
  {
    id: 'mushroom',
    name: '小蘑菇',
    art: a(`<path d="M46 64h28v30a14 14 0 0 1-28 0z" fill="${C.cream}" ${s}/>
      <path d="M12 62c0-24 20-42 48-42s48 18 48 42z" fill="${C.tomato}" ${s}/>
      <circle cx="42" cy="42" r="7" fill="${C.cream}"/><circle cx="74" cy="36" r="5" fill="${C.cream}"/>`),
  },
  {
    id: 'fish',
    name: '小鱼',
    art: a(`<path d="M18 60c18-22 46-26 66-6 6 6 12 6 18 6-6 8-12 8-18 14-20 20-48 16-66-14Z" fill="${C.sky}" ${s}/>
      <circle cx="46" cy="54" r="5" fill="${C.cocoa}"/>
      <path d="M32 44c6 10 6 18 0 28" fill="none" ${s}/>`),
  },
  {
    id: 'shell',
    name: '小贝壳',
    art: a(`<path d="M16 88C16 54 36 24 60 24s44 30 44 64z" fill="#ffd9c0" ${s}/>
      <path d="M60 88V32M36 88c0-28 8-48 24-56M84 88c0-28-8-48-24-56" fill="none" ${s}/>`),
  },
  {
    id: 'apple',
    name: '大苹果',
    art: a(`<path d="M60 36c14-14 38-6 38 22 0 26-22 48-38 48S22 84 22 58c0-28 24-36 38-22Z" fill="${C.tomato}" ${s}/>
      <path d="M60 36V18c8-8 18-8 24-4" fill="none" ${s}/>
      <path d="M52 20c8-10 20-10 26-4" fill="${C.leaf}" ${s}/>`),
  },
  {
    id: 'flower',
    name: '小花',
    art: a(`<circle cx="60" cy="46" r="12" fill="${C.mustard}" ${s}/>
      <g fill="${C.plum}"><circle cx="60" cy="22" r="12"/><circle cx="38" cy="36" r="12"/><circle cx="82" cy="36" r="12"/><circle cx="44" cy="58" r="12"/><circle cx="76" cy="58" r="12"/></g>
      <path d="M60 60v42M60 86c-12 0-18-6-20-14 12 0 18 6 20 14Z" fill="${C.leaf}" ${s}/>`),
  },
  {
    id: 'moon',
    name: '月牙',
    art: a(`<path d="M74 16a46 46 0 1 0 0 88 38 38 0 0 1 0-88Z" fill="${C.mustard}" ${s}/>
      <circle cx="86" cy="40" r="5" fill="${C.cocoa}"/><circle cx="92" cy="62" r="4" fill="${C.cocoa}"/>`),
  },
  {
    id: 'cloud',
    name: '白云',
    art: a(`<path d="M34 88c-14 0-22-10-22-22s10-22 24-22c4-14 16-24 30-24 16 0 28 11 30 26 14-4 26 5 26 20s-8 22-22 22z" fill="${C.white}" ${s}/>`),
  },
  {
    id: 'key',
    name: '小钥匙',
    art: a(`<circle cx="38" cy="48" r="20" fill="${C.mustard}" ${s}/>
      <path d="M52 62l34 34M74 84l10-10M86 96l10-10" fill="none" ${s}/>`),
  },
  {
    id: 'ladybug',
    name: '小瓢虫',
    art: a(`<ellipse cx="60" cy="66" rx="34" ry="30" fill="${C.tomato}" ${s}/>
      <path d="M60 36v60" fill="none" ${s}/>
      <circle cx="42" cy="56" r="7" fill="${C.cocoa}"/><circle cx="78" cy="56" r="7" fill="${C.cocoa}"/>
      <circle cx="42" cy="78" r="6" fill="${C.cocoa}"/><circle cx="78" cy="78" r="6" fill="${C.cocoa}"/>
      <path d="M44 36c0-12 8-20 16-20s16 8 16 20" fill="${C.cocoa}" ${s}/>`),
  },
  {
    id: 'boat',
    name: '小船',
    art: a(`<path d="M16 70h88l-14 26H30z" fill="${C.mustard}" ${s}/>
      <path d="M60 70V18l34 46H60Z" fill="${C.white}" ${s}/>
      <path d="M60 70V28" fill="none" ${s}/>`),
  },
  {
    id: 'gulu',
    name: '咕噜',
    art: a(`<path d="M60 24c10 0 16 5 18 10 8 2 14 8 15 17 1 10-3 19-9 24 2 10-4 22-14 28-3 2-7 3-10 3s-7-1-10-3c-10-6-16-18-14-28-6-5-10-14-9-24 1-9 7-15 15-17 2-5 8-10 18-10z"
      fill="#7ecb84" ${s}/>
      <circle cx="50" cy="60" r="9" fill="${C.white}" ${s} stroke-width="4"/>
      <circle cx="70" cy="60" r="9" fill="${C.white}" ${s} stroke-width="4"/>
      <circle cx="51" cy="62" r="4" fill="${C.cocoa}"/><circle cx="69" cy="62" r="4" fill="${C.cocoa}"/>
      <path d="M48 82c8 7 16 7 24 0" fill="none" ${s}/>`),
  },
];

export function stickerById(id: string): StickerDef | undefined {
  return STICKERS.find((x) => x.id === id);
}
