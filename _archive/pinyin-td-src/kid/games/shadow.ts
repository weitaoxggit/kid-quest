/** 故事小屋 · 影子配对（看剪影，找出是哪只动物） */
import { ANIMALS, type Animal } from '../art/animals';
import { gardenBackdrop } from '../art/garden';
import { iconBack, iconSound } from '../ui/icons';
import { nope, pop, sparkle, whoosh, yay } from '../audio/sfx';
import { playVoice } from '../audio/voice';
import type { KidSave } from '../save';
import type { KidScene } from '../screens/island';
import { showKidResult } from './result';

export interface StoryGameApi {
  onExit: () => void;
}

const ROUNDS = 5;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function mountShadow(host: HTMLElement, _save: KidSave, api: StoryGameApi): KidScene {
  const el = document.createElement('div');
  el.className = 'kid-game kid-shadow';
  el.dataset.game = 'story';
  el.innerHTML = `
    ${gardenBackdrop()}
    <header class="game-bar">
      <button class="game-back" type="button" data-act="back" aria-label="回故事小屋">${iconBack()}</button>
      <div class="kid-game-title">影子配对</div>
      <div class="kid-game-progress">第 <b>1</b> / ${ROUNDS} 题</div>
    </header>
    <div class="kid-shadow-stage">
      <div class="kid-shadow-board" aria-hidden="true"></div>
      <div class="kid-shadow-options"></div>
    </div>
  `;
  host.appendChild(el);

  const board = el.querySelector<HTMLElement>('.kid-shadow-board')!;
  const optionsHost = el.querySelector<HTMLElement>('.kid-shadow-options')!;
  const progress = el.querySelector<HTMLElement>('.kid-game-progress b')!;
  let round = 0;
  let locked = false;
  let target: Animal | null = null;
  let over = false;

  const sayQuestion = (): void => {
    if (target) playVoice(`q_name_${target.id}`);
  };

  const nextRound = (): void => {
    if (over) return;
    if (round >= ROUNDS) {
      finish();
      return;
    }
    round++;
    progress.textContent = String(round);
    locked = false;
    target = ANIMALS[Math.floor(Math.random() * ANIMALS.length)]!;
    board.innerHTML = target.art;
    const others = shuffle(ANIMALS.filter((a) => a.id !== target!.id)).slice(0, 3);
    optionsHost.innerHTML = '';
    shuffle([target, ...others]).forEach((animal) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kid-shadow-option';
      btn.dataset.id = animal.id;
      btn.setAttribute('aria-label', animal.name);
      btn.innerHTML = animal.art;
      btn.addEventListener('click', () => choose(animal, btn));
      optionsHost.appendChild(btn);
    });
    window.setTimeout(sayQuestion, 260);
  };

  const choose = (animal: Animal, btn: HTMLElement): void => {
    if (locked || over || !target) return;
    if (animal.id === target.id) {
      locked = true;
      btn.classList.add('is-right');
      sparkle();
      yay();
      window.setTimeout(() => {
        if (round >= ROUNDS) finish();
        else nextRound();
      }, 850);
    } else {
      btn.classList.add('is-wrong');
      nope();
      window.setTimeout(() => btn.classList.remove('is-wrong'), 420);
    }
  };

  const finish = (): void => {
    over = true;
    showKidResult(el, {
      stickerId: 'moon',
      title: '影子都认出来啦！',
      sub: '5 个影子全对',
      onAgain: () => {
        round = 0;
        over = false;
        nextRound();
      },
      onExit: () => api.onExit(),
    });
  };

  el.querySelector('[data-act="back"]')?.addEventListener('click', () => {
    whoosh();
    api.onExit();
  });

  (window as unknown as { __kidShadow?: () => unknown }).__kidShadow = () => ({
    round,
    target: target?.id ?? null,
    options: [...optionsHost.querySelectorAll<HTMLElement>('[data-id]')].map((o) => o.dataset.id),
  });

  pop();
  nextRound();

  return {
    el,
    destroy() {
      el.remove();
    },
  };
}
