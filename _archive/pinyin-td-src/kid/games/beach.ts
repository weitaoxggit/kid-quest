/** 形状沙滩：把沙砖放进一样形状的窗里（一个动词：搭） */
import { Mascot } from '../art/mascot';
import { castleArt, shapeById, SHAPE_LIST, type ShapeId } from '../art/shapes';
import { C, svg } from '../art/palette';
import { cloud } from '../art/garden';
import { playVoice, preloadVoice, stopVoice } from '../audio/voice';
import { LINES } from '../voice-lines';
import { boing, nope, plop, pop, sparkle, yay } from '../audio/sfx';
import { addPlay, addSticker, type KidSave } from '../save';
import { stickerById } from '../art/stickers';
import { puddingButton } from '../ui/button';
import { iconBack, iconHome, iconReplay, iconSound } from '../ui/icons';
import type { KidScene } from '../screens/island';

export interface BeachApi {
  onExit: () => void;
  scale: () => number;
}

export interface Slot {
  shape: ShapeId;
  x: number;
  y: number;
}

export const MIDDLE_SLOTS: Slot[] = [
  { shape: 'circle', x: 250, y: 340 },
  { shape: 'square', x: 670, y: 340 },
  { shape: 'triangle', x: 250, y: 500 },
  { shape: 'half', x: 670, y: 500 },
];

export const SENIOR_SLOTS: Slot[] = [
  { shape: 'circle', x: 170, y: 330 },
  { shape: 'square', x: 460, y: 330 },
  { shape: 'triangle', x: 750, y: 330 },
  { shape: 'half', x: 170, y: 490 },
  { shape: 'star', x: 460, y: 490 },
  { shape: 'diamond', x: 750, y: 490 },
];

export interface BeachOptions {
  levelId?: number;
  slots?: Slot[];
  onWin?: (levelId: number) => void;
}

