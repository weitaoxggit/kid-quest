/**
 * 豆豆岛 · 花园场景（1920×1080 设计空间）
 * 目标质感：高饱和 3D 卡通花园 —— 大树、小屋、白栅栏、花丛与柔和光影。
 * 所有绘制均为内联 SVG，无位图。
 */
import { C, svg } from './palette';

/* ---------------- 通用小部件 ---------------- */

export function cloud(x: number, y: number, s: number, o: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}">
    <g class="g-cloud">
      <path d="M30 84c-18 0-30-12-30-27s12-27 30-27c3-16 19-28 38-28 20 0 35 13 38 30 19-5 37 7 38 24 1 17-12 28-32 28z"
        fill="#ffffff"/>
      <path d="M30 84c-18 0-30-12-30-27s12-27 30-27c1-3 3-6 5-9C22 24 12 35 12 50c0 15 11 26 28 26h60c14 0 24-7 27-18-5 15-16 26-36 26z"
        fill="#cfeaff" opacity=".55"/>
    </g>
  </g>`;
}

export function flower(x: number, y: number, s: number, petal: string, core = '#ffcf4a'): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <g class="g-flower">
      <path d="M0 0v-34" stroke="#4c9a3e" stroke-width="4" stroke-linecap="round"/>
      <path d="M0 -16c-9 0-13-6-13-12 9-1 13 5 13 12Z" fill="#6dc24e"/>
      <g fill="${petal}">
        <circle cx="0" cy="-52" r="9"/><circle cx="-11" cy="-44" r="9"/><circle cx="11" cy="-44" r="9"/>
        <circle cx="-14" cy="-33" r="9"/><circle cx="14" cy="-33" r="9"/><circle cx="0" cy="-27" r="9"/>
      </g>
      <circle cx="0" cy="-39" r="6.5" fill="${core}"/>
    </g>
  </g>`;
}

export function tuft(x: number, y: number, s: number): string {
  return `<g class="g-tuft" transform="translate(${x} ${y}) scale(${s})" stroke="#3f8a35" stroke-width="5" stroke-linecap="round" fill="none">
    <path d="M0 0v-22M0 -8c-9-2-14-9-15-16M0 -8c9-2 14-9 15-16"/>
  </g>`;
}

export function mushroom(x: number, y: number, s: number, cap: string): string {
  return `<g class="g-mushroom" transform="translate(${x} ${y}) scale(${s})">
    <path d="M-9 -20h18v14a9 9 0 0 1-18 0z" fill="#fff4dd"/>
    <path d="M-26 -20c0-15 12-25 26-25s26 10 26 25z" fill="${cap}"/>
    <path d="M-18 -27c2-8 10-13 18-13" stroke="#ffffff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".55"/>
    <circle cx="-10" cy="-32" r="3.2" fill="#fff4dd"/><circle cx="7" cy="-37" r="2.6" fill="#fff4dd"/><circle cx="15" cy="-28" r="2.2" fill="#fff4dd"/>
  </g>`;
}

