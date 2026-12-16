/**
 * 手势光标：把掌心位置映射为屏幕光标，悬停即选，捏合即点。
 *
 * 针对"移动累、不灵敏"的重做：
 * - 增益 1.5：手臂小幅移动就能覆盖全屏，不再需要大幅甩手；
 * - 55ms 速度预测：快速移动时光标提前到位，抵消摄像头+模型延迟；
 * - 磁吸：靠近可点目标时自动吸附，孩子不用"对得很准"；
 * - 停留时间按目标大小自适应（大卡片 0.52s，小按钮 0.9s），不再是死板 1 秒；
 * - 捏合即点 + 最近目标优先，捏歪一点也能中；
 * - 快速左右甩手 = 切换/翻页；握拳 1.1 秒 = 返回。
 */
import type { HandFrame } from './HandTracker';

/** 大/小目标的停留时间 */
const DWELL_LARGE = 440;
const DWELL_NORMAL = 580;
const DWELL_SMALL = 760;
const COOLDOWN = 460;
const REARM_PX = 34;
/** 丢手后光标保留多久（避免一帧丢失就闪没） */
const LOST_MS = 420;
/** 光标跟随目标的平滑系数（每帧） */
const SMOOTH = 0.7;
/** 位置预测时长（毫秒） */
const PREDICT_MS = 55;
/** 屏幕映射增益：1.5 = 手移动画面的 1/1.5 就够到全屏 */
const DEFAULT_GAIN = 1.7;
/** 磁吸半径与强度 */
const SNAP_RADIUS = 108;
const SNAP_STRENGTH = 0.42;
/** 甩手判定 */
const SWIPE_MIN_RATIO = 0.14;
const SWIPE_WINDOW = 340;
const SWIPE_COOLDOWN = 620;
/** 握拳返回 */
const FIST_HOLD_MS = 1100;

export interface GestureCursorOptions {
  /** 光标与提示挂载的容器 */
  layer: HTMLElement;
  /** 摄像头预览容器（由外部放入页面） */
  preview?: HTMLElement;
  /** 点击摄像头预览的关闭按钮 */
  onClosePreview?: () => void;
  /** 触发目标（便于外部做音效/统计） */
  onActivate?: (el: HTMLElement) => void;
  /** 灵敏度：1.0 保守，1.5 默认，2.0 激进 */
  gain?: number;
  /** 停留时间倍率（越小越灵敏） */
  dwellScale?: number;
  /** 磁吸半径（px） */
  snapRadius?: number;
}

type SwipeDir = 'left' | 'right' | 'up' | 'down';

export class GestureCursor {
  private el: HTMLDivElement;
  private ring: HTMLDivElement;
  private progress: HTMLDivElement;
  private label: HTMLDivElement;
  private toast: HTMLDivElement;
  private fistBar: HTMLDivElement;

  private pos = { x: window.innerWidth / 2, y: window.innerHeight * 0.58 };
  private target = { x: window.innerWidth / 2, y: window.innerHeight * 0.58 };
  /** 实际绘制位置（含磁吸），派发给画布时用它 */
  private lastDraw = { x: window.innerWidth / 2, y: window.innerHeight * 0.58 };
  private holdEl: HTMLElement | null = null;
  private holdSince = 0;
  private holdDwell = DWELL_NORMAL;
  private cooldownUntil = 0;
  private lastHandAt = 0;
  private pinchWas = false;
  private fistSince = 0;
  private fistFired = false;
  private visible = false;
  private raf = 0;
  private toastTimer = 0;
  private needMoveFrom: { x: number; y: number } | null = null;
  private lastFrame: HandFrame | null = null;
  private swipeSamples: Array<{ x: number; y: number; at: number }> = [];
  private swipeCooldownUntil = 0;
  private targets: HTMLElement[] = [];
  private targetsDirtyAt = 0;
  private observer: MutationObserver | null = null;
  private audioCtx: AudioContext | null = null;
  private gain: number;
  private dwellScale: number;
  private snapRadius: number;

