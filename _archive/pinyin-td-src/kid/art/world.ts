/** 豆豆岛的场景绘制：天空/山丘/道具/三个入口 */
import { C, STROKE, svg } from './palette';

const stroke = `stroke="${C.cocoa}" stroke-width="${STROKE}"`;

export function skyBackdrop(): string {
  return `
  <div class="world" aria-hidden="true">
    <div class="world-sky"></div>
    <svg class="world-grain" width="100%" height="100%">
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.86" numOctaves="3" stitchTiles="stitch"/>
      <feColorMatrix values="0 0 0 0 0.29 0 0 0 0 0.2 0 0 0 0 0.16 0 0 0 .055 0"/></filter>
      <rect width="100%" height="100%" filter="url(#grain)"/>
    </svg>
    ${sun()}
    ${cloud('c1', 286, 146, 0.95)}
    ${cloud('c2', 1148, 56, 0.82)}
    ${cloud('c3', 792, 164, 0.55)}
    ${hills()}
    ${props()}
  </div>`;
}

function sun(): string {
  return svg(
    '0 0 220 220',
    `<g ${stroke} stroke-linecap="round" fill="${C.mustard}">
      <circle cx="110" cy="110" r="62" fill="#ffdf78"/>
      <g stroke-width="7">
        <path d="M110 10v18"/><path d="M110 192v18"/><path d="M10 110h18"/><path d="M192 110h18"/>
        <path d="M39 39l13 13"/><path d="M168 168l13 13"/><path d="M181 39l-13 13"/><path d="M52 168l-13 13"/>
      </g>
    </g>
    <circle cx="88" cy="102" r="6.5" fill="${C.cocoa}"/>
    <circle cx="132" cy="102" r="6.5" fill="${C.cocoa}"/>
    <path d="M90 128q20 18 40 0" fill="none" ${stroke} stroke-width="6" stroke-linecap="round"/>`,
    'world-sun'
  );
}

function cloud(cls: string, x: number, y: number, opacity: number): string {
  return `<div class="world-cloud ${cls}" style="left:${x}px;top:${y}px;opacity:${opacity}">${svg(
    '0 0 260 130',
    `<path d="M50 106c-20 0-33-13-33-29s14-29 34-29c4-20 22-33 43-33 22 0 40 14 44 34 22-7 44 6 47 27 2 19-11 30-32 30z"
      fill="${C.white}" ${stroke} stroke-linejoin="round"/>`,
    'cloud-art'
  )}</div>`;
}

function hills(): string {
  return `
  <div class="hill hill-far">${svg(
    '0 0 1920 360',
    `<path d="M0 220C240 110 430 140 660 210 900 285 1120 130 1360 165 1590 198 1760 120 1920 170V360H0Z"
      fill="#cde9b8" ${stroke} stroke-width="6"/>`,
    'hill-art'
  )}</div>
  <div class="hill hill-mid">${svg(
    '0 0 1920 300',
    `<path d="M0 190C260 120 470 180 700 220 930 260 1140 170 1360 185 1580 200 1760 150 1920 190V300H0Z"
      fill="${C.sage}" ${stroke} stroke-width="6"/>`,
    'hill-art'
  )}</div>
  <div class="hill hill-near">${svg(
    '0 0 1920 240',
    `<path d="M0 130C300 80 520 150 780 170 1040 190 1260 120 1500 140 1700 156 1820 120 1920 132V240H0Z"
      fill="${C.leaf}" ${stroke} stroke-width="6"/>`,
    'hill-art'
  )}</div>`;
}

function mushroom(x: number, y: number, s: number, cap: string = C.tomato): string {
  return `<div class="prop mushroom" style="left:${x}px;top:${y}px;transform:scale(${s})">${svg(
    '0 0 120 120',
    `<path d="M46 62h28v34a14 14 0 0 1-28 0z" fill="${C.cream}" ${stroke} stroke-linejoin="round"/>
     <path d="M12 62c0-24 20-42 48-42s48 18 48 42z" fill="${cap}" ${stroke} stroke-linejoin="round"/>
     <circle cx="42" cy="42" r="7" fill="${C.cream}"/><circle cx="72" cy="34" r="5" fill="${C.cream}"/><circle cx="84" cy="52" r="6" fill="${C.cream}"/>`,
    'prop-art'
  )}</div>`;
}