export function butterfly(x: number, y: number, s: number, a: string, b: string): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <g class="g-butterfly">
      <g class="g-wing-l">
        <path d="M-2 0c-16-18-34-14-32 2 2 14 18 18 32 8z" fill="${a}"/>
        <path d="M-2 4c-14 12-26 10-24 0 2-9 14-12 24-4z" fill="${b}"/>
      </g>
      <g class="g-wing-r">
        <path d="M2 0c16-18 34-14 32 2-2 14-18 18-32 8z" fill="${a}"/>
        <path d="M2 4c14 12 26 10 24 0-2-9-14-12-24-4z" fill="${b}"/>
      </g>
      <path d="M0 -4v16" stroke="#5b4030" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M0 -4l-5-8M0 -4l5-8" stroke="#5b4030" stroke-width="2.4" stroke-linecap="round"/>
    </g>
  </g>`;
}

export function shrub(x: number, y: number, s: number): string {
  return `<g class="g-shrub" transform="translate(${x} ${y}) scale(${s})">
    <g fill="#4da43b">
      <circle cx="-34" cy="-20" r="30"/><circle cx="0" cy="-34" r="36"/><circle cx="34" cy="-18" r="29"/>
      <path d="M-58 -18h116v18a10 10 0 0 1-10 10h-96a10 10 0 0 1-10-10z"/>
    </g>
    <g fill="#74c95b">
      <circle cx="-30" cy="-34" r="15"/><circle cx="6" cy="-48" r="18"/><circle cx="38" cy="-30" r="13"/>
      <circle cx="-8" cy="-20" r="12"/>
    </g>
    <g fill="#a5e283" opacity=".8">
      <circle cx="-36" cy="-42" r="6"/><circle cx="0" cy="-58" r="7"/><circle cx="34" cy="-40" r="5"/>
    </g>
  </g>`;
}

function stone(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-28 0c-8-14 2-28 19-30 18-2 34 9 36 22 1 5-3 8-8 8h-39c-4 0-6 0-8 0z" fill="#cfc8b6"/>
    <path d="M-20 -14c6-9 18-12 28-8" stroke="#e8e2d2" stroke-width="4" fill="none" stroke-linecap="round"/>
  </g>`;
}

/* ---------------- 大树 ---------------- */

export function tree(x: number, y: number, s: number, flip = 1): string {
  return `<g class="g-tree" transform="translate(${x} ${y}) scale(${s * flip} ${s})">
    <ellipse cx="0" cy="6" rx="104" ry="18" fill="#2f6b2a" opacity=".18"/>
    <path d="M-26 0c-4-48-16-78-18-108l22-12 8 20 10-20 22 10c-4 34-14 62-18 110z" fill="#a06a42"/>
    <path d="M-20 -2c-4-44-12-72-14-100l10-6 8 20v86z" fill="#b98256"/>
    <path d="M-24 -74c-22 4-38-6-48-20 16-10 36-6 48 8z" fill="#8f5c38"/>
    <g>
      <circle cx="-84" cy="-138" r="66" fill="#3f9438"/>
      <circle cx="84" cy="-140" r="64" fill="#3f9438"/>
      <circle cx="-40" cy="-186" r="78" fill="#4aa63f"/>
      <circle cx="46" cy="-192" r="76" fill="#4aa63f"/>
      <circle cx="0" cy="-238" r="76" fill="#58b548"/>
      <circle cx="-96" cy="-208" r="56" fill="#58b548"/>
      <circle cx="98" cy="-210" r="54" fill="#58b548"/>
      <circle cx="0" cy="-140" r="84" fill="#6ac455"/>
      <circle cx="-58" cy="-226" r="40" fill="#86d96a"/>
      <circle cx="62" cy="-232" r="42" fill="#86d96a"/>
      <circle cx="-86" cy="-164" r="34" fill="#86d96a"/>
      <circle cx="88" cy="-168" r="32" fill="#86d96a"/>
      <circle cx="-16" cy="-286" r="34" fill="#a3e884"/>
      <circle cx="30" cy="-266" r="26" fill="#a3e884"/>
      <circle cx="-96" cy="-238" r="18" fill="#b9f09a" opacity=".8"/>
      <circle cx="84" cy="-246" r="16" fill="#b9f09a" opacity=".8"/>
      <circle cx="-30" cy="-300" r="13" fill="#c8f5ab" opacity=".75"/>
    </g>
    <g fill="#ff8fb1" opacity=".9">
      <circle cx="-62" cy="-170" r="5"/><circle cx="70" cy="-196" r="4.5"/><circle cx="22" cy="-128" r="4"/>
    </g>
  </g>`;
}

/* ---------------- 小屋 ---------------- */