  constructor(private readonly opts: GestureCursorOptions) {
    this.gain = Math.min(2.4, Math.max(1, opts.gain ?? DEFAULT_GAIN));
    this.dwellScale = Math.min(1.6, Math.max(0.6, opts.dwellScale ?? 1));
    this.snapRadius = Math.min(160, Math.max(60, opts.snapRadius ?? SNAP_RADIUS));

    this.el = document.createElement('div');
    this.el.className = 'hand-cursor';
    this.el.innerHTML = `
      <div class="hc-ring"></div>
      <div class="hc-progress"></div>
      <div class="hc-dot"></div>
      <div class="hc-label">停一下，就选中啦</div>`;
    this.ring = this.el.querySelector('.hc-ring') as HTMLDivElement;
    this.progress = this.el.querySelector('.hc-progress') as HTMLDivElement;
    this.label = this.el.querySelector('.hc-label') as HTMLDivElement;
    this.el.setAttribute('aria-hidden', 'true');
    opts.layer.appendChild(this.el);

    this.toast = document.createElement('div');
    this.toast.className = 'gesture-toast';
    this.toast.innerHTML = `<span>✋</span><span class="t-msg"></span>`;
    opts.layer.appendChild(this.toast);

    this.fistBar = document.createElement('div');
    this.fistBar.className = 'fist-bar';
    this.fistBar.innerHTML = `<span>握拳返回</span><i></i>`;
    opts.layer.appendChild(this.fistBar);

    if (opts.preview) {
      const close = document.createElement('button');
      close.className = 'cam-close';
      close.type = 'button';
      close.setAttribute('aria-label', '关闭摄像头');
      close.textContent = '✕';
      close.addEventListener('click', () => this.opts.onClosePreview?.());
      opts.preview.appendChild(close);
      opts.preview.classList.add('is-hidden');
    }

    this.refreshTargets();
    this.observer = new MutationObserver(() => {
      // 合并 DOM 变更，避免每次 render 都全量扫描
      this.targetsDirtyAt = performance.now();
    });
    // legacy 在 #app，豆豆岛在 #kid-root；两边都要观察，动态生成的盘子才能进目标列表
    const roots = [document.getElementById('kid-root'), document.getElementById('app')].filter(
      (el): el is HTMLElement => !!el
    );
    if (!roots.length) roots.push(document.body);
    roots.forEach((root) =>
      this.observer!.observe(root, {
        childList: true,
        subtree: true,
      })
    );

    this.raf = requestAnimationFrame(this.tick);
  }

  setGain(gain: number): void {
    this.gain = Math.min(2.2, Math.max(1, gain));
  }

  /** 每帧从 HandTracker 喂入 */
  handleFrame(frame: HandFrame): void {
    const now = performance.now();
    this.lastFrame = frame;
    if (this.opts.preview) this.opts.preview.classList.remove('is-hidden');
    if (!frame.present || !frame.palm) {
      if (this.visible && now - this.lastHandAt > LOST_MS) this.hide();
      return;
    }
    this.lastHandAt = now;

    // 映射区放大到画面 92%：同样的手部移动覆盖更大屏幕
    const nx = clamp01((frame.palm.x - 0.04) / 0.92);
    const ny = clamp01((frame.palm.y - 0.05) / 0.9);
    let sx = 0.5 + (nx - 0.5) * this.gain;
    let sy = 0.5 + (ny - 0.5) * this.gain;
    sx = clamp01(sx);
    sy = clamp01(sy);

    // 速度预测：只对真实快速移动生效，避免静止时漂移
    const speed = Math.hypot(frame.velocity.x, frame.velocity.y);
    if (speed > 0.18) {
      const lead = (PREDICT_MS / 1000) * this.gain;
      sx = clamp01(sx + frame.velocity.x * lead);
      sy = clamp01(sy + frame.velocity.y * lead);
    }

    this.target.x = sx * window.innerWidth;
    this.target.y = sy * window.innerHeight;

    if (!this.visible) this.show();

    // 捏合沿：立即选中
    if (frame.pinch && !this.pinchWas && now > this.cooldownUntil) {
      const near = this.nearestTarget(this.pos.x, this.pos.y, this.snapRadius * 1.25);
      if (near) this.activate(near, true);
      else {
        const el = this.hitTarget();
        if (el) this.activate(el, true);
        else this.flashPress();
      }
    }
    this.pinchWas = frame.pinch;

    // 握拳 1.1 秒 = 返回
    if (frame.fist) {
      if (!this.fistSince) this.fistSince = now;
      const p = Math.min(1, (now - this.fistSince) / FIST_HOLD_MS);
      this.fistBar.style.setProperty('--p', `${(p * 100).toFixed(0)}%`);
      this.fistBar.classList.add('is-show');
      if (p >= 1 && !this.fistFired) {
        this.fistFired = true;
        this.beep(300, 0.12);
        window.dispatchEvent(new CustomEvent('kidquest:gesture-back'));
      }
      if (p >= 1) {
        this.fistSince = now;
        this.fistBar.classList.remove('is-show');
      }
    } else {
      this.fistSince = 0;
      this.fistFired = false;
      this.fistBar.classList.remove('is-show');
    }
  }

