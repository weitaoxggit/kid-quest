import { Circle, Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import type { SfxEngine } from '../audio/Sfx';
import { getTex } from '../core/Assets';
import { DESIGN_W } from '../core/Layout';
import { Ease, type TweenManager } from '../core/Tween';
import type { HandBridge } from '../input/HandBridge';
import { getClayHandTextures } from './ClayHandArt';
import { makeDraggable, type DraggableHandle } from './DragController';
import type { FxLayer } from './Fx';

const FONT = "'ZCOOL KuaiLe', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const CARD_X = DESIGN_W / 2;
const CARD_Y = 590;
const CARD_W = 940;
const CARD_H = 620;

export interface GestureGuideCallbacks {
  onComplete: () => void;
  onSkip: () => void;
}

/**
 * Zero-clutter, non-HUD-blocking 2-step interactive gesture onboarding card:
 * - Leaves the top HUD (y < 230) and bottom-left camera/coach strip completely clear.
 * - Step 1: Wave open hand in front of camera until tracked smoothly.
 * - Step 2: Aim -> Fist/Pinch grab a glowing star -> Drop into target ring -> Celebrate!
 */
export class GestureGuideOverlay extends Container {
  private readonly cardWrap = new Container();
  private readonly titleTxt: Text;
  private readonly subtitleTxt: Text;
  private readonly step1Wrap = new Container();
  private readonly step2Wrap = new Container();
  private readonly demoHand: Sprite;
  private readonly patTargetWrap = new Container();
  private readonly patDoudou: Sprite;
  private readonly patRing = new Graphics();
  private readonly waveRing = new Graphics();
  private readonly waveBarTrack = new Graphics();
  private readonly waveBarFill = new Graphics();

  private readonly targetRing = new Graphics();
  private readonly starNode = new Container();
  private starHandle: DraggableHandle | null = null;
  private readonly step2Prompt: Text;
  private readonly stepChips: { bg: Graphics; idx: number }[] = [];

  private step: 1 | 2 | 3 = 1; // 3 = completed celebration
  private step1Sub: 'wave' | 'pat' = 'wave';
  private openState = false;
  private animT = 0;
  private waveTravel = 0;
  private lastHandX = -1;
  private lastHandY = -1;
  private starHovering = false;
  private starGrabbed = false;
  private starNearTarget = false;
  private closeTimer: number | null = null;

  constructor(
    private readonly hand: HandBridge,
    private readonly tweenMgr: TweenManager,
    private readonly sfx: SfxEngine,
    private readonly fx: FxLayer,
    private readonly cb: GestureGuideCallbacks
  ) {
    super();
    this.visible = false;

    // Soft backdrop leaving top HUD (y < 230) visually open and clickable
    const dim = new Graphics();
    dim.rect(0, 230, DESIGN_W, 850).fill({ color: 0x1e2d3b, alpha: 0.34 });
    dim.eventMode = 'none';
    this.addChild(dim);

    this.cardWrap.position.set(CARD_X, CARD_Y);
    this.addChild(this.cardWrap);

    const card = new Graphics();
    card.roundRect(-CARD_W / 2 + 10, -CARD_H / 2 + 18, CARD_W, CARD_H, 48).fill({ color: 0x24170c, alpha: 0.25 });
    card
      .roundRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 46)
      .fill({ color: 0xfff8ea })
      .stroke({ color: 0xc98a55, width: 12 });
    card.eventMode = 'static';
    this.cardWrap.addChild(card);

    // Friendly Doudou peeking on top-left corner of the card
    const doudou = new Sprite(getTex('doudou_clay'));
    doudou.anchor.set(0.5, 0.85);
    const dScale = 165 / Math.max(1, doudou.texture.height);
    doudou.scale.set(dScale);
    doudou.position.set(-CARD_W / 2 + 88, -CARD_H / 2 + 54);
    this.cardWrap.addChild(doudou);

    this.titleTxt = new Text({
      text: '魔法小手怎么玩 · 第 1 步',
      style: new TextStyle({ fontFamily: FONT, fontSize: 40, fill: 0x5c3718 }),
    });
    this.titleTxt.anchor.set(0.5);
    this.titleTxt.position.set(20, -CARD_H / 2 + 64);
    this.cardWrap.addChild(this.titleTxt);

    this.subtitleTxt = new Text({
      text: '对着镜头伸出张开的手掌，轻轻挥一挥',
      style: new TextStyle({ fontFamily: FONT, fontSize: 28, fill: 0x876242 }),
    });
    this.subtitleTxt.anchor.set(0.5);
    this.subtitleTxt.position.set(0, -CARD_H / 2 + 116);
    this.cardWrap.addChild(this.subtitleTxt);

    // -------- Step 1A: Wave Open Palm --------
    this.demoHand = new Sprite(getClayHandTextures().open);
    this.demoHand.anchor.set(0.5);
    this.demoHand.scale.set(0.88);
    this.demoHand.position.set(0, -8);

    this.waveRing.circle(0, -8, 114).fill({ color: 0xffe478, alpha: 0.22 }).stroke({ color: 0xffd23f, width: 6 });

    this.waveBarTrack.roundRect(-210, 126, 420, 32, 16).fill({ color: 0xead8ba }).stroke({ color: 0xffffff, width: 4 });
    this.waveBarFill.position.set(-204, 132);
    this.step1Wrap.addChild(this.waveRing, this.demoHand, this.waveBarTrack, this.waveBarFill);

    // -------- Step 1B: Pat / Tap Doudou High-Five Target --------
    this.patTargetWrap.position.set(0, 6);
    this.patRing.circle(0, 0, 128).fill({ color: 0x8ef29e, alpha: 0.25 }).stroke({ color: 0x4cd964, width: 7 });
    this.patDoudou = new Sprite(getTex('doudou_clay'));
    this.patDoudou.anchor.set(0.5);
    const pdScale = 200 / Math.max(1, this.patDoudou.texture.height);
    this.patDoudou.scale.set(pdScale);
    this.patTargetWrap.addChild(this.patRing, this.patDoudou);
    this.patTargetWrap.hitArea = new Circle(0, 0, 138);
    this.patTargetWrap.eventMode = 'static';
    this.patTargetWrap.cursor = 'pointer';
    this.patTargetWrap.on('pointerover', () => {
      if (this.step !== 1 || this.step1Sub !== 'pat') return;
      this.tweenMgr.cancelTarget(this.patTargetWrap.scale);
      void this.tweenMgr.to(this.patTargetWrap.scale, { x: 1.09, y: 1.09 }, { duration: 110, ease: Ease.outBack });
    });
    this.patTargetWrap.on('pointerout', () => {
      if (this.step !== 1 || this.step1Sub !== 'pat') return;
      this.tweenMgr.cancelTarget(this.patTargetWrap.scale);
      void this.tweenMgr.to(this.patTargetWrap.scale, { x: 1, y: 1 }, { duration: 130, ease: Ease.outQuad });
    });
    this.patTargetWrap.on('pointerdown', () => {
      if (this.step !== 1 || this.step1Sub !== 'pat') return;
      this.sfx.play('giggle');
      this.fx.burst(CARD_X, CARD_Y + 6, 22, 'star');
      this.enterStep2();
    });
    this.patTargetWrap.visible = false;
    this.step1Wrap.addChild(this.patTargetWrap);

    this.cardWrap.addChild(this.step1Wrap);

    // Next-step shortcut inside Step 1 (helpful if camera is blocked or child wants to jump straight to grab practice)
    this.addPillButton(this.step1Wrap, 0, 218, 250, 68, '直接试抓星星 →', 0x4db5ff, () => {
      this.sfx.play('tap');
      this.enterStep2();
    });

    // -------- Step 2: Aim -> Fist/Pinch Grab Star -> Drop into Target Ring --------
    const chipSpecs = [
      { x: -245, label: '① 张手对准', tex: getClayHandTextures().open },
      { x: 0, label: '② 握拳/捏住', tex: getClayHandTextures().fist },
      { x: 245, label: '③ 放进圈松手', tex: getClayHandTextures().open },
    ];
    chipSpecs.forEach((spec, idx) => {
      const chip = new Container();
      chip.position.set(spec.x, -112);
      const bg = new Graphics();
      chip.addChild(bg);
      const iconBg = new Graphics();
      iconBg.circle(-72, 0, 24).fill({ color: 0x62a8e5, alpha: 0.24 }).stroke({ color: 0xffffff, width: 2.5 });
      chip.addChild(iconBg);
      const icon = new Sprite(spec.tex);
      icon.anchor.set(0.5);
      icon.scale.set(38 / Math.max(1, icon.texture.width, icon.texture.height));
      icon.position.set(-72, 0);
      chip.addChild(icon);
      const lbl = new Text({
        text: spec.label,
        style: new TextStyle({ fontFamily: FONT, fontSize: 22, fill: 0x5c3718 }),
      });
      lbl.anchor.set(0, 0.5);
      lbl.position.set(-42, 0);
      chip.addChild(lbl);
      this.step2Wrap.addChild(chip);
      this.stepChips.push({ bg, idx });
    });

    // Drop target ring on right
    this.targetRing.position.set(190, 48);
    this.drawTargetRing(false, false);
    this.step2Wrap.addChild(this.targetRing);

    // Arrow hint between star & ring
    const arrow = new Graphics();
    arrow.moveTo(-42, 48).lineTo(36, 48).stroke({ color: 0xe0b67a, width: 10, cap: 'round' });
    arrow.moveTo(14, 26).lineTo(42, 48).lineTo(14, 70).stroke({ color: 0xe0b67a, width: 10, cap: 'round', join: 'round' });
    this.step2Wrap.addChild(arrow);

    // Draggable big 3D clay star on left
    this.buildTutorialStar();
    this.step2Wrap.addChild(this.starNode);

    this.step2Prompt = new Text({
      text: '把魔法小手移到左边小星星上',
      style: new TextStyle({ fontFamily: FONT, fontSize: 28, fill: 0xc8641c }),
    });
    this.step2Prompt.anchor.set(0.5);
    this.step2Prompt.position.set(0, 198);
    this.step2Wrap.addChild(this.step2Prompt);

    this.step2Wrap.visible = false;
    this.cardWrap.addChild(this.step2Wrap);

    // Always available Skip pill at bottom-right of card
    this.addPillButton(this.cardWrap, CARD_W / 2 - 118, CARD_H / 2 - 58, 168, 62, '先跳过', 0xe5d3b3, () => {
      this.sfx.play('tap');
      this.close();
      this.cb.onSkip();
    }, 0x6c4c30);
  }

  private buildTutorialStar(): void {
    const sp = new Sprite(getTex('sticker_star'));
    sp.anchor.set(0.5);
    const sc = 152 / Math.max(1, sp.texture.width, sp.texture.height);
    sp.scale.set(sc);
    this.starNode.addChild(sp);
    this.starNode.hitArea = new Circle(0, 0, 108);
  }

  private setupStarDraggable(): void {
    this.starHandle?.destroy();
    this.starNode.position.set(-190, 48);
    this.starNode.scale.set(1);
    this.starNode.rotation = 0;
    this.starNode.visible = true;
    this.starHovering = false;
    this.starGrabbed = false;
    this.starNearTarget = false;

    this.starHandle = makeDraggable(this.starNode, {
      homeX: -190,
      homeY: 48,
      magnetRadius: 145,
      getTargets: () => [{ id: 'guide_nest', x: 190, y: 48 }],
      tweenMgr: this.tweenMgr,
      isEnabled: () => this.openState && this.step === 2,
      onHoverChange: (hovering) => {
        this.starHovering = hovering;
        this.refreshStep2Cues();
      },
      onLift: () => {
        this.sfx.play('pickup');
        this.starGrabbed = true;
        this.starHovering = false;
        this.drawTargetRing(true, false);
        this.refreshStep2Cues();
      },
      onMove: (_x, _y, magnet) => {
        const near = Boolean(magnet);
        if (near !== this.starNearTarget) {
          this.starNearTarget = near;
          this.drawTargetRing(true, near);
        }
      },
      onTap: () => {
        this.sfx.play('pop');
        this.starGrabbed = false;
        this.drawTargetRing(false, false);
        this.refreshStep2Cues();
      },
      onDrop: (magnet) => {
        this.starGrabbed = false;
        if (magnet && this.step === 2) {
          this.completeTutorial();
        } else {
          this.drawTargetRing(false, false);
          this.refreshStep2Cues();
          void this.starHandle?.returnHome(240);
        }
      },
    });
  }

  private drawTargetRing(holding: boolean, hot: boolean): void {
    this.targetRing.clear();
    this.targetRing
      .circle(0, 0, 108)
      .fill({ color: hot ? 0x9cf08e : holding ? 0xffe478 : 0xf5e5c8, alpha: hot ? 0.45 : holding ? 0.34 : 0.42 })
      .stroke({ color: hot ? 0x4cd964 : holding ? 0xffb703 : 0xd6b078, width: hot ? 9 : 6 });
  }

  private refreshStep2Cues(): void {
    if (this.step !== 2) return;
    const activeChip = this.starGrabbed ? 2 : this.starHovering ? 1 : 0;
    for (const c of this.stepChips) {
      const on = c.idx === activeChip;
      c.bg.clear();
      c.bg
        .roundRect(-106, -34, 212, 68, 24)
        .fill({ color: on ? 0xffe999 : 0xf4e7ce })
        .stroke({ color: on ? 0xffa726 : 0xe3cfb0, width: on ? 5 : 2 });
    }
    if (this.starGrabbed) {
      this.step2Prompt.text = this.starNearTarget ? '对准亮圈啦！张开小手松开！' : '抓住啦！拖进右边亮圈里，张手松开';
    } else if (this.starHovering) {
      this.step2Prompt.text = '对准星星啦！现在握拳或捏住它！';
    } else {
      this.step2Prompt.text = '把魔法小手移到左边小星星上';
    }
  }

  private completeTutorial(): void {
    this.step = 3;
    this.starHandle?.setEnabled(false);
    void this.tweenMgr.to(this.starNode, { x: 190, y: 48, rotation: 0 }, { duration: 160, ease: Ease.outBack });
    void this.tweenMgr.to(this.starNode.scale, { x: 1.15, y: 1.15 }, { duration: 180, ease: Ease.outBack });
    this.drawTargetRing(true, true);
    this.sfx.play('sparkle');
    this.fx.burst(CARD_X + 190, CARD_Y + 48, 28, 'confetti');
    this.fx.burst(CARD_X + 190, CARD_Y + 48, 18, 'star');
    this.titleTxt.text = '太棒啦！你学会魔法抓握啦！';
    this.subtitleTxt.text = '张手移动 · 握拳抓起 · 张手松开';
    this.step2Prompt.text = '马上开始玩吧！';

    this.clearCloseTimer();
    this.closeTimer = window.setTimeout(() => {
      this.close();
      this.cb.onComplete();
    }, 1150);
  }

  private addPillButton(
    parent: Container,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    bgColor: number,
    onTap: () => void,
    txtColor = 0xffffff
  ): void {
    const btn = new Container();
    btn.position.set(x, y);
    const g = new Graphics();
    g.roundRect(-w / 2, -h / 2 + 6, w, h, 24).fill({ color: 0x5c3718, alpha: 0.18 });
    g.roundRect(-w / 2, -h / 2, w, h, 24).fill({ color: bgColor }).stroke({ color: 0xffffff, width: 4 });
    btn.addChild(g);
    const t = new Text({
      text: label,
      style: new TextStyle({ fontFamily: FONT, fontSize: 24, fill: txtColor }),
    });
    t.anchor.set(0.5);
    btn.addChild(t);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';
    btn.on('pointerdown', () => {
      this.tweenMgr.cancelTarget(btn.scale);
      void this.tweenMgr
        .to(btn.scale, { x: 0.92, y: 0.92 }, { duration: 70, ease: Ease.outQuad })
        .then(() => {
          btn.scale.set(1);
          onTap();
        });
    });
    parent.addChild(btn);
  }

  private clearCloseTimer(): void {
    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(startStep: 1 | 2 = 1): void {
    this.clearCloseTimer();
    this.openState = true;
    this.visible = true;
    this.animT = 0;
    this.waveTravel = 0;
    this.lastHandX = -1;
    this.lastHandY = -1;
    if (startStep === 2) {
      this.enterStep2();
    } else {
      this.enterStep1();
    }
    this.cardWrap.scale.set(0.86);
    this.alpha = 0;
    this.tweenMgr.cancelTarget(this);
    this.tweenMgr.cancelTarget(this.cardWrap.scale);
    void this.tweenMgr.to(this as Container, { alpha: 1 }, { duration: 150, ease: Ease.outQuad });
    void this.tweenMgr.to(this.cardWrap.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack });
  }

  private enterStep1(): void {
    this.step = 1;
    this.step1Sub = 'wave';
    this.step1Wrap.visible = true;
    this.step2Wrap.visible = false;
    this.waveRing.visible = true;
    this.demoHand.visible = true;
    this.waveBarTrack.visible = true;
    this.waveBarFill.visible = true;
    this.patTargetWrap.visible = false;
    this.patTargetWrap.scale.set(1);
    this.titleTxt.text = '魔法小手怎么玩 · 第 1 步';
    this.subtitleTxt.text = '对着镜头伸出张开的手掌，左右挥一挥';
    this.waveBarFill.clear();
  }

  private enterStep1Pat(): void {
    this.step1Sub = 'pat';
    this.waveRing.visible = false;
    this.demoHand.visible = false;
    this.waveBarTrack.visible = false;
    this.waveBarFill.visible = false;
    this.patTargetWrap.visible = true;
    this.patTargetWrap.scale.set(0.5);
    void this.tweenMgr.to(this.patTargetWrap.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack });
    this.titleTxt.text = '魔法小手怎么玩 · 拍一拍';
    this.subtitleTxt.text = '把手移到豆豆上，往前「拍一拍」或握拳点它！';
  }

  private enterStep2(): void {
    this.step = 2;
    this.step1Wrap.visible = false;
    this.step2Wrap.visible = true;
    this.titleTxt.text = '魔法小手怎么玩 · 第 2 步';
    this.subtitleTxt.text = '张手对准小星星 → 握拳抓住 → 放到圆圈里';
    this.drawTargetRing(false, false);
    this.setupStarDraggable();
    this.refreshStep2Cues();
  }

  close(): void {
    this.clearCloseTimer();
    if (!this.openState) return;
    this.openState = false;
    this.visible = false;
    this.starHandle?.destroy();
    this.starHandle = null;
  }

  update(dtMs: number): void {
    if (!this.openState) return;
    this.animT += dtMs * 0.005;

    if (this.step === 1) {
      if (this.step1Sub === 'wave') {
        // Gentle waving demo animation — requires real hand movement (no passive time completion!)
        this.demoHand.rotation = Math.sin(this.animT * 1.4) * 0.25;
        this.demoHand.x = Math.sin(this.animT * 1.4) * 28;
        this.waveRing.scale.set(1 + Math.sin(this.animT) * 0.06);

        const snap = this.hand.getSnapshot();
        if (snap.present) {
          if (this.lastHandX >= 0) {
            this.waveTravel += Math.hypot(snap.x - this.lastHandX, snap.y - this.lastHandY);
          }
          this.lastHandX = snap.x;
          this.lastHandY = snap.y;
        } else {
          this.lastHandX = -1;
        }
        const prog = Math.min(1, this.waveTravel / 260);
        this.waveBarFill.clear();
        if (prog > 0.02) {
          this.waveBarFill.roundRect(0, 0, Math.max(22, 408 * prog), 20, 10).fill({ color: 0x5cd87b });
        }
        if (prog >= 1) {
          this.sfx.play('pop');
          this.fx.burst(CARD_X, CARD_Y - 10, 16, 'star');
          this.enterStep1Pat();
        }
      } else {
        this.patRing.scale.set(1 + Math.sin(this.animT * 1.6) * 0.06);
      }
    } else if (this.step === 2) {
      if (this.starGrabbed || this.starHovering) {
        this.targetRing.scale.set(1 + Math.sin(this.animT * 1.8) * 0.05);
      } else {
        this.targetRing.scale.set(1);
      }
    }
  }
}