function house(): string {
  return `<g class="g-house" transform="translate(26 436) scale(.94)">
    <ellipse cx="150" cy="292" rx="180" ry="26" fill="#2f6b2a" opacity=".15"/>
    <path d="M28 118h244v168H28z" fill="#ffe9bf"/>
    <path d="M28 118h244v18H28z" fill="#f4d79c"/>
    <path d="M6 126L150 18l144 108z" fill="#e8734f"/>
    <path d="M6 126L150 18l30 22-112 86z" fill="#f58b63" opacity=".7"/>
    <path d="M6 126h288v20H6z" fill="#c95a3c"/>
    <path d="M196 52h30v58h-30z" fill="#d96c34"/>
    <path d="M192 50h38v14h-38z" fill="#b9542b"/>
    <g class="g-smoke" fill="#ffffff" opacity=".75">
      <circle cx="224" cy="28" r="11"/><circle cx="240" cy="12" r="8"/><circle cx="210" cy="8" r="6"/>
    </g>
    <path d="M118 286v-76a32 32 0 0 1 64 0v76z" fill="#9a6640"/>
    <path d="M126 286v-72a24 24 0 0 1 48 0v72z" fill="#b57c4e"/>
    <circle cx="170" cy="228" r="4.5" fill="#ffd86b"/>
    <g transform="translate(74 168)">
      <rect x="-26" y="-26" width="52" height="52" rx="8" fill="#bfe9ff"/>
      <path d="M-26 0h52M0 -26v52" stroke="#ffffff" stroke-width="5"/>
      <rect x="-30" y="-30" width="60" height="60" rx="10" fill="none" stroke="#8a5a3b" stroke-width="6"/>
    </g>
    <g transform="translate(244 168)">
      <rect x="-20" y="-20" width="40" height="40" rx="7" fill="#bfe9ff"/>
      <path d="M-20 0h40M0 -20v40" stroke="#ffffff" stroke-width="4.5"/>
      <rect x="-24" y="-24" width="48" height="48" rx="8" fill="none" stroke="#8a5a3b" stroke-width="5.5"/>
    </g>
    <g fill="#ffcf4a">
      <circle cx="36" cy="240" r="7"/><circle cx="262" cy="250" r="6"/><circle cx="280" cy="222" r="4.5"/>
    </g>
  </g>`;
}

/* ---------------- 白栅栏 ---------------- */

function fence(): string {
  const pickets: string[] = [];
  for (let x = -20; x <= 1940; x += 96) {
    pickets.push(`<g transform="translate(${x} 0)">
      <path d="M8 96V26l16-18 16 18v70z" fill="#fffdf5"/>
      <path d="M8 96V26l16-18v88z" fill="#f3ecdc"/>
      <path d="M8 44h32M8 70h32" stroke="#e6dcc6" stroke-width="3"/>
    </g>`);
  }
  return `<g class="g-fence" transform="translate(0 588)">
    <path d="M0 92h1920" stroke="#4a8a2f" stroke-width="14" opacity=".16"/>
    <path d="M0 30h1920" stroke="#e8dfca" stroke-width="10"/>
    <path d="M0 66h1920" stroke="#efe7d3" stroke-width="8"/>
    ${pickets.join('')}
  </g>`;
}

/* ---------------- 场景 ---------------- */

function sceneBody(): string {
  return `
  <defs>
    <linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#63c3ea"/>
      <stop offset=".34" stop-color="#a6e3f8"/>
      <stop offset=".62" stop-color="#ddf6ff"/>
      <stop offset="1" stop-color="#f3fde2"/>
    </linearGradient>
    <linearGradient id="g-lawn" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#9edb67"/>
      <stop offset=".45" stop-color="#84cc55"/>
      <stop offset="1" stop-color="#68b840"/>
    </linearGradient>
    <linearGradient id="g-hill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c3ec9e"/>
      <stop offset="1" stop-color="#a4dd7f"/>
    </linearGradient>
    <radialGradient id="g-sun" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#fff9c9"/>
      <stop offset=".55" stop-color="#ffe066"/>
      <stop offset="1" stop-color="#ffc12e"/>
    </radialGradient>
    <radialGradient id="g-glow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#ffffff" stop-opacity=".55"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="1920" height="1080" fill="url(#g-sky)"/>
  <ellipse cx="960" cy="470" rx="820" ry="520" fill="url(#g-glow)"/>

  ${sun()}
  ${cloud(180, 80, 1.05, 0.95)}
  ${cloud(760, 42, 0.8, 0.85)}
  ${cloud(1140, 150, 0.58, 0.65)}
  ${cloud(520, 12, 0.62, 0.8)}

  ${farHills()}
  ${tree(128, 604, 1.02)}
  ${tree(1788, 592, 0.96, -1)}
  ${lawn()}
  ${fence()}
  ${house()}
  ${props()}
  ${butterfly(258, 406, 1.1, '#ff9bc6', '#ffd23f')}
  ${butterfly(1724, 438, 0.9, '#a78bfa', '#7cc4ff')}
  ${butterfly(1160, 646, 0.7, '#ffd23f', '#ff9bc6')}
  `;
}

