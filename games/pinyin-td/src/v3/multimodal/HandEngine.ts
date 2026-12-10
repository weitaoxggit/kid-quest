/**
 * Kid-Quest v3 Dual-Hand Low-Latency Gesture Engine.
 *
 * Incorporates architecture and ergonomic concepts from:
 * - abouchedidxcode/open-source-hands (MIT): 1€ adaptive filter, two-hand clap,
 *   two-hand steering wheel, palm tilt (pitch/roll), curl-based pose scoring.
 * - sadewadee/Fruit-ninja: decoupled inference cadence + 60fps velocity carry (<=140ms)
 *   for smooth dual-blade slicing without flickering.
 * - Kid-Quest v2 ergonomics: yCenter=0.56 chest-level comfort zone, strict 'map' vs 'play'
 *   cursor isolation, 320ms finger stability, and 1.4s dynamic Mandarin tone arc.
 */

import {
  applyErgonomicMap,
  detectFingerCount,
  FingerStabilityTracker,
  resolveZoneWithHysteresis,
  ToneSegmentDetector,
  type GestureZone,
  type Point2D,
} from '../../quest/input/GesturePrimitives';
import type { Landmark3D } from './HandSynthetic';

export type HandEngineState = 'idle' | 'loading' | 'ready' | 'error';
export type HandInteractionMode = 'map' | 'play';

export interface ProcessedHand {
  slot: 0 | 1;
  handedness: 'Left' | 'Right';
  palm: Point2D;
  pointer: Point2D;
  stagePalm: Point2D;
  stagePointer: Point2D;
  velocity: Point2D;
  pinch: boolean;
  fist: boolean;
  open: boolean;
  fingerCount: 0 | 1 | 2 | 3 | 4 | 5;
  /** Palm tilt in normalized range (-1..1) for TiltMazeScene */
  tilt: { pitch: number; roll: number };
  scale: number;
  landmarks: Landmark3D[];
}

export interface HandEngineEventMap {
  state: { state: HandEngineState; message?: string };
  hands: { hands: ProcessedHand[]; nowMs: number };
  cursor: { x: number; y: number; vx: number; vy: number; present: boolean; pinch: boolean };
  zone: { zone: GestureZone; normalizedX: number; normalizedY: number };
  pat: { zone: GestureZone; speed: number };
  slice: { x1: number; y1: number; x2: number; y2: number; speed: number; slot: 0 | 1 };
  fingers: { count: 0 | 1 | 2 | 3 | 4 | 5; progress: number; confirmed: boolean };
  steer: { normalizedX: number; angleRad: number; twoHand: boolean };
  tilt: { pitch: number; roll: number };
  clap: { strength: number };
  tone: { tone: 1 | 2 | 3 | 4 };
  swipe: { dir: 'left' | 'right' };
  fistBack: { progress: number; confirmed: boolean };
}

type EventHandler<T> = (payload: T) => void;

const PINCH_DOWN = 0.38;
const PINCH_UP = 0.56;
const FIST_ENTER = 0.84;
const FIST_EXIT = 1.04;
const FRAME_CARRY_MS = 140;
const CLAP_CLOSE_DIST = 0.2;
const CLAP_OPEN_DIST = 0.3;
const CLAP_COOLDOWN_MS = 420;
const FIST_RETURN_MS = 1200;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

class LowPass {
  private y = 0;
  private ready = false;
  filter(x: number, alpha: number): number {
    if (!this.ready) {
      this.ready = true;
      this.y = x;
      return x;
    }
    this.y = alpha * x + (1 - alpha) * this.y;
    return this.y;
  }
  reset(): void {
    this.ready = false;
  }
}

class OneEuroFilter {
  private xF = new LowPass();
  private dxF = new LowPass();
  private lastX = 0;
  private lastT = 0;
  private ready = false;
  derivative = 0;

