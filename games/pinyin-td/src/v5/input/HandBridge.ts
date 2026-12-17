import { DESIGN_H, DESIGN_W } from '../core/Layout';
import {
  applyComfortMap,
  classifyHandPose,
  countRaisedFingers,
  detectGrabState,
  FingerHoldTracker,
  OneEuroFilter,
  PatDetector,
  type HandPoseKind,
  type Landmark3D,
} from './GestureMath';

export type BridgeStatus = 'off' | 'loading' | 'active' | 'unavailable';

export interface HandSnapshot {
  present: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  grabbing: boolean;
  patFired: boolean;
  pose: HandPoseKind;
  fingerCount: 0 | 1 | 2 | 3 | 4 | 5;
  fingerHoldProgress: number;
  dwellProgress: number;
}

export interface SyntheticHandFrame {
  present: boolean;
  x?: number;
  y?: number;
  grabbing?: boolean;
  pat?: boolean;
  pose?: HandPoseKind;
  fingerCount?: 0 | 1 | 2 | 3 | 4 | 5;
  confirmFingers?: boolean;
}

interface HandBridgeCallbacks {
  canvas: HTMLCanvasElement;
  baseUrl: string;
  designToScreen: (x: number, y: number) => { x: number; y: number };
  onStatusChange: (status: BridgeStatus) => void;
  onFingersConfirmed: (count: 1 | 2 | 3 | 4 | 5) => void;
}

/**
 * Zero-clutter, 100% offline MediaPipe HandLandmarker bridge for Kid-Quest v5.
 * Synthesizes native PointerEvents onto the Pixi canvas so ALL 6 games
 * seamlessly support toddler air-pinch / fist-grab dragging out of the box.
 */
export class HandBridge {
  private status: BridgeStatus = 'off';
  private startToken = 0;
  private rafId = 0;
  private lastInferMs = 0;
  private lastVideoTime = -1;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private landmarker: {
    detectForVideo: (
      video: HTMLVideoElement,
      ts: number
    ) => { landmarks?: Landmark3D[][] };
    close: () => void;
  } | null = null;

  private readonly fx = new OneEuroFilter(1.6, 12.0, 1.2);
  private readonly fy = new OneEuroFilter(1.6, 12.0, 1.2);
  private readonly fingerTracker = new FingerHoldTracker(700);
  private readonly patDetector = new PatDetector();

  private wasGrabbing = false;
  private grabEnterFrames = 0;
  private grabExitFrames = 0;
  private pendingGrabAnchor: { x: number; y: number } | null = null;
  private lastHandSeenMs = 0;
  private lastVelMs = 0;
  private patUpTimer: number | null = null;
  private syntheticActive = false;

  private snap: HandSnapshot = {
    present: false,
    x: DESIGN_W / 2,
    y: DESIGN_H / 2,
    vx: 0,
    vy: 0,
    grabbing: false,
    patFired: false,
    pose: 'none',
    fingerCount: 0,
    fingerHoldProgress: 0,
    dwellProgress: 0,
  };

  constructor(private readonly cb: HandBridgeCallbacks) {}

  getStatus(): BridgeStatus {
    return this.status;
  }

  getSnapshot(): HandSnapshot {
    return this.snap;
  }

  getVideoElement(): HTMLVideoElement | null {
    return this.video;
  }

  setHoverDwellEnabled(_enabled: boolean): void {
    // Passive position-dwell auto-click intentionally disabled: actions require explicit Grab or Pat gestures.
  }

  private setStatus(next: BridgeStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.cb.onStatusChange(next);
  }

