/** 故事小屋 · 记忆翻牌（6 对动物，3 列 × 4 行） */
import { ANIMALS } from '../art/animals';
import { gardenBackdrop } from '../art/garden';
import { iconBack } from '../ui/icons';
import { nope, pop, sparkle, whoosh, yay } from '../audio/sfx';
import type { KidSave } from '../save';
import type { KidScene } from '../screens/island';
import { showKidResult } from './result';

export interface StoryGameApi {
  onExit: () => void;
}

const PAIRS = ['dog', 'cat', 'rabbit', 'duck', 'fish', 'frog'];
const BY_ID = new Map(ANIMALS.map((a) => [a.id, a]));

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function mountMemory(host: HTMLElement, _save: KidSave, api: StoryGameApi): KidScene {
  const el = document.createElement('div');
  el.className = 'kid-game kid-memory';
  el.dataset.game = 'story';
  el.innerHTML = `
    ${gardenBackdrop()}
    <header class="game-bar">
      <button class="game-back" type="button" data-act="back" aria-label="回故事小屋">${iconBack()}</button>
      <div class="kid-game-title">记忆翻牌</div>
      <div class="kid-game-progress"><b>0</b> / 6 对</div>
    </header>
    <div class="kid-mem-board"></div>
  `;
  host.appendChild(el);

  const board = el.querySelector<HTMLElement>('.kid-mem-board')!;
  const progress = el.querySelector<HTMLElement>('.kid-game-progress b')!;
  let first: HTMLElement | null = null;
  let lock = false;
  let matched = 0;
  let over = false;

  const render = (): void => {
    board.innerHTML = '';
    first = null;
    lock = false;
    matched = 0;
    over = false;
    progress.textContent = '0';
    for (const id of shuffle([...PAIRS, ...PAIRS])) {
      const animal = BY_ID.get(id)!;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'kid-mem-card';
      card.dataset.id = id;
      card.setAttribute('aria-label', '翻一张卡片');
      card.innerHTML = `
        <span class="kid-mem-inner">
          <span class="kid-mem-face kid-mem-back"><span>?</span></span>
          <span class="kid-mem-face kid-mem-front">${animal.art}</span>
        </span>`;
      card.addEventListener('click', () => pick(card));
      board.appendChild(card);
    }
  };

  const pick = (card: HTMLElement): void => {
    if (lock || over) return;
    if (card.classList.contains('is-open') || card.classList.contains('is-matched')) return;
    card.classList.add('is-open');
    pop();
    if (!first) {
      first = card;
      return;
    }
    const a = first;
    first = null;
    if (a.dataset.id === card.dataset.id) {
      lock = true;
      a.classList.add('is-matched');
      card.classList.add('is-matched');
      matched++;
      progress.textContent = String(matched);
      sparkle();
      yay();
      window.setTimeout(() => {
        lock = false;
        if (matched === PAIRS.length) finish();
      }, 520);
    } else {
      lock = true;
      nope();
      window.setTimeout(() => {
        a.classList.remove('is-open');
        card.classList.remove('is-open');
        lock = false;
      }, 820);
    }
  };

  const finish = (): void => {
    over = true;
    yay();
    sparkle();
    showKidResult(el, {
      stickerId: 'star',
      title: '全部配成啦！',
      sub: '6 对好朋友都找到了',
      onAgain: () => render(),
      onExit: () => api.onExit(),
    });
  };

  el.querySelector('[data-act="back"]')?.addEventListener('click', () => {
    whoosh();
    api.onExit();
  });

  render();

  return {
    el,
    destroy() {
      el.remove();
    },
  };
}