  constructor(
    private minCutoff = 2.6,
    private beta = 24.0,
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

  filter(x: number, tSec: number): number {
    if (!this.ready) {
      this.ready = true;
      this.lastX = x;
      this.lastT = tSec;
      this.derivative = 0;
      return this.xF.filter(x, 1);
    }
    const dt = Math.max(1 / 120, Math.min(0.2, tSec - this.lastT));
    const dx = (x - this.lastX) / dt;
    const edx = this.dxF.filter(dx, this.alpha(this.dCutoff, dt));
    this.derivative = edx;
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const out = this.xF.filter(x, this.alpha(cutoff, dt));
    this.lastX = x;
    this.lastT = tSec;
    return out;
  }

  reset(): void {
    this.ready = false;
    this.derivative = 0;
    this.xF.reset();
    this.dxF.reset();
  }
}

interface SlotState {
  fx: OneEuroFilter;
  fy: OneEuroFilter;
  fpx: OneEuroFilter;
  fpy: OneEuroFilter;
  pinchHeld: boolean;
  pinchConfirm: number;
  fistHeld: boolean;
  prevStagePalm: Point2D | null;
  lastValidAt: number;
  lastValidHand: ProcessedHand | null;
  missed: number;
}

function makeSlot(): SlotState {
  return {
    fx: new OneEuroFilter(2.6, 24, 1.2),
    fy: new OneEuroFilter(2.6, 24, 1.2),
    fpx: new OneEuroFilter(2.8, 26, 1.2),
    fpy: new OneEuroFilter(2.8, 26, 1.2),
    pinchHeld: false,
    pinchConfirm: 0,
    fistHeld: false,
    prevStagePalm: null,
    lastValidAt: 0,
    lastValidHand: null,
    missed: 0,
  };
}

export interface HandEngineOptions {
  stageWidth?: number;
  stageHeight?: number;
  gain?: number;
  lowPower?: boolean;
  previewHost?: HTMLElement;
}

export class HandEngine {
  private listeners = new Map<keyof HandEngineEventMap, Set<EventHandler<never>>>();
  private slots: [SlotState, SlotState] = [makeSlot(), makeSlot()];
  private fingerTracker = new FingerStabilityTracker(280);
  private toneDetector = new ToneSegmentDetector();
  private prevZone: GestureZone | null = null;
  private prevPatY: number | null = null;
  private patCooldownUntil = 0;
  private swipeSamples: Array<{ x: number; y: number; t: number }> = [];
  private swipeCooldownUntil = 0;
  private fistSince: number | null = null;
  private fistFired = false;

  // Two-hand clap state (open-source-hands inspired hysteresis)
  private clapArmed = false;
  private clapCooldownUntil = 0;

  private mode: HandInteractionMode = 'map';
  private gain: number;
  private stageWidth: number;
  private stageHeight: number;
  private state: HandEngineState = 'idle';

  // Camera + MediaPipe runtime
  private running = false;
  private startToken = 0;
  private rafId = 0;
  private lastInferAt = 0;
  private lastVideoTime = -1;
  private video: HTMLVideoElement | null = null;
  private overlayCanvas: HTMLCanvasElement | null = null;
  private stream: MediaStream | null = null;
  private landmarker: {
    detectForVideo: (v: HTMLVideoElement, t: number) => {
      landmarks?: Landmark3D[][];
      handedness?: Array<Array<{ categoryName?: string }>>;
    };
    close: () => void;
  } | null = null;

  constructor(private readonly opts: HandEngineOptions = {}) {
    this.stageWidth = Math.max(1, opts.stageWidth ?? 1920);
    this.stageHeight = Math.max(1, opts.stageHeight ?? 1080);
    this.gain = clamp(opts.gain ?? 1.6, 1.1, 2.2);
  }

  on<K extends keyof HandEngineEventMap>(ev: K, fn: EventHandler<HandEngineEventMap[K]>): () => void {
    let set = this.listeners.get(ev);
    if (!set) {
      set = new Set();
      this.listeners.set(ev, set);
    }
    set.add(fn as EventHandler<never>);
    return () => set?.delete(fn as EventHandler<never>);
  }

  private emit<K extends keyof HandEngineEventMap>(ev: K, payload: HandEngineEventMap[K]): void {
    const set = this.listeners.get(ev);
    if (!set) return;
    for (const fn of set) (fn as EventHandler<HandEngineEventMap[K]>)(payload);
  }

  getState(): HandEngineState {
    return this.state;
  }

  getMode(): HandInteractionMode {
    return this.mode;
  }

