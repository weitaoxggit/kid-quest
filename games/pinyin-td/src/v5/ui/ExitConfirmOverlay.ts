import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import type { SfxEngine } from '../audio/Sfx';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { Ease, type TweenManager } from '../core/Tween';

const FONT = "'ZCOOL KuaiLe', 'PingFang SC', 'Microsoft YaHei', sans-serif";

/**
 * Generate a tactile 256x256 3D clay wooden-rim Exit Door texture matching
 * `btn_hand` / `btn_gear` (zero external network requests, zero harsh red cross).
 */
export function createExitButtonTexture(): Texture {
  if (typeof document === 'undefined') return Texture.EMPTY;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Texture.EMPTY;

  const cx = size / 2;
  const cy = size / 2;

  // Outer warm wooden-rim circle
  const rimGrad = ctx.createLinearGradient(0, 14, 0, size - 14);
  rimGrad.addColorStop(0, '#eab377');
  rimGrad.addColorStop(0.55, '#d08d52');
  rimGrad.addColorStop(1, '#a76835');
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Soft white inner highlight rim
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 245, 224, 0.72)';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Inner cream cushion
  const innerGrad = ctx.createRadialGradient(cx - 18, cy - 28, 12, cx, cy, 98);
  innerGrad.addColorStop(0, '#fffdf6');
  innerGrad.addColorStop(1, '#f7e9cd');
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.fillStyle = innerGrad;
  ctx.fill();

  // Cute coral-orange open exit door + arrow icon
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Door frame (left C-shape)
  ctx.beginPath();
  ctx.moveTo(132, 78);
  ctx.lineTo(94, 78);
  ctx.quadraticCurveTo(80, 78, 80, 92);
  ctx.lineTo(80, 164);
  ctx.quadraticCurveTo(80, 178, 94, 178);
  ctx.lineTo(132, 178);
  ctx.strokeStyle = '#e86a58';
  ctx.lineWidth = 15;
  ctx.stroke();

  // Slightly ajar inner door leaf for depth
  ctx.beginPath();
  ctx.moveTo(92, 90);
  ctx.lineTo(116, 98);
  ctx.lineTo(116, 158);
  ctx.lineTo(92, 166);
  ctx.closePath();
  ctx.fillStyle = 'rgba(232, 106, 88, 0.24)';
  ctx.fill();

  // Right-pointing exit arrow
  ctx.beginPath();
  ctx.moveTo(114, 128);
  ctx.lineTo(176, 128);
  ctx.moveTo(154, 104);
  ctx.lineTo(178, 128);
  ctx.lineTo(154, 152);
  ctx.strokeStyle = '#e86a58';
  ctx.lineWidth = 15;
  ctx.stroke();
  ctx.restore();

  return Texture.from(canvas);
}

export interface ExitConfirmCallbacks {
  onConfirmExit: () => void;
  onCancel?: () => void;
}

/**
 * Kid-safe Clay Exit Confirmation Overlay:
 * - Single tap on Map's door icon or pressing Esc opens this gentle confirmation dialog
 *   so toddlers never quit accidentally, while adults can exit in two crisp clicks.
 */
export class ExitConfirmOverlay extends Container {
  private readonly cardWrap = new Container();
  private readonly noticeText: Text;
  private openState = false;

