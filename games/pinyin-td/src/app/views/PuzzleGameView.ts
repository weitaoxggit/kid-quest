/**
 * 图形拼图（DOM 版）
 * 交互：先点一块拼图，再点它应该在的格子 —— 更适合幼儿与手势。
 */
import { addStars, loadSave } from '@/games/kit/save';
import { speak, say } from '@/app/voice';
import { puzzlePieces, starIcon, backIcon, micBadgeIcon } from '@/ui/icons';
import { paintMasterpiece } from '@/app/art/masterpiece';
import { openModal } from './Modal';

export interface PuzzleHandlers {
  onExit: () => void;
  onVoice: () => void;
}

interface PieceState {
  r: number;
  c: number;
  el: HTMLElement;
  placed: boolean;
}

export function mountPuzzle(root: HTMLElement, h: PuzzleHandlers): void {
  const grid = loadSave().settings.level === 'senior' ? 3 : 2;
  const levelText = grid === 3 ? '大班 · 九块拼图' : '中班 · 四块拼图';

  root.innerHTML = `
    <header class="topbar">
      <button class="gs-btn" data-gesture-target data-act="back">${backIcon()} 返回</button>
      <div class="brand">
        <div class="brand-mark">${puzzlePieces}</div>
        <div class="brand-text">
          <strong>图形拼图</strong>
          <span>先点一块，再点它应该在的格子</span>
        </div>
      </div>
      <div class="top-actions">
        <div class="pill">${starIcon()} <b>${loadSave().stars.puzzle ?? 0}</b> 颗星</div>
        <button class="icon-btn" data-gesture-target data-act="voice">${micBadgeIcon()} 再听一遍</button>
      </div>
    </header>
    <main class="game-page">
      <div class="play-panel blue">
        <div class="play-head">
          <span class="play-chip">${levelText}</span>
          <span class="play-progress" id="puz-progress">0 / ${grid * grid} 块</span>
        </div>
        <div class="puz-wrap" id="puz-wrap">
          <div class="puz-board" id="puz-board"></div>
          <div class="puz-side">
            <div class="puz-tray" id="puz-tray"></div>
            <div class="puz-tip" id="puz-tip">点一块小拼图，它会跳起来</div>
          </div>
        </div>
      </div>
    </main>`;

  const board = root.querySelector('#puz-board') as HTMLElement;
  const tray = root.querySelector('#puz-tray') as HTMLElement;
  const tip = root.querySelector('#puz-tip') as HTMLElement;
  const progress = root.querySelector('#puz-progress') as HTMLElement;

  board.style.setProperty('--grid', String(grid));
  tray.style.setProperty('--grid', String(grid));

  // 生成原图
  const src = document.createElement('canvas');
  paintMasterpiece(src, 480);
  const url = src.toDataURL('image/png');

  const pieces: PieceState[] = [];
  let selected: PieceState | null = null;
  let placedCount = 0;
  let lock = false;

  // 棋盘槽位
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const slot = document.createElement('button');
      slot.className = 'puz-slot';
      slot.type = 'button';
      slot.dataset.gestureTarget = '';
      slot.dataset.r = String(r);
      slot.dataset.c = String(c);
      slot.setAttribute('aria-label', `第 ${r + 1} 行第 ${c + 1} 格`);
      slot.addEventListener('click', () => dropTo(slot, r, c));
      board.appendChild(slot);
    }
  }

  // 打乱拼块顺序
  const order: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < grid; r++) for (let c = 0; c < grid; c++) order.push({ r, c });
  shuffle(order);

  // 拼块（一次性创建）
  for (const { r, c } of order) {
    const el = document.createElement('button');
    el.className = 'puz-piece';
    el.type = 'button';
    el.dataset.gestureTarget = '';
    el.dataset.r = String(r);
    el.dataset.c = String(c);
    el.setAttribute('aria-label', '拼图块');
    el.style.backgroundImage = `url(${url})`;
    el.style.backgroundSize = `${grid * 100}% ${grid * 100}%`;
    el.style.backgroundPosition = `${(c / (grid - 1)) * 100}% ${(r / (grid - 1)) * 100}%`;
    const st: PieceState = { r, c, el, placed: false };
    el.addEventListener('click', () => selectPiece(st));
    pieces.push(st);
    tray.appendChild(el);
  }

  root.querySelector('[data-act="back"]')?.addEventListener('click', () => {
    speak('ui_back');
    h.onExit();
  });
  root.querySelector('[data-act="voice"]')?.addEventListener('click', () => {
    h.onVoice();
    speak('puz_intro');
  });

  window.setTimeout(() => speak('puz_intro'), 450);

  function selectPiece(st: PieceState): void {
    if (lock || st.placed) return;
    if (selected === st) {
      st.el.classList.remove('is-selected');
      selected = null;
      tip.textContent = '点一块小拼图，它会跳起来';
      return;
    }
    selected?.el.classList.remove('is-selected');
    selected = st;
    st.el.classList.add('is-selected');
    say('好，现在点它应该在的格子');
    tip.textContent = '现在点上面那张大图的格子';
    board.classList.add('is-waiting');
  }

  function dropTo(slot: HTMLElement, r: number, c: number): void {
    if (lock) return;
    if (slot.classList.contains('is-filled')) return;
    const st = selected;
    if (!st) {
      tip.textContent = '先在下面点一块小拼图';
      flash(slot, 'is-hint');
      return;
    }
    if (st.r !== r || st.c !== c) {
      flash(slot, 'is-wrong');
      flash(st.el, 'is-wrong');
      tip.textContent = '这块好像不在这里，再试试别的格子';
      say('再试试看');
      return;
    }
    lock = true;
    st.placed = true;
    st.el.classList.remove('is-selected');
    st.el.classList.add('is-placed');
    slot.classList.add('is-filled');
    slot.style.backgroundImage = `url(${url})`;
    slot.style.backgroundSize = `${grid * 100}% ${grid * 100}%`;
    slot.style.backgroundPosition = `${(c / (grid - 1)) * 100}% ${(r / (grid - 1)) * 100}%`;
    selected = null;
    board.classList.remove('is-waiting');
    placedCount++;
    progress.textContent = `${placedCount} / ${grid * grid} 块`;
    tip.textContent = placedCount === grid * grid ? '拼好啦！' : '真棒，再找下一块';
    speak('ui_correct');
    window.setTimeout(() => {
      st.el.classList.add('is-gone');
      lock = false;
      if (placedCount === grid * grid) window.setTimeout(complete, 500);
    }, 260);
  }

  function complete(): void {
    addStars('puzzle', 3);
    speak('puz_done');
    const m = openModal(
      `<div class="result">
        <div class="result-stars">${starIcon()} ${starIcon()} ${starIcon()}</div>
        <h2>拼好啦！</h2>
        <p class="sub">获得 3 颗星星</p>
        <div class="modal-actions" style="justify-content:center">
          <button class="btn primary" data-gesture-target data-close>回乐园</button>
        </div>
      </div>`,
      { onClose: () => h.onExit(), mount: root }
    );
    void m;
  }
}

function flash(el: HTMLElement, cls: string): void {
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), 420);
}

function shuffle<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