function tuft(x: number, y: number, s: number): string {
  return `<div class="prop tuft" style="left:${x}px;top:${y}px;transform:scale(${s})">${svg(
    '0 0 120 80',
    `<g fill="none" stroke="${C.moss}" stroke-width="7" stroke-linecap="round">
      <path d="M60 74V28"/><path d="M60 60C46 56 38 44 36 32"/><path d="M60 60c14-4 22-16 24-28"/>
      <path d="M60 74C50 66 46 56 46 46"/><path d="M60 74c10-8 14-18 14-28"/>
    </g>`,
    'prop-art'
  )}</div>`;
}

function flower(x: number, y: number, s: number, petal: string): string {
  return `<div class="prop flower" style="left:${x}px;top:${y}px;transform:scale(${s})">${svg(
    '0 0 80 120',
    `<path d="M40 58v54" stroke="${C.moss}" stroke-width="6" stroke-linecap="round"/>
     <path d="M40 92C28 92 20 84 18 76c12 0 20 6 22 16Z" fill="${C.leaf}"/>
     <g fill="${petal}">
      <circle cx="40" cy="24" r="13"/><circle cx="22" cy="38" r="13"/><circle cx="58" cy="38" r="13"/>
      <circle cx="28" cy="56" r="12"/><circle cx="52" cy="56" r="12"/>
     </g>
     <circle cx="40" cy="42" r="11" fill="${C.mustard}"/>
     <circle cx="37" cy="40" r="1.8" fill="${C.cocoa}"/><circle cx="43" cy="40" r="1.8" fill="${C.cocoa}"/>`,
    'prop-art'
  )}</div>`;
}

function stone(x: number, y: number, s: number): string {
  return `<div class="prop stone" style="left:${x}px;top:${y}px;transform:scale(${s})">${svg(
    '0 0 120 70',
    `<path d="M14 58c-6-18 8-36 30-38 24-2 46 12 52 30 2 6-2 10-8 10H22c-5 0-7-1-8-2Z"
      fill="#cfc4b0" ${stroke} stroke-linejoin="round"/>`,
    'prop-art'
  )}</div>`;
}

function pond(x: number, y: number, s: number): string {
  return `<div class="prop pond" style="left:${x}px;top:${y}px;transform:scale(${s})">${svg(
    '0 0 460 250',
    `<ellipse cx="230" cy="130" rx="200" ry="92" fill="#8fd6e8" ${stroke}/>
     <ellipse cx="230" cy="130" rx="176" ry="74" fill="#b6e7f2" opacity=".55"/>
     <ellipse cx="150" cy="120" rx="40" ry="14" fill="none" stroke="#6cb8cc" stroke-width="5"/>
     <ellipse cx="310" cy="160" rx="28" ry="10" fill="none" stroke="#6cb8cc" stroke-width="5"/>
     <g class="duck">
       <ellipse cx="258" cy="120" rx="46" ry="32" fill="${C.white}" ${stroke}/>
       <circle cx="292" cy="86" r="26" fill="${C.white}" ${stroke}/>
       <path d="M314 88l24 8-24 10z" fill="${C.mustard}" ${stroke} stroke-width="5"/>
       <circle cx="300" cy="82" r="4.5" fill="${C.cocoa}"/>
       <path d="M236 112c10-8 26-8 36 0" fill="none" stroke="#d8c8ae" stroke-width="5"/>
     </g>
     <g fill="${C.leaf}" ${stroke} stroke-width="6">
       <path d="M96 150a26 26 0 1 1 44 18z"/>
       <circle cx="150" cy="176" r="17" fill="#5aa963" stroke="none"/>
     </g>
     <g fill="${C.moss}" ${stroke} stroke-width="5" stroke-linecap="round">
       <path d="M68 92v-46M82 92V58M54 92V66"/>
     </g>`,
    'prop-art'
  )}</div>`;
}

function butterfly(x: number, y: number, s: number): string {
  return `<div class="prop butterfly" style="left:${x}px;top:${y}px;transform:scale(${s})">${svg(
    '0 0 120 100',
    `<g class="wing wing-l" stroke="${C.cocoa}" stroke-width="5" stroke-linejoin="round">
       <path d="M56 50C30 20 8 26 12 48c4 20 28 26 44 12z" fill="${C.plum}"/>
       <path d="M56 54C34 76 18 72 20 58c2-12 20-16 36-4z" fill="${C.mustard}"/>
     </g>
     <g class="wing wing-r" stroke="${C.cocoa}" stroke-width="5" stroke-linejoin="round">
       <path d="M64 50c26-30 48-24 44-2-4 20-28 26-44 12z" fill="${C.plum}"/>
       <path d="M64 54c22 22 38 18 36 4-2-12-20-16-36-4z" fill="${C.mustard}"/>
     </g>
     <path d="M60 34v40" stroke="${C.cocoa}" stroke-width="7" stroke-linecap="round"/>
     <path d="M60 34l-10-14M60 34l10-14" stroke="${C.cocoa}" stroke-width="4" stroke-linecap="round"/>`,
    'prop-art'
  )}</div>`;
}

