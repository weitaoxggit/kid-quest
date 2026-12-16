/**
 * 自绘 SVG 插画库（无外部素材、无版权风险）
 * 统一 120×120 视窗，颜色贴合明亮卡通风格
 */

const FONT = "Microsoft YaHei, PingFang SC, sans-serif";

/** 小狐狸吉祥物 */
export const foxMascot = (id = 'fox') => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="${id}-fur" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffb467"/>
      <stop offset="1" stop-color="#ff8a3d"/>
    </linearGradient>
  </defs>
  <ellipse cx="60" cy="108" rx="27" ry="6" fill="#8a5b12" opacity=".14"/>
  <path d="M84 98 C104 96 112 80 104 66 C100 59 92 58 89 65 C86 72 93 76 97 72"
        stroke="url(#${id}-fur)" stroke-width="13" stroke-linecap="round" fill="none"/>
  <path d="M101 70 C105 65 106 60 103 56" stroke="#fff4e6" stroke-width="8" stroke-linecap="round" fill="none"/>
  <ellipse cx="60" cy="92" rx="27" ry="23" fill="url(#${id}-fur)"/>
  <ellipse cx="60" cy="98" rx="16" ry="14" fill="#fff4e6"/>
  <path d="M36 40 L29 12 L55 27 Z" fill="url(#${id}-fur)"/>
  <path d="M84 40 L91 12 L65 27 Z" fill="url(#${id}-fur)"/>
  <path d="M38 34 L34 19 L48 27 Z" fill="#ffd3bc"/>
  <path d="M82 34 L86 19 L72 27 Z" fill="#ffd3bc"/>
  <circle cx="60" cy="54" r="31" fill="url(#${id}-fur)"/>
  <ellipse cx="60" cy="66" rx="21" ry="15" fill="#fff6ec"/>
  <circle cx="49" cy="50" r="4" fill="#4a2d1e"/>
  <circle cx="71" cy="50" r="4" fill="#4a2d1e"/>
  <circle cx="50.4" cy="48.6" r="1.3" fill="#fff"/>
  <circle cx="72.4" cy="48.6" r="1.3" fill="#fff"/>
  <path d="M55 62 Q60 66 65 62" stroke="#4a2d1e" stroke-width="2.6" stroke-linecap="round" fill="none"/>
  <ellipse cx="60" cy="59" rx="4.2" ry="3.2" fill="#4a2d1e"/>
  <ellipse cx="40" cy="60" rx="5" ry="3.4" fill="#ff9b8a" opacity=".65"/>
  <ellipse cx="80" cy="60" rx="5" ry="3.4" fill="#ff9b8a" opacity=".65"/>
