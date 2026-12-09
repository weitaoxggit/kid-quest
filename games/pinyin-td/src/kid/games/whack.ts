/** 故事小屋 · 打地鼠（听声音，点出对应动物） */
import { ANIMALS, type Animal } from '../art/animals';
import { gardenBackdrop } from '../art/garden';
import { iconBack, iconSound } from '../ui/icons';
import { nope, sparkle, whoosh, yay } from '../audio/sfx';
import { playVoice } from '../audio/voice';
import type { KidSave } from '../save';
import type { KidScene } from '../screens/island';
import { showKidResult } from './result';

export interface StoryGameApi {
  onExit: () => void;
}

const ROUNDS = 5;
const HOLES = 9;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function mountWhack(host: HTMLElement, _save: KidSave, api: StoryGameApi): KidScene {
  const el = document.createElement('div');
  el.className = 'kid-game kid-whack';
  el.dataset.game = 'story';
  el.innerHTML = `
    ${gardenBackdrop()}
    <header class="game-bar">
      <button class="game-back" type="button" data-act="back" aria-label="回故事小屋">${iconBack()}</button>
      <div class="kid-game-title">打地鼠</div>
      <button class="game-audio" type="button" data-act="again" aria-label="再听一遍">${iconSound(true)}</button>
    </header>
    <div class="kid-whack-question"><span class="q-icon">${iconSound(true)}</span><span class="q-text">听一听，谁在叫？</span></div>
    <div class="kid-whack-board">
      ${Array.from({ length: HOLES }, (_, i) => `<button class="kid-whack-hole" type="button" data-hole="${i}" aria-label="洞 ${i + 1}"><span class="kid-whack-mole"></span></button>`).join('')}
    </div>
    <div class="kid-whack-progress">第 <b>1</b> / ${ROUNDS} 题</div>
  `;
  host.appendChild(el);

  const holes = Array.from(el.querySelectorAll<HTMLElement>('.kid-whack-hole'));
  const progress = el.querySelector<HTMLElement>('.kid-whack-progress b')!;
  let round = 0;
  let locked = false;
  let target: Animal | null = null;
  let over = false;

  const sayQuestion = (): void => {
    if (target) playVoice(`q_snd_${target.id}`);
  };

  const clear = (): void => {
    holes.forEach((h) => {
      h.classList.remove('is-up', 'is-wrong', 'is-right');
      const mole = h.querySelector<HTMLElement>('.kid-whack-mole')!;
      mole.innerHTML = '';
      h.removeAttribute('data-id');
    });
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
    clear();
    target = ANIMALS[Math.floor(Math.random() * ANIMALS.length)]!;
    const others = shuffle(ANIMALS.filter((a) => a.id !== target!.id)).slice(0, 3);
    const options = shuffle([target, ...others]);
    const spots = shuffle(Array.from({ length: HOLES }, (_, i) => i)).slice(0, 4);
    spots.forEach((spot, i) => {
      const animal = options[i]!;
      const hole = holes[spot]!;
      hole.dataset.id = animal.id;
      hole.querySelector<HTMLElement>('.kid-whack-mole')!.innerHTML = animal.art;
      hole.classList.add('is-up');
    });
    window.setTimeout(sayQuestion, 220);
  };

  const choose = (hole: HTMLElement): void => {
    if (locked || over || !target || !hole.dataset.id) return;
    if (hole.dataset.id === target.id) {
      locked = true;
      hole.classList.add('is-right');
      yay();
      sparkle();
      window.setTimeout(() => {
        if (round >= ROUNDS) finish();
        else nextRound();
      }, 900);
    } else {
      hole.classList.add('is-wrong');
      nope();
      window.setTimeout(() => hole.classList.remove('is-wrong'), 420);
    }
  };

  const finish = (): void => {
    over = true;
    showKidResult(el, {
      stickerId: 'mushroom',
      title: '全都找到啦！',
      sub: '小耳朵真厉害',
      onAgain: () => {
        round = 0;
        over = false;
        nextRound();
      },
      onExit: () => api.onExit(),
    });
  };

  holes.forEach((h) => h.addEventListener('click', () => choose(h)));
  el.querySelector('[data-act="back"]')?.addEventListener('click', () => {
    whoosh();
    api.onExit();
  });
  el.querySelector('[data-act="again"]')?.addEventListener('click', sayQuestion);

  (window as unknown as { __kidWhack?: () => unknown }).__kidWhack = () => ({
    round,
    target: target?.id ?? null,
    holes: holes.map((h) => h.dataset.id ?? null),
  });

  nextRound();

  return {
    el,
    destroy() {
      el.remove();
    },
  };
}