  setMode(mode: HandInteractionMode): void {
    this.mode = mode;
    const minC = mode === 'play' ? 3.0 : 2.2;
    const beta = mode === 'play' ? 28.0 : 18.0;
    for (const s of this.slots) {
      s.fx.setParams(minC, beta, 1.2);
      s.fy.setParams(minC, beta, 1.2);
      s.fpx.setParams(minC + 0.2, beta + 2, 1.2);
      s.fpy.setParams(minC + 0.2, beta + 2, 1.2);
    }
  }

  setGain(gain: number): void {
    if (!Number.isFinite(gain)) return;
    this.gain = clamp(gain, 1.1, 2.2);
  }

  setStageSize(width: number, height: number): void {
    this.stageWidth = Math.max(1, width);
    this.stageHeight = Math.max(1, height);
  }

  private setState(state: HandEngineState, message?: string): void {
    this.state = state;
    this.emit('state', { state, message });
  }

  /** Start webcam + offline MediaPipe HandLandmarker (up to 2 hands). */
  async start(previewHost?: HTMLElement): Promise<void> {
    if (this.running) return;
    const token = ++this.startToken;
    this.running = true;
    this.setState('loading', '正在开启魔法小手…');

    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('当前设备未检测到摄像头，点按也能愉快玩耍！');
      }