function bush(x: number, y: number, s: number): string {
  return `<div class="prop bush" style="left:${x}px;top:${y}px;transform:scale(${s})">${svg(
    '0 0 220 150',
    `<g fill="#79cf78" ${stroke} stroke-linejoin="round">
       <circle cx="60" cy="88" r="44"/><circle cx="118" cy="68" r="52"/><circle cx="176" cy="90" r="40"/>
       <path d="M26 92h168v30a16 16 0 0 1-16 16H42a16 16 0 0 1-16-16z"/>
     </g>
     <g fill="#98e094">
       <circle cx="52" cy="74" r="20"/><circle cx="112" cy="52" r="22"/><circle cx="170" cy="78" r="16"/>
     </g>`,
    'prop-art'
  )}</div>`;
}

function props(): string {
  return `
    ${pond(1048, 726, 0.92)}
    ${butterfly(1004, 448, 1)}${butterfly(1680, 520, 0.7)}
    ${bush(520, 906, 0.9)}${bush(1712, 982, 0.62)}
    ${tuft(64, 774, 1.1)}${tuft(300, 900, 0.9)}${tuft(1580, 930, 1.0)}${tuft(1760, 782, 0.8)}
    ${flower(210, 834, 0.95, C.plum)}${flower(1450, 862, 0.9, C.tomato)}${flower(1690, 944, 0.8, C.mustard)}
    ${mushroom(360, 940, 0.9)}${mushroom(700, 952, 0.62, '#d98a5a')}
    ${stone(900, 962, 0.8)}${stone(760, 986, 0.6)}
  `;
}

/* ---------------- 三个入口 ---------------- */

export type RoomKey = 'forest' | 'beach' | 'story';

interface RoomDef {
  key: RoomKey;
  name: string;
  line: string;
  className: string;
}

export const ROOMS: RoomDef[] = [
  { key: 'forest', name: '声音森林', line: 'forest', className: 'portal-forest' },
  { key: 'beach', name: '形状沙滩', line: 'beach', className: 'portal-beach' },
  { key: 'story', name: '故事小屋', line: 'story', className: 'portal-story' },
];

const FOREST = `
  <circle cx="190" cy="176" r="126" fill="#9ed98f" opacity=".5"/>
  <path d="M168 336V196h44v140" fill="#8a5a3b" ${stroke} stroke-linejoin="round"/>
  <circle cx="190" cy="142" r="98" fill="${C.leaf}" ${stroke}/>
  <circle cx="128" cy="112" r="46" fill="#8ed08a"/>
  <circle cx="240" cy="164" r="38" fill="#5aa963"/>
  <path d="M164 336v-58a26 26 0 0 1 52 0v58" fill="${C.cream}" ${stroke} stroke-linejoin="round"/>
  <circle cx="204" cy="304" r="5" fill="${C.cocoa}"/>
  <g class="owl" transform="translate(236 96)">
    <ellipse cx="0" cy="0" rx="26" ry="30" fill="#a97c50" ${stroke}/>
    <circle cx="-9" cy="-4" r="8" fill="${C.white}" ${stroke} stroke-width="5"/>
    <circle cx="9" cy="-4" r="8" fill="${C.white}" ${stroke} stroke-width="5"/>
    <circle class="owl-eye" cx="-9" cy="-4" r="3.4" fill="${C.cocoa}"/>
    <circle class="owl-eye" cx="9" cy="-4" r="3.4" fill="${C.cocoa}"/>
    <path d="M-3 8l3 5 3-5z" fill="${C.mustard}"/>
  </g>
  <g class="note n1" fill="${C.white}" ${stroke} stroke-width="6">
    <circle cx="306" cy="104" r="13"/><path d="M319 104V58l28 11" fill="none"/>
  </g>
  <g class="note n2" fill="${C.white}" ${stroke} stroke-width="5" opacity=".9">
    <circle cx="80" cy="238" r="9"/><path d="M89 238v-32l19 7" fill="none"/>
  </g>
  <path d="M244 330c14-8 28-8 42 0" fill="none" stroke="${C.moss}" stroke-width="7" stroke-linecap="round"/>
`;

