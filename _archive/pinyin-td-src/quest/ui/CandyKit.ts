import type { AudioDirector } from '../audio/AudioDirector';
import { updateQuestSave, type AgeBand, type QualityMode, type QuestSave } from '../core/SaveStore';

const INK = '#4a342a';

const STICKER_META: Record<string, { label: string; color: string; artId: string }> = {
  sticker_pea_hero: { label: '豌豆小卫士', color: '#69ce57', artId: 'pea' },
  sticker_apple_slice: { label: '切音果大师', color: '#f26d5b', artId: 'apple' },
  sticker_tone_coaster: { label: '声调飞行员', color: '#66c4f4', artId: 'sun' },
  sticker_melon_knight: { label: '西瓜骑士', color: '#4db662', artId: 'watermelon' },
  sticker_sun_brush: { label: '太阳神笔', color: '#ffb938', artId: 'sun' },
  sticker_splash_leaf: { label: '水花精灵', color: '#58c7f3', artId: 'water' },
  sticker_magic_pot: { label: '汉字魔锅', color: '#9c78d6', artId: 'star' },
  sticker_gulu_fruit: { label: '饱饱咕噜', color: '#78c86d', artId: 'banana' },
  sticker_cat_guard: { label: '拼词小猫', color: '#f4a14c', artId: 'cat' },
  sticker_abc_juice: { label: '字母果汁', color: '#f28b50', artId: 'orange' },
  sticker_hand_gem: { label: '数数宝石', color: '#66c4f4', artId: 'duck' },
  sticker_cloud_balloon: { label: '云朵气球', color: '#ffd160', artId: 'rabbit' },
  sticker_whack_mole: { label: '地鼠拍手王', color: '#8ee879', artId: 'rabbit' },
  sticker_memory_pair: { label: '记忆连连星', color: '#66c4f4', artId: 'star' },
  sticker_shadow_star: { label: '影子小侦探', color: '#ffb938', artId: 'sun' },
  sticker_bubble_pop: { label: '声波泡泡王', color: '#7cd2ff', artId: 'fish' },
};

function cuteFace(cx: number, cy: number, scale = 1, happy = false): string {
  const dx = 9 * scale;
  const ey = cy - 2 * scale;
  const er = 3.2 * scale;
  const eyes = happy
    ? `<path d="M${cx - dx - 3} ${ey + 1} Q${cx - dx} ${ey - 4} ${cx - dx + 3} ${ey + 1}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
       <path d="M${cx + dx - 3} ${ey + 1} Q${cx + dx} ${ey - 4} ${cx + dx + 3} ${ey + 1}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`
    : `<circle cx="${cx - dx}" cy="${ey}" r="${er}" fill="${INK}"/>
       <circle cx="${cx - dx - 1}" cy="${ey - 1}" r="${1.1 * scale}" fill="#fff"/>
       <circle cx="${cx + dx}" cy="${ey}" r="${er}" fill="${INK}"/>
       <circle cx="${cx + dx - 1}" cy="${ey - 1}" r="${1.1 * scale}" fill="#fff"/>`;
  return `
    ${eyes}
    <ellipse cx="${cx - 13 * scale}" cy="${cy + 4 * scale}" rx="${4 * scale}" ry="${2.4 * scale}" fill="#ff9eb5" opacity="0.72"/>
    <ellipse cx="${cx + 13 * scale}" cy="${cy + 4 * scale}" rx="${4 * scale}" ry="${2.4 * scale}" fill="#ff9eb5" opacity="0.72"/>
    <path d="M${cx - 4.5 * scale} ${cy + 5 * scale} Q${cx} ${cy + 10 * scale} ${cx + 4.5 * scale} ${cy + 5 * scale}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
  `;
}

function wrapSvg(body: string): string {
  return `<svg viewBox="0 0 110 92" width="110" height="92" aria-hidden="true">
    <ellipse cx="55" cy="83" rx="33" ry="6.5" fill="rgba(74,52,42,0.14)"/>
    ${body}
  </svg>`;
}

