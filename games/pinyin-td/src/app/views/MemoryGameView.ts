/**
 * 记忆翻牌（DOM 版）
 * 大卡片 + 3D 翻转；支持鼠标 / 触摸 / 键盘 / 手势悬停点选
 */
import { addStars, loadSave, type KidLevel } from '@/games/kit/save';
import { speak } from '@/app/voice';
import { memoryCards, starIcon, backIcon, micBadgeIcon } from '@/ui/icons';
import { openModal } from './Modal';

interface PairSpec {
  emoji: string;
  word: string;
  tts: string;
}

interface CardItem {
  pairId: string;
  face: string;
  kind: 'emoji' | 'text';
  tts: string;
  el?: HTMLElement;
  revealed: boolean;
  matched: boolean;
}

const MIDDLE_PAIRS: PairSpec[] = [
  { emoji: '🍎', word: '苹果', tts: 'word_apple' },
  { emoji: '🍌', word: '香蕉', tts: 'word_banana' },
  { emoji: '🐱', word: '小猫', tts: 'word_cat' },
  { emoji: '🐶', word: '小狗', tts: 'word_dog' },
  { emoji: '🐰', word: '兔子', tts: 'word_rabbit' },
  { emoji: '🍇', word: '葡萄', tts: 'word_grape' },
];

const SENIOR_PAIRS: PairSpec[] = [
  ...MIDDLE_PAIRS,
  { emoji: '🐘', word: '大象', tts: 'word_elephant' },
  { emoji: '🐟', word: '小鱼', tts: 'word_fish' },
];

export interface MemoryHandlers {
  onExit: () => void;
  onVoice: () => void;
}

