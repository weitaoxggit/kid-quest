/**
 * 影子配对：看剪影，从 4 个图案里找出是哪一个。
 * 5 轮，点对就过；每轮念出答案，帮助孩子建立「名字-形象」连接。
 */
import { addStars, loadSave } from '@/games/kit/save';
import { profileOf } from '@/games/kit/levels';
import { speak, playQuestionVoice } from '@/app/voice';
import { shadowPair, starIcon, backIcon, micBadgeIcon } from '@/ui/icons';
import { openModal } from './Modal';
import { bumpCombo, resetCombo } from '@/app/effects';
import { maybeReadAlong, resetReadAlongSession } from '@/app/guide/ReadAlong';



const ITEMS: Array<{ emoji: string; word: string; tts: string }> = [
  { emoji: '🍎', word: '苹果', tts: 'word_apple' },
  { emoji: '🍌', word: '香蕉', tts: 'word_banana' },
  { emoji: '🐱', word: '小猫', tts: 'word_cat' },
  { emoji: '🐶', word: '小狗', tts: 'word_dog' },
  { emoji: '🐰', word: '兔子', tts: 'word_rabbit' },
  { emoji: '🍇', word: '葡萄', tts: 'word_grape' },
  { emoji: '🐘', word: '大象', tts: 'word_elephant' },
  { emoji: '🐟', word: '小鱼', tts: 'word_fish' },
];

export interface ShadowHandlers {
  onExit: () => void;
  onVoice: () => void;
}

export function mountShadow(root: HTMLElement, h: ShadowHandlers): void {
  resetReadAlongSession();
  const rounds = profileOf(loadSave().settings.level).rounds;
  let round = 0;
  let lock = false;
  let score = 0;
  let target = ITEMS[0]!;

  root.innerHTML = `
    <header class="topbar">
      <button class="gs-btn" data-gesture-target data-act="back">${backIcon()} 返回</button>
      <div class="brand">
        <div class="brand-mark">${shadowPair}</div>
        <div class="brand-text">
          <strong>影子配对</strong>
          <span>看看影子，找出是哪一个</span>
        </div>
      </div>
      <div class="top-actions">
        <div class="pill">${starIcon()} <b>${loadSave().stars.shadow ?? 0}</b> 颗星</div>
        <button class="icon-btn" data-gesture-target data-act="voice">${micBadgeIcon()} 再听一遍</button>
      </div>
    </header>
    <main class="game-page">
      <div class="play-panel pink">
        <div class="play-head">
          <span class="play-chip" id="shadow-chip">第 1 / ${rounds} 题</span>
          <span class="play-progress" id="shadow-score">0 分</span>
        </div>
        <div class="shadow-stage">
          <div class="shadow-target" id="shadow-target"></div>
          <div class="shadow-options" id="shadow-options"></div>
        </div>
      </div>
    </main>`;

  const stage = root.querySelector('#shadow-target') as HTMLElement;
  const options = root.querySelector('#shadow-options') as HTMLElement;
  const chip = root.querySelector('#shadow-chip') as HTMLElement;
  const scoreEl = root.querySelector('#shadow-score') as HTMLElement;

  root.querySelector('[data-act="back"]')?.addEventListener('click', () => {
    speak('ui_back');
    h.onExit();
  });
  root.querySelector('[data-act="voice"]')?.addEventListener('click', () => {
    h.onVoice();
    playQuestionVoice(target.tts);
  });

  renderRound();

  function renderRound(): void {
    target = ITEMS[Math.floor(Math.random() * ITEMS.length)]!;
    const decoys = shuffle(ITEMS.filter((i) => i.emoji !== target.emoji)).slice(0, 3);
    const choices = shuffle([target, ...decoys]);

    stage.innerHTML = `<span class="shadow-emoji is-silhouette">${target.emoji}</span>`;
    options.innerHTML = choices
      .map(
        (c) => `<button class="shadow-option" data-gesture-target data-answer="${c.word}">
                  <span>${c.emoji}</span>
                  <em>${c.word}</em>
                </button>`
      )
      .join('');
    options.querySelectorAll<HTMLElement>('.shadow-option').forEach((el) => {
      el.addEventListener('click', () => onPick(el, el.dataset.answer ?? ''));
    });

    chip.textContent = `第 ${round + 1} / ${rounds} 题`;
    scoreEl.textContent = `${score} 分`;
    window.setTimeout(() => playQuestionVoice(target.tts), 300);
  }

  function onPick(el: HTMLElement, answer: string): void {
    if (lock) return;
    if (answer === target.word) {
      lock = true;
      score += 20;
      scoreEl.textContent = `${score} 分`;
      el.classList.add('is-correct');
      stage.querySelector('.shadow-emoji')?.classList.remove('is-silhouette');
      bumpCombo();
      speak('shadow_yes', { priority: 2 });
      window.setTimeout(() => {
        lock = false;
        const next = () => {
          round++;
          if (round >= rounds) complete();
          else renderRound();
        };
        maybeReadAlong(target.word, next);
      }, 950);
    } else {
      resetCombo();
      speak('ui_wrong', { priority: 2 });
      el.classList.add('is-wrong');
      window.setTimeout(() => el.classList.remove('is-wrong'), 450);
      // 指给孩子看：正确的那个亮一下
      options.querySelectorAll<HTMLElement>('.shadow-option').forEach((o) => {
        if (o.dataset.answer === target.word) {
          o.classList.add('is-hint');
          window.setTimeout(() => o.classList.remove('is-hint'), 1600);
        }
      });
    }
  }

  function complete(): void {
    addStars('shadow', 3);
    speak('ui_star', { priority: 2 });
    openModal(
      `<div class="result">
        <div class="result-stars">${starIcon()} ${starIcon()} ${starIcon()}</div>
        <h2>全都认出来啦！</h2>
        <p class="sub">获得 3 颗星星</p>
        <div class="modal-actions" style="justify-content:center">
          <button class="btn primary" data-gesture-target data-close>回乐园</button>
        </div>
      </div>`,
      { onClose: () => h.onExit(), mount: root }
    );
  }
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