  async start(): Promise<boolean> {
    if (this.status === 'active' || this.status === 'loading') return true;
    const token = ++this.startToken;
    this.setStatus('loading');

    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        this.setStatus('unavailable');
        return false;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: 'user' },
        audio: false,
      });
      if (token !== this.startToken) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.stream = stream;

      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      await video.play();
      this.video = video;

      const vision = await import('@mediapipe/tasks-vision');
      const normBase = this.cb.baseUrl.endsWith('/') ? this.cb.baseUrl : `${this.cb.baseUrl}/`;
      const wasmFileset = await vision.FilesetResolver.forVisionTasks(`${normBase}mediapipe/wasm`);

      let landmarker;
      try {
        landmarker = await vision.HandLandmarker.createFromOptions(wasmFileset, {
          baseOptions: {
            modelAssetPath: `${normBase}mediapipe/models/hand_landmarker.task`,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        // Silent fallback to CPU WASM if WebGL delegate isn't available
        landmarker = await vision.HandLandmarker.createFromOptions(wasmFileset, {
          baseOptions: {
            modelAssetPath: `${normBase}mediapipe/models/hand_landmarker.task`,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }

      if (token !== this.startToken) {
        landmarker.close();
        return false;
      }

      this.landmarker = landmarker as unknown as typeof this.landmarker;
      this.setStatus('active');
      this.rafId = requestAnimationFrame(this.tick);
      return true;
    } catch {
      // Strictly silent degradation — zero console errors when camera missing or denied!
      this.cleanupResources();
      this.setStatus('unavailable');
      return false;
    }
  }

  stop(): void {
    this.startToken += 1;
    this.syntheticActive = false;
    this.clearPatTimer();
    this.releaseGrabIfHeld();
    this.cleanupResources();
    this.fx.reset();
    this.fy.reset();
    this.fingerTracker.reset();
    this.patDetector.reset();
    this.wasGrabbing = false;
    this.grabEnterFrames = 0;
    this.grabExitFrames = 0;
    this.pendingGrabAnchor = null;
    this.lastHandSeenMs = 0;
    this.lastVelMs = 0;
    this.snap = {
      present: false,
      x: DESIGN_W / 2,
      y: DESIGN_H / 2,
      vx: 0,
      vy: 0,
      grabbing: false,
      patFired: false,
      pose: 'none',
      fingerCount: 0,
      fingerHoldProgress: 0,
      dwellProgress: 0,
    };
    this.setStatus('off');
  }

  private cleanupResources(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    try {
      this.landmarker?.close();
    } catch {
      // ignore
    }
    this.landmarker = null;
    try {
      this.stream?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    this.stream = null;
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.lastVideoTime = -1;
  }

  private tick = (nowMs: number): void => {
    if (this.status !== 'active') return;
    this.rafId = requestAnimationFrame(this.tick);

    if (this.syntheticActive) return;
    if (nowMs - this.lastInferMs < 33) return;
    if (!this.video || !this.landmarker || this.video.readyState < 2) return;
    if (this.video.currentTime === this.lastVideoTime) return;

    this.lastInferMs = nowMs;
    this.lastVideoTime = this.video.currentTime;

    try {
      const res = this.landmarker.detectForVideo(this.video, nowMs);
      const raw = res.landmarks?.[0];
      if (!raw || raw.length < 21) {
        // 300ms occlusion grace carry so brief fast swipes never drop a held object mid-air!
        if (this.snap.present && nowMs - this.lastHandSeenMs <= 300) {
          return;
        }
        this.handleNoHand();
        return;
      }
      this.lastHandSeenMs = nowMs;

      // Mirror X so moving child's hand right moves the magic glove right
      const mirrored = raw.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z ?? 0 }));
      const tSec = nowMs / 1000;
      const sx = this.fx.filter(mirrored[9]!.x, tSec);
      const sy = this.fy.filter(mirrored[9]!.y, tSec);
      const comfort = applyComfortMap(sx, sy, 1.65);

      const x = comfort.x * DESIGN_W;
      const y = comfort.y * DESIGN_H;
      // 2-frame grab enter / 3-frame grab release debounce + pre-grab aim anchor latch
      // so closing the hand into a fist never drifts off the aimed target!
      const rawGrab = detectGrabState(mirrored, this.wasGrabbing);
      let stableGrab = this.wasGrabbing;
      let grabOrigin: { x: number; y: number } | undefined;
      if (!this.wasGrabbing) {
        if (rawGrab) {
          if (this.grabEnterFrames === 0) {
            this.pendingGrabAnchor = this.snap.present ? { x: this.snap.x, y: this.snap.y } : { x, y };
          }
          this.grabEnterFrames += 1;
          if (this.grabEnterFrames >= 2) {
            stableGrab = true;
            grabOrigin = this.pendingGrabAnchor ?? { x, y };
            this.grabEnterFrames = 0;
            this.pendingGrabAnchor = null;
          }
        } else {
          this.grabEnterFrames = 0;
          this.pendingGrabAnchor = null;
        }
      } else {
        if (!rawGrab) {
          this.grabExitFrames += 1;
          if (this.grabExitFrames >= 3) {
            stableGrab = false;
            this.grabExitFrames = 0;
          }
        } else {
          this.grabExitFrames = 0;
        }
      }
      const pose = classifyHandPose(mirrored, stableGrab);
      const patFired = this.patDetector.update(mirrored, stableGrab, x, y, nowMs);
      const fingers = countRaisedFingers(mirrored);
      const hold = this.fingerTracker.update(stableGrab ? 0 : fingers, nowMs);

      this.applyProcessedHand(
        x,
        y,
        stableGrab,
        patFired,
        pose,
        hold.count,
        hold.progress,
        hold.confirmed,
        nowMs,
        grabOrigin
      );
    } catch {
      // Ignore transient frame decode hiccups
    }
  };

  /**
   * Deterministic E2E / automated test injection point — drives the exact same
   * Pixi pointer synthesis, cursor overlay, and finger-count pipeline without a webcam!
   */
  injectFrame(frame: SyntheticHandFrame): void {
    if (!frame.present) {
      this.syntheticActive = false;
      this.handleNoHand();
      return;
    }
    this.syntheticActive = true;
    if (this.status !== 'active') {
      this.setStatus('active');
    }
    const x = frame.x ?? this.snap.x;
    const y = frame.y ?? this.snap.y;
    const grabbing = frame.grabbing ?? false;
    const patFired = Boolean(frame.pat && !grabbing);
    const fingers = frame.fingerCount ?? 0;
    const pose: HandPoseKind =
      frame.pose ?? (grabbing ? 'fist' : fingers === 1 ? 'point' : 'open');
    const confirmed = Boolean(frame.confirmFingers && fingers >= 1 && fingers <= 5);
    this.applyProcessedHand(
      x,
      y,
      grabbing,
      patFired,
      pose,
      fingers,
      confirmed ? 1 : fingers > 0 ? 0.65 : 0,
      confirmed,
      performance.now()
    );
  }

  private clearPatTimer(): void {
    if (this.patUpTimer !== null) {
      window.clearTimeout(this.patUpTimer);
      this.patUpTimer = null;
    }
  }

  private handleNoHand(): void {
    this.clearPatTimer();
    this.releaseGrabIfHeld();
    this.fingerTracker.reset();
    this.patDetector.reset();
    this.wasGrabbing = false;
    this.grabEnterFrames = 0;
    this.grabExitFrames = 0;
    this.pendingGrabAnchor = null;
    this.lastHandSeenMs = 0;
    this.lastVelMs = 0;
    this.snap = {
      ...this.snap,
      present: false,
      vx: 0,
      vy: 0,
      grabbing: false,
      patFired: false,
      pose: 'none',
      fingerCount: 0,
      fingerHoldProgress: 0,
      dwellProgress: 0,
    };
  }

  private applyProcessedHand(
    x: number,
    y: number,
    grabbing: boolean,
    patFired: boolean,
    pose: HandPoseKind,
    fingerCount: 0 | 1 | 2 | 3 | 4 | 5,
    fingerHoldProgress: number,
    fingerConfirmed: boolean,
    nowMs: number,
    grabOrigin?: { x: number; y: number }
  ): void {
    const dtSec = this.lastVelMs > 0 ? Math.max(0.012, Math.min(0.15, (nowMs - this.lastVelMs) / 1000)) : 0.033;
    const rawVx = this.snap.present ? (x - this.snap.x) / dtSec : 0;
    const rawVy = this.snap.present ? (y - this.snap.y) / dtSec : 0;
    const vx = this.snap.vx * 0.45 + rawVx * 0.55;
    const vy = this.snap.vy * 0.45 + rawVy * 0.55;
    this.lastVelMs = nowMs;

    const prevGrab = this.wasGrabbing;
    this.wasGrabbing = grabbing;

    // Synthesize genuine PointerEvents onto PixiJS canvas
    if (grabbing && !prevGrab) {
      this.clearPatTimer();
      const gx = grabOrigin?.x ?? x;
      const gy = grabOrigin?.y ?? y;
      this.dispatchPointer('pointermove', gx, gy, false);
      this.dispatchPointer('pointerdown', gx, gy, true);
      if (Math.hypot(x - gx, y - gy) > 1) {
        this.dispatchPointer('pointermove', x, y, true);
      }
    } else if (grabbing && prevGrab) {
      this.dispatchPointer('pointermove', x, y, true);
    } else if (!grabbing && prevGrab) {
      this.dispatchPointer('pointermove', x, y, false);
      this.dispatchPointer('pointerup', x, y, false);
    } else if (patFired) {
      // Explicit forward palm Pat (拍一拍) triggers a physical tap/click at aimed coordinates!
      this.clearPatTimer();
      this.dispatchPointer('pointermove', x, y, false);
      this.dispatchPointer('pointerdown', x, y, true);
      this.patUpTimer = window.setTimeout(() => {
        this.patUpTimer = null;
        if (!this.wasGrabbing && this.status === 'active') {
          this.dispatchPointer('pointerup', this.snap.x, this.snap.y, false);
        }
      }, 65);
    } else {
      this.dispatchPointer('pointermove', x, y, false);
    }

    this.snap = {
      present: true,
      x,
      y,
      vx,
      vy,
      grabbing,
      patFired,
      pose,
      fingerCount,
      fingerHoldProgress,
      dwellProgress: 0,
    };

    if (fingerConfirmed && fingerCount >= 1 && fingerCount <= 5) {
      this.cb.onFingersConfirmed(fingerCount as 1 | 2 | 3 | 4 | 5);
    }
  }

  private releaseGrabIfHeld(): void {
    if (!this.wasGrabbing) return;
    this.wasGrabbing = false;
    this.dispatchPointer('pointerup', this.snap.x, this.snap.y, false);
  }

  private dispatchPointer(
    type: 'pointerdown' | 'pointermove' | 'pointerup',
    designX: number,
    designY: number,
    pressed: boolean
  ): void {
    try {
      const pt = this.cb.designToScreen(designX, designY);
      const ev = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: pt.x,
        clientY: pt.y,
        screenX: pt.x,
        screenY: pt.y,
        pointerId: 99,
        pointerType: 'mouse',
        isPrimary: true,
        button: type === 'pointermove' ? -1 : 0,
        buttons: pressed ? 1 : 0,
      });
      this.cb.canvas.dispatchEvent(ev);
    } catch {
      // Ignore synthetic dispatch issues in non-browser test envs
    }
  }
}