function sun(): string {
  const rays: string[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const x1 = 1440 + Math.cos(a) * 72;
    const y1 = 112 + Math.sin(a) * 72;
    const x2 = 1440 + Math.cos(a) * 90;
    const y2 = 112 + Math.sin(a) * 90;
    rays.push(`<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`);
  }
  return `<g class="g-sun">
    <circle cx="1440" cy="112" r="104" fill="#fff3a0" opacity=".26"/>
    <circle cx="1440" cy="112" r="78" fill="#ffec8a" opacity=".32"/>
    <g stroke="#ffd23f" stroke-width="8" stroke-linecap="round">${rays.join('')}</g>
    <circle cx="1440" cy="112" r="48" fill="url(#g-sun)"/>
    <circle cx="1424" cy="100" r="6" fill="#7a4a12"/>
    <circle cx="1456" cy="100" r="6" fill="#7a4a12"/>
    <path d="M1424 122q16 15 32 0" fill="none" stroke="#7a4a12" stroke-width="5.4" stroke-linecap="round"/>
    <circle cx="1410" cy="114" r="6.5" fill="#ffab5e" opacity=".55"/>
    <circle cx="1470" cy="114" r="6.5" fill="#ffab5e" opacity=".55"/>
  </g>`;
}

function farHills(): string {
  return `<g class="g-hills">
    <path d="M0 556C250 470 420 500 640 540 880 584 1080 474 1310 500 1550 528 1740 470 1920 508V640H0z" fill="url(#g-hill)"/>
    <path d="M0 596C300 540 480 590 720 608 980 628 1180 566 1420 586 1620 602 1780 580 1920 598V690H0z" fill="#8bcf68"/>
  </g>`;
}

function lawn(): string {
  const bands: string[] = [];
  for (let i = 0; i < 6; i++) {
    bands.push(`<rect x="0" y="${640 + i * 74}" width="1920" height="37" fill="#ffffff" opacity=".085"/>`);
  }
  const blades = [
    [90, 820], [220, 866], [380, 806], [520, 892], [700, 826], [860, 880],
    [1040, 818], [1230, 886], [1420, 830], [1600, 892], [1780, 824], [1860, 904],
    [140, 960], [470, 986], [790, 948], [1080, 992], [1500, 956], [1820, 1002],
  ]
    .map(
      ([x, y]) =>
        `<path d="M${x} ${y}v-16M${x} ${y - 6}c-7-2-11-7-12-13M${x} ${y - 6}c7-2 11-7 12-13" stroke="#4e9e34" stroke-width="4" stroke-linecap="round" fill="none" opacity=".22"/>`
    )
    .join('');
  return `<g class="g-lawn">
    <path d="M0 628C240 616 420 646 660 640 900 634 1080 612 1320 626 1560 640 1760 618 1920 630V1080H0z" fill="url(#g-lawn)"/>
    <path d="M0 628C240 616 420 646 660 640 900 634 1080 612 1320 626 1560 640 1760 618 1920 630" fill="none" stroke="#b7ea8b" stroke-width="7" opacity=".7"/>
    <ellipse cx="300" cy="880" rx="420" ry="180" fill="#ffffff" opacity=".06"/>
    <ellipse cx="1560" cy="860" rx="460" ry="200" fill="#ffffff" opacity=".05"/>
    <ellipse cx="980" cy="1040" rx="560" ry="150" fill="#4f9d36" opacity=".07"/>
    <ellipse cx="700" cy="760" rx="300" ry="90" fill="#4f9d36" opacity=".05"/>
    ${bands.join('')}
    ${blades}
    <path d="M0 1006C260 986 520 1010 780 1002 1060 994 1300 1012 1560 1000 1720 992 1840 1000 1920 996V1080H0z" fill="#57a637" opacity=".2"/>
  </g>`;
}

