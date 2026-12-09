/**
 * 豆豆：开源矢量角色（Kenney Toon Characters, CC0）。
 * 站立 / 欢呼两张姿势；说话、跳跃、摇晃用整体动效，外部 API 保持不变。
 */
const BASE = import.meta.env.BASE_URL;
const IDLE = `${BASE}assets/images/characters/doudou-idle.svg`;
const CHEER = `${BASE}assets/images/characters/doudou-cheer.svg`;
const JUMP = `${BASE}assets/images/characters/doudou-jump.svg`;

export type Mood = 'happy' | 'curious' | 'sad' | 'sleepy' | 'celebrate';

/** 返回豆豆的标记（无文字、无 emoji） */
export function mascotArt(cls = ''): string {
  return `<div class="mascot ${cls}" role="img" aria-label="豆豆">
    <img class="mascot-img" src="${IDLE}" alt="" draggable="false" />
    <img class="mascot-cheer" src="${CHEER}" alt="" draggable="false" />
    <img class="mascot-jump" src="${JUMP}" alt="" draggable="false" />
  </div>`;
}

export class Mascot {
  readonly el: HTMLElement;
  private talking = false;
  private disposeTimers: number[] = [];
  private disposed = false;

  constructor(host: HTMLElement, cls = '') {
    host.innerHTML = mascotArt(cls);
    this.el = host.querySelector<HTMLElement>('.mascot')!;
    this.el.dataset.mood = 'happy';
  }

  setMood(mood: Mood): void {
    this.el.dataset.mood = mood;
  }

  /** 眼睛跟随改成整体轻微倾斜，保留同样的调用方式 */
  lookAt(x: number, y: number, cx = 960, cy = 540): void {
    const dx = Math.max(-1, Math.min(1, (x - cx) / 700));
    this.el.style.setProperty('--look-tilt', `${(dx * 3).toFixed(2)}deg`);
  }

  talk(): void {
    if (this.talking) return;
    this.talking = true;
    this.el.classList.add('is-talking');
  }

  stopTalk(): void {
    this.talking = false;
    this.el.classList.remove('is-talking');
  }

  blink(): void {
    this.flash('is-blinking', 130);
  }

  cheer(): void {
    this.flash('is-cheering', 900);
  }

  shake(): void {
    this.flash('is-shaking', 460);
  }

  jumpTo(): void {
    this.flash('is-jumping', 620);
  }

  private flash(cls: string, ms: number): void {
    this.el.classList.remove(cls);
    void this.el.getBoundingClientRect();
    this.el.classList.add(cls);
    this.disposeTimers.push(
      window.setTimeout(() => {
        if (!this.disposed) this.el.classList.remove(cls);
      }, ms)
    );
  }

  destroy(): void {
    this.disposed = true;
    this.talking = false;
    this.disposeTimers.forEach((t) => window.clearTimeout(t));
    this.disposeTimers = [];
    this.el.remove();
  }
}