const ART_ALIASES: Record<string, string> = {
  小猫: 'cat',
  猫: 'cat',
  小狗: 'dog',
  狗: 'dog',
  小鸭: 'duck',
  鸭: 'duck',
  青蛙: 'frog',
  小兔: 'rabbit',
  兔子: 'rabbit',
  小鱼: 'fish',
  鱼: 'fish',
  小熊: 'bear',
  熊: 'bear',
  小猪: 'pig',
  猪: 'pig',
  苹果: 'apple',
  香蕉: 'banana',
  橘子: 'orange',
  西瓜: 'watermelon',
  草莓: 'strawberry',
  太阳: 'sun',
  月亮: 'moon',
  水: 'water',
  山: 'mountain',
  树: 'tree',
  大树: 'tree',
  花: 'flower',
  星星: 'star',
  火: 'fire',
  火苗: 'fire',
  蛋: 'egg',
  红: 'red',
  蓝: 'blue',
  绿: 'green',
};

/** Generate crisp Q-version candy vector SVG artwork for curriculum cards and stickers. */
export function cartoonArt(id: string): string {
  const key = ART_ALIASES[id] ?? id;
  switch (key) {
    case 'pea':
      return wrapSvg(`
        <path d="M40 24 Q55 8 69 20 Q56 30 40 24 Z" fill="#8ee879" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        <circle cx="55" cy="50" r="26" fill="#6dd657" stroke="${INK}" stroke-width="3.6"/>
        <ellipse cx="44" cy="36" rx="7" ry="4" transform="rotate(-25 44 36)" fill="#fff" opacity="0.55"/>
        <circle cx="80" cy="48" r="8" fill="#4fb33d" stroke="${INK}" stroke-width="3.2"/>
        ${cuteFace(53, 52, 0.95)}
      `);
    case 'apple':
      return wrapSvg(`
        <path d="M55 24 Q58 12 67 10" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M57 20 Q72 10 78 22 Q66 28 57 20 Z" fill="#6bd357" stroke="${INK}" stroke-width="3"/>
        <path d="M55 26 C36 21 25 36 28 56 C31 74 44 79 55 75 C66 79 79 74 82 56 C85 36 74 21 55 26 Z" fill="#f26d5b" stroke="${INK}" stroke-width="3.6"/>
        <ellipse cx="42" cy="39" rx="6" ry="3.5" transform="rotate(-30 42 39)" fill="#fff" opacity="0.55"/>
        ${cuteFace(55, 53, 0.95)}
      `);
    case 'orange':
      return wrapSvg(`
        <path d="M55 22 Q68 12 75 21 Q65 27 55 22 Z" fill="#6bd357" stroke="${INK}" stroke-width="3"/>
        <circle cx="55" cy="51" r="26" fill="#ff9f43" stroke="${INK}" stroke-width="3.6"/>
        <ellipse cx="44" cy="37" rx="7" ry="4" transform="rotate(-25 44 37)" fill="#fff" opacity="0.5"/>
        ${cuteFace(55, 53, 0.95, true)}
      `);
    case 'banana':
      return wrapSvg(`
        <path d="M26 58 C34 78 68 78 84 52 C88 45 84 32 76 26 C72 46 52 58 28 52 C24 51 24 55 26 58 Z" fill="#ffd95a" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M75 25 L80 20" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
        ${cuteFace(57, 57, 0.8)}
      `);
    case 'watermelon':
      return wrapSvg(`
        <path d="M23 44 A32 32 0 0 0 87 44 Z" fill="#5ec75d" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M29 44 A26 26 0 0 0 81 44 Z" fill="#ff6b6b" stroke="${INK}" stroke-width="2.6"/>
        <circle cx="43" cy="54" r="2" fill="${INK}"/>
        <circle cx="67" cy="54" r="2" fill="${INK}"/>
        ${cuteFace(55, 55, 0.78, true)}
      `);
    case 'strawberry':
      return wrapSvg(`
        <path d="M35 30 Q55 18 75 30 C77 56 64 76 55 77 C46 76 33 56 35 30 Z" fill="#ff6575" stroke="${INK}" stroke-width="3.6"/>
        <path d="M36 28 L46 18 L55 26 L64 18 L74 28 L62 32 L55 27 L48 32 Z" fill="#67d156" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
        ${cuteFace(55, 50, 0.86)}
      `);
    case 'plum':
      return wrapSvg(`
        <circle cx="46" cy="52" r="21" fill="#a879e6" stroke="${INK}" stroke-width="3.6"/>
        <circle cx="67" cy="56" r="18" fill="#8f5fd3" stroke="${INK}" stroke-width="3.4"/>
        <path d="M48 30 Q62 16 71 25 Q60 34 48 30 Z" fill="#6bd357" stroke="${INK}" stroke-width="2.8"/>
        ${cuteFace(46, 53, 0.82)}
      `);
    case 'sun':
      return wrapSvg(`
        <g stroke="#ffa826" stroke-width="4.5" stroke-linecap="round">
          <line x1="55" y1="10" x2="55" y2="18"/><line x1="55" y1="76" x2="55" y2="82"/>
          <line x1="20" y1="46" x2="28" y2="46"/><line x1="82" y1="46" x2="90" y2="46"/>
          <line x1="30" y1="22" x2="36" y2="28"/><line x1="74" y1="64" x2="80" y2="70"/>
          <line x1="80" y1="22" x2="74" y2="28"/><line x1="36" y1="64" x2="30" y2="70"/>
        </g>
        <circle cx="55" cy="46" r="23" fill="#ffd84d" stroke="${INK}" stroke-width="3.6"/>
        ${cuteFace(55, 47, 0.9, true)}
      `);
    case 'moon':
      return wrapSvg(`
        <path d="M62 20 A26 26 0 1 0 79 65 A20 20 0 1 1 62 20 Z" fill="#ffe57f" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>
        <circle cx="74" cy="30" r="3" fill="#ffd160"/>
        ${cuteFace(48, 50, 0.78, true)}
      `);
    case 'water':
    case 'wave':
      return wrapSvg(`
        <path d="M55 15 C70 36 79 48 79 59 A24 24 0 0 1 31 59 C31 48 40 36 55 15 Z" fill="#63c5f7" stroke="${INK}" stroke-width="3.6"/>
        <ellipse cx="45" cy="50" rx="4.5" ry="7" transform="rotate(-15 45 50)" fill="#fff" opacity="0.5"/>
        ${cuteFace(55, 57, 0.86)}
      `);
    case 'mountain':
    case 'valley':
      return wrapSvg(`
        <path d="M18 74 L46 24 L66 56 L77 38 L94 74 Z" fill="#6dc866" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M38 38 L46 24 L54 38 L46 35 Z" fill="#fffdf7" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
        ${cuteFace(52, 60, 0.8)}
      `);
    case 'tree':
      return wrapSvg(`
        <rect x="49" y="54" width="12" height="24" rx="4" fill="#b97a4b" stroke="${INK}" stroke-width="3.2"/>
        <circle cx="42" cy="43" r="17" fill="#5ec75d" stroke="${INK}" stroke-width="3.4"/>
        <circle cx="68" cy="43" r="17" fill="#5ec75d" stroke="${INK}" stroke-width="3.4"/>
        <circle cx="55" cy="31" r="20" fill="#77de6c" stroke="${INK}" stroke-width="3.4"/>
        ${cuteFace(55, 36, 0.82, true)}
      `);
    case 'flower':
      return wrapSvg(`
        <path d="M55 54 L55 78" stroke="#48a43e" stroke-width="4.5" stroke-linecap="round"/>
        <circle cx="55" cy="24" r="11" fill="#ff9ac2" stroke="${INK}" stroke-width="3"/>
        <circle cx="37" cy="38" r="11" fill="#ff9ac2" stroke="${INK}" stroke-width="3"/>
        <circle cx="73" cy="38" r="11" fill="#ff9ac2" stroke="${INK}" stroke-width="3"/>
        <circle cx="43" cy="56" r="11" fill="#ff9ac2" stroke="${INK}" stroke-width="3"/>
        <circle cx="67" cy="56" r="11" fill="#ff9ac2" stroke="${INK}" stroke-width="3"/>
        <circle cx="55" cy="42" r="14" fill="#ffd95a" stroke="${INK}" stroke-width="3.2"/>
        ${cuteFace(55, 42, 0.68)}
      `);
    case 'cat':
      return wrapSvg(`
        <polygon points="33,36 37,16 50,28" fill="#ffb86c" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <polygon points="77,36 73,16 60,28" fill="#ffb86c" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <ellipse cx="55" cy="52" rx="26" ry="23" fill="#ffc47e" stroke="${INK}" stroke-width="3.6"/>
        <path d="M26 52 L36 52 M26 58 L36 56 M84 52 L74 52 M84 58 L74 56" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
        ${cuteFace(55, 53, 0.92)}
      `);
    case 'dog':
      return wrapSvg(`
        <ellipse cx="30" cy="48" rx="9" ry="18" transform="rotate(14 30 48)" fill="#b97a4b" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="80" cy="48" rx="9" ry="18" transform="rotate(-14 80 48)" fill="#b97a4b" stroke="${INK}" stroke-width="3.4"/>
        <circle cx="55" cy="49" r="24" fill="#f3c186" stroke="${INK}" stroke-width="3.6"/>
        <ellipse cx="55" cy="53" rx="6" ry="4" fill="${INK}"/>
        ${cuteFace(55, 48, 0.9)}
      `);
    case 'bear':
      return wrapSvg(`
        <circle cx="34" cy="28" r="10" fill="#c98b5b" stroke="${INK}" stroke-width="3.4"/>
        <circle cx="76" cy="28" r="10" fill="#c98b5b" stroke="${INK}" stroke-width="3.4"/>
        <circle cx="55" cy="50" r="25" fill="#d99b66" stroke="${INK}" stroke-width="3.6"/>
        <ellipse cx="55" cy="56" rx="11" ry="8" fill="#ffe6c7"/>
        ${cuteFace(55, 49, 0.9)}
      `);
    case 'duck':
    case 'goose':
      return wrapSvg(`
        <circle cx="55" cy="49" r="24" fill="${key === 'goose' ? '#fffdf7' : '#ffe066'}" stroke="${INK}" stroke-width="3.6"/>
        <ellipse cx="55" cy="57" rx="10" ry="5.5" fill="#ff9f43" stroke="${INK}" stroke-width="2.8"/>
        ${cuteFace(55, 46, 0.88)}
      `);
    case 'pig':
      return wrapSvg(`
        <polygon points="31,37 28,18 46,27" fill="#ff9eb5" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <polygon points="79,37 82,18 64,27" fill="#ff9eb5" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <ellipse cx="55" cy="52" rx="26" ry="23" fill="#ffb6c8" stroke="${INK}" stroke-width="3.6"/>
        ${cuteFace(55, 43, 0.86)}
        <ellipse cx="55" cy="59" rx="10" ry="6.8" fill="#ff8aa8" stroke="${INK}" stroke-width="2.8"/>
        <circle cx="51.5" cy="59" r="1.9" fill="${INK}"/>
        <circle cx="58.5" cy="59" r="1.9" fill="${INK}"/>
      `);
    case 'frog':
      return wrapSvg(`
        <circle cx="39" cy="30" r="10" fill="#68d391" stroke="${INK}" stroke-width="3.4"/>
        <circle cx="71" cy="30" r="10" fill="#68d391" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="55" cy="52" rx="27" ry="21" fill="#68d391" stroke="${INK}" stroke-width="3.6"/>
        ${cuteFace(55, 49, 0.96, true)}
      `);
    case 'rabbit':
      return wrapSvg(`
        <ellipse cx="43" cy="24" rx="7" ry="17" transform="rotate(-8 43 24)" fill="#fff5f7" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="67" cy="24" rx="7" ry="17" transform="rotate(8 67 24)" fill="#fff5f7" stroke="${INK}" stroke-width="3.4"/>
        <ellipse cx="55" cy="54" rx="24" ry="21" fill="#fff5f7" stroke="${INK}" stroke-width="3.6"/>
        ${cuteFace(55, 55, 0.9)}
      `);
    case 'fish':
      return wrapSvg(`
        <polygon points="75,50 93,34 93,66" fill="#66c4f4" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
        <ellipse cx="51" cy="50" rx="26" ry="20" fill="#7cd2ff" stroke="${INK}" stroke-width="3.6"/>
        <path d="M46 31 Q55 18 64 31" fill="#ffd160" stroke="${INK}" stroke-width="3"/>
        ${cuteFace(47, 51, 0.85)}
      `);
    case 'mom':
    case 'girl':
    case 'boy': {
      const hair = key === 'mom' ? '#6a4636' : key === 'girl' ? '#f28b50' : '#584035';
      return wrapSvg(`
        <circle cx="55" cy="48" r="24" fill="${hair}" stroke="${INK}" stroke-width="3.4"/>
        <circle cx="55" cy="52" r="20" fill="#ffe1c6" stroke="${INK}" stroke-width="3.4"/>
        <path d="M35 48 Q55 30 75 48 Q64 35 55 37 Q44 35 35 48 Z" fill="${hair}" stroke="${INK}" stroke-width="2.8"/>
        ${cuteFace(55, 53, 0.85, true)}
      `);
    }
    case 'eight':
      return wrapSvg(`
        <rect x="26" y="18" width="58" height="58" rx="18" fill="#ffd95a" stroke="${INK}" stroke-width="3.6"/>
        <text x="55" y="59" text-anchor="middle" font-size="38" font-weight="800" fill="${INK}">8</text>
      `);
    case 'blocks':
    case 'bed':
    case 'slide':
      return wrapSvg(`
        <rect x="24" y="42" width="28" height="28" rx="7" fill="#66c4f4" stroke="${INK}" stroke-width="3.4"/>
        <rect x="56" y="42" width="28" height="28" rx="7" fill="#ff9f43" stroke="${INK}" stroke-width="3.4"/>
        <rect x="40" y="18" width="28" height="26" rx="7" fill="#8ee879" stroke="${INK}" stroke-width="3.4"/>
        ${cuteFace(54, 31, 0.56, true)}
      `);
    case 'fire':
      return wrapSvg(`
        <path d="M55 15 C72 34 80 48 77 63 C74 75 65 80 55 80 C45 80 35 74 33 61 C31 48 40 35 46 28 C47 36 51 39 55 15 Z" fill="#ff6b4a" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M55 38 C64 49 66 59 63 68 C60 74 51 74 47 68 C43 59 46 49 55 38 Z" fill="#ffd84d"/>
        ${cuteFace(55, 62, 0.8, true)}
      `);
    case 'egg':
      return wrapSvg(`
        <path d="M55 16 C70 16 79 38 79 55 C79 71 68 79 55 79 C42 79 31 71 31 55 C31 38 40 16 55 16 Z" fill="#fff6d6" stroke="${INK}" stroke-width="3.6"/>
        ${cuteFace(55, 55, 0.85, true)}
      `);
    case 'red':
    case 'blue':
    case 'green': {
      const swatch = key === 'red' ? '#f26d5b' : key === 'blue' ? '#58b4f3' : '#62c952';
      return wrapSvg(`
        <circle cx="55" cy="49" r="27" fill="${swatch}" stroke="${INK}" stroke-width="3.6"/>
        <ellipse cx="44" cy="36" rx="7" ry="4" transform="rotate(-25 44 36)" fill="#fff" opacity="0.5"/>
        ${cuteFace(55, 51, 0.9, true)}
      `);
    }
    case 'star':
    default:
      return wrapSvg(`
        <polygon points="55,14 64,34 86,37 70,52 74,74 55,63 36,74 40,52 24,37 46,34" fill="#ffd84d" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>
        ${cuteFace(55, 48, 0.78, true)}
      `);
  }
}