</svg>`;

/** 向日葵（拼音保卫战） */
export const sunflower = `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <ellipse cx="60" cy="112" rx="27" ry="5.5" fill="#0d5c2c" opacity=".22"/>
  <path d="M60 96 V66" stroke="#2f8f46" stroke-width="7" stroke-linecap="round"/>
  <path d="M60 88 C47 89 39 82 36 73 C49 72 58 78 60 88Z" fill="#4cb85f"/>
  <path d="M60 94 C73 95 81 88 84 79 C71 78 62 84 60 94Z" fill="#7cdb88"/>
  <g fill="#ffd23f">
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(0 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(30 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(60 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(90 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(120 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(150 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(180 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(210 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(240 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(270 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(300 60 52)"/>
    <ellipse cx="60" cy="19" rx="8.4" ry="15" transform="rotate(330 60 52)"/>
  </g>
  <g fill="#ffb020" opacity=".75">
    <ellipse cx="60" cy="24" rx="6.6" ry="11" transform="rotate(15 60 52)"/>
    <ellipse cx="60" cy="24" rx="6.6" ry="11" transform="rotate(75 60 52)"/>
    <ellipse cx="60" cy="24" rx="6.6" ry="11" transform="rotate(135 60 52)"/>
    <ellipse cx="60" cy="24" rx="6.6" ry="11" transform="rotate(195 60 52)"/>
    <ellipse cx="60" cy="24" rx="6.6" ry="11" transform="rotate(255 60 52)"/>
    <ellipse cx="60" cy="24" rx="6.6" ry="11" transform="rotate(315 60 52)"/>
  </g>
  <circle cx="60" cy="52" r="27" fill="#8a5a2b"/>
  <circle cx="60" cy="52" r="20" fill="#a9703a"/>
  <circle cx="53" cy="47" r="3.1" fill="#3d2415"/>
  <circle cx="67" cy="47" r="3.1" fill="#3d2415"/>
  <path d="M52 59 Q60 66 68 59" stroke="#3d2415" stroke-width="3" stroke-linecap="round" fill="none"/>
</svg>`;

/** 记忆翻牌 */
export const memoryCards = `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <ellipse cx="60" cy="108" rx="40" ry="6" fill="#7a3d05" opacity=".18"/>
  <g transform="rotate(-11 44 62)">
    <rect x="14" y="26" width="54" height="70" rx="11" fill="#fff8ec"/>
    <rect x="19" y="31" width="44" height="60" rx="8" fill="#5aa9ff"/>
    <text x="41" y="72" text-anchor="middle" font-size="34" font-weight="700"
          font-family="${FONT}" fill="#ffffff">日</text>
  </g>
  <g transform="rotate(10 78 62)">
    <rect x="54" y="22" width="54" height="70" rx="11" fill="#fff8ec"/>
    <rect x="59" y="27" width="44" height="60" rx="8" fill="#ffd23f"/>
    <circle cx="81" cy="57" r="13" fill="#ff9f2e"/>
    <g stroke="#ff9f2e" stroke-width="3.4" stroke-linecap="round">
      <path d="M81 36 V31"/><path d="M81 78 V83"/><path d="M60 57 H55"/><path d="M102 57 H107"/>
      <path d="M66 42 L62.5 38.5"/><path d="M96 72 L99.5 75.5"/>
      <path d="M96 42 L99.5 38.5"/><path d="M66 72 L62.5 75.5"/>
    </g>
  </g>
  <g transform="translate(88,86) rotate(14)">
    <path d="M0 -12 L3.4 -4.2 L12 -3.4 L5.6 2.4 L7.4 11 L0 6.6 L-7.4 11 L-5.6 2.4 L-12 -3.4 L-3.4 -4.2Z"
          fill="#fff" stroke="#e58a12" stroke-width="2"/>
  </g>
</svg>`;

/** 图形拼图 */
export const puzzlePieces = `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <ellipse cx="60" cy="108" rx="38" ry="6" fill="#123a7a" opacity=".2"/>
  <g stroke="#ffffff" stroke-width="3" stroke-linejoin="round">
    <path d="M22 22 h30 a7 7 0 0 1 7 7 v8 a6 6 0 1 0 0 12 v9 a7 7 0 0 1 -7 7 h-30 a7 7 0 0 1 -7 -7 v-9 a6 6 0 1 0 0 -12 v-8 a7 7 0 0 1 7 -7Z"
          fill="#ffd23f"/>
    <path d="M59 22 h33 a7 7 0 0 1 7 7 v33 a7 7 0 0 1 -7 7 h-9 a6 6 0 1 0 -12 0 h-8 a7 7 0 0 1 -7 -7 v-9 a6 6 0 1 0 0 -12 v-8 a7 7 0 0 1 7 -7Z"
          fill="#ff9bc6"/>
    <path d="M22 59 h9 a6 6 0 1 1 12 0 h8 a7 7 0 0 1 7 7 v33 a7 7 0 0 1 -7 7 h-29 a7 7 0 0 1 -7 -7 v-8 a6 6 0 1 0 0 -12 v-13 a7 7 0 0 1 7 -7Z"
          fill="#7ee08b"/>
    <path d="M59 59 h9 a6 6 0 1 0 12 0 h10 a7 7 0 0 1 7 7 v33 a7 7 0 0 1 -7 7 h-9 a6 6 0 1 1 -12 0 h-10 a7 7 0 0 1 -7 -7 v-8 a6 6 0 1 0 0 -12 v-13 a7 7 0 0 1 7 -7Z"
          fill="#8fc7ff"/>
  </g>
</svg>`;

export const starIcon = (fill = '#ffc02e') => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M60 12 L74 46 L111 50 L83 74 L92 109 L60 90 L28 109 L37 74 L9 50 L46 46Z"
        fill="${fill}" stroke="#f0a000" stroke-width="4" stroke-linejoin="round"/>
  <path d="M60 24 L70 49 L97 52 L76 69 L83 95 L60 81 L37 95 L44 69 L23 52 L50 49Z"
        fill="#fff3b0" opacity=".55"/>
</svg>`;

export const handIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M40 70 V32 a7 7 0 0 1 14 0 v26 M54 56 V24 a7 7 0 0 1 14 0 v32
           M68 56 V30 a7 7 0 0 1 14 0 v32 M82 60 V42 a7 7 0 0 1 13 0 v28
           c0 22 -13 34 -33 34 h-6 c-13 0 -20 -6 -26 -16 l-9 -16
           a8 8 0 0 1 13 -9 l8 9 V48 a7 7 0 0 1 14 0 v22"
        fill="#ffd9b0" stroke="#f0a45c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`;

export const micIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="45" y="16" width="30" height="52" rx="15" fill="#7cc4ff" stroke="#3d8bff" stroke-width="4"/>
  <path d="M32 54 a28 28 0 0 0 56 0" fill="none" stroke="#3d8bff" stroke-width="6" stroke-linecap="round"/>
  <path d="M60 82 V100 M46 102 H74" stroke="#3d8bff" stroke-width="6" stroke-linecap="round"/>
  <g fill="#dceeff" opacity=".9">
    <circle cx="60" cy="30" r="2.6"/><circle cx="60" cy="40" r="2.6"/><circle cx="60" cy="50" r="2.6"/>
  </g>
</svg>`;

export const homeIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M18 58 L60 22 L102 58" fill="none" stroke="#ff9f2e" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M28 56 V100 a6 6 0 0 0 6 6 h52 a6 6 0 0 0 6 -6 V56Z"
        fill="#fff0d6" stroke="#ff9f2e" stroke-width="6" stroke-linejoin="round"/>
  <rect x="50" y="72" width="20" height="34" rx="4" fill="#ffbf6b"/>
</svg>`;

export const parentIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <circle cx="46" cy="48" r="15" fill="#8fc7ff" stroke="#3d8bff" stroke-width="4"/>
  <path d="M22 92 c0 -14 10 -24 24 -24 s24 10 24 24" fill="#bfe0ff" stroke="#3d8bff" stroke-width="4" stroke-linecap="round"/>
  <circle cx="78" cy="56" r="11" fill="#ffb3d1" stroke="#f4679e" stroke-width="4"/>
  <path d="M60 92 c0 -11 8 -19 18 -19 s18 8 18 19" fill="#ffd6e5" stroke="#f4679e" stroke-width="4" stroke-linecap="round"/>
</svg>`;

export const bookIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M18 26 h32 a8 8 0 0 1 8 8 v62 a8 8 0 0 0 -8 -8 h-32Z"
        fill="#bfe0ff" stroke="#3d8bff" stroke-width="4" stroke-linejoin="round"/>
  <path d="M102 26 h-32 a8 8 0 0 0 -8 8 v62 a8 8 0 0 1 8 -8 h32Z"
        fill="#dceeff" stroke="#3d8bff" stroke-width="4" stroke-linejoin="round"/>
  <path d="M28 40 h20 M28 52 h20 M72 40 h20 M72 52 h20" stroke="#7cb8f0" stroke-width="4" stroke-linecap="round"/>
</svg>`;

export const micBadgeIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="48" y="26" width="24" height="42" rx="12" fill="#7ee08b" stroke="#2fbf61" stroke-width="4"/>
  <path d="M38 58 a22 22 0 0 0 44 0" fill="none" stroke="#2fbf61" stroke-width="5" stroke-linecap="round"/>
  <path d="M60 80 V94 M50 95 H70" stroke="#2fbf61" stroke-width="5" stroke-linecap="round"/>
</svg>`;

export const checkIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <circle cx="60" cy="60" r="42" fill="#7ee08b" stroke="#2fbf61" stroke-width="5"/>
  <path d="M40 62 L54 76 L82 44" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const backIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M70 24 L36 60 L70 96" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

/* ---------- 背景装饰 ---------- */

export const sunSvg = `
<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="sun-g" cx=".38" cy=".34">
      <stop offset="0" stop-color="#fff7c9"/>
      <stop offset="55%" stop-color="#ffdf6b"/>
      <stop offset="100%" stop-color="#ffc02e"/>
    </radialGradient>
  </defs>
  <circle cx="100" cy="100" r="52" fill="url(#sun-g)"/>
  <g stroke="#ffd45c" stroke-width="7" stroke-linecap="round" opacity=".85">
    <path d="M100 18 V6"/><path d="M100 182 V194"/><path d="M18 100 H6"/><path d="M182 100 H194"/>
    <path d="M42 42 L33 33"/><path d="M158 42 L167 33"/><path d="M42 158 L33 167"/><path d="M158 158 L167 167"/>
  </g>
</svg>`;

export const cloudSvg = (opacity = 1) => `
<svg viewBox="0 0 240 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" opacity="${opacity}">
  <g fill="#ffffff">
    <ellipse cx="70" cy="72" rx="46" ry="30"/>
    <ellipse cx="120" cy="54" rx="44" ry="36"/>
    <ellipse cx="170" cy="70" rx="40" ry="28"/>
    <rect x="40" y="70" width="150" height="32" rx="16"/>
  </g>
</svg>`;

export const hillSvg = `
<svg viewBox="0 0 1920 400" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M0 210 C 240 120 430 130 640 200 C 850 270 1060 130 1300 160 C 1520 188 1740 120 1920 160 L1920 400 L0 400Z"
        fill="#c8f2be"/>
  <path d="M0 270 C 260 210 470 250 700 290 C 930 330 1140 240 1360 250 C 1560 259 1760 220 1920 245 L1920 400 L0 400Z"
        fill="#a9e8a2"/>
</svg>`;

export const bushSvg = `
<svg viewBox="0 0 240 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <g fill="#79cf78">
    <circle cx="60" cy="96" r="44"/>
    <circle cx="120" cy="76" r="50"/>
    <circle cx="182" cy="98" r="40"/>
    <rect x="30" y="100" width="180" height="40" rx="20"/>
  </g>
  <g fill="#98e094" opacity=".85">
    <circle cx="54" cy="84" r="22"/>
    <circle cx="114" cy="62" r="24"/>
    <circle cx="176" cy="88" r="18"/>
  </g>
</svg>`;

export const flowerSvg = (petal = '#ff9bc6') => `
<svg viewBox="0 0 80 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M40 60 V112" stroke="#4aa85a" stroke-width="6" stroke-linecap="round"/>
  <path d="M40 92 C28 92 20 84 18 76 C30 76 38 82 40 92Z" fill="#5fbf6d"/>
  <g fill="${petal}">
    <circle cx="40" cy="24" r="13"/>
    <circle cx="22" cy="38" r="13"/>
    <circle cx="58" cy="38" r="13"/>
    <circle cx="28" cy="56" r="12"/>
    <circle cx="52" cy="56" r="12"/>
  </g>
  <circle cx="40" cy="42" r="11" fill="#ffd23f"/>
  <circle cx="37" cy="40" r="1.8" fill="#8a5a2b"/>
  <circle cx="43" cy="40" r="1.8" fill="#8a5a2b"/>
</svg>`;

export const clockIcon = () => `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <circle cx="60" cy="64" r="42" fill="#fff" stroke="#8b5cf6" stroke-width="6"/>
  <path d="M60 42 V64 L76 74" fill="none" stroke="#8b5cf6" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M40 16 H80" stroke="#8b5cf6" stroke-width="7" stroke-linecap="round"/>
</svg>`;

/** 打地鼠：从土洞冒出的小地鼠 + 小锤子 */
export const whackMole = `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <ellipse cx="62" cy="104" rx="38" ry="7" fill="#1f2a63" opacity=".18"/>
  <path d="M18 96 h74 a8 8 0 0 1 8 8 v4 h-90 v-4 a8 8 0 0 1 8 -8Z" fill="#8a5a2b"/>
  <ellipse cx="55" cy="96" rx="34" ry="12" fill="#5b3a1a"/>
  <ellipse cx="55" cy="95" rx="27" ry="8" fill="#3d2410"/>
  <!-- 地鼠 -->
  <g>
    <ellipse cx="55" cy="70" rx="24" ry="26" fill="#b88352"/>
    <ellipse cx="55" cy="77" rx="15" ry="13" fill="#f6dfc0"/>
    <circle cx="46" cy="63" r="5.4" fill="#fff"/>
    <circle cx="64" cy="63" r="5.4" fill="#fff"/>
    <circle cx="47" cy="64" r="2.6" fill="#2a1708"/>
    <circle cx="65" cy="64" r="2.6" fill="#2a1708"/>
    <ellipse cx="55" cy="73" rx="4.4" ry="3.4" fill="#c9736f"/>
    <path d="M50 82 q5 5 10 0" stroke="#8a4b12" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <ellipse cx="38" cy="74" rx="4" ry="2.6" fill="#e08a8a" opacity=".6"/>
    <ellipse cx="72" cy="74" rx="4" ry="2.6" fill="#e08a8a" opacity=".6"/>
  </g>
  <!-- 小锤子 -->
  <g transform="rotate(-28 92 52)">
    <rect x="88" y="30" width="8" height="34" rx="4" fill="#c98b4b"/>
    <rect x="78" y="18" width="28" height="18" rx="7" fill="#8fc7ff" stroke="#3d8bff" stroke-width="3"/>
  </g>
</svg>`;

/** 影子配对：剪影 + 彩色图案 */
export const shadowPair = `
<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <g transform="translate(0,4)">
    <circle cx="34" cy="52" r="21" fill="#2b3d59" opacity=".9"/>
    <ellipse cx="34" cy="34" rx="12" ry="10" fill="#2b3d59" opacity=".9"/>
    <path d="M20 33 l-7 -12 l10 3Z" fill="#2b3d59" opacity=".9"/>
    <path d="M48 33 l7 -12 l-10 3Z" fill="#2b3d59" opacity=".9"/>
    <path d="M26 70 q8 6 16 0" stroke="#ffffff" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>
    <circle cx="28" cy="48" r="2.6" fill="#ffffff" opacity=".65"/>
    <circle cx="40" cy="48" r="2.6" fill="#ffffff" opacity=".65"/>
  </g>
  <g transform="translate(64,20) scale(.9)">
    <circle cx="34" cy="40" r="21" fill="#ffd23f" stroke="#e0a800" stroke-width="2"/>
    <ellipse cx="34" cy="22" rx="12" ry="10" fill="#ffb020" stroke="#e0a800" stroke-width="2"/>
    <path d="M20 21 l-7 -12 l10 3Z" fill="#ffb020" stroke="#e0a800" stroke-width="2"/>
    <path d="M48 21 l7 -12 l-10 3Z" fill="#ffb020" stroke="#e0a800" stroke-width="2"/>
    <circle cx="28" cy="36" r="3.4" fill="#3a2110"/>
    <circle cx="40" cy="36" r="3.4" fill="#3a2110"/>
    <ellipse cx="34" cy="48" rx="5" ry="4" fill="#3a2110"/>
    <ellipse cx="20" cy="46" rx="4" ry="2.6" fill="#ff9b8a" opacity=".7"/>
    <ellipse cx="48" cy="46" rx="4" ry="2.6" fill="#ff9b8a" opacity=".7"/>
  </g>
  <circle cx="86" cy="86" r="14" fill="#fff" stroke="#f4679e" stroke-width="3"/>
  <text x="86" y="93" text-anchor="middle" font-size="20" font-weight="800"
        font-family="Microsoft YaHei, sans-serif" fill="#f4679e">?</text>
</svg>`;