  constructor(
    private readonly tweenMgr: TweenManager,
    private readonly sfx: SfxEngine,
    private readonly cb: ExitConfirmCallbacks
  ) {
    super();
    this.visible = false;

    // Dim scrim blocks clicks behind dialog; tapping outside cancels cleanly
    const scrim = new Graphics();
    scrim.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x261d14, alpha: 0.56 });
    scrim.eventMode = 'static';
    scrim.on('pointerdown', () => this.close());
    this.addChild(scrim);

    // Centered warm clay card
    const cw = 780;
    const ch = 430;
    this.cardWrap.position.set(DESIGN_W / 2, DESIGN_H / 2);
    this.addChild(this.cardWrap);

    const card = new Graphics();
    card.roundRect(-cw / 2 + 8, -ch / 2 + 18, cw, ch, 46).fill({ color: 0x23180c, alpha: 0.28 });
    card
      .roundRect(-cw / 2, -ch / 2, cw, ch, 44)
      .fill({ color: 0xfff8ea })
      .stroke({ color: 0xc98a55, width: 12 });
    // Swallow clicks on the card body itself so tapping card doesn't dismiss via scrim
    card.eventMode = 'static';
    this.cardWrap.addChild(card);

    // Friendly Doudou peeking on top
    const doudou = new Sprite(getTex('doudou_clay'));
    doudou.anchor.set(0.5, 0.85);
    const dScale = 185 / Math.max(1, doudou.texture.height);
    doudou.scale.set(dScale);
    doudou.position.set(0, -ch / 2 + 54);
    this.cardWrap.addChild(doudou);

    const title = new Text({
      text: '要离开豆豆黏土岛吗？',
      style: new TextStyle({ fontFamily: FONT, fontSize: 44, fill: 0x5a3a22 }),
    });
    title.anchor.set(0.5);
    title.position.set(0, -18);
    this.cardWrap.addChild(title);

    this.noticeText = new Text({
      text: '已安全保存进度，可直接关闭当前浏览器标签页',
      style: new TextStyle({ fontFamily: FONT, fontSize: 24, fill: 0x8b6748 }),
    });
    this.noticeText.anchor.set(0.5);
    this.noticeText.position.set(0, 38);
    this.noticeText.visible = false;
    this.cardWrap.addChild(this.noticeText);

    // Left: Continue playing (prominent green clay pill)
    this.addActionPill(-165, 118, 280, 92, '继续玩', 0x62cc54, () => {
      this.sfx.play('pop');
      this.close();
    });

    // Right: Confirm Exit (warm coral clay pill)
    this.addActionPill(165, 118, 280, 92, '退出游戏', 0xe85a4f, () => {
      this.sfx.play('tap');
      this.cb.onConfirmExit();
    });
  }

  private addActionPill(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    color: number,
    onTap: () => void
  ): void {
    const btn = new Container();
    btn.position.set(x, y);

    const g = new Graphics();
    g.roundRect(-w / 2, -h / 2 + 8, w, h, 30).fill({ color: 0x5a3a22, alpha: 0.22 });
    g.roundRect(-w / 2, -h / 2, w, h, 30)
      .fill({ color })
      .stroke({ color: 0xffffff, width: 5 });
    btn.addChild(g);

    const txt = new Text({
      text: label,
      style: new TextStyle({ fontFamily: FONT, fontSize: 34, fill: 0xffffff }),
    });
    txt.anchor.set(0.5);
    btn.addChild(txt);

    btn.eventMode = 'static';
    btn.cursor = 'pointer';
    btn.on('pointerdown', () => {
      this.tweenMgr.cancelTarget(btn.scale);
      void this.tweenMgr
        .to(btn.scale, { x: 0.92, y: 0.92 }, { duration: 75, ease: Ease.outQuad })
        .then(() => {
          btn.scale.set(1);
          onTap();
        });
    });

    this.cardWrap.addChild(btn);
  }

  isOpen(): boolean {
    return this.openState;
  }

  open(browserNoticeOnly = false): void {
    this.noticeText.visible = browserNoticeOnly;
    if (this.openState) return;
    this.openState = true;
    this.visible = true;
    this.sfx.play('tap');
    this.cardWrap.scale.set(0.82);
    this.alpha = 0;
    this.tweenMgr.cancelTarget(this);
    this.tweenMgr.cancelTarget(this.cardWrap.scale);
    void this.tweenMgr.to(this as Container, { alpha: 1 }, { duration: 140, ease: Ease.outQuad });
    void this.tweenMgr.to(this.cardWrap.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack });
  }

  showBrowserNotice(): void {
    this.noticeText.visible = true;
    if (!this.openState) {
      this.open(true);
    }
  }

  close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.visible = false;
    this.noticeText.visible = false;
    this.cb.onCancel?.();
  }
}