function clearExistingModals(host: HTMLElement): void {
  host.querySelectorAll('.quest-modal-backdrop').forEach((el) => el.remove());
}

export function openStickerAlbum(host: HTMLElement, save: QuestSave, audio: AudioDirector): void {
  clearExistingModals(host);
  audio.playSfx('tap');
  const backdrop = document.createElement('div');
  backdrop.className = 'quest-modal-backdrop';
  const entries = Object.entries(STICKER_META);
  const cards = entries
    .map(([id, meta]) => {
      const got = save.stickers.includes(id);
      const art = got
        ? `<div style="transform:scale(0.74);height:66px;display:grid;place-items:center">${cartoonArt(meta.artId)}</div>`
        : `<div style="height:66px;display:grid;place-items:center;font-size:34px;color:#9c9487">?</div>`;
      return `<div style="padding:12px;border-radius:20px;border:3px solid ${INK};background:${got ? '#fffdf7' : '#ece7dc'};opacity:${got ? 1 : 0.6}">
        ${art}
        <div style="font-size:15px;margin-top:4px">${got ? meta.label : '待收集'}</div>
      </div>`;
    })
    .join('');

  backdrop.innerHTML = `<div class="quest-modal">
    <h2 style="margin:0 0 8px;font-size:28px">贴纸图鉴（${save.stickers.length}/${entries.length}）</h2>
    <p style="margin:0 0 16px;font-size:16px">阳光露珠：💧 ${save.dewDrops} · 今日大声跟读：🎤 ${save.speakCountToday.count} 次</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px;margin-bottom:20px">${cards}</div>
    <button type="button" class="candy-jelly-btn" data-close style="max-width:240px">好啦，继续去玩！</button>
  </div>`;

  const close = () => {
    audio.playSfx('tap');
    backdrop.remove();
  };
  backdrop.querySelector('[data-close]')?.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  host.appendChild(backdrop);
}