export function mountMemory(root: HTMLElement, h: MemoryHandlers): void {
  const level: KidLevel = loadSave().settings.level;
  const pairs = level === 'senior' ? SENIOR_PAIRS : MIDDLE_PAIRS;
  const deck: CardItem[] = [];

  for (const [idx, p] of pairs.entries()) {
    const pairId = `p${idx}`;
    if (level === 'senior') {
      deck.push({ pairId, face: p.emoji, kind: 'emoji', tts: p.tts, revealed: false, matched: false });
      deck.push({ pairId, face: p.word, kind: 'text', tts: p.tts, revealed: false, matched: false });
    } else {
      deck.push({ pairId, face: p.emoji, kind: 'emoji', tts: p.tts, revealed: false, matched: false });
      deck.push({ pairId, face: p.emoji, kind: 'emoji', tts: p.tts, revealed: false, matched: false });
    }
  }
  shuffle(deck);

  const totalPairs = pairs.length;
  let matched = 0;
  let firstPick: CardItem | null = null;
  let lock = false;

  root.innerHTML = `
    <header class="topbar">
      <button class="gs-btn" data-gesture-target data-act="back">${backIcon()} 返回</button>
      <div class="brand">
        <div class="brand-mark">${memoryCards}</div>
        <div class="brand-text">
          <strong>记忆翻牌</strong>
          <span>翻开两张一样的，配成一对</span>
        </div>
      </div>
      <div class="top-actions">
        <div class="pill">${starIcon()} <b>${loadSave().stars.memory ?? 0}</b> 颗星</div>
        <button class="icon-btn" data-gesture-target data-act="voice">${micBadgeIcon()} 再听一遍</button>
      </div>
    </header>
    <main class="game-page">
      <div class="play-panel amber">
        <div class="play-head">
          <span class="play-chip">${level === 'senior' ? '大班 · 图和词配对' : '中班 · 找一样的图案'}</span>
          <span class="play-progress" id="mem-progress">0 / ${totalPairs} 对</span>
        </div>
        <div class="mem-board" id="mem-board"></div>
      </div>
    </main>`;

  const board = root.querySelector('#mem-board') as HTMLElement;
  const progress = root.querySelector('#mem-progress') as HTMLElement;

  board.dataset.count = String(deck.length);
  // 中班 12 张用 3 列：卡片更大，手势横向移动更少
  board.dataset.cols = level === 'senior' ? '4' : '3';

  deck.forEach((item, i) => {
    const el = document.createElement('button');
    el.className = 'mem-card';
    el.type = 'button';
    el.dataset.gestureTarget = '';
    el.setAttribute('aria-label', '卡片 ' + (i + 1));
    el.innerHTML = `
      <div class="mem-card-inner">
        <div class="mem-face mem-back"><span>?</span></div>
        <div class="mem-face mem-front ${item.kind}"><span>${item.face}</span></div>
      </div>`;
    el.addEventListener('click', () => pick(item));
    item.el = el;
    board.appendChild(el);
  });

  root.querySelector('[data-act="back"]')?.addEventListener('click', () => {
    speak('ui_back');
    h.onExit();
  });
  root.querySelector('[data-act="voice"]')?.addEventListener('click', () => {
    h.onVoice();
    speak('mem_intro');
  });

  bindKeys();
  window.setTimeout(() => speak('mem_intro'), 450);

  function pick(item: CardItem): void {
    if (lock || item.revealed || item.matched || !item.el) return;
    item.revealed = true;
    item.el.classList.add('is-revealed');
    speak('mem_flip', { priority: 1 });
    // 牌面是图/词，翻开时读一遍，帮孩子把"形象"和"名字"连起来
    window.setTimeout(() => speak(item.tts, { priority: 1 }), 260);

    if (!firstPick) {
      firstPick = item;
      return;
    }
    const first = firstPick;
    firstPick = null;
    lock = true;

    if (first.pairId === item.pairId) {
      window.setTimeout(() => {
        first.matched = true;
        item.matched = true;
        first.el?.classList.add('is-matched');
        item.el?.classList.add('is-matched');
        matched++;
        progress.textContent = `${matched} / ${totalPairs} 对`;
        speak('mem_pair', { priority: 2 });
        lock = false;
        if (matched === totalPairs) window.setTimeout(complete, 900);
      }, 380);
    } else {
      speak('mem_miss', { priority: 2 });
      window.setTimeout(() => {
        first.revealed = false;
        item.revealed = false;
        first.el?.classList.remove('is-revealed');
        item.el?.classList.remove('is-revealed');
        lock = false;
      }, 1050);
    }
  }

  function complete(): void {
    addStars('memory', 3);
    speak('ui_star');
    const m = openModal(
      `<div class="result">
        <div class="result-stars">${starIcon()} ${starIcon()} ${starIcon()}</div>
        <h2>全部配成啦！</h2>
        <p class="sub">获得 3 颗星星</p>
        <div class="modal-actions" style="justify-content:center">
          <button class="btn primary" data-gesture-target data-close>回乐园</button>
        </div>
      </div>`,
      { onClose: () => h.onExit(), mount: root }
    );
    void m;
  }

  function bindKeys(): void {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('.modal-mask')) return;
      const cards = deck.filter((d) => d.el);
      const focus = document.activeElement as HTMLElement | null;
      const idx = cards.findIndex((c) => c.el === focus);
      const cols = level === 'senior' ? 4 : 3;
      if (e.key === 'ArrowRight') move(Math.min(cards.length - 1, (idx < 0 ? 0 : idx) + 1));
      else if (e.key === 'ArrowLeft') move(Math.max(0, (idx < 0 ? 0 : idx) - 1));
      else if (e.key === 'ArrowDown') move(Math.min(cards.length - 1, (idx < 0 ? 0 : idx) + cols));
      else if (e.key === 'ArrowUp') move(Math.max(0, (idx < 0 ? 0 : idx) - cols));
      else if (e.key === 'Escape') h.onExit();
      else if (e.key === 'Enter' && idx >= 0) cards[idx].el?.click();
      else return;
      if (e.key !== 'Enter') e.preventDefault();
    };
    function move(i: number): void {
      const cards = deck.filter((d) => d.el);
      cards[i]?.el?.focus();
    }
    window.addEventListener('keydown', onKey);
    // 离开页面时移除监听（由 AppShell 通过 view-root 替换保证）
    const observer = new MutationObserver(() => {
      if (!document.body.contains(board)) {
        window.removeEventListener('keydown', onKey);
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
}

function shuffle<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
