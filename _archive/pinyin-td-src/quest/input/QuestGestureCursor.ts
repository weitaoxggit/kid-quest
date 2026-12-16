import type { HandFrame } from '../../app/motion/HandTracker';
import { applyErgonomicMap } from './GesturePrimitives';
import type { InputRouter } from './InputRouter';

const DWELL_LARGE = 340;
const DWELL_NORMAL = 420;
const DWELL_SMALL = 560;
const COOLDOWN_MS = 420;
const REARM_PX = 34;
const LOST_MS = 420;
const SMOOTH = 0.88;
const PREDICT_MS = 45;
const DEFAULT_SNAP_RADIUS = 116;

const HAND_CURSOR_SVG = `
  <svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
    <path d="M25 32V15a4 4 0 0 1 8 0v13h2V12a4 4 0 0 1 8 0v16h2V16a4 4 0 0 1 8 0v18c0 11-7 19-17 19h-4c-7 0-12-4-16-11l-4-7a4 4 0 0 1 6.8-4.2L25 36z"
      fill="#fffdf7" stroke="#4a342a" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="37" cy="36" r="4" fill="#ffb938"/>
  </svg>
`;

export interface QuestGestureCursorOptions {
  host: HTMLElement;
  uiRoot: HTMLElement;
  input: InputRouter;
  gain?: number;
  snapRadius?: number;
  onActivate?: (el: HTMLElement, byPinch: boolean) => void;
  onHoverVoice?: (el: HTMLElement) => void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * High-responsiveness toddler gesture cursor:
 * - 92% active crop + adjustable gain + 55ms velocity prediction + 60fps smoothing
 * - Magnetic target snapping & adaptive dwell ring (440/580/760ms)
 * - Fast-motion dwell suppression, 420ms hand-loss grace, pinch click & fist progress bar
 */
export class QuestGestureCursor {
  private readonly el: HTMLDivElement;
  private readonly progress: HTMLDivElement;
  private readonly label: HTMLDivElement;
  private readonly fistBar: HTMLDivElement;
  private readonly toast: HTMLDivElement;

  private pos = { x: 640, y: 360 };
  private target = { x: 640, y: 360 };
  private lastDraw = { x: 640, y: 360 };
  private holdEl: HTMLElement | null = null;
  private holdSince = 0;
  private holdDwell = DWELL_NORMAL;
  private lastActivatedEl: HTMLElement | null = null;
  private needMoveFrom: { x: number; y: number } | null = null;
  private cooldownUntil = 0;
  private lastHandAt = 0;
  private pinchWas = false;
  private visible = false;
  private lastFrame: HandFrame | null = null;
  private targets: HTMLElement[] = [];
  private targetsDirtyAt = 0;
  private raf = 0;
  private toastTimer = 0;
  private gain: number;
  private readonly snapRadius: number;
  private cursorMode: 'menu' | 'scene' = 'menu';
  private missHoldFrames = 0;
  private readonly observer: MutationObserver;
  private readonly unsubFrame: () => void;
  private readonly unsubFist: () => void;
  private destroyed = false;

  constructor(private readonly opts: QuestGestureCursorOptions) {
    this.gain = Math.min(2.4, Math.max(1.0, opts.gain ?? opts.input.getGain()));
    this.snapRadius = Math.min(160, Math.max(60, opts.snapRadius ?? DEFAULT_SNAP_RADIUS));

    const vw = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 720 : 720;
    this.pos = { x: vw / 2, y: vh * 0.56 };
    this.target = { ...this.pos };
    this.lastDraw = { ...this.pos };

    this.el = document.createElement('div');
    this.el.className = 'quest-gesture-cursor';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = `
      <div class="qgc-ring"></div>
      <div class="qgc-progress"></div>
      <div class="qgc-hand">${HAND_CURSOR_SVG}</div>
      <div class="qgc-label">停一下就选中</div>`;
    this.progress = this.el.querySelector('.qgc-progress') as HTMLDivElement;
    this.label = this.el.querySelector('.qgc-label') as HTMLDivElement;
    opts.host.appendChild(this.el);

    this.fistBar = document.createElement('div');
    this.fistBar.className = 'quest-fist-bar';
    this.fistBar.setAttribute('aria-hidden', 'true');
    this.fistBar.innerHTML = `<span>✊ 握拳返回</span><i></i>`;
    opts.host.appendChild(this.fistBar);

    this.toast = document.createElement('div');
    this.toast.className = 'quest-gesture-toast';
    this.toast.setAttribute('aria-live', 'polite');
    this.toast.innerHTML = `<span>✋</span><span class="qgt-msg"></span>`;
    opts.host.appendChild(this.toast);

    this.refreshTargets();
    this.observer = new MutationObserver(() => {
      this.targetsDirtyAt = performance.now();
    });
    this.observer.observe(opts.uiRoot, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'style', 'class'],
    });