function props(): string {
  const flowers: string[] = [];
  const petals = ['#ff8fb1', '#ffd23f', '#ffffff', '#c4a9ff', '#ff9e6b'];
  const spots: Array<[number, number, number]> = [
    [120, 668, 0.85], [206, 700, 0.7], [360, 676, 0.9], [452, 712, 0.65], [560, 664, 0.8],
    [1380, 672, 0.85], [1470, 706, 0.7], [1580, 666, 0.9], [1780, 700, 0.75],
    [70, 1046, 1], [170, 1032, 0.8], [330, 1054, 0.95], [470, 1038, 0.8], [620, 1058, 0.9],
    [780, 1042, 0.75], [930, 1056, 0.9], [1090, 1040, 0.8], [1240, 1058, 0.95],
    [1390, 1040, 0.8], [1530, 1054, 0.9], [1690, 1042, 0.75], [1830, 1058, 0.85],
    [1290, 718, 0.7], [1660, 980, 0.7], [320, 980, 0.7],
  ];
  spots.forEach(([x, y, s], i) => flowers.push(flower(x, y, s, petals[i % petals.length])));

  return `<g class="g-props">
    ${shrub(1350, 640, 0.9)}
    ${shrub(330, 1074, 0.62)}
    ${shrub(1030, 1072, 0.5)}
    ${shrub(1880, 780, 0.55)}
    ${tuft(64, 720, 1)}${tuft(430, 744, 0.8)}${tuft(1500, 738, 0.9)}${tuft(1820, 716, 0.8)}
    ${tuft(760, 1066, 0.8)}${tuft(1120, 1066, 0.9)}${tuft(1640, 1064, 0.7)}${tuft(1400, 890, 0.7)}
    ${mushroom(520, 672, 0.9, '#f26d5b')}
    ${mushroom(1850, 690, 0.7, '#ff9e6b')}
    ${mushroom(960, 1056, 0.5, '#f26d5b')}
    ${mushroom(360, 1076, 0.55, '#ff9e6b')}
    ${stone(700, 730, 0.75)}${stone(1250, 724, 0.6)}${stone(880, 1064, 0.45)}
    ${ladybug(580, 760, 0.8)}${ladybug(1700, 750, 0.7)}
    ${flowers.join('')}
  </g>`;
}

