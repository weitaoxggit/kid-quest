import { Circle, Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { SfxEngine } from '../audio/Sfx';
import { Ease, type TweenManager } from '../core/Tween';

export interface ClayButtonOptions {
  texture: Texture;
  size: number;
  tweenMgr: TweenManager;
  sfx?: SfxEngine;
  onPress?: () => void;
  /** Optional hold-to-activate duration in ms (e.g. 3000ms Parent Gate) */
  holdMs?: number;
  onHoldComplete?: () => void;
}

/**
 * Tactile 3D clay circular button with soft drop shadow, squash-bounce feedback,
 * generous toddler hit area (>=160px), and optional radial hold progress ring.
 */
export class ClayButton extends Container {
  private readonly sprite: Sprite;
  private readonly shadow: Graphics;
  private readonly ring: Graphics;
  private readonly baseScale: number;
  private holding = false;
  private holdElapsed = 0;
  private readonly holdMs: number;
  private readonly opts: ClayButtonOptions;

  constructor(opts: ClayButtonOptions) {
    super();
    this.opts = opts;
    this.holdMs = opts.holdMs ?? 0;

    // Soft ambient contact shadow
    this.shadow = new Graphics();
    this.shadow.ellipse(0, opts.size * 0.44, opts.size * 0.42, opts.size * 0.14).fill({
      color: 0x3a6484,
      alpha: 0.26,
    });
    this.addChild(this.shadow);

    // Main 3D clay sprite
    this.sprite = new Sprite(opts.texture);
    this.sprite.anchor.set(0.5);
    const maxDim = Math.max(1, opts.texture.width, opts.texture.height);
    this.baseScale = opts.size / maxDim;
    this.sprite.scale.set(this.baseScale);
    this.addChild(this.sprite);

    // Optional long-press radial ring (drawn only while holding)
    this.ring = new Graphics();
    this.addChild(this.ring);

    // Generous hit area (>=160 design px)
    const hitR = Math.max(82, opts.size * 0.56);
    this.hitArea = new Circle(0, 0, hitR);
    this.eventMode = 'static';
    this.cursor = 'pointer';

    this.on('pointerdown', this.handleDown);
    this.on('pointerup', this.handleUp);
    this.on('pointerupoutside', this.handleCancel);
  }

  private handleDown = (): void => {
    this.opts.sfx?.play('tap');
    this.opts.tweenMgr.cancelTarget(this.scale);
    void this.opts.tweenMgr.to(this.scale, { x: 0.91, y: 0.91 }, { duration: 85, ease: Ease.outQuad });
    this.sprite.tint = 0xf2e7d8;
    if (this.holdMs > 0) {
      this.holding = true;
      this.holdElapsed = 0;
    }
  };

  private handleUp = (): void => {
    const wasHolding = this.holding;
    this.releaseVisual();
    if (this.holdMs > 0) {
      // Only fires on hold completion; brief tap does nothing (protects Parent Gate!)
      if (wasHolding && this.holdElapsed >= this.holdMs) {
        this.opts.onHoldComplete?.();
      }
      return;
    }
    this.opts.onPress?.();
  };

  private handleCancel = (): void => {
    this.releaseVisual();
  };

  private releaseVisual(): void {
    this.holding = false;
    this.holdElapsed = 0;
    this.ring.clear();
    this.sprite.tint = 0xffffff;
    this.opts.tweenMgr.cancelTarget(this.scale);
    void this.opts.tweenMgr.to(this.scale, { x: 1, y: 1 }, { duration: 190, ease: Ease.outBack });
  }

  /** Step hold timer (call from ticker when holdMs > 0). */
  update(dtMs: number): void {
    if (!this.holding || this.holdMs <= 0) return;
    this.holdElapsed += dtMs;
    const ratio = Math.min(1, this.holdElapsed / this.holdMs);
    const r = this.opts.size * 0.56;
    this.ring.clear();
    this.ring.circle(0, 0, r).stroke({ color: 0xffffff, alpha: 0.5, width: 10 });
    this.ring
      .moveTo(0, -r)
      .arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio)
      .stroke({ color: 0xffd23f, width: 12, cap: 'round' });

    if (ratio >= 1) {
      this.holding = false;
      this.ring.clear();
      this.sprite.tint = 0xffffff;
      this.scale.set(1);
      this.opts.sfx?.play('sparkle');
      this.opts.onHoldComplete?.();
    }
  }
}
