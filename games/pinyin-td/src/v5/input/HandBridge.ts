import { DESIGN_H, DESIGN_W } from '../core/Layout';
import {
  applyComfortMap,
  countRaisedFingers,
  detectGrabState,
  FingerHoldTracker,
  OneEuroFilter,
  type Landmark3D,
} from './GestureMath';

export type BridgeStatus = 'off' | 'loading' | 'active' | 'unavailable';

export interface HandSnapshot {
  present: boolean;
  x: number;
  y: number;
  grabbing: boolean;
  fingerCount: 0 | 1 | 2 | 3 | 4 | 5;
  fingerHoldProgress: number;
  dwellProgress: number;
}

export interface SyntheticHandFrame {
  present: boolean;
  x?: number;
  y?: number;
  grabbing?: boolean;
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
  private readonly fingerTracker = new FingerHoldTracker(300);

  private wasGrabbing = false;
  private grabEnterFrames = 0;
  private grabExitFrames = 0;
  private lastHandSeenMs = 0;
  private hoverDwellEnabled = false;
  private dwellAnchor: { x: number; y: number; sinceMs: number } | null = null;
  private dwellCooldownUntil = 0;
  private syntheticActive = false;

  private snap: HandSnapshot = {
    present: false,
    x: DESIGN_W / 2,
    y: DESIGN_H / 2,
    grabbing: false,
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

  setHoverDwellEnabled(enabled: boolean): void {
    this.hoverDwellEnabled = enabled;
    if (!enabled) {
      this.dwellAnchor = null;
      this.snap.dwellProgress = 0;
    }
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
    this.releaseGrabIfHeld();
    this.cleanupResources();
    this.fx.reset();
    this.fy.reset();
    this.fingerTracker.reset();
    this.wasGrabbing = false;
    this.grabEnterFrames = 0;
    this.grabExitFrames = 0;
    this.lastHandSeenMs = 0;
    this.dwellAnchor = null;
    this.snap = {
      present: false,
      x: DESIGN_W / 2,
      y: DESIGN_H / 2,
      grabbing: false,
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
        // 140ms occlusion grace carry so brief toddler motion blur never drops a held object mid-air!
        if (this.snap.present && nowMs - this.lastHandSeenMs <= 140) {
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
      // 2-frame grab enter / 3-frame grab release debounce eliminates noisy 1-frame flickers on real webcams
      const rawGrab = detectGrabState(mirrored, this.wasGrabbing);
      let stableGrab = this.wasGrabbing;
      if (!this.wasGrabbing) {
        if (rawGrab) {
          this.grabEnterFrames += 1;
          if (this.grabEnterFrames >= 2) {
            stableGrab = true;
            this.grabEnterFrames = 0;
          }
        } else {
          this.grabEnterFrames = 0;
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
      const fingers = countRaisedFingers(mirrored);
      const hold = this.fingerTracker.update(stableGrab ? 0 : fingers, nowMs);

      this.applyProcessedHand(x, y, stableGrab, hold.count, hold.progress, hold.confirmed, nowMs);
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
    const fingers = frame.fingerCount ?? 0;
    const confirmed = Boolean(frame.confirmFingers && fingers >= 1 && fingers <= 5);
    this.applyProcessedHand(
      x,
      y,
      grabbing,
      fingers,
      confirmed ? 1 : fingers > 0 ? 0.65 : 0,
      confirmed,
      performance.now()
    );
  }

  private handleNoHand(): void {
    this.releaseGrabIfHeld();
    this.fingerTracker.reset();
    this.wasGrabbing = false;
    this.grabEnterFrames = 0;
    this.grabExitFrames = 0;
    this.lastHandSeenMs = 0;
    this.dwellAnchor = null;
    this.snap = {
      ...this.snap,
      present: false,
      grabbing: false,
      fingerCount: 0,
      fingerHoldProgress: 0,
      dwellProgress: 0,
    };
  }

  private applyProcessedHand(
    x: number,
    y: number,
    grabbing: boolean,
    fingerCount: 0 | 1 | 2 | 3 | 4 | 5,
    fingerHoldProgress: number,
    fingerConfirmed: boolean,
    nowMs: number
  ): void {
    const prevGrab = this.wasGrabbing;
    this.wasGrabbing = grabbing;

    // Synthesize genuine PointerEvents onto PixiJS canvas
    if (grabbing && !prevGrab) {
      this.dispatchPointer('pointermove', x, y, false);
      this.dispatchPointer('pointerdown', x, y, true);
    } else if (grabbing && prevGrab) {
      this.dispatchPointer('pointermove', x, y, true);
    } else if (!grabbing && prevGrab) {
      this.dispatchPointer('pointermove', x, y, false);
      this.dispatchPointer('pointerup', x, y, false);
    } else {
      this.dispatchPointer('pointermove', x, y, false);
    }

    // Map-only hover-dwell click (explicitly avoids top HUD y < 220 to prevent accidental clicks)
    let dwellProgress = 0;
    if (this.hoverDwellEnabled && !grabbing && y >= 220 && nowMs >= this.dwellCooldownUntil) {
      if (
        !this.dwellAnchor ||
        Math.hypot(x - this.dwellAnchor.x, y - this.dwellAnchor.y) > 54
      ) {
        this.dwellAnchor = { x, y, sinceMs: nowMs };
      } else {
        dwellProgress = Math.min(1, (nowMs - this.dwellAnchor.sinceMs) / 1050);
        if (dwellProgress >= 1) {
          this.dwellAnchor = null;
          this.dwellCooldownUntil = nowMs + 1200;
          dwellProgress = 0;
          this.dispatchPointer('pointerdown', x, y, true);
          this.dispatchPointer('pointerup', x, y, false);
        }
      }
    } else {
      this.dwellAnchor = null;
    }

    this.snap = {
      present: true,
      x,
      y,
      grabbing,
      fingerCount,
      fingerHoldProgress,
      dwellProgress,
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
