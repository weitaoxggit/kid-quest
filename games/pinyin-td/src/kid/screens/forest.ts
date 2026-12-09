/** 声音森林 · 关卡选择（对齐参考图的网格 + 解锁进度） */
import { gardenBackdrop, titleArt } from '../art/garden';
import { animalById } from '../art/animals';
import { iconBack } from '../ui/icons';
import { pop, whoosh } from '../audio/sfx';
import { playVoice } from '../audio/voice';
import { markForestCleared, type KidSave } from '../save';
import type { KidScene } from './island';
import type { RoomKey } from '../art/world';

export interface ForestLevel {
  id: number;
  title: string;
  chip: string;
  tag: string;
  animals: string[];
  rounds: number;
  mode: 'snd' | 'name' | 'mix';
}

const TAG = (id: number): string => (id <= 5 ? '入门练习' : id <= 10 ? '进阶练习' : '挑战');

export const FOREST_LEVELS: ForestLevel[] = [
  { id: 1, title: '小狗小猫', chip: '听音 · 2只', tag: TAG(1), animals: ['dog', 'cat'], rounds: 3, mode: 'snd' },
  { id: 2, title: '小鸭小鱼', chip: '听音 · 2只', tag: TAG(2), animals: ['duck', 'fish'], rounds: 3, mode: 'snd' },
  { id: 3, title: '青蛙小熊', chip: '听音 · 2只', tag: TAG(3), animals: ['frog', 'bear'], rounds: 3, mode: 'snd' },
  { id: 4, title: '小狗青蛙', chip: '混合 · 2只', tag: TAG(4), animals: ['dog', 'frog'], rounds: 3, mode: 'mix' },
  { id: 5, title: '小猫小兔', chip: '混合 · 2只', tag: TAG(5), animals: ['cat', 'rabbit'], rounds: 4, mode: 'mix' },
  { id: 6, title: '小鸭小猫', chip: '混合 · 2只', tag: TAG(6), animals: ['duck', 'cat'], rounds: 4, mode: 'mix' },
  { id: 7, title: '小狗小兔', chip: '混合 · 2只', tag: TAG(7), animals: ['dog', 'rabbit'], rounds: 4, mode: 'mix' },
  { id: 8, title: '小鱼青蛙', chip: '混合 · 2只', tag: TAG(8), animals: ['fish', 'frog'], rounds: 4, mode: 'mix' },
  { id: 9, title: '小熊小鸭', chip: '混合 · 2只', tag: TAG(9), animals: ['bear', 'duck'], rounds: 4, mode: 'mix' },
  { id: 10, title: '三个好朋友', chip: '混合 · 3只', tag: TAG(10), animals: ['dog', 'cat', 'rabbit'], rounds: 4, mode: 'mix' },
  { id: 11, title: '水边朋友', chip: '混合 · 3只', tag: TAG(11), animals: ['duck', 'fish', 'frog'], rounds: 4, mode: 'mix' },
  { id: 12, title: '森林伙伴', chip: '混合 · 3只', tag: TAG(12), animals: ['bear', 'dog', 'rabbit'], rounds: 4, mode: 'mix' },
  { id: 13, title: '热闹花园', chip: '听名字 · 3只', tag: TAG(13), animals: ['cat', 'duck', 'dog'], rounds: 5, mode: 'name' },
  { id: 14, title: '池塘派对', chip: '听名字 · 3只', tag: TAG(14), animals: ['fish', 'frog', 'bear'], rounds: 5, mode: 'name' },
  { id: 15, title: '大挑战', chip: '全家福 · 7只', tag: TAG(15), animals: ['dog', 'cat', 'rabbit', 'duck', 'fish', 'frog', 'bear'], rounds: 5, mode: 'mix' },
];

export interface ForestApi {
  onBack: () => void;
  onStart: (level: ForestLevel) => void;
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

function card(level: ForestLevel, save: KidSave): string {
  const cleared = save.forest.cleared;
  const done = cleared.includes(level.id);
  const unlocked = level.id === 1 || cleared.includes(level.id - 1) || done;
  const animals = level.animals
    .map((id) => animalById(id))
    .filter((a): a is NonNullable<typeof a> => !!a);
  return `<button class="level-card ${unlocked ? '' : 'is-locked'} ${done ? 'is-done' : ''}"
    type="button" data-level="${level.id}" ${unlocked ? '' : 'disabled'}
    style="--i:${level.id - 1}" aria-label="${level.title}${unlocked ? '' : '，未解锁'}">
    <span class="level-badge" aria-hidden="true">${level.id}</span>
    ${done ? CHECK : ''}
    <span class="level-chip" aria-hidden="true">${level.chip}</span>
    <span class="level-art" aria-hidden="true">${animals.slice(0, 3).map((a) => a.art).join('')}</span>
    <span class="level-title">${level.title}</span>
    <span class="level-tag">${level.tag}</span>
    <span class="level-action">${unlocked ? (done ? '再玩一次' : '开始冒险') : `先过上一关${LOCK}`}</span>
  </button>`;
}

export function mountForest(host: HTMLElement, save: KidSave, api: ForestApi): KidScene {
  const el = document.createElement('div');
  el.className = 'levels';
  el.dataset.game = 'forest';
  el.innerHTML = `
    ${gardenBackdrop()}
    <header class="levels-bar">
      <button class="levels-back" type="button" data-back aria-label="回豆豆岛">${iconBack()}</button>
      <div class="levels-brand">
        ${titleArt('声音森林')}
        <div class="levels-tagline">听一听，找出小动物</div>
      </div>
      <div class="levels-progress"><b>${save.forest.cleared.length}</b> / ${FOREST_LEVELS.length} 关</div>
    </header>
    <nav class="levels-tabs" aria-label="选择游戏">
      <button type="button" class="is-on" data-tab="forest" data-gesture-target>声音森林</button>
      <button type="button" data-tab="beach" data-gesture-target>形状沙滩</button>
      <button type="button" data-tab="story" data-gesture-target>故事小屋</button>
    </nav>
    <div class="levels-grid">${FOREST_LEVELS.map((l) => card(l, save)).join('')}</div>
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
    // 跳过锁定关卡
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
      if (room === 'forest') return;
      whoosh();
      api.onRoom(room);
    });
  });

  cards.forEach((btn) => {
    if (btn.disabled) return;
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.level);
      const level = FOREST_LEVELS.find((l) => l.id === id);
      if (!level) return;
      whoosh();
      playVoice('forest');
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

/** 通关后写进度（供 main.ts 调用） */
export function clearForestLevel(levelId: number): void {
  markForestCleared(levelId);
}
