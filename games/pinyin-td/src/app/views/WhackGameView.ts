/**
 * 打地鼠（听音选字母/词）
 * 单一目标、5 轮、每轮只听一个音 → 点对就过；点错不惩罚。
 */
import { addStars, loadSave } from '@/games/kit/save';
import { profileOf } from '@/games/kit/levels';
import { speak, playQuestionVoice } from '@/app/voice';
import { QUESTIONS, type QuizQuestion } from '@/games/content/questions';
import { whackMole, starIcon, backIcon, micBadgeIcon } from '@/ui/icons';
import { openModal } from './Modal';
import { bumpCombo, resetCombo } from '@/app/effects';
import { maybeReadAlong, resetReadAlongSession } from '@/app/guide/ReadAlong';

const HOLES = 9;
const FILLED = 4;

const LETTER_POOL = ['a', 'o', 'e', 'i', 'u', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l'];

interface HoleItem {
  label: string;
  display: string;
}

export interface WhackHandlers {
  onExit: () => void;
  onVoice: () => void;
}

export function mountWhack(root: HTMLElement, h: WhackHandlers): void {
  resetReadAlongSession();
  const level = loadSave().settings.level;
  const rounds = profileOf(level).rounds;
  const pool = QUESTIONS.filter((q) =>
    level === 'senior' || level === 'grade1' ? true : q.level === 'middle'
  );
  const questions = shuffle([...pool]).slice(0, rounds);
  while (questions.length < rounds) questions.push(pool[questions.length % pool.length]!);

  let round = 0;
  let lock = false;

  root.innerHTML = `
    <header class="topbar">
      <button class="gs-btn" data-gesture-target data-act="back">${backIcon()} 返回</button>
      <div class="brand">
        <div class="brand-mark">${whackMole}</div>
        <div class="brand-text">
          <strong>打地鼠</strong>
          <span>听一听，点出正确的字母</span>
        </div>
      </div>
      <div class="top-actions">
        <div class="pill">${starIcon()} <b>${loadSave().stars.whack ?? 0}</b> 颗星</div>
        <button class="icon-btn" data-gesture-target data-act="voice">${micBadgeIcon()} 再听一遍</button>
      </div>
    </header>
    <main class="game-page">
      <div class="play-panel violet">
        <div class="play-head">
          <span class="play-chip" id="whack-chip">第 1 / ${rounds} 题</span>
          <span class="play-progress" id="whack-score">0 分</span>
        </div>
        <div class="whack-prompt" id="whack-prompt">听一听，点出正确的字母</div>
        <div class="whack-board" id="whack-board"></div>
      </div>
    </main>`;

  const board = root.querySelector('#whack-board') as HTMLElement;
  const chip = root.querySelector('#whack-chip') as HTMLElement;
  const scoreEl = root.querySelector('#whack-score') as HTMLElement;
  const prompt = root.querySelector('#whack-prompt') as HTMLElement;

  let score = 0;
  let current: QuizQuestion = questions[0]!;
  let currentItems: HoleItem[] = [];

  root.querySelector('[data-act="back"]')?.addEventListener('click', () => {
    speak('ui_back');
    h.onExit();
  });
  root.querySelector('[data-act="voice"]')?.addEventListener('click', () => {
    h.onVoice();
    if (current) playQuestionVoice(current.speakId);
  });

  renderRound();

  function renderRound(): void {
    current = questions[round]!;
    const correct = current.options[current.answer]!;
    const correctItem: HoleItem = { label: correct.label, display: correct.emoji ?? correct.label };
    const decoys = pickDecoys(current, correct.label);
    currentItems = shuffle([correctItem, ...decoys]).slice(0, FILLED);
    const slots = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => i)).slice(
      0,
      currentItems.length
    );
    const filled = new Map<number, HoleItem>();
    slots.forEach((slot, i) => filled.set(slot, currentItems[i]!));

    board.innerHTML = Array.from({ length: HOLES }, (_, i) => {
      const item = filled.get(i);
      return `<button class="whack-hole ${item ? 'has-item' : ''}" data-gesture-target
                data-label="${item?.label ?? ''}" ${item ? '' : 'disabled'}>
                <span class="whack-dirt"></span>
                <span class="whack-item">${item?.display ?? ''}</span>
              </button>`;
    }).join('');

    chip.textContent = `第 ${round + 1} / ${rounds} 题`;
    scoreEl.textContent = `${score} 分`;
    prompt.textContent = current.prompt;

    board.querySelectorAll<HTMLElement>('.whack-hole.has-item').forEach((el) => {
      el.addEventListener('click', () => onPick(el.dataset.label ?? ''));
    });

    window.setTimeout(() => {
      playQuestionVoice(current.speakId);
      board.querySelectorAll('.has-item').forEach((el) => el.classList.add('is-up'));
    }, 280);
  }

  function onPick(label: string): void {
    if (lock) return;
    const correct = current.options[current.answer]!;
    if (label === correct.label) {
      lock = true;
      score += 20;
      scoreEl.textContent = `${score} 分`;
      bumpCombo();
      speak('whack_hit', { priority: 2 });
      board.querySelectorAll<HTMLElement>('.whack-hole').forEach((el) => {
        if (el.dataset.label === label) el.classList.add('is-correct');
      });
      window.setTimeout(() => {
        lock = false;
        const next = () => {
          round++;
          if (round >= rounds) complete();
          else renderRound();
        };
        // 答对后给一次跟读：把“认得”变成“说得出”
        maybeReadAlong(correct.label, next);
      }, 900);
    } else {
      resetCombo();
      speak('ui_wrong', { priority: 2 });
      board.querySelectorAll<HTMLElement>('.whack-hole').forEach((el) => {
        if (el.dataset.label === label) {
          el.classList.add('is-wrong');
          window.setTimeout(() => el.classList.remove('is-wrong'), 450);
        }
        // 答错时把正确的那只轻轻点亮：不惩罚，只是指给孩子看
        if (el.dataset.label === correct.label) {
          el.classList.add('is-hint');
          window.setTimeout(() => el.classList.remove('is-hint'), 1600);
        }
      });
    }
  }

  function complete(): void {
    addStars('whack', 3);
    speak('ui_star', { priority: 2 });
    openModal(
      `<div class="result">
        <div class="result-stars">${starIcon()} ${starIcon()} ${starIcon()}</div>
        <h2>全部找到啦！</h2>
        <p class="sub">获得 3 颗星星</p>
        <div class="modal-actions" style="justify-content:center">
          <button class="btn primary" data-gesture-target data-close>回乐园</button>
        </div>
      </div>`,
      { onClose: () => h.onExit(), mount: root }
    );
  }
}

