/** 豆豆岛大厅：满屏花园 + 三张冒险卡 + 豆豆 + 贴纸本 */
import { Mascot } from '../art/mascot';
import { castleArt, cottageArt, gardenBackdrop, islandTitle, peaArt } from '../art/garden';
import { C, svg } from '../art/palette';
import { playVoice, preloadVoice, setVoiceOn, voiceOn } from '../audio/voice';
import { setSfxMuted, sparkle, whoosh, pop } from '../audio/sfx';
import { setMusicMuted, duck } from '../audio/music';
import { LINES } from '../voice-lines';
import { saveKid, type KidSave } from '../save';
import type { RoomKey } from '../art/world';
import { iconSound, iconParent, iconHand } from '../ui/icons';
import { roundButton } from '../ui/button';

export interface KidScene {
  el: HTMLElement;
  destroy(): void;
}

export interface IslandApi {
  onRoom(room: RoomKey): void;
  onParent(): void;
  onAlbum(): void;
}

interface CardDef {
  room: RoomKey;
  num: number;
  chip: string;
  title: string;
  tag: string;
  desc: string;
  play: string;
  line: string;
  tone: string;
  art: string;
}

const CARDS: CardDef[] = [
  {
    room: 'forest',
    num: 1,
    chip: '♪ 听 · 选 · 喂',
    title: '声音森林',
    tag: '听一听',
    desc: '听声音，找出小动物',
    play: '去森林',
    line: 'forest',
    tone: 'forest',
    art: peaArt(),
  },
  {
    room: 'beach',
    num: 2,
    chip: '◆ 看 · 找 · 放',
    title: '形状沙滩',
    tag: '动手搭',
    desc: '把形状放进沙堡里',
    play: '去沙滩',
    line: 'beach',
    tone: 'beach',
    art: castleArt(),
  },
  {
    room: 'story',
    num: 3,
    chip: '★ 听 · 看 · 说',
    title: '故事小屋',
    tag: '看故事',
    desc: '和豆豆一起听故事',
    play: '去小屋',
    line: 'story',
    tone: 'story',
    art: cottageArt(),
  },
];

const VISIT_LINES = ['hi', 'pick'];
const FOX_LINES = ['tap_fox', 'yay', 'good', 'pick'];

function playCount(save: KidSave, room: RoomKey): number {
  if (room === 'forest') return save.plays.feed ?? 0;
  if (room === 'beach') return save.plays.beach ?? 0;
  return 0;
}

function recordBadge(save: KidSave, room: RoomKey): string {
  const n = playCount(save, room);
  if (n <= 0) return `<span class="card-record is-new" aria-label="还没玩过">新</span>`;
  return `<span class="card-record" aria-label="已玩 ${n} 次">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5L2.5 9.4l6.6-.9z" fill="#ffcf4a"/></svg>
    ${n}
  </span>`;
}

function cardHtml(card: CardDef, index: number, save: KidSave): string {
  return `
  <button class="portal adventure-card tone-${card.tone}" type="button" data-room="${card.room}"
    data-voice="${card.line}" data-gesture-target style="--i:${index}"
    aria-label="${card.title}：${card.desc}">
    <span class="card-badge" aria-hidden="true">${card.num}</span>
    ${recordBadge(save, card.room)}
    <span class="card-chip" aria-hidden="true">${card.chip}</span>
    <span class="card-art" aria-hidden="true">${card.art}</span>
    <span class="card-title">${card.title}</span>
    <span class="card-tag">${card.tag}</span>
    <span class="card-desc">${card.desc}</span>
    <span class="card-play"><span class="play-tri" aria-hidden="true"></span>${card.play}</span>
    <span class="card-shine" aria-hidden="true"></span>
  </button>`;
}