export function openParentPanel(
  host: HTMLElement,
  save: QuestSave,
  audio: AudioDirector,
  onSaveChanged: (next: QuestSave) => void,
  onExitApp?: () => void
): void {
  clearExistingModals(host);
  const a = 3 + Math.floor(Math.random() * 5);
  const b = 2 + Math.floor(Math.random() * 4);
  const backdrop = document.createElement('div');
  backdrop.className = 'quest-modal-backdrop';

  const renderSettings = () => {
    backdrop.innerHTML = `<div class="quest-modal" style="text-align:left">
      <h2 style="margin:0 0 16px;font-size:26px">家长设置中心</h2>
      <div style="display:grid;gap:14px;font-size:18px">
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>孩子年龄难度档</span>
          <select data-age style="font-size:17px;padding:6px 12px;border-radius:12px">
            <option value="junior" ${save.ageBand === 'junior' ? 'selected' : ''}>小班 3–4 岁（听音拍一拍）</option>
            <option value="middle" ${save.ageBand === 'middle' ? 'selected' : ''}>中班 4–5 岁（启蒙容差）</option>
            <option value="senior" ${save.ageBand === 'senior' ? 'selected' : ''}>大班 5–6 岁（拼读与偏旁）</option>
          </select>
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>手势灵敏度（摄像头感应范围）</span>
          <select data-gain style="font-size:17px;padding:6px 12px;border-radius:12px">
            <option value="1.3" ${Math.abs(save.gestureGain - 1.3) < 0.15 ? 'selected' : ''}>稳一点（幅度大更稳）</option>
            <option value="1.7" ${Math.abs(save.gestureGain - 1.7) < 0.15 ? 'selected' : ''}>刚好（默认推荐）</option>
            <option value="2.1" ${Math.abs(save.gestureGain - 2.1) < 0.15 ? 'selected' : ''}>快一点（手小/坐得远）</option>
          </select>
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>自动开启摄像头手势</span>
          <input type="checkbox" data-gesture-on ${save.gestureOn ? 'checked' : ''} style="width:24px;height:24px"/>
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>设备画质档位</span>
          <select data-quality style="font-size:17px;padding:6px 12px;border-radius:12px">
            <option value="auto" ${save.qualityMode === 'auto' ? 'selected' : ''}>自动适配（PC 高清 / 电视流畅）</option>
            <option value="high" ${save.qualityMode === 'high' ? 'selected' : ''}>高画质 3D</option>
            <option value="tv" ${save.qualityMode === 'tv' ? 'selected' : ''}>流畅电视档</option>
          </select>
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>自由解锁全部关卡（体验模式）</span>
          <input type="checkbox" data-unlock ${save.unlockAllLevels ? 'checked' : ''} style="width:24px;height:24px"/>
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center">
          <span>开启背景音乐</span>
          <input type="checkbox" data-music ${save.musicOn ? 'checked' : ''} style="width:24px;height:24px"/>
        </label>
      </div>
      <div style="margin-top:22px;display:flex;gap:14px;justify-content:center;flex-wrap:wrap">
        <button type="button" class="candy-jelly-btn" data-done style="max-width:210px">保存并关闭</button>
        <button type="button" class="candy-jelly-btn" data-parent-exit style="max-width:210px;background:linear-gradient(180deg,#ff8c7a,#f26d5b);box-shadow:0 5px 0 #c14433">退出软件</button>
      </div>
    </div>`;

    backdrop.querySelector('[data-done]')?.addEventListener('click', () => {
      const age = (backdrop.querySelector<HTMLSelectElement>('[data-age]')?.value ?? 'middle') as AgeBand;
      const gainRaw = Number(backdrop.querySelector<HTMLSelectElement>('[data-gain]')?.value ?? '1.7');
      const gestureOn = Boolean(backdrop.querySelector<HTMLInputElement>('[data-gesture-on]')?.checked);
      const quality = (backdrop.querySelector<HTMLSelectElement>('[data-quality]')?.value ?? 'auto') as QualityMode;
      const unlockAll = Boolean(backdrop.querySelector<HTMLInputElement>('[data-unlock]')?.checked);
      const musicOn = Boolean(backdrop.querySelector<HTMLInputElement>('[data-music]')?.checked);
      const next = updateQuestSave((d) => {
        d.ageBand = age;
        d.gestureGain = Number.isFinite(gainRaw) ? gainRaw : 1.7;
        d.gestureOn = gestureOn;
        d.qualityMode = quality;
        d.unlockAllLevels = unlockAll;
        d.musicOn = musicOn;
      });
      audio.playSfx('tap');
      onSaveChanged(next);
      backdrop.remove();
    });

    backdrop.querySelector('[data-parent-exit]')?.addEventListener('click', () => {
      audio.playSfx('tap');
      backdrop.remove();
      onExitApp?.();
    });
  };

  const options = [a + b, a + b + 2, Math.max(1, a + b - 1)].sort(() => Math.random() - 0.5);
  backdrop.innerHTML = `<div class="quest-modal">
    <h2 style="margin:0 0 10px">请大人帮忙算一题</h2>
    <p data-math-prompt style="font-size:32px;margin:12px 0 20px">${a} + ${b} = ?</p>
    <div style="display:flex;gap:14px;justify-content:center">
      ${options.map((v) => `<button type="button" class="candy-jelly-btn" data-ans="${v}" style="width:110px">${v}</button>`).join('')}
    </div>
    <button type="button" data-cancel style="margin-top:18px;border:none;background:none;font-size:16px;cursor:pointer">返回</button>
  </div>`;

  backdrop.querySelectorAll<HTMLButtonElement>('[data-ans]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (Number(btn.dataset.ans) === a + b) {
        audio.playSfx('sparkle');
        renderSettings();
      } else {
        audio.playSfx('bounce');
        backdrop.remove();
      }
    });
  });
  backdrop.querySelector('[data-cancel]')?.addEventListener('click', () => backdrop.remove());
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.remove();
  });
  host.appendChild(backdrop);
}

