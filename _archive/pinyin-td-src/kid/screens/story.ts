/** 故事小屋 · 小游戏合集（记忆翻牌 / 图形拼图 / 打地鼠 / 影子配对） */
import { gardenBackdrop, titleArt } from '../art/garden';
import { ANIMALS } from '../art/animals';
import { iconBack } from '../ui/icons';
import { whoosh } from '../audio/sfx';
import { playVoice } from '../audio/voice';
import type { KidSave } from '../save';
import type { KidScene } from './island';
import type { RoomKey } from '../art/world';

export type StoryGameKey = 'memory' | 'puzzle' | 'whack' | 'shadow';

export interface StoryApi {
  onBack: () => void;
  onStart: (game: StoryGameKey) => void;
  onRoom: (room: RoomKey) => void;
}

const BY_ID = new Map(ANIMALS.map((a) => [a.id, a]));
const cat = BY_ID.get('cat')!.art;
const dog = BY_ID.get('dog')!.art;
const frog = BY_ID.get('frog')!.art;
const rabbit = BY_ID.get('rabbit')!.art;

const GAMES: Array<{ key: StoryGameKey; title: string; desc: string; tag: string; art: string }> = [
  {
    key: 'memory',
    title: '记忆翻牌',
    desc: '翻开两张一样的',
    tag: '记忆力',
    art: `<span class="story-art story-art-memory">${cat}${dog}</span>`,
  },
  {
    key: 'puzzle',
    title: '图形拼图',
    desc: '拼出完整小花园',
    tag: '观察力',
    art: `<span class="story-art story-art-puzzle"><i></i><i></i><i></i><i></i></span>`,
  },
  {
    key: 'whack',
    title: '打地鼠',
    desc: '听声音，找动物',
    tag: '听力',
    art: `<span class="story-art story-art-whack">${frog}<i class="story-hole"></i></span>`,
  },
  {
    key: 'shadow',
    title: '影子配对',
    desc: '看影子，找动物',
    tag: '观察力',
    art: `<span class="story-art story-art-shadow">${rabbit}<span class="story-shadow-copy">${rabbit}</span></span>`,
  },
];

function card(game: (typeof GAMES)[number]): string {
  return `<button class="level-card story-card" type="button" data-story="${game.key}"
    aria-label="${game.title}：${game.desc}">
    <span class="level-chip" aria-hidden="true">${game.tag}</span>
    ${game.art}
    <span class="level-title">${game.title}</span>
    <span class="level-desc">${game.desc}</span>
    <span class="level-action">开始游戏</span>
  </button>`;
}

export function mountStory(host: HTMLElement, _save: KidSave, api: StoryApi): KidScene {
  const el = document.createElement('div');
  el.className = 'levels story-levels';
  el.dataset.game = 'story';
  el.innerHTML = `
    ${gardenBackdrop()}
    <header class="levels-bar">
      <button class="levels-back" type="button" data-back aria-label="回豆豆岛">${iconBack()}</button>
      <div class="levels-brand">
        ${titleArt('故事小屋')}
        <div class="levels-tagline">翻一翻，拼一拼，听一听</div>
      </div>
      <div class="levels-progress"><b>4</b> 个小游戏</div>
    </header>
    <nav class="levels-tabs" aria-label="选择游戏">
      <button type="button" data-tab="forest" data-gesture-target>声音森林</button>
      <button type="button" data-tab="beach" data-gesture-target>形状沙滩</button>
      <button type="button" class="is-on" data-tab="story" data-gesture-target>故事小屋</button>
    </nav>
    <div class="levels-grid story-grid">${GAMES.map(card).join('')}</div>
  `;
  host.appendChild(el);

  el.querySelector<HTMLElement>('[data-back]')?.addEventListener('click', () => {
    whoosh();
    api.onBack();
  });

  el.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const room = tab.dataset.tab as RoomKey;
      if (room === 'story') return;
      whoosh();
      api.onRoom(room);
    });
  });

  el.querySelectorAll<HTMLButtonElement>('[data-story]').forEach((btn) => {
    btn.addEventListener('click', () => {
      whoosh();
      playVoice('story');
      btn.classList.add('is-enter');
      const game = btn.dataset.story as StoryGameKey;
      window.setTimeout(() => api.onStart(game), 220);
    });
    btn.addEventListener('pointerdown', () => btn.classList.add('is-pressed'));
    btn.addEventListener('pointerup', () => btn.classList.remove('is-pressed'));
    btn.addEventListener('pointerleave', () => btn.classList.remove('is-pressed'));
  });

  return {
    el,
    destroy() {
      el.remove();
    },
  };
}
