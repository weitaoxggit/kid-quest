/** 咕噜：Scratch 官方角色库的 Giga（CC BY-SA 2.0），三态切换。 */
const BASE = import.meta.env.BASE_URL;
const IDLE = `${BASE}assets/images/characters/gulu-idle.svg`;
const HAPPY = `${BASE}assets/images/characters/gulu-happy.svg`;
const OPEN = `${BASE}assets/images/characters/gulu-open.svg`;

export type MonsterMood = 'idle' | 'hungry' | 'love' | 'sleepy';

export function monsterArt(): string {
  return `<div class="monster" role="img" aria-label="咕噜">
    <img class="monster-img" src="${IDLE}" alt="" draggable="false" />
    <img class="monster-happy" src="${HAPPY}" alt="" draggable="false" />
    <img class="monster-open" src="${OPEN}" alt="" draggable="false" />
  </div>`;
}

export class Monster {
  readonly el: HTMLElement;
  private timers: number[] = [];

  constructor(host: HTMLElement) {
    host.innerHTML = monsterArt();
    this.el = host.querySelector<HTMLElement>('.monster')!;
    this.el.dataset.mouth = 'closed';
    this.el.dataset.mood = 'idle';
  }

  rumble(): void {
    this.el.dataset.mood = 'hungry';
    this.flash('is-rumbling', 780);
  }

  openMouth(): void {
    this.el.dataset.mouth = 'open';
  }

  closeMouth(): void {
    this.el.dataset.mouth = 'closed';
  }

  chew(): void {
    this.openMouth();
    this.flash('is-chewing', 700);
    this.later(() => this.closeMouth(), 720);
  }

  love(): void {
    this.el.dataset.mood = 'love';
    this.flash('is-happy', 900);
  }

  sad(): void {
    this.el.dataset.mood = 'idle';
    this.later(() => this.el.classList.remove('is-sad'), 600);
    this.el.classList.add('is-sad');
  }

  reset(): void {
    this.el.dataset.mood = 'idle';
    this.el.dataset.mouth = 'closed';
    this.el.classList.remove('is-rumbling', 'is-chewing', 'is-happy', 'is-sad');
  }

  private flash(cls: string, ms: number): void {
    this.el.classList.remove(cls);
    void this.el.getBoundingClientRect();
    this.el.classList.add(cls);
    this.later(() => this.el.classList.remove(cls), ms);
  }

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  destroy(): void {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    this.el.remove();
  }
}
