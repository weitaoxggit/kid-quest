/**
 * Storybook Iris/Cloud Wipe Scene Transition (inspired by pixijs/open-games MaskTransition).
 * Wraps scene swaps in a silky 340ms circular iris reveal so entering levels or switching islands
 * feels like a commercial kids' game rather than an instant DOM page jump.
 */
export class MaskTransition {
  private readonly host: HTMLElement;
  private overlay: HTMLDivElement | null = null;
  private activeTimer = 0;

  constructor(host: HTMLElement) {
    this.host = host;
  }

  public play(onSwap: () => void, accentColor = '#FFF3D1'): void {
    // Skip animation delay in jsdom / reduced-motion environments
    const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (isJsdom || reduced) {
      onSwap();
      return;
    }

    this.clear();

    const el = document.createElement('div');
    el.className = 'v3-mask-transition';
    el.style.setProperty('--mask-color', accentColor);
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="v3-mask-iris"></div>`;
    this.host.appendChild(el);
    this.overlay = el;

    // Force reflow then close iris
    void el.offsetWidth;
    el.classList.add('is-closing');

    this.activeTimer = window.setTimeout(() => {
      onSwap();
      el.classList.remove('is-closing');
      el.classList.add('is-opening');
      this.activeTimer = window.setTimeout(() => {
        this.clear();
      }, 280);
    }, 170);
  }

  public clear(): void {
    if (this.activeTimer) {
      window.clearTimeout(this.activeTimer);
      this.activeTimer = 0;
    }
    this.overlay?.remove();
    this.overlay = null;
  }

  public destroy(): void {
    this.clear();
  }
}
