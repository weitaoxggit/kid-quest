/** 形状沙滩 · 关卡选择（与声音森林同一套网格） */
import { gardenBackdrop, titleArt } from '../art/garden';
import { shapeById, type ShapeId } from '../art/shapes';
import { iconBack } from '../ui/icons';
import { pop, whoosh } from '../audio/sfx';
import { playVoice } from '../audio/voice';
import { markBeachCleared, type KidSave } from '../save';
import type { KidScene } from './island';
import type { RoomKey } from '../art/world';
import { MIDDLE_SLOTS, SENIOR_SLOTS, type Slot } from '../games/beach';

export interface BeachLevel {
  id: number;
  title: string;
  chip: string;
  tag: string;
  shapes: ShapeId[];
  slots: Slot[];
}

const four = (shapes: ShapeId[]): Slot[] => MIDDLE_SLOTS.map((s, i) => ({ ...s, shape: shapes[i]! }));
const six = (shapes: ShapeId[]): Slot[] => SENIOR_SLOTS.map((s, i) => ({ ...s, shape: shapes[i]! }));

export const BEACH_LEVELS: BeachLevel[] = [
  {
    id: 1,
    title: '圆形和方形',
    chip: '4 块 · 基础',
    tag: '入门练习',
    shapes: ['circle', 'square', 'triangle', 'half'],
    slots: four(['circle', 'square', 'triangle', 'half']),
  },
  {
    id: 2,
    title: '星星和菱形',
    chip: '4 块 · 新形状',
    tag: '入门练习',
    shapes: ['star', 'diamond', 'circle', 'square'],
    slots: four(['star', 'diamond', 'circle', 'square']),
  },
  {
    id: 3,
    title: '混合沙砖',
    chip: '4 块 · 混合',
    tag: '入门练习',
    shapes: ['triangle', 'half', 'star', 'diamond'],
    slots: four(['triangle', 'half', 'star', 'diamond']),
  },
  {
    id: 4,
    title: '完整沙堡',
    chip: '6 块 · 完整',
    tag: '挑战',
    shapes: ['circle', 'square', 'triangle', 'half', 'star', 'diamond'],
    slots: six(['circle', 'square', 'triangle', 'half', 'star', 'diamond']),
  },
  {
    id: 5,
    title: '换个位置',
    chip: '6 块 · 打乱',
    tag: '挑战',
    shapes: ['diamond', 'star', 'half', 'triangle', 'square', 'circle'],
    slots: six(['diamond', 'star', 'half', 'triangle', 'square', 'circle']),
  },
  {
    id: 6,
    title: '沙堡大师',
    chip: '6 块 · 大师',
    tag: '挑战',
    shapes: ['half', 'circle', 'diamond', 'square', 'star', 'triangle'],
    slots: six(['half', 'circle', 'diamond', 'square', 'star', 'triangle']),
  },
];

export interface BeachLevelApi {
  onBack: () => void;
  onStart: (level: BeachLevel) => void;
  onRoom: (room: RoomKey) => void;
}

const LOCK = `<svg class="level-lock" viewBox="0 0 24 24" aria-hidden="true">
  <rect x="5" y="10" width="14" height="11" rx="3" fill="currentColor"/>
  <path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/>
  <circle cx="12" cy="15" r="1.7" fill="#fff"/>
</svg>`;

const CHECK = `<svg class="level-check" viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="10" fill="#5cb236"/>
  <path d="M7.5 12.2l3.2 3.1 5.8-6.2" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

function card(level: BeachLevel, save: KidSave): string {
  const cleared = save.beach.cleared;
  const done = cleared.includes(level.id);
  const unlocked = level.id === 1 || cleared.includes(level.id - 1) || done;
  const shapes = level.shapes.slice(0, 3).map((id) => shapeById(id).art).join('');
  return `<button class="level-card ${unlocked ? '' : 'is-locked'} ${done ? 'is-done' : ''}"
    type="button" data-level="${level.id}" ${unlocked ? '' : 'disabled'}
    style="--i:${level.id - 1}" aria-label="${level.title}${unlocked ? '' : '，未解锁'}">
    <span class="level-badge" aria-hidden="true">${level.id}</span>
    ${done ? CHECK : ''}
    <span class="level-chip" aria-hidden="true">${level.chip}</span>
    <span class="level-art" aria-hidden="true">${shapes}</span>
    <span class="level-title">${level.title}</span>
    <span class="level-tag">${level.tag}</span>
    <span class="level-action">${unlocked ? (done ? '再玩一次' : '开始搭建') : `先过上一关${LOCK}`}</span>
  </button>`;
}

export function mountBeachLevels(host: HTMLElement, save: KidSave, api: BeachLevelApi): KidScene {
  const el = document.createElement('div');
  el.className = 'levels beach-levels';
  el.dataset.game = 'beach';
  el.innerHTML = `
    ${gardenBackdrop()}
    <header class="levels-bar">
      <button class="levels-back" type="button" data-back aria-label="回豆豆岛">${iconBack()}</button>
      <div class="levels-brand">
        ${titleArt('形状沙滩')}
        <div class="levels-tagline">把形状放进沙堡里</div>
      </div>
      <div class="levels-progress"><b>${save.beach.cleared.length}</b> / ${BEACH_LEVELS.length} 关</div>
    </header>
    <nav class="levels-tabs" aria-label="选择游戏">
      <button type="button" data-tab="forest" data-gesture-target>声音森林</button>
      <button type="button" class="is-on" data-tab="beach" data-gesture-target>形状沙滩</button>
      <button type="button" data-tab="story" data-gesture-target>故事小屋</button>
    </nav>
    <div class="levels-grid">${BEACH_LEVELS.map((l) => card(l, save)).join('')}</div>
  `;
  host.appendChild(el);

  const cards = Array.from(el.querySelectorAll<HTMLButtonElement>('.level-card'));
  const cols = 5;

  const onKey = (e: KeyboardEvent): void => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const idx = cards.indexOf(document.activeElement as HTMLButtonElement);
    if (idx < 0) return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? cols : -cols;
    let next = idx + delta;
    for (let i = 0; i < cards.length; i++) {
      if (next < 0 || next >= cards.length) return;
      if (!cards[next]!.disabled) break;
      next += Math.sign(delta);
    }
    if (next >= 0 && next < cards.length && !cards[next]!.disabled) {
      cards[next]!.focus();
      pop();
    }
  };
  window.addEventListener('keydown', onKey);

  el.querySelector<HTMLElement>('[data-back]')?.addEventListener('click', () => {
    whoosh();
    api.onBack();
  });

  el.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const room = tab.dataset.tab as RoomKey;
      if (room === 'beach') return;
      whoosh();
      api.onRoom(room);
    });
  });

  cards.forEach((btn) => {
    if (btn.disabled) return;
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.level);
      const level = BEACH_LEVELS.find((l) => l.id === id);
      if (!level) return;
      whoosh();
      playVoice('beach');
      btn.classList.add('is-enter');
      window.setTimeout(() => api.onStart(level), 240);
    });
    btn.addEventListener('pointerdown', () => btn.classList.add('is-pressed'));
    btn.addEventListener('pointerup', () => btn.classList.remove('is-pressed'));
    btn.addEventListener('pointerleave', () => btn.classList.remove('is-pressed'));
  });

  return {
    el,
    destroy() {
      window.removeEventListener('keydown', onKey);
      el.remove();
    },
  };
}

export function clearBeachLevel(levelId: number): void {
  markBeachCleared(levelId);
}