export function mountIsland(host: HTMLElement, save: KidSave, api: IslandApi): KidScene {
  const el = document.createElement('div');
  el.className = 'island';
  el.innerHTML = `
    ${gardenBackdrop()}
    <header class="island-bar">
      <div class="island-brand">
        ${islandTitle()}
        <div class="island-tagline">点一张卡片，和豆豆一起出发</div>
      </div>
      <div class="island-tools"></div>
    </header>
    <div class="island-portals">${CARDS.map((c, i) => cardHtml(c, i, save)).join('')}</div>
    <div class="island-fox"><div class="fox-host"></div></div>
    <div class="island-speech" aria-live="polite"></div>
    <div class="island-album"></div>
    <div class="island-hint">← → 选一选 · 回车出发</div>
  `;
  host.appendChild(el);

  const tools = el.querySelector<HTMLElement>('.island-tools')!;
  const speech = el.querySelector<HTMLElement>('.island-speech')!;
  const albumHost = el.querySelector<HTMLElement>('.island-album')!;
  const foxHost = el.querySelector<HTMLElement>('.fox-host')!;
  const mascot = new Mascot(foxHost, 'island-mascot');

  let soundOn = save.settings.voice;
  let speechTimer = 0;
  let leaveTimer = 0;
  let lastTap = 0;
  let disposed = false;
  let entering = false;

  /* ---- 手势开关 ---- */
  const gestureBtn = roundButton({
    icon: iconHand(),
    ariaLabel: '用手势玩',
    onTap: () => window.dispatchEvent(new CustomEvent('kidquest:gesture-toggle')),
  });
  gestureBtn.classList.add('round-btn-gesture');
  const paintGesture = (state: string): void => {
    const on = state === 'ready';
    gestureBtn.classList.toggle('is-on', on);
    gestureBtn.classList.toggle('is-loading', state === 'loading');
    gestureBtn.setAttribute('aria-label', on ? '关闭手势' : '打开手势');
    gestureBtn.title = on ? '手势已开启' : '用手势玩';
  };
  paintGesture((window as unknown as { __kidGestureState?: string }).__kidGestureState ?? 'idle');
  tools.appendChild(gestureBtn);

  const onGestureState = (e: Event): void => {
    const state = (e as CustomEvent<{ state?: string }>).detail?.state ?? 'idle';
    paintGesture(state);
  };
  window.addEventListener('kidquest:gesture-state', onGestureState);

  /* ---- 声音开关 ---- */
  const soundBtn = roundButton({
    icon: iconSound(soundOn),
    ariaLabel: soundOn ? '关闭声音' : '打开声音',
    onTap: () => {
      soundOn = !soundOn;
      save.settings.voice = soundOn;
      save.settings.music = soundOn;
      saveKid(save);
      setVoiceOn(soundOn);
      setSfxMuted(!soundOn);
      setMusicMuted(!soundOn);
      soundBtn.innerHTML = iconSound(soundOn);
      soundBtn.setAttribute('aria-label', soundOn ? '关闭声音' : '打开声音');
      soundBtn.classList.toggle('is-off', !soundOn);
      if (soundOn) {
        playVoice('hi');
        sparkle();
      }
    },
  });
  tools.appendChild(soundBtn);

  const parentBtn = roundButton({
    icon: iconParent(),
    ariaLabel: '家长设置（按住）',
    holdMs: 2000,
    onTap: () => api.onParent(),
  });
  parentBtn.classList.add('round-btn-parent');
  tools.appendChild(parentBtn);

  /* ---- 贴纸本 ---- */
  const album = document.createElement('button');
  album.type = 'button';
  album.className = 'album-btn';
  album.setAttribute('aria-label', `贴纸本，已收集 ${save.stickers.length} 枚`);
  album.innerHTML = `
    ${stickerBookArt(save.stickers.length)}
    <span class="album-label">贴纸本</span>
    <span class="album-count">${save.stickers.length}</span>`;
  albumHost.appendChild(album);
  album.addEventListener('click', () => {
    pop();
    sparkle();
    api.onAlbum();
  });

  /* ---- 语音与气泡 ---- */
  const showSpeech = (id: string, hold = 2600): void => {
    const text = LINES[id];
    if (!text) return;
    speech.textContent = text;
    speech.classList.remove('is-show');
    void speech.offsetWidth;
    speech.classList.add('is-show');
    window.clearTimeout(speechTimer);
    speechTimer = window.setTimeout(() => speech.classList.remove('is-show'), hold);
  };

  const say = (id: string): void => {
    showSpeech(id);
    playVoice(id);
  };

  const onVoiceStart = (): void => {
    mascot.talk();
    duck(true);
  };
  const onVoiceEnd = (): void => {
    mascot.stopTalk();
    duck(false);
  };
  window.addEventListener('kidquest:voice-start', onVoiceStart);
  window.addEventListener('kidquest:voice-end', onVoiceEnd);

  /* ---- 豆豆 ---- */
  const onFoxTap = (): void => {
    const now = performance.now();
    if (now - lastTap < 500) return;
    lastTap = now;
    const id = FOX_LINES[Math.floor(Math.random() * FOX_LINES.length)]!;
    say(id);
    mascot.jumpTo();
    sparkle();
  };
  foxHost.addEventListener('click', onFoxTap);

  /* ---- 眼睛跟随 ---- */
  let raf = 0;
  const onMove = (e: PointerEvent): void => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 1920;
      const y = ((e.clientY - r.top) / r.height) * 1080;
      mascot.lookAt(x, y);
    });
  };
  el.addEventListener('pointermove', onMove);

  /* ---- 三张冒险卡 ---- */
  const portals = Array.from(el.querySelectorAll<HTMLButtonElement>('.portal'));
  let lastHoverAt = 0;
  portals.forEach((p, i) => {
    const line = CARDS[i]?.line ?? 'pick';

    p.addEventListener('click', () => {
      if (disposed || entering) return;
      entering = true;
      const room = p.dataset.room as RoomKey;
      whoosh();
      mascot.cheer();
      portals.forEach((q) => {
        q.classList.remove('is-hot');
        if (q !== p) q.classList.add('is-dim');
      });
      p.classList.add('is-enter');
      window.clearTimeout(leaveTimer);
      leaveTimer = window.setTimeout(() => api.onRoom(room), 340);
    });

    p.addEventListener('pointerenter', () => {
      portals.forEach((q) => q.classList.remove('is-hot'));
      p.classList.add('is-hot');
      // 经过卡片时轻轻报名（限流，避免一路吵）
      const now = performance.now();
      if (voiceOn() && now - lastHoverAt > 4200) {
        lastHoverAt = now;
        playVoice(line);
      }
    });
    p.addEventListener('pointerleave', () => p.classList.remove('is-hot'));
    p.addEventListener('focus', () => {
      portals.forEach((q) => q.classList.remove('is-hot'));
      p.classList.add('is-hot');
    });
    p.addEventListener('blur', () => p.classList.remove('is-hot'));
    p.addEventListener('pointerdown', () => p.classList.add('is-pressed'));
    p.addEventListener('pointerup', () => p.classList.remove('is-pressed'));
    p.addEventListener('pointercancel', () => p.classList.remove('is-pressed'));
    p.addEventListener('pointerleave', () => p.classList.remove('is-pressed'));
  });

  /* ---- 键盘 / 遥控：左右换卡，回车出发 ---- */
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const idx = portals.indexOf(document.activeElement as HTMLButtonElement);
    if (idx < 0) return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    const next = portals[(idx + dir + portals.length) % portals.length]!;
    next.focus();
    pop();
  };
  window.addEventListener('keydown', onKey);

  /* ---- 首次问候 ---- */
  preloadVoice(['hi', 'pick', 'forest', 'beach', 'story', 'tap_fox', 'yay']);
  const hello = window.setTimeout(() => say(VISIT_LINES[0]!), 520);
  const ask = window.setTimeout(() => say(VISIT_LINES[1]!), 2800);

  return {
    el,
    destroy() {
      disposed = true;
      window.clearTimeout(speechTimer);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(hello);
      window.clearTimeout(ask);
      window.clearTimeout(raf);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('kidquest:gesture-state', onGestureState);
      window.removeEventListener('kidquest:voice-start', onVoiceStart);
      window.removeEventListener('kidquest:voice-end', onVoiceEnd);
      mascot.destroy();
      el.remove();
    },
  };
}

