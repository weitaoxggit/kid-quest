import { Application, Assets, Container, Texture } from 'pixi.js';

export interface PixiStageOptions {
  host: HTMLElement;
  width?: number;
  height?: number;
  className?: string;
  lowPower?: boolean;
  /** Optional existing canvas element to bind to. */
  canvas?: HTMLCanvasElement;
}

export type PixiTickCallback = (dt: number, elapsed: number) => void;

const textureCache = new Map<string, Promise<Texture | null>>();

function canUseWebGLOrCanvas(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  // jsdom lacks real HTMLCanvasElement.getContext; skip Pixi WebGL init cleanly in unit tests
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  try {
    const test = document.createElement('canvas');
    return Boolean(test.getContext('webgl2') || test.getContext('webgl') || test.getContext('2d'));
  } catch {
    return false;
  }
}

/**
 * Shared PixiJS v8 Stage controller for Kid-Quest v4:
 * - Auto-manages WebGL2 rendering with DPR scaling & TV low-power cap
 * - Built-in camera micro-shake & impact hit-stop (inspired by pixijs/open-games GameEffects)
 * - Graceful no-op in headless/jsdom environments so unit tests never throw
 */
export class PixiStage {
  public readonly app: Application | null = null;
  public readonly root: Container;
  public readonly canvas: HTMLCanvasElement;
  public width: number;
  public height: number;

  private readonly host: HTMLElement;
  private readonly lowPower: boolean;
  private readonly tickCbs = new Set<PixiTickCallback>();
  private readonly readyPromise: Promise<boolean>;
  private destroyed = false;
  private initialized = false;
  private elapsed = 0;
  private shakeTime = 0;
  private shakeDuration = 0;
  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(opts: PixiStageOptions) {
    this.host = opts.host;
    this.lowPower = Boolean(opts.lowPower);
    this.width = Math.max(1, Math.round(opts.width ?? (opts.host.clientWidth || 960)));
    this.height = Math.max(1, Math.round(opts.height ?? (opts.host.clientHeight || 480)));
    this.root = new Container();

    const canvas = opts.canvas ?? document.createElement('canvas');
    if (opts.className) {
      canvas.className = opts.className;
    }
    canvas.width = this.width;
    canvas.height = this.height;
    if (!opts.canvas) {
      this.host.appendChild(canvas);
    }
    this.canvas = canvas;

    if (!canUseWebGLOrCanvas()) {
      this.readyPromise = Promise.resolve(false);
      return;
    }

    const app = new Application();
    this.app = app;

    this.readyPromise = app
      .init({
        canvas,
        width: this.width,
        height: this.height,
        backgroundAlpha: 0,
        antialias: !this.lowPower,
        autoDensity: false,
        resolution: this.lowPower ? 1 : Math.min(window.devicePixelRatio || 1, 2),
        preference: 'webgl',
      })
      .then(() => {
        if (this.destroyed) {
          try {
            app.destroy(false, { children: true });
          } catch {
            /* ignore */
          }
          return false;
        }
        this.initialized = true;
        // Cap FPS to avoid unnecessary GPU peak on 144Hz/240Hz desktop monitors
        app.ticker.maxFPS = this.lowPower ? 30 : 60;
        app.stage.addChild(this.root);
        app.ticker.add(this.handleTick);
        return true;
      })
      .catch(() => false);
  }

  public whenReady(): Promise<boolean> {
    return this.readyPromise;
  }

  public isReady(): boolean {
    return this.initialized && !this.destroyed;
  }

  public onTick(cb: PixiTickCallback): () => void {
    this.tickCbs.add(cb);
    return () => {
      this.tickCbs.delete(cb);
    };
  }

  /** Trigger damped micro camera shake for tactile impact feedback. */
  public shake(intensity = 8, durationSec = 0.22): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(0.05, durationSec);
    this.shakeTime = this.shakeDuration;
  }

  /** Brief freeze-frame hit-stop (e.g. 0.07s when slicing a target fruit). */
  public hitStop(durationSec = 0.07): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, durationSec);
  }

  public resize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    if (this.initialized && this.app) {
      try {
        this.app.renderer.resize(w, h);
      } catch {
        /* ignore */
      }
    } else {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  public observeHostResize(): void {
    if (typeof ResizeObserver === 'undefined' || this.resizeObserver) return;
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 10 && height > 10) {
          this.resize(width, height);
        }
      }
    });
    this.resizeObserver.observe(this.host);
  }

  private handleTick = (): void => {
    if (this.destroyed || !this.app) return;
    const rawDt = Math.min(0.05, Math.max(0.001, this.app.ticker.deltaMS / 1000));

    // Update camera shake even during hit-stop
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - rawDt);
      const decay = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
      const mag = this.shakeIntensity * decay;
      this.root.x = (Math.random() - 0.5) * 2 * mag;
      this.root.y = (Math.random() - 0.5) * 2 * mag;
      if (this.shakeTime <= 0) {
        this.shakeIntensity = 0;
        this.root.x = 0;
        this.root.y = 0;
      }
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      return;
    }

    this.elapsed += rawDt;
    for (const cb of this.tickCbs) {
      cb(rawDt, this.elapsed);
    }
  };

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.tickCbs.clear();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.app && this.initialized) {
      try {
        this.app.ticker.remove(this.handleTick);
        this.app.destroy(false, { children: true });
      } catch {
        /* ignore */
      }
    }
    this.canvas.remove();
  }
}

/**
 * Load a local offline 3D Fluent PNG texture into PixiJS with caching.
 * Returns null gracefully if unavailable or in jsdom.
 */
export function loadLocalIconTexture(artId: string, baseUrl = './'): Promise<Texture | null> {
  if (!canUseWebGLOrCanvas()) return Promise.resolve(null);
  const normBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const url = `${normBase}assets/v3/icons/${artId}.png`;
  const cached = textureCache.get(url);
  if (cached) return cached;

  const task = Assets.load<Texture>(url)
    .then((tex) => tex ?? null)
    .catch(() => null);
  textureCache.set(url, task);
  return task;
}

/**
 * Background-warm frequently used local 3D icon textures during idle time
 * so first minigame mounts decode instantaneously without blocking map interactivity.
 */
export function warmLocalIconTextures(artIds: string[], baseUrl = './'): void {
  if (!canUseWebGLOrCanvas() || artIds.length === 0) return;
  const run = () => {
    for (const id of artIds) {
      void loadLocalIconTexture(id, baseUrl);
    }
  };
  const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(run, { timeout: 1500 });
  } else {
    window.setTimeout(run, 350);
  }
}