  private tick = (): void => {
    this.raf = requestAnimationFrame(this.tick);
    const now = performance.now();

    // 平滑跟随（比旧版更跟手；配合预测已足够稳）
    this.pos.x += (this.target.x - this.pos.x) * SMOOTH;
    this.pos.y += (this.target.y - this.pos.y) * SMOOTH;

    // 磁吸：靠近目标时把光标拉过去；快速掠过时减弱，避免"被拽走"
    let drawX = this.pos.x;
    let drawY = this.pos.y;
    let hoverEl: HTMLElement | null = null;
    const speedNow = this.lastFrame
      ? Math.hypot(this.lastFrame.velocity.x, this.lastFrame.velocity.y)
      : 0;
    if (this.visible) {
      this.maybeRefreshTargets(now);
      const snapped = this.snapPoint(this.pos.x, this.pos.y, speedNow > 0.5 ? 0.45 : 1);
      drawX = snapped.x;
      drawY = snapped.y;
      hoverEl = snapped.el;
    }

    this.el.style.transform = `translate3d(${drawX.toFixed(1)}px, ${drawY.toFixed(1)}px, 0)`;
    this.lastDraw.x = drawX;
    this.lastDraw.y = drawY;

    if (!this.visible) return;

    // 甩手：不是拖拽，是"刷"一下换一个
    this.detectSwipe(now);

    if (now <= this.cooldownUntil) return;

    // 手还在快速移动时不计时：只有"停一下"才算选中，避免路过卡片就误触
    if (speedNow > 0.5) {
      if (this.holdEl) this.clearHold();
      return;
    }

    // 画布内：点击后必须移动一段距离，避免原地连续种/铲
    if (this.needMoveFrom) {
      const dx = drawX - this.needMoveFrom.x;
      const dy = drawY - this.needMoveFrom.y;
      if (Math.hypot(dx, dy) > REARM_PX) this.needMoveFrom = null;
      else {
        if (hoverEl !== this.holdEl) this.clearHold();
        return;
      }
    }

    // 磁吸命中优先，其次 elementFromPoint
    let el = hoverEl;
    if (!el) {
      const hit = document.elementFromPoint(drawX, drawY);
      el = this.asTarget(hit);
    }

    if (el !== this.holdEl) {
      this.clearHold();
      if (el) {
        this.holdEl = el;
        this.holdSince = now;
        this.holdDwell = this.dwellFor(el);
        el.classList.add('gesture-focus');
        this.el.classList.add('is-dwelling');
        this.el.style.setProperty('--p', '0%');
        this.beep(880, 0.05);
        // 塔防等画布场景需要实时预览"会种在哪一格"
        if (el.tagName === 'CANVAS') {
          this.dispatchCanvas('kidquest:gesture-move', drawX, drawY);
        }
      }
    }

    if (this.holdEl) {
      if (this.holdEl.tagName === 'CANVAS') {
        this.dispatchCanvas('kidquest:gesture-move', drawX, drawY);
      }
      const p = Math.min(1, (now - this.holdSince) / this.holdDwell);
      this.progress.style.setProperty('--p', `${(p * 100).toFixed(1)}%`);
      const left = Math.ceil(((1 - p) * this.holdDwell) / 100) / 10;
      this.label.textContent = p > 0.15 ? `再停 ${left.toFixed(1)} 秒` : '停一下，就选中啦';
      if (p >= 1) this.activate(this.holdEl, false);
    }
  };

