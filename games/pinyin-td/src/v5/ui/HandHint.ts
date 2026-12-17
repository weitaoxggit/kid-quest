import { Container, Graphics, Sprite } from 'pixi.js';
import { getTex } from '../core/Assets';

type HintMode =
  | { kind: 'idle' }
  | { kind: 'tap'; x: number; y: number }
  | { kind: 'drag'; fromX: number; fromY: number; toX: number; toY: number };

/**
 * Friendly 3D clay pointing hand guide:
 * - `pointAt(x, y)`: gentle bouncing tap prompt (MapScene)
 * - `dragPath(from, to)`: smooth curved drag trail + moving hand (FeedGulu Stage 3 demo)
 */
export class HandHint extends Container {
  private readonly sprite: Sprite;
  private readonly trail: Graphics;
  private mode: HintMode = { kind: 'idle' };
  private elapsed = 0;

  constructor() {
    super();
    this.eventMode = 'none';
    this.visible = false;

    this.trail = new Graphics();
    this.addChild(this.trail);

    this.sprite = new Sprite(getTex('prop_hand_clay'));
    this.sprite.anchor.set(0.32, 0.12);
    this.sprite.scale.set(0.56);
    this.sprite.rotation = -0.06;
    this.addChild(this.sprite);
  }

  pointAt(x: number, y: number): void {
    this.mode = { kind: 'tap', x, y };
    this.elapsed = 0;
    this.trail.clear();
    this.visible = true;
  }

  dragPath(fromX: number, fromY: number, toX: number, toY: number): void {
    this.mode = { kind: 'drag', fromX, fromY, toX, toY };
    this.elapsed = 0;
    this.visible = true;
    // Draw soft dotted arc + pickup & drop rings guiding from item to target
    this.trail.clear();
    this.trail.circle(fromX, fromY, 46).stroke({ color: 0xffe46b, width: 5, alpha: 0.72 });
    this.trail
      .circle(toX, toY, 54)
      .fill({ color: 0xfff7cf, alpha: 0.24 })
      .stroke({ color: 0x5cd87b, width: 5, alpha: 0.78 });
    const ctrlX = (fromX + toX) / 2 - 40;
    const ctrlY = Math.min(fromY, toY) - 120;
    const steps = 11;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const px = u * u * fromX + 2 * u * t * ctrlX + t * t * toX;
      const py = u * u * fromY + 2 * u * t * ctrlY + t * t * toY;
      this.trail.circle(px, py, 9 + t * 5).fill({ color: 0xfff7cf, alpha: 0.75 });
    }
  }

  hide(): void {
    this.mode = { kind: 'idle' };
    this.trail.clear();
    this.visible = false;
  }

  update(dtMs: number): void {
    if (!this.visible || this.mode.kind === 'idle') return;
    this.elapsed += dtMs;

    if (this.mode.kind === 'tap') {
      const wave = Math.sin(this.elapsed * 0.0055);
      this.sprite.position.set(this.mode.x + 14, this.mode.y + 22 + wave * 15);
      this.sprite.scale.set(0.56 - wave * 0.03);
      this.sprite.alpha = 1;
    } else if (this.mode.kind === 'drag') {
      const cycle = (this.elapsed % 1700) / 1700;
      const { fromX, fromY, toX, toY } = this.mode;
      const ctrlX = (fromX + toX) / 2 - 40;
      const ctrlY = Math.min(fromY, toY) - 120;

      if (cycle < 0.72) {
        const t = cycle / 0.72;
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const u = 1 - ease;
        const px = u * u * fromX + 2 * u * ease * ctrlX + ease * ease * toX;
        const py = u * u * fromY + 2 * u * ease * ctrlY + ease * ease * toY;
        this.sprite.position.set(px + 12, py + 18);
        this.sprite.scale.set(0.58);
        this.sprite.alpha = Math.min(1, t * 5);
      } else {
        this.sprite.position.set(toX + 12, toY + 18);
        this.sprite.alpha = Math.max(0, 1 - (cycle - 0.72) / 0.28);
      }
    }
  }
}