function stickerBookArt(count: number): string {
  const filled = Math.min(3, Math.max(0, Math.ceil(count / 10)));
  return svg(
    '0 0 300 180',
    `<defs>
      <linearGradient id="album-cover" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7fd35c"/>
        <stop offset="1" stop-color="#4da53a"/>
      </linearGradient>
    </defs>
    <g stroke="${C.cocoa}" stroke-width="8" stroke-linejoin="round">
      <path d="M26 40c0-8 6-14 14-14h218c8 0 14 6 14 14v104c0 8-6 14-14 14H40c-8 0-14-6-14-14z" fill="url(#album-cover)"/>
      <path d="M52 50h84c6 0 10 4 10 10v96H62c-6 0-10-4-10-10z" fill="${C.cream}"/>
      <path d="M248 50h-84c-6 0-10 4-10 10v96h84c6 0 10-4 10-10z" fill="${C.white}"/>
      <path d="M154 52v104" fill="none" stroke-width="6"/>
      <path d="M48 166h204" fill="none" stroke-width="6"/>
      ${filled > 0 ? `<path d="M96 82l11 22 24 3-18 17 5 24-22-12-22 12 5-24-18-17 24-3z" fill="${C.mustard}" stroke-width="6"/>` : ''}
      ${filled > 1 ? `<circle cx="206" cy="102" r="24" fill="${C.tomato}" stroke-width="6"/><path d="M196 102l7 8 15-17" fill="none" stroke="${C.white}" stroke-width="6"/>` : ''}
      ${filled > 2 ? `<path d="M182 144c10-12 26-12 36 0" fill="none" stroke-width="6"/>` : ''}
      <path d="M196 40v44l12-10 12 10V40z" fill="${C.mustard}" stroke-width="6"/>
    </g>`,
    'album-book'
  );
}