  private dwellFor(el: HTMLElement): number {
    const r = el.getBoundingClientRect();
    const area = r.width * r.height;
    if (el.tagName === 'CANVAS') return DWELL_LARGE * this.dwellScale;
    if (area >= 30000) return DWELL_LARGE * this.dwellScale;
    if (area >= 9000) return DWELL_NORMAL * this.dwellScale;
    return DWELL_SMALL * this.dwellScale;
  }

  private asTarget(el: Element | null): HTMLElement | null {
    if (!el) return null;
    if (el.tagName === 'CANVAS') return el as HTMLElement;
    // 显式标注优先；豆豆岛里动态生成的盘子/形状块没有标注，也要能被手势选中
    const t =
      el.closest<HTMLElement>('[data-gesture-target]') ??
      el.closest<HTMLElement>('#kid-root button');
    if (!t) return null;
    if (t.hasAttribute('disabled')) return null;
    const r = t.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return t;
  }

  private hitTarget(): HTMLElement | null {
    return this.asTarget(document.elementFromPoint(this.pos.x, this.pos.y));
  }

  private maybeRefreshTargets(now: number): void {
    if (this.targetsDirtyAt && now - this.targetsDirtyAt > 120) {
      this.targetsDirtyAt = 0;
      this.refreshTargets();
    }
  }