function ladybug(x: number, y: number, s: number): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="0" rx="12" ry="10" fill="#e8503f"/>
    <path d="M0 -10v20" stroke="#7a2a20" stroke-width="2.4"/>
    <circle cx="-5" cy="-3" r="2.6" fill="#7a2a20"/><circle cx="5" cy="2" r="2.3" fill="#7a2a20"/>
    <path d="M-6 -10c0-5 3-8 6-8s6 3 6 8" fill="#7a2a20"/>
    <path d="M-5 -17l-3-4M5 -17l3-4" stroke="#7a2a20" stroke-width="2" stroke-linecap="round"/>
  </g>`;
}

/* ---------------- 标题 ---------------- */

export function titleArt(text: string, width = 760): string {
  return svg(
    `0 0 ${width} 160`,
    `<defs>
      <linearGradient id="g-title" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffbd1"/>
        <stop offset=".38" stop-color="#ffe45c"/>
        <stop offset=".74" stop-color="#ffc32e"/>
        <stop offset="1" stop-color="#ff9f1c"/>
      </linearGradient>
    </defs>
    <text x="${width / 2}" y="120" text-anchor="middle" font-family="DouDou, 'Microsoft YaHei', sans-serif"
      font-size="116" letter-spacing="14" fill="#fff7c9" stroke="#2f6b3f" stroke-width="34"
      stroke-linejoin="round" paint-order="stroke">${text}</text>
    <text x="${width / 2}" y="120" text-anchor="middle" font-family="DouDou, 'Microsoft YaHei', sans-serif"
      font-size="116" letter-spacing="14" fill="url(#g-title)" stroke="#fffdf0" stroke-width="14"
      stroke-linejoin="round" paint-order="stroke">${text}</text>`,
    'island-title-art',
    text
  );
}

export function islandTitle(): string {
  return titleArt('豆豆岛');
}

/* ---------------- 卡片插画 ---------------- */

function defsSand(): string {
  return `<defs>
    <linearGradient id="c-sand" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe9ad"/>
      <stop offset=".6" stop-color="#f2c96f"/>
      <stop offset="1" stop-color="#dda94f"/>
    </linearGradient>
    <linearGradient id="c-sand-dark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e8b866"/>
      <stop offset="1" stop-color="#c9923f"/>
    </linearGradient>
  </defs>`;
}

/** 声音森林：豌豆射手 + 音符 */
export function peaArt(): string {
  return svg(
    '0 0 220 210',
    `${peaDefs()}
    <ellipse cx="108" cy="192" rx="62" ry="10" fill="#3f6b2a" opacity=".16"/>
    <path d="M60 148h96l-9 42a12 12 0 0 1-12 10H81a12 12 0 0 1-12-10z" fill="url(#c-pot)"/>
    <path d="M60 148h96l-2 10H62z" fill="#f0a06e"/>
    <rect x="54" y="134" width="108" height="24" rx="12" fill="#f3a878"/>
    <path d="M108 158c0-34 2-54 2-76" stroke="#4a9a35" stroke-width="13" stroke-linecap="round"/>
    <path d="M90 148c-17-6-26-19-28-34 18 2 29 13 33 28z" fill="#6cc24c"/>
    <path d="M128 148c17-6 26-19 28-34-18 2-29 13-33 28z" fill="#7ed05a"/>
    <ellipse cx="108" cy="84" rx="58" ry="52" fill="url(#c-pea)"/>
    <path d="M152 70c24 0 38 7 40 16 2 9-12 17-38 17z" fill="#6cc24c" stroke="#3d7d2a" stroke-width="5" stroke-linejoin="round"/>
    <ellipse cx="190" cy="86" rx="7.5" ry="13" fill="#2f5e22"/>
    <path d="M68 60c8-19 27-30 48-30" fill="none" stroke="#d9f8ab" stroke-width="9" stroke-linecap="round" opacity=".75"/>
    <ellipse cx="98" cy="82" rx="13" ry="16" fill="#fffdf6"/>
    <ellipse cx="128" cy="82" rx="13" ry="16" fill="#fffdf6"/>
    <circle cx="101" cy="85" r="7.6" fill="#2f4a1c"/>
    <circle cx="131" cy="85" r="7.6" fill="#2f4a1c"/>
    <circle cx="103.5" cy="82" r="2.6" fill="#fff"/>
    <circle cx="133.5" cy="82" r="2.6" fill="#fff"/>
    <path d="M86 61q11-8 22-2" fill="none" stroke="#2f5e22" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M122 59q11-4 20 4" fill="none" stroke="#2f5e22" stroke-width="4.5" stroke-linecap="round"/>
    <ellipse cx="77" cy="104" rx="10" ry="6" fill="#ff9f9f" opacity=".65"/>
    <path d="M104 34c-2-17 8-26 22-26 2 15-7 26-22 26z" fill="#8ed45c" stroke="#3d7d2a" stroke-width="4"/>
    <g class="card-note n1">
      <path d="M168 44V16l20 7" fill="none" stroke="#c98a12" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="163" cy="47" rx="10" ry="8" fill="#ffd23f" stroke="#c98a12" stroke-width="3"/>
    </g>
    <g class="card-note n2">
      <path d="M42 86V62l14 5" fill="none" stroke="#b5639a" stroke-width="3.4" stroke-linecap="round"/>
      <ellipse cx="38" cy="89" rx="7.5" ry="6" fill="#ff9bc6" stroke="#b5639a" stroke-width="2.6"/>
    </g>
    <g fill="#ffd23f">
      <path d="M30 46l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>
      <path d="M192 132l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z"/>
    </g>`,
    'card-art-svg',
    '豌豆射手'
  );
}

function peaDefs(): string {
  return `<defs>
    <linearGradient id="c-pea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c0f187"/>
      <stop offset=".5" stop-color="#86d354"/>
      <stop offset="1" stop-color="#4ea82f"/>
    </linearGradient>
    <linearGradient id="c-pot" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f2a878"/>
      <stop offset="1" stop-color="#d97b48"/>
    </linearGradient>
  </defs>`;
}

/** 形状沙滩：沙堡 + 螃蟹 */
export function castleArt(): string {
  return svg(
    '0 0 220 210',
    `${defsSand()}
    <ellipse cx="110" cy="184" rx="90" ry="18" fill="#b98a45" opacity=".22"/>
    <ellipse cx="110" cy="178" rx="96" ry="20" fill="#f8dda0"/>
    <path d="M40 176v-70h140v70z" fill="url(#c-sand)"/>
    <path d="M40 106h17v-18h17v18h16v-18h17v18h16v-18h17v18h16v-18h17v18h17v16H40z" fill="url(#c-sand)"/>
    <path d="M40 122h140v10H40z" fill="#fff0c4" opacity=".6"/>
    <rect x="22" y="118" width="30" height="58" rx="6" fill="url(#c-sand-dark)"/>
    <rect x="168" y="118" width="30" height="58" rx="6" fill="url(#c-sand-dark)"/>
    <path d="M22 118h30v8H22zM168 118h30v8h-30z" fill="#ffe9ad"/>
    <path d="M22 118l-6-12h18l6 12zM198 118l6-12h-18l-6 12z" fill="#e8b866"/>
    <path d="M96 176v-32a14 14 0 0 1 28 0v32z" fill="#a8743c"/>
    <path d="M102 176v-30a8 8 0 0 1 16 0v30z" fill="#8a5a2b"/>
    <path d="M110 104V62" stroke="#8a5a3b" stroke-width="5" stroke-linecap="round"/>
    <path d="M110 62l34 11-34 13z" fill="#ff8a6b"/>
    <path d="M110 62l34 11-10 4z" fill="#ffb199" opacity=".7"/>
    <path d="M60 90l4-8 4 8 8 4-8 4-4 8-4-8-8-4z" fill="#ffe9ad" opacity=".85"/>
    <g transform="translate(164 164)">
      <ellipse cx="0" cy="0" rx="19" ry="14" fill="#f26d5b"/>
      <path d="M-13 -8l-2-9M13 -8l2-9" stroke="#a83a2c" stroke-width="4" stroke-linecap="round"/>
      <circle cx="-13" cy="-16" r="5" fill="#fffdf6"/><circle cx="13" cy="-16" r="5" fill="#fffdf6"/>
      <circle cx="-13" cy="-16" r="2.4" fill="#3d2a20"/><circle cx="13" cy="-16" r="2.4" fill="#3d2a20"/>
      <path d="M-19 2c-10 2-14 8-9 12M19 2c10 2 14 8 9 12" fill="none" stroke="#a83a2c" stroke-width="4" stroke-linecap="round"/>
      <path d="M-5 6q5 4 10 0" fill="none" stroke="#a83a2c" stroke-width="2.6" stroke-linecap="round"/>
    </g>
    <g transform="translate(48 166)">
      <path d="M0 8l4-16 4 16 16-4-12 12 12 12-16-4-4 16-4-16-16 4 12-12-12-12z" fill="#ffcf4a" stroke="#d99a1f" stroke-width="2.4" stroke-linejoin="round"/>
    </g>
    <circle cx="70" cy="140" r="3" fill="#b98a45" opacity=".55"/>
    <circle cx="150" cy="138" r="2.4" fill="#b98a45" opacity=".55"/>
    <circle cx="128" cy="152" r="2" fill="#b98a45" opacity=".5"/>`,
    'card-art-svg',
    '沙堡'
  );
}

/** 故事小屋：红顶小屋 + 小猫 + 星星 */
export function cottageArt(): string {
  return svg(
    '0 0 220 210',
    `<defs>
      <linearGradient id="c-wall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff3d6"/>
        <stop offset="1" stop-color="#ffe0a8"/>
      </linearGradient>
      <linearGradient id="c-roof" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f58b63"/>
        <stop offset="1" stop-color="#d95a3a"/>
      </linearGradient>
    </defs>
    <ellipse cx="110" cy="192" rx="80" ry="12" fill="#3f6b2a" opacity=".15"/>
    <rect x="44" y="96" width="132" height="92" rx="12" fill="url(#c-wall)"/>
    <rect x="44" y="96" width="132" height="12" rx="6" fill="#fff8e8" opacity=".8"/>
    <path d="M26 104L110 34l84 70z" fill="url(#c-roof)"/>
    <path d="M26 104L110 34l24 20-60 50z" fill="#ffa382" opacity=".55"/>
    <path d="M22 104h176v14H22z" fill="#c24f36" opacity=".85"/>
    <rect x="148" y="48" width="18" height="38" rx="4" fill="#c9653f"/>
    <rect x="144" y="44" width="26" height="10" rx="4" fill="#a94e2e"/>
    <g class="card-smoke" fill="#fffdf6" opacity=".8">
      <circle cx="158" cy="30" r="8"/><circle cx="172" cy="16" r="6"/><circle cx="148" cy="12" r="4.5"/>
    </g>
    <path d="M94 188v-38a16 16 0 0 1 32 0v38z" fill="#9a6640"/>
    <path d="M99 188v-36a11 11 0 0 1 22 0v36z" fill="#b57c4e"/>
    <circle cx="116" cy="158" r="3.2" fill="#ffd86b"/>
    <g transform="translate(66 132)">
      <circle cx="0" cy="0" r="15" fill="#bfe9ff" stroke="#8a5a3b" stroke-width="4"/>
      <path d="M0 -15V15M-15 0H15" stroke="#fffdf6" stroke-width="4"/>
    </g>
    <path d="M110 74l8 17 19 2-14 13 4 19-17-9-17 9 4-19-14-13 19-2z" fill="#ffd23f" stroke="#d99a1f" stroke-width="2.6" stroke-linejoin="round"/>
    <g transform="translate(156 168)">
      <path d="M-14 20c-2-14 6-24 14-24s16 10 14 24z" fill="#f0b46a"/>
      <circle cx="0" cy="0" r="15" fill="#f6c47f"/>
      <path d="M-14 -4l-4-15 12 7M14 -4l4-15-12 7" fill="#f0b46a"/>
      <path d="M-11 -9l-2-8 7 4M11 -9l2-8-7 4" fill="#f7a6a0"/>
      <circle cx="-5" cy="-1" r="2.6" fill="#4a342a"/><circle cx="5" cy="-1" r="2.6" fill="#4a342a"/>
      <path d="M-1 5h2" stroke="#4a342a" stroke-width="2" stroke-linecap="round"/>
      <path d="M14 20c10-2 14-10 10-18" fill="none" stroke="#f0b46a" stroke-width="5" stroke-linecap="round"/>
    </g>
    <g fill="#fff2a3">
      <circle class="card-firefly f1" cx="28" cy="150" r="3.2"/>
      <circle class="card-firefly f2" cx="196" cy="128" r="2.6"/>
      <circle class="card-firefly f3" cx="184" cy="88" r="2.2"/>
    </g>`,
    'card-art-svg',
    '故事小屋'
  );
}

/* ---------------- 导出背景 ---------------- */

export function gardenBackdrop(): string {
  return `<div class="garden-world" aria-hidden="true">${svg('0 0 1920 1080', sceneBody(), 'garden-art')}</div>`;
}