const BEACH = `
  <circle cx="190" cy="250" r="138" fill="#f6d99a"/>
  <g ${stroke} stroke-linejoin="round">
    <path d="M92 306h196v-74H92z" fill="#f2c97d"/>
    <path d="M112 232h42v-46h-42zM226 232h42v-46h-42z" fill="#f2c97d"/>
    <path d="M166 232h48v-88h-48z" fill="#f7d99a"/>
    <path d="M92 232h196" fill="none"/>
    <path d="M188 306v-46a14 14 0 0 1 28 0v46" fill="#c98f4e"/>
  </g>
  <path d="M192 144v-46" stroke="${C.cocoa}" stroke-width="7"/>
  <path d="M192 98l42 15-42 15z" fill="${C.tomato}" ${stroke} stroke-width="6" stroke-linejoin="round"/>
  <g transform="translate(300 300)"><g class="crab">
    <ellipse cx="0" cy="0" rx="22" ry="16" fill="${C.tomato}" ${stroke}/>
    <path d="M-7 -6l-2 -10M7 -6l2 -10" stroke="${C.cocoa}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="-7" cy="-16" r="5" fill="${C.white}" ${stroke} stroke-width="3"/>
    <circle cx="7" cy="-16" r="5" fill="${C.white}" ${stroke} stroke-width="3"/>
    <path d="M-22 2c-12 2-16 10-10 14M22 2c12 2 16 10 10 14" fill="none" stroke="${C.cocoa}" stroke-width="5" stroke-linecap="round"/>
  </g></g>
  <g ${stroke} stroke-width="7" stroke-linejoin="round">
    <path d="M62 306l10-48h40l10 48z" fill="#6fb6d8"/>
    <path d="M66 266h54" fill="none"/>
  </g>
`;

const STORY = `
  <circle cx="190" cy="244" r="132" fill="#ffcf8a" opacity=".6"/>
  <g ${stroke} stroke-linejoin="round">
    <path d="M84 306V178h212v128z" fill="#fff0cf"/>
    <path d="M66 182L190 76l124 106z" fill="${C.tomato}"/>
    <path d="M158 306v-66a32 32 0 0 1 64 0v66" fill="#8a5a3b"/>
    <path d="M104 206h42v42h-42zM234 206h42v42h-42z" fill="${C.sky}"/>
    <path d="M125 206v42M104 227h42M255 206v42M234 227h42" fill="none" stroke-width="5"/>
    <path d="M264 94V56h28v56" fill="#d96c34"/>
  </g>
  <g class="smoke" fill="${C.white}" opacity=".8">
    <circle cx="286" cy="44" r="14"/><circle cx="306" cy="26" r="10"/><circle cx="264" cy="22" r="7"/>
  </g>
  <path d="M190 116l9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3z"
    fill="${C.mustard}" ${stroke} stroke-width="6" stroke-linejoin="round"/>
  <g transform="translate(96 292)"><g class="cat">
    <ellipse cx="0" cy="0" rx="24" ry="18" fill="#f0b46a" ${stroke}/>
    <path d="M-18 -10l-4-18 15 8M18 -10l4-18-15 8" fill="#f0b46a" ${stroke} stroke-linejoin="round"/>
    <circle cx="-8" cy="-4" r="3" fill="${C.cocoa}"/><circle cx="8" cy="-4" r="3" fill="${C.cocoa}"/>
    <path d="M-4 4h8" stroke="${C.cocoa}" stroke-width="3" stroke-linecap="round"/>
  </g></g>
`;

export function portalArt(room: RoomDef, index: number): string {
  const body = room.key === 'forest' ? FOREST : room.key === 'beach' ? BEACH : STORY;
  return `
  <button class="portal ${room.className}" type="button" data-room="${room.key}"
    data-voice="${room.line}" style="--i:${index}" aria-label="${room.name}">
    <span class="portal-disc">${svg('0 0 380 380', body, 'portal-art')}</span>
    <span class="portal-rim"></span>
    <span class="portal-sign">${room.name}</span>
    <span class="portal-spark s1"></span><span class="portal-spark s2"></span><span class="portal-spark s3"></span>
  </button>`;
}
