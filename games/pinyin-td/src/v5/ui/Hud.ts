import { Container, Graphics } from 'pixi.js';
import type { SfxEngine } from '../audio/Sfx';
import { getTex } from '../core/Assets';
import type { TweenManager } from '../core/Tween';
import { ClayButton } from './ClayButton';

export interface HudCallbacks {
  onHome: () => void;
  onBook: () => void;
  onParent: () => void;
}

/**
 * Persistent zero-text 3-button HUD positioned safely inside >=48px screen margins:
 * - Top-left: Home island (hidden while on MapScene)
 * - Top-right: Sticker book (with glowing notification dot when a new sticker arrives)
 * - Top-right corner: Parent settings (3-second hold-to-open radial ring)
 */
export class Hud extends Container {
  readonly homeBtn: ClayButton;
  readonly bookBtn: ClayButton;
  readonly gearBtn: ClayButton;
  private readonly newBadge: Graphics;
  private pulseT = 0;

  constructor(tweenMgr: TweenManager, sfx: SfxEngine, cb: HudCallbacks) {
    super();

    this.homeBtn = new ClayButton({
      texture: getTex('btn_home'),
      size: 162,
      tweenMgr,
      sfx,
      onPress: cb.onHome,
    });
    this.homeBtn.position.set(138, 130);
    this.addChild(this.homeBtn);

    this.bookBtn = new ClayButton({
      texture: getTex('btn_book'),
      size: 162,
      tweenMgr,
      sfx,
      onPress: () => {
        this.setNewStickerBadge(false);
        cb.onBook();
      },
    });
    this.bookBtn.position.set(1612, 130);
    this.addChild(this.bookBtn);

    this.newBadge = new Graphics();
    this.newBadge.circle(0, 0, 20).fill({ color: 0xff5a5f }).stroke({ color: 0xffffff, width: 5 });
    this.newBadge.position.set(58, -56);
    this.newBadge.visible = false;
    this.bookBtn.addChild(this.newBadge);

    this.gearBtn = new ClayButton({
      texture: getTex('btn_gear'),
      size: 124,
      tweenMgr,
      sfx,
      holdMs: 3000,
      onHoldComplete: cb.onParent,
    });
    this.gearBtn.position.set(1796, 122);
    this.addChild(this.gearBtn);
  }

  setMode(mode: 'map' | 'game' | 'book' | 'parent'): void {
    this.homeBtn.visible = mode !== 'map';
    this.bookBtn.visible = mode !== 'book' && mode !== 'parent';
    this.gearBtn.visible = mode !== 'parent';
  }

  setNewStickerBadge(show: boolean): void {
    this.newBadge.visible = show;
  }

  getBookGlobalPos(): { x: number; y: number } {
    return { x: this.bookBtn.x, y: this.bookBtn.y };
  }

  update(dtMs: number): void {
    this.gearBtn.update(dtMs);
    if (this.newBadge.visible) {
      this.pulseT += dtMs * 0.006;
      const s = 1 + Math.sin(this.pulseT) * 0.14;
      this.newBadge.scale.set(s);
    }
  }
}