function pickDecoys(q: QuizQuestion, correctLabel: string): HoleItem[] {
  if (q.topic === 'blend') {
    // 拼读题：优先用本题自带的其它音节，不够再从题库补，保证至少有 3 个洞有内容
    const own = q.options.filter((o) => o.label !== correctLabel).map((o) => o.label);
    const pool = QUESTIONS.filter((x) => x.topic === 'blend')
      .flatMap((x) => x.options.map((o) => o.label))
      .filter((l) => l !== correctLabel && !own.includes(l));
    const extra = Array.from(new Set(pool));
    return [...own, ...shuffle(extra).slice(0, Math.max(0, 3 - own.length))].map((l) => ({
      label: l,
      display: l,
    }));
  }
  if (q.topic === 'word') {
    const pool: HoleItem[] = QUESTIONS.filter((x) => x.topic === 'word').flatMap((x) =>
      x.options.map((o) => ({ label: o.label, display: o.emoji ?? o.label }))
    );
    const seen = new Set([correctLabel]);
    const unique: HoleItem[] = [];
    for (const it of pool) {
      if (seen.has(it.label)) continue;
      seen.add(it.label);
      unique.push(it);
    }
    return shuffle(unique).slice(0, 3);
  }
  const letters = LETTER_POOL.filter((l) => l !== correctLabel);
  return shuffle(letters)
    .slice(0, 3)
    .map((l) => ({ label: l, display: l }));
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
