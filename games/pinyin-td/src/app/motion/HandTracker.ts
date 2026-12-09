/**
 * 摄像头手势追踪（MediaPipe HandLandmarker）
 *
 * 相对上一版的关键改动：
 * - 指针点从"5 点平均"改为中指根（landmark 9）：单点更稳、无平均延迟；
 * - 原始坐标先过 1€ 滤波：静止不抖、快速移动不拖；
 * - 输出速度，供光标做 60ms 预测补偿；
 * - 额外识别握拳/张开，给"返回/取消"多一条非精确路径；
 * - 摄像头 960×540（低配自动降级），失败只回调状态，永不抛到游戏。
 */
import type { HandLandmarker } from '@mediapipe/tasks-vision';

export type TrackerState = 'idle' | 'loading' | 'ready' | 'error';

export interface HandFrame {
  present: boolean;
  /** 掌心（中指根）位置，已镜像（0=屏幕左, 1=屏幕右），已滤波 */
  palm: { x: number; y: number } | null;
  /** 食指尖，已镜像、已滤波；用于"指哪打哪"的精细指向 */
  pointer: { x: number; y: number } | null;
  /** 捏合（带滞回） */
  pinch: boolean;
  pinchRatio: number;
  /** 握拳（带滞回） */
  fist: boolean;
  /** 张开手掌（带滞回） */
  open: boolean;
  /** 归一化速度（1/秒），用于预测 */
  velocity: { x: number; y: number };
  /** 手掌在画面中的相对尺寸，用于远近提示 */
  scale: number;
  /** 21 个已镜像归一化关键点（供比手指等原生手势使用） */
  landmarks?: ReadonlyArray<{ x: number; y: number }>;
}

export interface TrackerCallbacks {
  onFrame: (frame: HandFrame) => void;
  onState: (state: TrackerState, message?: string) => void;
}

export interface HandTrackerOptions {
  /** 摄像头预览容器；传入则显示画面与手部光点 */
  preview?: HTMLElement;
  /** 低配设备：用更小的采集分辨率 */
  lowPower?: boolean;
  /** 推理帧率上限（低配模式默认 15fps，即 >= 66ms 间隔） */
  fpsCap?: number;
}

const PINCH_DOWN = 0.38;
const PINCH_UP = 0.56;
const FIST_ENTER = 0.82;
const FIST_EXIT = 1.02;
const FRAME_CARRY_MS = 140;

/** 1€ 滤波器：速度越大截止频率越高，兼顾"静止不抖"和"快动不拖" */
class LowPass {
  private y = 0;
  private initialized = false;
  filter(x: number, alpha: number): number {
    if (!this.initialized) {
      this.y = x;
      this.initialized = true;
      return x;
    }
    this.y = alpha * x + (1 - alpha) * this.y;
    return this.y;
  }
  get value(): number {
    return this.y;
  }
}

class OneEuro {
  private xf = new LowPass();
  private dxf = new LowPass();
  private lastX = 0;
  private lastT = 0;
  constructor(
    private minCutoff = 2.6,
    private beta = 26.0,
    private dCutoff = 1.2
  ) {}

  setParams(minCutoff: number, beta: number, dCutoff = 1.2): void {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  private alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x: number, t: number): number {
    if (!this.lastT) {
      this.lastT = t;
      this.lastX = x;
      return this.xf.filter(x, 1);
    }
    const dt = Math.max(1 / 240, t - this.lastT);
    this.lastT = t;
    const dx = (x - this.lastX) / dt;
    this.lastX = x;
    const edx = this.dxf.filter(dx, this.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xf.filter(x, this.alpha(cutoff, dt));
  }

  get derivative(): number {
    return this.dxf.value;
  }

  reset(): void {
    this.xf = new LowPass();
    this.dxf = new LowPass();
    this.lastT = 0;
    this.lastX = 0;
  }
}

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private overlay: HTMLCanvasElement | null = null;
  private raf = 0;
  private lastVideoTime = -1;
  private pinchHeld = false;
  private fistHeld = false;
  private openHeld = false;
  private running = false;
  private state: TrackerState = 'idle';
  private filterX = new OneEuro(2.6, 26.0, 1.2);
  private filterY = new OneEuro(2.6, 26.0, 1.2);
  private filterPX = new OneEuro(2.8, 28.0, 1.2);
  private filterPY = new OneEuro(2.8, 28.0, 1.2);
  private lastScale = 0.1;
  private lastInferAt: number | null = null;
  private startToken = 0;
  private pinchConfirmFrames = 0;
  private lastValidAt = 0;
  private lastValidFrame: HandFrame | null = null;
  private missedFrames = 0;