export function mountBeach(
  host: HTMLElement,
  save: KidSave,
  api: BeachApi,
  opts: BeachOptions = {}
): KidScene {
  const slots = opts.slots ?? (save.level === 'senior' ? SENIOR_SLOTS : MIDDLE_SLOTS);
  const el = document.createElement('div');
  el.className = 'beach';
  el.dataset.game = 'beach';
  el.innerHTML = `
    ${beachBackdrop()}
    <header class="game-bar">
      <button class="game-back" type="button" data-act="back" aria-label="${opts.levelId ? '回关卡' : '回豆豆岛'}">${iconBack()}</button>
      <div class="pips" aria-hidden="true">${slots.map(() => '<span class="pip"></span>').join('')}</div>
      <button class="game-audio" type="button" data-act="again" aria-label="再听一遍">${iconReplay()}</button>
    </header>
    <div class="feed-question" aria-live="polite"><span class="q-icon">${iconSound(true)}</span><span class="q-text"></span></div>
    <div class="castle-host"></div>
    <div class="beach-tray"></div>
    <div class="beach-fox"><div class="fox-host"></div></div>
  `;
  host.appendChild(el);

  const castleHost = el.querySelector<HTMLElement>('.castle-host')!;
  const tray = el.querySelector<HTMLElement>('.beach-tray')!;
  const qEl = el.querySelector<HTMLElement>('.feed-question')!;
  const pips = Array.from(el.querySelectorAll<HTMLElement>('.pip'));
  const foxHost = el.querySelector<HTMLElement>('.fox-host')!;

  castleHost.innerHTML = castleArt();
  const fox = new Mascot(foxHost, 'beach-mascot');

  const filled = new Set<ShapeId>();
  let selected: ShapeId | null = null;
  let wrong = 0;
  let locked = false;
  let over = false;
  const timers: number[] = [];

  const later = (fn: () => void, ms: number): void => {
    timers.push(window.setTimeout(fn, ms));
  };

  const say = (id: string): void => {
    const text = LINES[id];
    const label = qEl.querySelector('.q-text');
    if (text && label) {
      label.textContent = text;
      qEl.classList.remove('is-show');
      void qEl.offsetWidth;
      qEl.classList.add('is-show');
    }
    playVoice(id);
  };

  const onVoiceStart = (): void => fox.talk();
  const onVoiceEnd = (): void => fox.stopTalk();
  window.addEventListener('kidquest:voice-start', onVoiceStart);
  window.addEventListener('kidquest:voice-end', onVoiceEnd);

  /* ---------- 凹槽 ---------- */
  const holeEls = new Map<ShapeId, HTMLButtonElement>();
  slots.forEach((slot, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hole';
    b.dataset.shape = slot.shape;
    b.style.left = `${slot.x - 75}px`;
    b.style.top = `${slot.y - 75}px`;
    b.setAttribute('aria-label', `${shapeById(slot.shape).name}的窗`);
    b.innerHTML = `<span class="hole-art">${shapeById(slot.shape).hole}</span>`;
    b.addEventListener('click', () => chooseHole(slot.shape));
    castleHost.appendChild(b);
    holeEls.set(slot.shape, b);
    b.animate(
      [{ transform: 'scale(.7)', opacity: 0 }, { transform: 'scale(1.05)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 300, delay: 150 + i * 70, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' }
    );
  });

  /* ---------- 沙砖 ---------- */
  const trayOrder = shuffle(slots.map((s) => s.shape));
  const blockEls = new Map<ShapeId, HTMLButtonElement>();
  trayOrder.forEach((shape, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'shape-block';
    b.dataset.shape = shape;
    b.setAttribute('aria-label', shapeById(shape).name);
    b.innerHTML = shapeById(shape).art;
    b.addEventListener('click', () => chooseBlock(shape));
    tray.appendChild(b);
    blockEls.set(shape, b);
    b.animate(
      [{ transform: 'translateY(60px) scale(.85)', opacity: 0 }, { transform: 'translateY(-6px) scale(1.03)', opacity: 1, offset: 0.7 }, { transform: 'translateY(0) scale(1)', opacity: 1 }],
      { duration: 320, delay: i * 55, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' }
    );
  });

  function chooseBlock(shape: ShapeId): void {
    if (locked || over || filled.has(shape)) return;
    const first = selected == null;
    selected = shape;
    blockEls.forEach((b, id) => b.classList.toggle('is-selected', id === shape));
    clearHints();
    pop();
    if (first) say('beach_pick');
    wrong = 0;
    armIdle();
  }

  function chooseHole(shape: ShapeId): void {
    if (locked || over || filled.has(shape)) return;
    if (!selected) {
      pop();
      say('beach_pick');
      return;
    }
    if (selected === shape) {
      place(shape);
      return;
    }
    wrong++;
    boing();
    nope();
    const block = blockEls.get(selected)!;
    const hole = holeEls.get(shape)!;
    block.classList.remove('is-wrong');
    hole.classList.remove('is-wrong');
    void block.offsetWidth;
    block.classList.add('is-wrong');
    hole.classList.add('is-wrong');
    fox.shake();
    say('beach_wrong');
    if (wrong >= 2) hintFor(selected);
    if (wrong >= 3) {
      locked = true;
      say('beach_demo');
      later(() => {
        locked = false;
        place(selected!);
      }, 1300);
    }
  }

  function hintFor(shape: ShapeId): void {
    clearHints();
    holeEls.get(shape)?.classList.add('is-hint');
  }

  function clearHints(): void {
    holeEls.forEach((h) => h.classList.remove('is-hint'));
  }

  function place(shape: ShapeId): void {
    locked = true;
    clearHints();
    const hole = holeEls.get(shape)!;
    const block = blockEls.get(shape)!;
    hole.classList.add('is-filled');
    hole.innerHTML = `<span class="hole-art is-in">${shapeById(shape).art}</span>`;
    hole.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }],
      { duration: 260, easing: 'cubic-bezier(.2,1.4,.4,1)' }
    );
    block.classList.remove('is-selected');
    block.classList.add('is-used');
    plop();
    sparkle();
    fox.cheer();
    say('beach_place');
    filled.add(shape);
    selected = null;
    pips[filled.size - 1]?.classList.add('is-on');
    if (filled.size >= slots.length) {
      later(finish, 900);
    } else {
      later(() => {
        locked = false;
      }, 620);
    }
  }

  let idleTimer = 0;
  function armIdle(): void {
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      if (!selected || over) return;
      hintFor(selected);
      say('beach_hint');
    }, 9000);
  }

  function finish(): void {
    over = true;
    locked = true;
    castleHost.classList.add('is-alive');
    yay();
    sparkle();
    say('beach_win');
    confetti(el);
    addPlay('beach', 1.6);
    if (opts.levelId) opts.onWin?.(opts.levelId);
    const fresh = addSticker('shell');
    later(() => showResult(fresh), 1500);
  }

  function showResult(fresh: boolean): void {
    const sticker = stickerById('shell');
    const layer = document.createElement('div');
    layer.className = 'feed-result';
    layer.innerHTML = `
      <div class="result-card">
        <div class="result-burst">${sticker?.art ?? ''}</div>
        <div class="result-title">${opts.levelId ? '过关啦！' : fresh ? '新贴纸！' : '又搭好啦！'}</div>
        <div class="result-sub">${opts.levelId ? `第 ${opts.levelId} 关完成` : '沙堡搭好啦'}</div>
        <div class="result-actions"></div>
      </div>`;
    el.appendChild(layer);
    playVoice('sticker');
    const actions = layer.querySelector<HTMLElement>('.result-actions')!;
    actions.appendChild(puddingButton({ label: '再搭一次', tone: 'leaf', icon: iconReplay(), onTap: () => restart() }));
    actions.appendChild(
      puddingButton({
        label: opts.levelId ? '回关卡' : '回豆豆岛',
        tone: 'cream',
        icon: iconHome(),
        onTap: () => api.onExit(),
      })
    );
  }

  function restart(): void {
    el.querySelector('.feed-result')?.remove();
    filled.clear();
    selected = null;
    wrong = 0;
    locked = false;
    over = false;
    pips.forEach((p) => p.classList.remove('is-on'));
    castleHost.classList.remove('is-alive');
    holeEls.forEach((h, shape) => {
      h.classList.remove('is-filled', 'is-hint');
      h.innerHTML = `<span class="hole-art">${shapeById(shape).hole}</span>`;
    });
    blockEls.forEach((b) => b.classList.remove('is-used', 'is-selected'));
    say('beach_intro');
  }

  /* ---------- 输入 ---------- */
  el.querySelector('[data-act="back"]')?.addEventListener('click', () => api.onExit());
  el.querySelector('[data-act="again"]')?.addEventListener('click', () => say('beach_intro'));

  const onKey = (e: KeyboardEvent): void => {
    const blocks = Array.from(tray.querySelectorAll<HTMLButtonElement>('.shape-block:not(.is-used)'));
    const idx = blocks.findIndex((b) => b === document.activeElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      blocks[(idx + 1 + blocks.length) % blocks.length]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      blocks[(idx - 1 + blocks.length) % blocks.length]?.focus();
    } else if (/^[1-9]$/.test(e.key)) {
      blocks[Number(e.key) - 1]?.click();
    }
  };
  window.addEventListener('keydown', onKey);

  preloadVoice(['beach_intro', 'beach_pick', 'beach_place', 'beach_wrong', 'beach_hint', 'beach_demo', 'beach_win']);
  later(() => say('beach_intro'), 260);

  return {
    el,
    destroy() {
      over = true;
      timers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(idleTimer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('kidquest:voice-start', onVoiceStart);
      window.removeEventListener('kidquest:voice-end', onVoiceEnd);
      stopVoice();
      fox.destroy();
      el.remove();
    },
  };
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function confetti(host: HTMLElement): void {
  const colors = [C.tomato, C.mustard, C.leaf, C.plum, C.sky];
  for (let i = 0; i < 22; i++) {
    const p = document.createElement('span');
    p.className = 'confetti';
    p.style.left = `${35 + Math.random() * 55}%`;
    p.style.background = colors[i % colors.length]!;
    p.style.setProperty('--dx', `${Math.random() * 180 - 90}px`);
    p.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    p.style.animationDelay = `${Math.random() * 260}ms`;
    host.appendChild(p);
    window.setTimeout(() => p.remove(), 2200);
  }
}

function beachBackdrop(): string {
  return `
  <div class="beach-bg" aria-hidden="true">
    <div class="beach-sky"></div>
    ${svg(
      '0 0 1920 1080',
      `<defs>
        <linearGradient id="b-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#a5e3f1"/>
          <stop offset="1" stop-color="#5fb6d9"/>
        </linearGradient>
        <linearGradient id="b-sand" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fbeec6"/>
          <stop offset="1" stop-color="#e9c98c"/>
        </linearGradient>
        <radialGradient id="b-sun" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="#fffbd6"/>
          <stop offset=".6" stop-color="#ffe273"/>
          <stop offset="1" stop-color="#ffc12e"/>
        </radialGradient>
        <radialGradient id="b-glow" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="#fffbe8" stop-opacity=".55"/>
          <stop offset="1" stop-color="#fffbe8" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="960" cy="560" rx="760" ry="460" fill="url(#b-glow)"/>
      <g>
        <circle cx="1560" cy="132" r="112" fill="#fff3a0" opacity=".24"/>
        <circle cx="1560" cy="132" r="76" fill="url(#b-sun)"/>
        <circle cx="1538" cy="118" r="7" fill="#8a5a1c"/>
        <circle cx="1578" cy="118" r="7" fill="#8a5a1c"/>
        <path d="M1536 148q22 18 44 0" fill="none" stroke="#8a5a1c" stroke-width="5.5" stroke-linecap="round"/>
        <circle cx="1518" cy="140" r="8" fill="#ffab5e" opacity=".6"/>
        <circle cx="1598" cy="140" r="8" fill="#ffab5e" opacity=".6"/>
      </g>
      ${cloud(300, 110, 0.85, 0.95)}${cloud(980, 60, 0.6, 0.7)}
      <path d="M0 320c160-34 320 24 480 0s320-44 480-18 320 36 480 8 320-26 480 0v150H0z" fill="#bfeaf5" opacity=".9"/>
      <path d="M0 392c200-22 360 18 540 0s360-26 540-4 400 18 540 0 260-8 300 4v120H0z" fill="url(#b-sea)"/>
      <path d="M0 470c220-18 400 12 600-4s400-18 600 2 380 10 520-4v616H0z" fill="url(#b-sand)"/>
      <path d="M0 520c240-20 430 10 640-6s430-18 640 2 340 8 500-6" fill="none" stroke="#fff6da" stroke-width="9" opacity=".85"/>
      <path d="M0 590c260-14 470 8 700-4s470-12 700 2 340 6 520-6" fill="none" stroke="#f7e2ad" stroke-width="14" opacity=".7"/>
      ${palm(120, 700, 1)}
      ${palm(1830, 710, 0.92, -1)}
      <g transform="translate(1540 812)">
        <ellipse cx="46" cy="84" rx="58" ry="12" fill="#b98a45" opacity=".22"/>
        <path d="M8 44h76l-10 66H18z" fill="#6fb6d8"/>
        <path d="M8 44h76" fill="none" stroke="#3f8fb5" stroke-width="6"/>
        <path d="M20 44c0-26 52-26 52 0" fill="none" stroke="#3f8fb5" stroke-width="6"/>
        <path d="M128 8v84" stroke="#c08a58" stroke-width="8" stroke-linecap="round"/>
        <path d="M114 92h28l-14 26z" fill="#ffcf4a"/>
      </g>
      <g transform="translate(300 900) rotate(-10)">
        <path d="M0 0l8-22 8 22 22-8-14 18 14 18-22-8-8 22-8-22-22 8 14-18-14-18z" fill="#ff8a6b" stroke="#d95a3a" stroke-width="2.5" stroke-linejoin="round"/>
      </g>
      <g transform="translate(1660 940)">
        <path d="M0 0c18-18 46-14 58 4-14 16-44 18-58-4z" fill="#ffe0c2" stroke="#d9a879" stroke-width="2.5"/>
        <path d="M4 2c14 2 30 2 46-2" fill="none" stroke="#d9a879" stroke-width="2.5"/>
      </g>
      <g fill="#d9a879" opacity=".5">
        <circle cx="420" cy="1020" r="4"/><circle cx="900" cy="1004" r="3"/><circle cx="1240" cy="1028" r="4"/><circle cx="1480" cy="1000" r="3"/>
      </g>`,
      'beach-scene'
    )}
  </div>`;
}

/** 沙滩边的棕榈树 */
function palm(x: number, y: number, s: number, flip = 1): string {
  return `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})">
    <ellipse cx="10" cy="0" rx="66" ry="12" fill="#b98a45" opacity=".2"/>
    <path d="M-16 0C-12-60 4-112 34-152l24 14C30-106 14-56 14 0z" fill="#b47c48"/>
    <path d="M-10 0C-6-56 8-104 34-142" fill="none" stroke="#d29a62" stroke-width="9" stroke-linecap="round"/>
    <g fill="#4faf3f">
      <path d="M46-150c44-24 84-18 112 6-40 18-80 16-112-6z"/>
      <path d="M46-150c38-36 80-40 118-16-32 26-78 32-118 16z" fill="#5ec24b"/>
      <path d="M46-150c12-42 44-64 88-62-14 34-48 56-88 62z" fill="#6ed45b"/>
      <path d="M46-150c-28-36-24-72 2-98 22 28 22 66-2 98z" fill="#5ec24b"/>
      <path d="M46-150c-42-14-64-46-60-86 34 12 56 46 60 86z" fill="#4faf3f"/>
    </g>
    <g fill="#8a5a2b">
      <circle cx="40" cy="-138" r="11"/><circle cx="56" cy="-130" r="9"/><circle cx="30" cy="-124" r="7"/>
    </g>
  </g>`;
}