  private refreshTargets(): void {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-gesture-target], #kid-root button'
      )
    ).filter((el) => {
      if (el.hasAttribute('disabled')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    });
    const canvas = document.querySelector<HTMLElement>('#game-container.is-active canvas');
    this.targets = canvas ? [...nodes, canvas] : nodes;
  }

  /** 找出半径内最近的目标；返回屏幕坐标与目标元素 */
  private snapPoint(
    x: number,
    y: number,
    strengthScale = 1
  ): { x: number; y: number; el: HTMLElement | null } {
    let best: HTMLElement | null = null;
    let bestD = Infinity;
    let bestCenter = { x, y };
    for (const el of this.targets) {
      if (el.tagName === 'CANVAS') continue; // 画布内部由场景自己吸附格子
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      // 点在目标内：磁吸到几何中心，但保留 40% 的手部位移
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
    // 大卡片只轻微吸附（否则会在卡片间"跳"），小按钮吸得更紧
    const base = r.width >= 240 ? 0.24 : 0.44;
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
      if (el.tagName === 'CANVAS') continue;
      const r = el.getBoundingClientRect();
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

  private detectSwipe(now: number): void {
    if (now < this.swipeCooldownUntil) return;
    const speed = this.lastFrame
      ? Math.hypot(this.lastFrame.velocity.x, this.lastFrame.velocity.y)
      : 0;
    if (speed < 0.55) {
      this.swipeSamples.length = 0;
      return;
    }
    this.swipeSamples.push({ x: this.target.x, y: this.target.y, at: now });
    while (this.swipeSamples.length && now - this.swipeSamples[0]!.at > SWIPE_WINDOW) {
      this.swipeSamples.shift();
    }
    if (this.swipeSamples.length < 4) return;
    const first = this.swipeSamples[0]!;
    const last = this.swipeSamples[this.swipeSamples.length - 1]!;
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    const w = window.innerWidth;
    const h = window.innerHeight;
    let dir: SwipeDir | null = null;
    if (Math.abs(dx) > w * SWIPE_MIN_RATIO && Math.abs(dx) > Math.abs(dy) * 1.1) {
      dir = dx > 0 ? 'right' : 'left';
    } else if (Math.abs(dy) > h * SWIPE_MIN_RATIO && Math.abs(dy) > Math.abs(dx) * 1.1) {
      dir = dy > 0 ? 'down' : 'up';
    }
    if (!dir) return;
    // 起点在目标上时不当作甩手，避免"移向隔壁卡片"被误判
    if (this.holdEl) return;
    this.swipeSamples.length = 0;
    this.swipeCooldownUntil = now + SWIPE_COOLDOWN;
    this.beep(520, 0.06);
    window.dispatchEvent(new CustomEvent('kidquest:gesture-swipe', { detail: { dir } }));
  }

  private dispatchCanvas(type: string, x: number, y: number): void {
    window.dispatchEvent(new CustomEvent(type, { detail: { x, y } }));
  }

  private activate(el: HTMLElement, byPinch: boolean): void {
    this.opts.onActivate?.(el);
    this.clearHold();
    this.cooldownUntil = performance.now() + COOLDOWN;
    el.classList.add('gesture-pressed');
    window.setTimeout(() => el.classList.remove('gesture-pressed'), 240);
    this.el.classList.add('is-pressed');
    this.ring.style.transform = 'scale(0.72)';
    window.setTimeout(() => {
      this.el.classList.remove('is-pressed');
      this.ring.style.transform = '';
    }, 170);
    this.beep(byPinch ? 1040 : 760, 0.09);

    if (el.tagName === 'CANVAS') {
      window.dispatchEvent(
        new CustomEvent('kidquest:gesture-tap', {
          detail: { x: this.lastDraw.x, y: this.lastDraw.y },
        })
      );
      this.needMoveFrom = { x: this.lastDraw.x, y: this.lastDraw.y };
    } else {
      el.click();
    }
    if (byPinch) this.showToast('👌 选中啦', 1400);
  }

  private flashPress(): void {
    this.el.classList.add('is-pressed');
    window.setTimeout(() => this.el.classList.remove('is-pressed'), 170);
    this.beep(420, 0.05);
  }

  private clearHold(): void {
    if (this.holdEl) {
      this.holdEl.classList.remove('gesture-focus');
      this.holdEl = null;
    }
    this.holdSince = 0;
    this.el.classList.remove('is-dwelling');
    this.progress.style.setProperty('--p', '0%');
  }

  private show(): void {
    this.visible = true;
    this.el.classList.add('is-visible');
    this.showToast('✋ 把手放进画面，靠近大按钮停一下', 3200);
  }

  private hide(): void {
    this.visible = false;
    this.el.classList.remove('is-visible');
    this.clearHold();
    this.fistBar.classList.remove('is-show');
  }

  private beep(freq: number, volume: number): void {
    try {
      if (!this.audioCtx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.audioCtx = new Ctor();
      }
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    } catch {
      /* 音效失败不影响操作 */
    }
  }

  showToast(text: string, ms = 2600): void {
    const msg = this.toast.querySelector('.t-msg');
    if (msg) msg.textContent = text;
    this.toast.classList.add('is-show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('is-show'), ms);
  }

  /** 外部（引导层）可临时高亮一个目标 */
  focusTarget(el: HTMLElement | null): void {
    this.targets.forEach((t) => t.classList.remove('gesture-guide'));
    if (el) el.classList.add('gesture-guide');
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.toastTimer);
    this.clearHold();
    this.observer?.disconnect();
    this.observer = null;
    this.el.remove();
    this.toast.remove();
    this.fistBar.remove();
    try {
      void this.audioCtx?.close();
    } catch {
      /* ignore */
    }
    this.audioCtx = null;
  }
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** 摄像头预览容器（只在需要时插入 DOM） */
export function createCamPreview(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'cam-preview is-hidden';
  el.setAttribute('aria-hidden', 'true');
  return el;
}