export function showWinCelebration(
  host: HTMLElement,
  opts: { title: string; stickerId?: string; audio: AudioDirector; onReplay: () => void; onHome: () => void }
): void {
  clearExistingModals(host);
  opts.audio.playSfx('win');
  opts.audio.playVoice('yay', '哇！你太棒啦！');
  const meta = opts.stickerId ? STICKER_META[opts.stickerId] : undefined;
  const backdrop = document.createElement('div');
  backdrop.className = 'quest-modal-backdrop';
  backdrop.innerHTML = `<div class="quest-modal">
    <div style="display:grid;place-items:center">${cartoonArt(meta?.artId ?? 'star')}</div>
    <h2 style="margin:8px 0;font-size:32px">${opts.title}</h2>
    <p style="margin:0 0 20px;font-size:18px">${meta ? `获得新贴纸【${meta.label}】和 15 颗阳光露珠！` : '获得 15 颗阳光露珠！'}</p>
    <div style="display:flex;gap:14px;justify-content:center">
      <button type="button" class="candy-jelly-btn" data-replay style="max-width:190px">再玩一次</button>
      <button type="button" class="candy-jelly-btn" data-home style="max-width:190px;background:linear-gradient(180deg,#ffd160,#f4a62a);box-shadow:0 5px 0 #c97f10">回关卡表</button>
    </div>
  </div>`;
  backdrop.querySelector('[data-replay]')?.addEventListener('click', () => {
    backdrop.remove();
    opts.onReplay();
  });
  backdrop.querySelector('[data-home]')?.addEventListener('click', () => {
    backdrop.remove();
    opts.onHome();
  });
  host.appendChild(backdrop);
}

