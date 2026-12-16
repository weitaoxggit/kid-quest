import { Container, Graphics } from 'pixi.js';
import type { SfxEngine } from '../audio/Sfx';
import { getTex } from '../core/Assets';
import type { TweenManager } from '../core/Tween';
import type { BridgeStatus } from '../input/HandBridge';
import { ClayButton } from './ClayButton';

export interface HudCallbacks {
  onHome: () => void;
  onBook: () => void;
  onParent: () => void;
  onToggleGesture: () => void;
  onToggleVoice: () => void;
}

/**
 * Persistent zero-text studio clay HUD positioned safely inside >=48px screen margins:
 * - Top-left: Home island (hidden on MapScene) + compact Gesture & Mic toggles (with glowing status rings)
 * - Top-right: Sticker book (with glowing notification dot when a new sticker arrives)
 * - Top-right corner: Parent settings (3-second hold-to-open radial ring)
 */
export class Hud extends Container {
  readonly homeBtn: ClayButton;
  readonly bookBtn: ClayButton;
  readonly gearBtn: ClayButton;
  readonly handBtn: ClayButton;
  readonly micBtn: ClayButton;

  private readonly newBadge: Graphics;
  private readonly handRing = new Graphics();
  private readonly micRing = new Graphics();
  private handStatus: BridgeStatus = 'off';
  private micStatus: BridgeStatus = 'off';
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

    // Compact studio clay Hand Gesture & Voice toggles (top-left sky, zero text!)
    this.handBtn = new ClayButton({
      texture: getTex('btn_hand'),
      size: 114,
      tweenMgr,
      sfx,
      onPress: cb.onToggleGesture,
    });
    this.handBtn.addChildAt(this.handRing, 0);
    this.handBtn.position.set(126, 126);
    this.addChild(this.handBtn);

    this.micBtn = new ClayButton({
      texture: getTex('btn_mic'),
      size: 114,
      tweenMgr,
      sfx,
      onPress: cb.onToggleVoice,
    });
    this.micBtn.addChildAt(this.micRing, 0);
    this.micBtn.position.set(254, 126);
    this.addChild(this.micBtn);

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

    const showMultimodal = mode === 'map' || mode === 'game';
    this.handBtn.visible = showMultimodal;
    this.micBtn.visible = showMultimodal;
    if (mode === 'map') {
      this.handBtn.position.set(126, 126);
      this.micBtn.position.set(270, 126);
    } else if (mode === 'game') {
      this.handBtn.position.set(296, 126);
      this.micBtn.position.set(440, 126);
    }
  }

  setGestureStatus(status: BridgeStatus): void {
    this.handStatus = status;
    this.drawStatusRing(this.handRing, status);
    this.handBtn.alpha = status === 'unavailable' ? 0.65 : 1;
  }

  setVoiceStatus(status: BridgeStatus): void {
    this.micStatus = status;
    this.drawStatusRing(this.micRing, status);
    this.micBtn.alpha = status === 'unavailable' ? 0.65 : 1;
  }

  private drawStatusRing(g: Graphics, status: BridgeStatus): void {
    g.clear();
    if (status === 'active') {
      g.circle(0, 0, 66)
        .fill({ color: 0x5ce07e, alpha: 0.28 })
        .stroke({ color: 0x4cd964, width: 8 });
    } else if (status === 'loading') {
      g.circle(0, 0, 64)
        .fill({ color: 0xffd23f, alpha: 0.25 })
        .stroke({ color: 0xffb703, width: 7 });
    }
  }

  setNewStickerBadge(show: boolean): void {
    this.newBadge.visible = show;
  }

  getBookGlobalPos(): { x: number; y: number } {
    return { x: this.bookBtn.x, y: this.bookBtn.y };
  }

  update(dtMs: number): void {
    this.gearBtn.update(dtMs);
    this.pulseT += dtMs * 0.006;
    if (this.newBadge.visible) {
      const s = 1 + Math.sin(this.pulseT) * 0.14;
      this.newBadge.scale.set(s);
    }
    if (this.handStatus === 'active') {
      this.handRing.scale.set(1 + Math.sin(this.pulseT * 1.1) * 0.06);
    }
    if (this.micStatus === 'active') {
      this.micRing.scale.set(1 + Math.sin(this.pulseT * 1.1 + 1.2) * 0.06);
    }
  }
}