  constructor(
    private readonly cbs: TrackerCallbacks,
    private readonly opts: HandTrackerOptions = {}
  ) {}

  setResponsiveness(mode: 'menu' | 'scene'): void {
    if (mode === 'scene') {
      this.filterX.setParams(3.0, 30.0, 1.2);
      this.filterY.setParams(3.0, 30.0, 1.2);
      this.filterPX.setParams(3.2, 32.0, 1.2);
      this.filterPY.setParams(3.2, 32.0, 1.2);
    } else {
      this.filterX.setParams(2.2, 18.0, 1.1);
      this.filterY.setParams(2.2, 18.0, 1.1);
      this.filterPX.setParams(2.4, 22.0, 1.1);
      this.filterPY.setParams(2.4, 22.0, 1.1);
    }
  }

  getState(): TrackerState {
    return this.state;
  }

  private setState(state: TrackerState, message?: string): void {
    this.state = state;
    this.cbs.onState(state, message);
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const token = ++this.startToken;
    this.setState('loading');

    const isCancelled = () => !this.running || token !== this.startToken;
    let acquiredStream: MediaStream | null = null;
    let createdLandmarker: HandLandmarker | null = null;

    const cleanupPartial = () => {
      try {
        acquiredStream?.getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
      acquiredStream = null;
      try {
        createdLandmarker?.close();
      } catch {
        /* ignore */
      }
      createdLandmarker = null;
    };

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('当前环境不支持摄像头');
      }
      const width = this.opts.lowPower ? 480 : 640;
      const height = this.opts.lowPower ? 360 : 480;
      acquiredStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: width },
          height: { ideal: height },
          frameRate: { ideal: 30, max: 30 },
          facingMode: 'user',
        },
        audio: false,
      });
      if (isCancelled()) {
        cleanupPartial();
        return;
      }
      this.stream = acquiredStream;

      this.video = document.createElement('video');
      this.video.playsInline = true;
      this.video.muted = true;
      this.video.autoplay = true;
      this.video.srcObject = this.stream;
      await this.video.play();
      if (isCancelled()) {
        cleanupPartial();
        return;
      }

      if (this.opts.preview) this.mountPreview();

      const { FilesetResolver, HandLandmarker: HandLandmarkerFactory } = await import(
        '@mediapipe/tasks-vision'
      );
      if (isCancelled()) {
        cleanupPartial();
        return;
      }

      const base = `${import.meta.env.BASE_URL}mediapipe/`;
      const vision = await FilesetResolver.forVisionTasks(`${base}wasm`);
      if (isCancelled()) {
        cleanupPartial();
        return;
      }

      const makeOptions = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: {
          modelAssetPath: `${base}models/hand_landmarker.task`,
          delegate,
        },
        runningMode: 'VIDEO' as const,
        numHands: 1,
        minHandDetectionConfidence: 0.4,
        minHandPresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      });
      try {
        createdLandmarker = await HandLandmarkerFactory.createFromOptions(vision, makeOptions('GPU'));
      } catch {
        if (isCancelled()) {
          cleanupPartial();
          return;
        }
        // 老显卡/远程桌面等场景 GPU 委托不可用：退回 CPU
        createdLandmarker = await HandLandmarkerFactory.createFromOptions(vision, makeOptions('CPU'));
      }
      if (isCancelled()) {
        cleanupPartial();
        return;
      }

      this.landmarker = createdLandmarker;
      this.setState('ready');
      this.loop();
    } catch (err) {
      cleanupPartial();
      if (isCancelled()) return;
      const name = (err as { name?: string })?.name ?? '';
      const message =
        name === 'NotAllowedError'
          ? '摄像头权限被拒绝，点按也能玩'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? '没找到摄像头，点按也能玩'
            : '手势组件启动失败，点按也能玩';
      this.setState('error', message);
      this.stop();
    }
  }

  private mountPreview(): void {
    const host = this.opts.preview;
    if (!host || !this.video) return;
    host.querySelectorAll('video, canvas, .cam-badge').forEach((n) => n.remove());
    host.appendChild(this.video);
    this.overlay = document.createElement('canvas');
    this.overlay.width = 480;
    this.overlay.height = 270;
    host.appendChild(this.overlay);

    const badge = document.createElement('div');
    badge.className = 'cam-badge';
    badge.textContent = '把手放进画面 ✋';
    host.appendChild(badge);
  }

  private loop = (): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const v = this.video;
    const l = this.landmarker;
    if (!v || !l || v.readyState < 2 || v.currentTime === this.lastVideoTime) return;

    const nowMs = performance.now();
    const minIntervalMs =
      this.opts.fpsCap && this.opts.fpsCap > 0
        ? 1000 / this.opts.fpsCap
        : this.opts.lowPower
          ? 66
          : 0;
    if (minIntervalMs > 0 && this.lastInferAt !== null && nowMs - this.lastInferAt < minIntervalMs) return;
    this.lastInferAt = nowMs;
    this.lastVideoTime = v.currentTime;

    let hand: { x: number; y: number }[] | undefined;
    try {
      const res = l.detectForVideo(v, nowMs);
      hand = res.landmarks?.[0];
    } catch {
      /* 单帧失败忽略 */
    }

    const now = performance.now() / 1000;
    if (!hand || hand.length < 21) {
      if (this.lastValidFrame && this.lastValidAt > 0 && nowMs - this.lastValidAt <= FRAME_CARRY_MS) {
        this.missedFrames += 1;
        const decay = Math.pow(0.78, this.missedFrames);
        const dtCarry = 1 / 45;
        const clamp = (v: number) => Math.max(0, Math.min(1, v));
        const vx = this.lastValidFrame.velocity.x * decay;
        const vy = this.lastValidFrame.velocity.y * decay;
        const nextPalm = this.lastValidFrame.palm
          ? {
              x: clamp(this.lastValidFrame.palm.x + vx * dtCarry),
              y: clamp(this.lastValidFrame.palm.y + vy * dtCarry),
            }
          : null;
        const nextPointer = this.lastValidFrame.pointer
          ? {
              x: clamp(this.lastValidFrame.pointer.x + vx * dtCarry),
              y: clamp(this.lastValidFrame.pointer.y + vy * dtCarry),
            }
          : null;
        const carried: HandFrame = {
          ...this.lastValidFrame,
          palm: nextPalm,
          pointer: nextPointer,
          velocity: { x: vx, y: vy },
        };
        this.lastValidFrame = carried;
        this.cbs.onFrame(carried);
        return;
      }

      this.pinchConfirmFrames = 0;
      this.pinchHeld = false;
      this.fistHeld = false;
      this.openHeld = false;
      this.lastValidFrame = null;
      this.missedFrames = 0;
      this.drawOverlay(null);
      this.cbs.onFrame({
        present: false,
        palm: null,
        pointer: null,
        pinch: false,
        pinchRatio: 1,
        fist: false,
        open: false,
        velocity: { x: 0, y: 0 },
        scale: this.lastScale,
      });
      return;
    }

    this.missedFrames = 0;
    this.lastValidAt = nowMs;

    // 中指根（9）比"腕+四指根平均"更稳，也更接近手掌视觉中心
    const cx = hand[9]!.x;
    const cy = hand[9]!.y;
    const idx = hand[8]!;
    const palmSize = Math.hypot(hand[9]!.x - hand[0]!.x, hand[9]!.y - hand[0]!.y) || 0.1;
    this.lastScale = palmSize;

    // 镜像后再滤波：孩子的动作方向和镜子里一致
    const mx = 1 - cx;
    const my = cy;
    const px = 1 - idx.x;
    const py = idx.y;
    const fx = this.filterX.filter(mx, now);
    const fy = this.filterY.filter(my, now);
    const fpx = this.filterPX.filter(px, now);
    const fpy = this.filterPY.filter(py, now);

    const vx = this.filterX.derivative;
    const vy = this.filterY.derivative;

    // 捏合：拇指尖 4 ↔ 食指尖 8（2 帧确认防单帧误抖）
    const pinchRatio =
      Math.hypot(hand[4]!.x - hand[8]!.x, hand[4]!.y - hand[8]!.y) / palmSize;
    if (this.pinchHeld) {
      if (pinchRatio > PINCH_UP) {
        this.pinchHeld = false;
        this.pinchConfirmFrames = 0;
      }
    } else if (pinchRatio < PINCH_DOWN) {
      this.pinchConfirmFrames += 1;
      if (this.pinchConfirmFrames >= 2) this.pinchHeld = true;
    } else {
      this.pinchConfirmFrames = 0;
    }

    // 握拳：四指尖到掌心平均距离
    const tips = [8, 12, 16, 20];
    let tipSum = 0;
    for (const i of tips) {
      tipSum += Math.hypot(hand[i]!.x - cx, hand[i]!.y - cy) / palmSize;
    }
    const tipAvg = tipSum / tips.length;
    if (this.fistHeld) {
      if (tipAvg > FIST_EXIT) this.fistHeld = false;
    } else if (tipAvg < FIST_ENTER) {
      this.fistHeld = true;
    }
    this.openHeld = !this.fistHeld && tipAvg > 1.15;

    this.drawOverlay(hand);
    const mirroredLandmarks = hand.map((pt) => ({ x: 1 - pt.x, y: pt.y }));
    const frame: HandFrame = {
      present: true,
      palm: { x: fx, y: fy },
      pointer: { x: fpx, y: fpy },
      pinch: this.pinchHeld,
      pinchRatio,
      fist: this.fistHeld,
      open: this.openHeld,
      velocity: { x: vx, y: vy },
      scale: palmSize,
      landmarks: mirroredLandmarks,
    };
    this.lastValidFrame = frame;
    this.cbs.onFrame(frame);
  };

  private drawOverlay(hand: { x: number; y: number }[] | null): void {
    const c = this.overlay;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!hand) return;

    // 骨架（镜像绘制，和预览画面一致）
    const bones: [number, number][] = [
      [0, 1], [1, 2], [2, 3], [3, 4],
      [0, 5], [5, 6], [6, 7], [7, 8],
      [5, 9], [9, 10], [10, 11], [11, 12],
      [9, 13], [13, 14], [14, 15], [15, 16],
      [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
    ];
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(124, 231, 160, 0.95)';
    ctx.lineCap = 'round';
    for (const [a, b] of bones) {
      ctx.beginPath();
      ctx.moveTo((1 - hand[a]!.x) * c.width, hand[a]!.y * c.height);
      ctx.lineTo((1 - hand[b]!.x) * c.width, hand[b]!.y * c.height);
      ctx.stroke();
    }
    for (const p of hand) {
      ctx.beginPath();
      ctx.arc((1 - p.x) * c.width, p.y * c.height, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2fbf61';
      ctx.stroke();
    }

    // 指针点：食指尖，画成醒目的准星
    const tip = hand[8]!;
    const tx = (1 - tip.x) * c.width;
    const ty = tip.y * c.height;
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI * 2);
    ctx.fillStyle = this.pinchHeld ? '#ffd45c' : '#7cc4ff';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }

  stop(): void {
    this.running = false;
    this.startToken += 1;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    try {
      this.stream?.getTracks().forEach((t) => t.stop());
    } catch {
      /* ignore */
    }
    this.stream = null;
    this.video = null;
    this.overlay = null;
    try {
      this.landmarker?.close();
    } catch {
      /* ignore */
    }
    this.landmarker = null;
    this.filterX.reset();
    this.filterY.reset();
    this.filterPX.reset();
    this.filterPY.reset();
    this.lastInferAt = null;
    this.lastVideoTime = -1;
    this.lastValidAt = 0;
    this.lastValidFrame = null;
    this.missedFrames = 0;
    this.pinchConfirmFrames = 0;
    if (this.state !== 'error') this.setState('idle');
  }
}