/** Toddler-friendly two-step exit confirmation modal preventing accidental quits while gesturing. */
export function openExitConfirm(
  host: HTMLElement,
  audio: AudioDirector,
  onConfirmExit: () => void
): void {
  clearExistingModals(host);
  audio.playSfx('tap');
  audio.playVoice('bye', '要休息啦？下次再来玩哦！');
  const backdrop = document.createElement('div');
  backdrop.className = 'quest-modal-backdrop';
  backdrop.innerHTML = `<div class="quest-modal">
    <div style="display:grid;place-items:center">${cartoonArt('sun')}</div>
    <h2 style="margin:8px 0;font-size:32px">要休息退出吗？</h2>
    <p style="margin:0 0 22px;font-size:19px">小狐狸豆豆会在这里等你回来玩哦！</p>
    <div style="display:flex;gap:16px;justify-content:center;flex-wrap:wrap">
      <button type="button" class="candy-jelly-btn" data-keep-playing style="max-width:210px">继续玩 🎮</button>
      <button type="button" class="candy-jelly-btn" data-confirm-exit style="max-width:210px;background:linear-gradient(180deg,#ff8c7a,#f26d5b);box-shadow:0 5px 0 #c14433">确认退出 🚪</button>
    </div>
  </div>`;

  const close = () => {
    audio.playSfx('tap');
    backdrop.remove();
  };
  backdrop.querySelector('[data-keep-playing]')?.addEventListener('click', close);
  backdrop.querySelector('[data-confirm-exit]')?.addEventListener('click', () => {
    backdrop.remove();
    onConfirmExit();
  });
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  host.appendChild(backdrop);
}