      const width = this.opts.lowPower ? 480 : 640;
      const height = this.opts.lowPower ? 360 : 480;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: width }, height: { ideal: height }, facingMode: 'user' },
        audio: false,
      });
      if (!this.running || token !== this.startToken) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;

      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      await video.play();
      this.video = video;

      const host = previewHost ?? this.opts.previewHost;
      if (host) {
        host.innerHTML = '';
        video.className = 'v3-cam-video';
        const overlay = document.createElement('canvas');
        overlay.className = 'v3-cam-overlay';
        overlay.width = 240;
        overlay.height = 180;
        host.appendChild(video);
        host.appendChild(overlay);
        this.overlayCanvas = overlay;
      }

      const vision = await import('@mediapipe/tasks-vision');
      const base = import.meta.env?.BASE_URL ?? './';
      const normBase = base.endsWith('/') ? base : `${base}/`;
      const wasmFileset = await vision.FilesetResolver.forVisionTasks(`${normBase}mediapipe/wasm`);
      const landmarker = await vision.HandLandmarker.createFromOptions(wasmFileset, {
        baseOptions: {
          modelAssetPath: `${normBase}mediapipe/models/hand_landmarker.task`,
          delegate: this.opts.lowPower ? 'CPU' : 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      if (!this.running || token !== this.startToken) {
        landmarker.close();
        return;
      }

      this.landmarker = landmarker as unknown as typeof this.landmarker;
      this.setState('ready', '魔法小手已就绪！');
      this.rafId = requestAnimationFrame(this.cameraTick);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '手势暂不可用，点按一样好玩';
      this.stop(true);
      this.setState('error', msg);
    }
  }

  private cameraTick = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.cameraTick);

    const minInterval = this.opts.lowPower ? 55 : 33; // ~18fps lowPower / ~30fps normal
    if (nowMs - this.lastInferAt < minInterval) return;
    if (!this.video || !this.landmarker || this.video.readyState < 2) return;
    if (this.video.currentTime === this.lastVideoTime) return;

    this.lastInferAt = nowMs;
    this.lastVideoTime = this.video.currentTime;

    try {
      const res = this.landmarker.detectForVideo(this.video, nowMs);
      const rawList = res.landmarks ?? [];
      const handedList = res.handedness ?? [];
      const inputs = rawList.slice(0, 2).map((lms, idx) => {
        // Mirror x so selfie movement matches screen direction
        const mirrored = lms.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z ?? 0 }));
        const rawLabel = handedList[idx]?.[0]?.categoryName;
        const handedness: 'Left' | 'Right' = rawLabel === 'Left' ? 'Right' : 'Left';
        return { landmarks: mirrored, handedness };
      });
      this.feedLandmarks(inputs, nowMs);
      this.drawPreviewOverlay(inputs.map((i) => i.landmarks));
    } catch {
      /* ignore transient video frame glitches */
    }
  };

  /**
   * Pure deterministic entry point: accepts 0, 1, or 2 mirrored 21-point hands.
   * Called by MediaPipe cameraTick in production AND directly by HandSynthetic in tests.
   */
  feedLandmarks(
    rawHands: Array<{ landmarks: Landmark3D[]; handedness?: 'Left' | 'Right' }>,
    nowMs = performance.now()
  ): ProcessedHand[] {
    const tSec = nowMs / 1000;
    const activeHands: ProcessedHand[] = [];

    for (let slotIdx = 0 as 0 | 1; slotIdx < 2; slotIdx = (slotIdx + 1) as 0 | 1) {
      const slot = this.slots[slotIdx]!;
      const raw = rawHands[slotIdx];
      if (!raw || raw.landmarks.length < 21) {
        // Brief occlusion / fast motion velocity carry (<=140ms)
        if (slot.lastValidHand && nowMs - slot.lastValidAt <= FRAME_CARRY_MS) {
          slot.missed += 1;
          const decay = Math.pow(0.78, slot.missed);
          const dt = 1 / 45;
          const vx = slot.lastValidHand.velocity.x * decay;
          const vy = slot.lastValidHand.velocity.y * decay;
          const palm = {
            x: clamp(slot.lastValidHand.palm.x + vx * dt, 0, 1),
            y: clamp(slot.lastValidHand.palm.y + vy * dt, 0, 1),
          };
          const mapped = applyErgonomicMap(palm.x, palm.y, this.gain, this.mode === 'map' ? 'menu' : 'scene');
          const carried: ProcessedHand = {
            ...slot.lastValidHand,
            palm,
            stagePalm: { x: mapped.x * this.stageWidth, y: mapped.y * this.stageHeight },
            velocity: { x: vx, y: vy },
          };
          slot.lastValidHand = carried;
          activeHands.push(carried);
        } else {
          slot.pinchHeld = false;
          slot.pinchConfirm = 0;
          slot.fistHeld = false;
          slot.prevStagePalm = null;
          slot.lastValidHand = null;
          slot.missed = 0;
        }
        continue;
      }

      const lms = raw.landmarks;
      slot.missed = 0;
      slot.lastValidAt = nowMs;

      const palmSize = Math.max(0.035, Math.hypot(lms[0]!.x - lms[9]!.x, lms[0]!.y - lms[9]!.y));
      const fx = clamp(slot.fx.filter(lms[9]!.x, tSec), 0, 1);
      const fy = clamp(slot.fy.filter(lms[9]!.y, tSec), 0, 1);
      const fpx = clamp(slot.fpx.filter(lms[8]!.x, tSec), 0, 1);
      const fpy = clamp(slot.fpy.filter(lms[8]!.y, tSec), 0, 1);
      const vx = slot.fx.derivative;
      const vy = slot.fy.derivative;

      const profile = this.mode === 'map' ? 'menu' : 'scene';
      const mappedPalm = applyErgonomicMap(fx, fy, this.gain, profile);
      const mappedPtr = applyErgonomicMap(fpx, fpy, this.gain, profile);
      const stagePalm = { x: mappedPalm.x * this.stageWidth, y: mappedPalm.y * this.stageHeight };
      const stagePointer = { x: mappedPtr.x * this.stageWidth, y: mappedPtr.y * this.stageHeight };

      // Pinch with 2-frame debounce
      const pinchRatio = Math.hypot(lms[4]!.x - lms[8]!.x, lms[4]!.y - lms[8]!.y) / palmSize;
      if (slot.pinchHeld) {
        if (pinchRatio > PINCH_UP) {
          slot.pinchHeld = false;
          slot.pinchConfirm = 0;
        }
      } else if (pinchRatio < PINCH_DOWN) {
        slot.pinchConfirm += 1;
        if (slot.pinchConfirm >= 2) slot.pinchHeld = true;
      } else {
        slot.pinchConfirm = 0;
      }

      // Fist check: average tip-to-palm ratio
      const tipIds = [8, 12, 16, 20];
      let tipDistSum = 0;
      for (const tid of tipIds) {
        tipDistSum += Math.hypot(lms[tid]!.x - lms[9]!.x, lms[tid]!.y - lms[9]!.y);
      }
      const avgTipRatio = tipDistSum / 4 / palmSize;
      if (slot.fistHeld) {
        if (avgTipRatio > FIST_EXIT) slot.fistHeld = false;
      } else if (avgTipRatio < FIST_ENTER) {
        slot.fistHeld = true;
      }

      const fingerCount = detectFingerCount(lms);

      // Palm tilt (roll from index MCP 5 -> pinky MCP 17, pitch from palm vertical offset + z)
      const rollRaw = (lms[17]!.y - lms[5]!.y) / Math.max(0.03, Math.abs(lms[17]!.x - lms[5]!.x) + 0.02);
      const pitchRaw = (fy - 0.54) * 2.4;
      const tilt = {
        roll: clamp(rollRaw * 1.4, -1, 1),
        pitch: clamp(pitchRaw, -1, 1),
      };

      const hand: ProcessedHand = {
        slot: slotIdx,
        handedness: raw.handedness ?? (slotIdx === 0 ? 'Right' : 'Left'),
        palm: { x: fx, y: fy },
        pointer: { x: fpx, y: fpy },
        stagePalm,
        stagePointer,
        velocity: { x: vx, y: vy },
        pinch: slot.pinchHeld,
        fist: slot.fistHeld,
        open: !slot.fistHeld && fingerCount >= 4,
        fingerCount,
        tilt,
        scale: palmSize,
        landmarks: lms,
      };

      // Dual-blade slice emission per hand
      if (slot.prevStagePalm) {
        const dist = Math.hypot(stagePalm.x - slot.prevStagePalm.x, stagePalm.y - slot.prevStagePalm.y);
        const speed = Math.hypot(vx, vy);
        if (dist > 14 && (speed > 0.28 || dist > 34)) {
          this.emit('slice', {
            x1: slot.prevStagePalm.x,
            y1: slot.prevStagePalm.y,
            x2: stagePalm.x,
            y2: stagePalm.y,
            speed: Math.max(speed, dist / 24),
            slot: slotIdx,
          });
        }
      }
      slot.prevStagePalm = stagePalm;
      slot.lastValidHand = hand;
      activeHands.push(hand);
    }

    this.emit('hands', { hands: activeHands, nowMs });

    if (activeHands.length === 0) {
      this.prevZone = null;
      this.prevPatY = null;
      this.swipeSamples = [];
      this.toneDetector.reset();
      this.fingerTracker.reset();
      this.clapArmed = false;
      if (this.fistSince !== null || this.fistFired) {
        this.emit('fistBack', { progress: 0, confirmed: false });
      }
      this.fistSince = null;
      this.fistFired = false;
      this.emit('cursor', { x: 0, y: 0, vx: 0, vy: 0, present: false, pinch: false });
      this.emit('fingers', { count: 0, progress: 0, confirmed: false });
      return activeHands;
    }

    const primary = activeHands[0]!;
    const mappedPrimary = applyErgonomicMap(
      primary.palm.x,
      primary.palm.y,
      this.gain,
      this.mode === 'map' ? 'menu' : 'scene'
    );

    this.emit('cursor', {
      x: primary.stagePalm.x,
      y: primary.stagePalm.y,
      vx: primary.velocity.x,
      vy: primary.velocity.y,
      present: true,
      pinch: primary.pinch,
    });

    // Gross-motor Left / Center / Right zone + pat
    const zone = resolveZoneWithHysteresis(mappedPrimary.x, this.prevZone);
    this.prevZone = zone;
    this.emit('zone', { zone, normalizedX: mappedPrimary.x, normalizedY: mappedPrimary.y });

    const speed = Math.hypot(primary.velocity.x, primary.velocity.y);
    const dyPat = this.prevPatY !== null ? primary.palm.y - this.prevPatY : 0;
    this.prevPatY = primary.palm.y;
    if (nowMs >= this.patCooldownUntil && ((dyPat > 0.032 && primary.velocity.y > 0.4) || speed > 0.85)) {
      this.patCooldownUntil = nowMs + 340;
      this.emit('pat', { zone, speed: Math.max(speed, Math.abs(dyPat) * 20) });
    }

    // Palm tilt
    this.emit('tilt', primary.tilt);

    // Swipe for map island switching
    if (nowMs >= this.swipeCooldownUntil && speed >= 0.5) {
      this.swipeSamples.push({ x: primary.stagePalm.x, y: primary.stagePalm.y, t: nowMs });
      while (this.swipeSamples.length && nowMs - this.swipeSamples[0]!.t > 340) {
        this.swipeSamples.shift();
      }
      if (this.swipeSamples.length >= 4) {
        const first = this.swipeSamples[0]!;
        const last = this.swipeSamples[this.swipeSamples.length - 1]!;
        const dx = last.x - first.x;
        const dy = last.y - first.y;
        if (Math.abs(dx) > this.stageWidth * 0.14 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          this.swipeSamples = [];
          this.swipeCooldownUntil = nowMs + 600;
          this.emit('swipe', { dir: dx > 0 ? 'right' : 'left' });
        }
      }
    } else if (speed < 0.5) {
      this.swipeSamples = [];
    }

    // Finger count stability (320ms hold)
    const stableFingers = this.fingerTracker.update(primary.fingerCount, nowMs);
    this.emit('fingers', {
      count: stableFingers.stableCount,
      progress: stableFingers.progress,
      confirmed: stableFingers.triggered,
    });

    // Tone arc
    const tone = this.toneDetector.push(primary.palm.x, primary.palm.y, speed, nowMs);
    if (tone) this.emit('tone', { tone });

    // Deliberate 1.2s fist-hold back gesture
    if (primary.fist && activeHands.length === 1) {
      if (this.fistSince === null) this.fistSince = nowMs;
      const progress = Math.min(1, (nowMs - this.fistSince) / FIST_RETURN_MS);
      const confirmed = !this.fistFired && progress >= 1;
      if (confirmed) this.fistFired = true;
      this.emit('fistBack', { progress, confirmed });
    } else {
      if (this.fistSince !== null || this.fistFired) {
        this.emit('fistBack', { progress: 0, confirmed: false });
      }
      this.fistSince = null;
      this.fistFired = false;
    }

    // Two-hand gestures: steering wheel + clap (open-source-hands inspired)
    if (activeHands.length === 2) {
      const h0 = activeHands[0]!;
      const h1 = activeHands[1]!;
      const left = h0.palm.x <= h1.palm.x ? h0 : h1;
      const right = h0.palm.x <= h1.palm.x ? h1 : h0;
      const dist = Math.hypot(right.palm.x - left.palm.x, right.palm.y - left.palm.y);

      // Two-hand steering wheel angle
      const angleRad = Math.atan2(right.palm.y - left.palm.y, Math.max(0.06, right.palm.x - left.palm.x));
      const normSteer = clamp(0.5 + angleRad * 0.72, 0.05, 0.95);
      this.emit('steer', { normalizedX: normSteer, angleRad, twoHand: true });

      // Two-hand clap detection (arms when hands are apart, fires when slapped together)
      if (dist >= CLAP_OPEN_DIST) {
        this.clapArmed = true;
      } else if (this.clapArmed && dist <= CLAP_CLOSE_DIST && nowMs >= this.clapCooldownUntil) {
        this.clapArmed = false;
        this.clapCooldownUntil = nowMs + CLAP_COOLDOWN_MS;
        const relSpeed = Math.hypot(h0.velocity.x - h1.velocity.x, h0.velocity.y - h1.velocity.y);
        this.emit('clap', { strength: clamp(0.5 + relSpeed * 0.5, 0.5, 1) });
      }
    } else {
      this.clapArmed = false;
      this.emit('steer', {
        normalizedX: mappedPrimary.x,
        angleRad: (mappedPrimary.x - 0.5) * 1.1,
        twoHand: false,
      });
    }

    return activeHands;
  }

  private drawPreviewOverlay(hands: Landmark3D[][]): void {
    const canvas = this.overlayCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let hIdx = 0; hIdx < hands.length; hIdx += 1) {
      const pts = hands[hIdx]!;
      ctx.fillStyle = hIdx === 0 ? '#ffd23f' : '#74e3a0';
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x * canvas.width, p.y * canvas.height, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      const palm = pts[9];
      if (palm) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(palm.x * canvas.width, palm.y * canvas.height, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  stop(keepErrorState = false): void {
    this.running = false;
    this.startToken += 1;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    try {
      this.landmarker?.close();
    } catch {
      /* ignore */
    }
    this.landmarker = null;
    try {
      this.stream?.getTracks().forEach((t) => t.stop());
    } catch {
      /* ignore */
    }
    this.stream = null;
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.overlayCanvas = null;
    this.slots = [makeSlot(), makeSlot()];
    this.fingerTracker.reset();
    this.toneDetector.reset();
    this.clapArmed = false;
    this.fistSince = null;
    this.fistFired = false;
    if (!keepErrorState) this.setState('idle');
  }
}
