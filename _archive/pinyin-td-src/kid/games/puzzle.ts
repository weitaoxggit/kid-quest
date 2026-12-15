/** 故事小屋 · 图形拼图（2×2 / 3×3，先点拼图再点格子） */
import { paintMasterpiece } from '../../app/art/masterpiece';
import { gardenBackdrop } from '../art/garden';
import { iconBack } from '../ui/icons';
import { nope, pop, sparkle, whoosh, yay } from '../audio/sfx';
import type { KidSave } from '../save';
import type { KidScene } from '../screens/island';
import { showKidResult } from './result';

export interface StoryGameApi {
  onExit: () => void;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

interface Cell {
  r: number;
  c: number;
}

export function mountPuzzle(host: HTMLElement, save: KidSave, api: StoryGameApi): KidScene {
  const grid = save.level === 'senior' ? 3 : 2;
  const el = document.createElement('div');
  el.className = 'kid-game kid-puzzle';
  el.dataset.game = 'story';
  el.style.setProperty('--g', String(grid));
  el.innerHTML = `
    ${gardenBackdrop()}
    <header class="game-bar">
      <button class="game-back" type="button" data-act="back" aria-label="回故事小屋">${iconBack()}</button>
      <div class="kid-game-title">图形拼图</div>
      <div class="kid-game-progress"><b>0</b> / ${grid * grid} 块</div>
    </header>
    <div class="kid-puz-wrap">
      <div class="kid-puz-board"></div>
      <div class="kid-puz-tray"></div>
    </div>
  `;
  host.appendChild(el);

  const board = el.querySelector<HTMLElement>('.kid-puz-board')!;
  const tray = el.querySelector<HTMLElement>('.kid-puz-tray')!;
  const progress = el.querySelector<HTMLElement>('.kid-game-progress b')!;
  tray.style.setProperty('--cols', String(grid));
  tray.style.setProperty('--tray', grid === 3 ? '88px' : '130px');

  const canvas = document.createElement('canvas');
  paintMasterpiece(canvas, 480);
  const url = canvas.toDataURL('image/png');

  let selected: HTMLElement | null = null;
  let placed = 0;
  let over = false;

  const slice = (r: number, c: number): string => {
    const x = (c / (grid - 1)) * 100;
    const y = (r / (grid - 1)) * 100;
    return `background-image:url(${url});background-size:${grid * 100}% ${grid * 100}%;background-position:${x}% ${y}%;`;
  };

  const render = (): void => {
    board.innerHTML = '';
    tray.innerHTML = '';
    selected = null;
    placed = 0;
    over = false;
    progress.textContent = '0';

    const cells: Cell[] = [];
    for (let r = 0; r < grid; r++) for (let c = 0; c < grid; c++) cells.push({ r, c });

    cells.forEach(({ r, c }) => {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'kid-puz-slot';
      slot.dataset.r = String(r);
      slot.dataset.c = String(c);
      slot.setAttribute('aria-label', '拼图位置');
      slot.addEventListener('click', () => drop(slot));
      board.appendChild(slot);
    });

    shuffle(cells).forEach(({ r, c }) => {
      const piece = document.createElement('button');
      piece.type = 'button';
      piece.className = 'kid-puz-piece';
      piece.dataset.r = String(r);
      piece.dataset.c = String(c);
      piece.setAttribute('aria-label', '拼图块');
      piece.setAttribute('style', slice(r, c));
      piece.addEventListener('click', () => {
        if (piece.classList.contains('is-used')) return;
        tray.querySelectorAll('.is-selected').forEach((p) => p.classList.remove('is-selected'));
        piece.classList.add('is-selected');
        selected = piece;
        pop();
      });
      tray.appendChild(piece);
    });
  };

  const drop = (slot: HTMLElement): void => {
    if (!selected || over || slot.classList.contains('is-filled')) return;
    const same = selected.dataset.r === slot.dataset.r && selected.dataset.c === slot.dataset.c;
    if (!same) {
      nope();
      slot.classList.remove('is-wrong');
      void slot.offsetWidth;
      slot.classList.add('is-wrong');
      return;
    }
    const r = Number(slot.dataset.r);
    const c = Number(slot.dataset.c);
    slot.style.cssText = slice(r, c);
    slot.classList.add('is-filled');
    selected.classList.add('is-used');
    selected.classList.remove('is-selected');
    selected = null;
    placed++;
    progress.textContent = String(placed);
    sparkle();
    if (placed === grid * grid) {
      over = true;
      window.setTimeout(finish, 420);
    }
  };

  const finish = (): void => {
    yay();
    showKidResult(el, {
      stickerId: 'leaf',
      title: '拼好啦！',
      sub: '完整的小花园出现了',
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