    this.unsubFrame = opts.input.on('handFrame', (f) => this.handleFrame(f));
    this.unsubFist = opts.input.on('fistProgress', ({ progress }) => {
      if (progress > 0.02) {
        this.fistBar.style.setProperty('--p', `${Math.round(progress * 100)}%`);
        this.fistBar.classList.add('is-show');
      } else {
        this.fistBar.classList.remove('is-show');
        this.fistBar.style.setProperty('--p', '0%');
      }
    });

    this.raf = requestAnimationFrame(this.tick);
  }

  setGain(gain: number): void {
    if (!Number.isFinite(gain)) return;
    this.gain = Math.min(2.4, Math.max(1.0, gain));
  }

  /**
   * Dual-mode gesture UI isolation:
   * - 'menu': whole cards/buttons snap & dwell quickly (~340-420ms)
   * - 'scene': hides dwell cursor completely inside gameplay to prevent accidental Back triggers.
   */
  setMode(mode: 'menu' | 'scene'): void {
    this.cursorMode = mode;
    if (mode === 'scene') {
      this.hide();
    } else if (this.lastFrame?.present && performance.now() - this.lastHandAt <= LOST_MS) {
      this.show();
    }
  }

  getMode(): 'menu' | 'scene' {
    return this.cursorMode;
  }

  showToast(text: string, ms = 2600): void {
    const msg = this.toast.querySelector('.qgt-msg');
    if (msg) msg.textContent = text;
    this.toast.classList.add('is-show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('is-show'), ms);
  }

  refreshTargets(): void {
    const modal = this.opts.uiRoot.querySelector<HTMLElement>('.quest-modal-backdrop');
    const scope = modal ?? this.opts.uiRoot;
    this.targets = Array.from(
      scope.querySelectorAll<HTMLElement>('button, [data-seed], [data-gesture-target]')
    ).filter((el) => {
      if (el.hasAttribute('disabled')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    });
    this.targetsDirtyAt = 0;
  }

  handleFrame(frame: HandFrame): void {
    if (this.destroyed) return;
    const now = performance.now();
    this.lastFrame = frame;

    if (!frame.present || !frame.palm) {
      this.pinchWas = false;
      if (this.visible && now - this.lastHandAt > LOST_MS) {
        this.hide();
      }
      return;
    }

    if (this.cursorMode === 'scene') {
      if (this.visible) this.hide();
      return;
    }

    this.lastHandAt = now;
    const mapped = applyErgonomicMap(frame.palm.x, frame.palm.y, this.gain, 'menu');
    let sx = mapped.x;
    let sy = mapped.y;

    const speed = Math.hypot(frame.velocity.x, frame.velocity.y);
    if (speed > 0.16) {
      const lead = (PREDICT_MS / 1000) * this.gain;
      sx = clamp01(sx + frame.velocity.x * lead);
      sy = clamp01(sy + frame.velocity.y * lead);
    }

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    this.target.x = sx * vw;
    this.target.y = sy * vh;

    if (!this.visible) {
      this.pos.x = this.target.x;
      this.pos.y = this.target.y;
      this.show();
    }

    if (frame.pinch && !this.pinchWas && now > this.cooldownUntil) {
      this.refreshIfDirty(now);
      const near =
        this.nearestTarget(this.pos.x, this.pos.y, this.snapRadius * 1.25) ??
        this.hitTargetAt(this.pos.x, this.pos.y);
      if (near) {
        this.activate(near, true);
      } else {
        this.flashPress();
      }
    }
    this.pinchWas = frame.pinch;
  }

  private tick = (): void => {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this.tick);
    const now = performance.now();

    if (this.cursorMode === 'scene') {
      if (this.visible) this.hide();
      return;
    }

    if (this.visible && !this.lastFrame?.present && now - this.lastHandAt > LOST_MS) {
      this.hide();
      return;
    }

    this.pos.x += (this.target.x - this.pos.x) * SMOOTH;
    this.pos.y += (this.target.y - this.pos.y) * SMOOTH;

    let drawX = this.pos.x;
    let drawY = this.pos.y;
    let hoverEl: HTMLElement | null = null;
    const speedNow = this.lastFrame
      ? Math.hypot(this.lastFrame.velocity.x, this.lastFrame.velocity.y)
      : 0;

    if (this.visible) {
      this.refreshIfDirty(now);
      const snapped = this.snapPoint(this.pos.x, this.pos.y, speedNow > 0.5 ? 0.45 : 1);
      drawX = snapped.x;
      drawY = snapped.y;
      hoverEl = snapped.el;
    }

    this.el.style.left = `${drawX.toFixed(1)}px`;
    this.el.style.top = `${drawY.toFixed(1)}px`;
    this.lastDraw.x = drawX;
    this.lastDraw.y = drawY;

    if (!this.visible || !this.lastFrame?.present) return;
    if (now <= this.cooldownUntil) return;

    if (speedNow > 0.58) {
      if (this.holdEl) this.clearHold();
      return;
    }

    const el = hoverEl ?? this.hitTargetAt(drawX, drawY);
    if (this.needMoveFrom) {
      const moved = Math.hypot(drawX - this.needMoveFrom.x, drawY - this.needMoveFrom.y);
      if (el === this.lastActivatedEl && moved <= REARM_PX) {
        if (el !== this.holdEl) this.clearHold();
        return;
      }
      if (moved > REARM_PX || el !== this.lastActivatedEl) {
        this.needMoveFrom = null;
      }
    }

    if (el !== this.holdEl) {
      // Allow brief 3-frame micro-tremor outside edge before resetting dwell
      if (!el && this.holdEl && this.missHoldFrames < 3) {
        this.missHoldFrames += 1;
        return;
      }
      this.missHoldFrames = 0;
      this.clearHold();
      if (el) {
        this.holdEl = el;
        this.holdSince = now;
        this.holdDwell = this.dwellFor(el);
        el.classList.add('is-gesture-hover');
        this.el.classList.add('is-dwelling');
        this.progress.style.setProperty('--p', '0%');
        this.label.textContent = '停一下就选中';
        el.dispatchEvent(new CustomEvent('quest:gesture-hover', { bubbles: true }));
        this.opts.onHoverVoice?.(el);
      }
    } else {
      this.missHoldFrames = 0;
    }

    if (this.holdEl) {
      const p = Math.min(1, (now - this.holdSince) / this.holdDwell);
      this.progress.style.setProperty('--p', `${(p * 100).toFixed(1)}%`);
      const leftSec = Math.ceil(((1 - p) * this.holdDwell) / 100) / 10;
      this.label.textContent = p > 0.15 ? `再停 ${leftSec.toFixed(1)} 秒` : '停一下就选中';
      if (p >= 1) {
        this.activate(this.holdEl, false);
      }
    }
  };

  private refreshIfDirty(now: number): void {
    if (this.targetsDirtyAt && now - this.targetsDirtyAt >= 80) {
      this.refreshTargets();
    }
  }

  private dwellFor(el: HTMLElement): number {
    const r = el.getBoundingClientRect();
    const area = r.width * r.height;
    if (area >= 30000) return DWELL_LARGE;
    if (area >= 9000) return DWELL_NORMAL;
    return DWELL_SMALL;
  }

  private asTarget(el: Element | null): HTMLElement | null {
    if (!el) return null;
    const t = el.closest<HTMLElement>('button, [data-seed], [data-gesture-target]');
    if (!t || t.hasAttribute('disabled')) return null;
    const modal = this.opts.uiRoot.querySelector<HTMLElement>('.quest-modal-backdrop');
    if (modal && !modal.contains(t)) return null;
    if (!this.opts.uiRoot.contains(t)) return null;
    const r = t.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) return null;
    return t;
  }

  private hitTargetAt(x: number, y: number): HTMLElement | null {
    if (typeof document.elementFromPoint !== 'function') return null;
    return this.asTarget(document.elementFromPoint(x, y));
  }

  private snapPoint(
    x: number,
    y: number,
    strengthScale = 1
  ): { x: number; y: number; el: HTMLElement | null } {
    let best: HTMLElement | null = null;
    let bestD = Infinity;
    let bestCenter = { x, y };

    for (const el of this.targets) {
      if (!el.isConnected || el.hasAttribute('disabled')) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      const d = inside ? 0 : Math.hypot(x - cx, y - cy) - Math.max(r.width, r.height) / 2;
      if (d < bestD && (inside || d < this.snapRadius)) {
        bestD = d;
        best = el;
        bestCenter = { x: cx, y: cy };
      }
    }

    if (!best) return { x, y, el: null };
    const r = best.getBoundingClientRect();
    const base = r.width >= 200 ? 0.24 : 0.44;
    const strength = base * strengthScale;
    return {
      x: x + (bestCenter.x - x) * strength,
      y: y + (bestCenter.y - y) * strength,
      el: best,
    };
  }

  private nearestTarget(x: number, y: number, radius: number): HTMLElement | null {
    let best: HTMLElement | null = null;
    let bestD = radius;
    for (const el of this.targets) {
      if (!el.isConnected || el.hasAttribute('disabled')) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const d = Math.hypot(x - cx, y - cy) - Math.min(r.width, r.height) * 0.3;
      if (d < bestD) {
        bestD = d;
        best = el;
      }
    }
    return best;
  }

  private activate(el: HTMLElement, byPinch: boolean): void {
    this.clearHold();
    this.cooldownUntil = performance.now() + COOLDOWN_MS;
    this.lastActivatedEl = el;
    this.needMoveFrom = { x: this.lastDraw.x, y: this.lastDraw.y };

    el.classList.add('is-gesture-pressed');
    window.setTimeout(() => el.classList.remove('is-gesture-pressed'), 240);
    this.el.classList.add('is-pinch');
    window.setTimeout(() => this.el.classList.remove('is-pinch'), 200);

    this.opts.onActivate?.(el, byPinch);
    el.click();
    if (byPinch) this.label.textContent = '👌 选中啦';
  }

  private flashPress(): void {
    this.el.classList.add('is-pinch');
    window.setTimeout(() => this.el.classList.remove('is-pinch'), 170);
  }

  private clearHold(): void {
    if (this.holdEl) {
      this.holdEl.classList.remove('is-gesture-hover');
      this.holdEl = null;
    }
    this.holdSince = 0;
    this.el.classList.remove('is-dwelling');
    this.progress.style.setProperty('--p', '0%');
    this.label.textContent = '停一下就选中';
  }

  private show(): void {
    this.visible = true;
    this.el.classList.add('is-visible');
    this.refreshTargets();
  }

  private hide(): void {
    this.visible = false;
    this.el.classList.remove('is-visible');
    this.clearHold();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.toastTimer);
    this.clearHold();
    this.unsubFrame();
    this.unsubFist();
    this.observer.disconnect();
    this.el.remove();
    this.fistBar.remove();
    this.toast.remove();
  }
}
