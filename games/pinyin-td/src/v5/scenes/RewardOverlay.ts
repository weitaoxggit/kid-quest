import { Circle, Container, Graphics, Sprite } from 'pixi.js';
import type { StickerDef } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { Ease } from '../core/Tween';
import type { AppContext } from './AppContext';

export interface RewardOverlayCallbacks {
  onReplay: () => void;
  onMap: () => void;
}

/**
 * Joyful zero-text sticker award celebration overlay:
 * - Rotating warm sunbeams behind a glossy newly earned 3D sticker
 * - Happy Gulu cheering beside it + golden star bursts
 * - Tapping the sticker sparkles it; two giant tactile clay buttons let child replay or go home
 */
export class RewardOverlay extends Container {
  private readonly rays = new Container();
  private readonly stickerWrap = new Container();
  private elapsed = 0;

  constructor(
    private readonly ctx: AppContext,
    sticker: StickerDef,
    private readonly cb: RewardOverlayCallbacks
  ) {
    super();

    // Soft warm translucent curtain
    const dim = new Graphics();
    dim.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x3b2c1d, alpha: 0.48 });
    dim.eventMode = 'static';
    this.addChild(dim);

    // Spinning sunlit golden rays behind sticker
    this.rays.position.set(DESIGN_W / 2, 470);
    const rayGfx = new Graphics();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const spread = 0.14;
      rayGfx
        .moveTo(0, 0)
        .lineTo(Math.cos(a - spread) * 440, Math.sin(a - spread) * 440)
        .lineTo(Math.cos(a + spread) * 440, Math.sin(a + spread) * 440)
        .closePath()
        .fill({ color: 0xffe478, alpha: 0.28 });
    }
    this.rays.addChild(rayGfx);
    this.addChild(this.rays);

    // Cheering Gulu beside the sticker
    const gulu = new Sprite(getTex('gulu_happy'));
    gulu.anchor.set(0.5);
    gulu.scale.set(0.58);
    gulu.position.set(570, 560);
    this.addChild(gulu);

    // Cheering Doudou on the right
    const doudou = new Sprite(getTex('doudou_clay'));
    doudou.anchor.set(0.5);
    doudou.scale.set(0.65);
    doudou.position.set(1355, 575);
    this.addChild(doudou);

    // Giant die-cut 3D Sticker badge in the center
    this.stickerWrap.position.set(DESIGN_W / 2, 470);
    const card = new Graphics();
    card.circle(0, 12, 186).fill({ color: 0x5a3a22, alpha: 0.22 });
    card.circle(0, 0, 184).fill({ color: 0xffffff }).stroke({ color: 0xffd23f, width: 14 });
    this.stickerWrap.addChild(card);

    const sp = new Sprite(getTex(sticker.artKey));
    sp.anchor.set(0.5);
    const stScale = 240 / Math.max(1, sp.texture.width, sp.texture.height);
    sp.scale.set(stScale);
    this.stickerWrap.addChild(sp);
    this.stickerWrap.scale.set(0.01);
    this.stickerWrap.eventMode = 'static';
    this.stickerWrap.cursor = 'pointer';
    this.stickerWrap.on('pointerdown', () => {
      this.ctx.sfx.play('sparkle');
      this.ctx.fx.burst(DESIGN_W / 2, 470, 26, 'star');
      this.ctx.tweenMgr.cancelTarget(this.stickerWrap.scale);
      void this.ctx.tweenMgr
        .to(this.stickerWrap.scale, { x: 1.18, y: 1.18 }, { duration: 140, ease: Ease.outQuad })
        .then(() =>
          this.ctx.tweenMgr.to(this.stickerWrap.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack })
        );
    });
    this.addChild(this.stickerWrap);

    // Two big zero-text clay action pills below: Replay (green circle with ▶) & Home (warm clay house)
    const btnRow = new Container();
    btnRow.position.set(DESIGN_W / 2, 825);
    btnRow.alpha = 0;

    // Big green Play Again button
    const replayBtn = new Container();
    replayBtn.position.set(-145, 0);
    const rg = new Graphics();
    rg.circle(0, 10, 92).fill({ color: 0x2c6e26, alpha: 0.35 });
    rg.circle(0, 0, 90).fill({ color: 0x62cc54 }).stroke({ color: 0xfff5dc, width: 10 });
    // Rounded play triangle
    rg.poly([-22, -34, 42, 0, -22, 34]).fill({ color: 0xffffff });
    replayBtn.addChild(rg);
    replayBtn.hitArea = new Circle(0, 0, 105);
    replayBtn.eventMode = 'static';
    replayBtn.cursor = 'pointer';
    replayBtn.on('pointerdown', () => {
      this.ctx.sfx.play('pop');
      this.cb.onReplay();
    });
    btnRow.addChild(replayBtn);

    // Big warm Home Map button
    const mapBtn = new Container();
    mapBtn.position.set(145, 0);
    const homeSp = new Sprite(getTex('btn_home'));
    homeSp.anchor.set(0.5);
    homeSp.scale.set(188 / Math.max(1, homeSp.texture.width));
    mapBtn.addChild(homeSp);
    mapBtn.hitArea = new Circle(0, 0, 105);
    mapBtn.eventMode = 'static';
    mapBtn.cursor = 'pointer';
    mapBtn.on('pointerdown', () => {
      this.ctx.sfx.play('tap');
      this.cb.onMap();
    });
    btnRow.addChild(mapBtn);

    this.addChild(btnRow);

    // Play celebration sequence
    this.ctx.sfx.play('win');
    this.ctx.fx.burst(DESIGN_W / 2, 470, 36, 'star');
    this.ctx.fx.burst(570, 480, 20, 'confetti');
    this.ctx.fx.burst(1355, 480, 20, 'confetti');
    this.ctx.hud.setNewStickerBadge(true);

    void this.ctx.voice.play('tts-v5/v5_win.mp3', '耶！咕噜吃饱啦，送你一张新贴纸！');
    void this.ctx.tweenMgr
      .to(this.stickerWrap.scale, { x: 1.05, y: 1.05 }, { duration: 540, ease: Ease.outElastic })
      .then(() => this.ctx.tweenMgr.to(btnRow, { alpha: 1 }, { duration: 280, ease: Ease.outQuad }));
  }

  update(dtMs: number): void {
    this.elapsed += dtMs / 1000;
    this.rays.rotation = this.elapsed * 0.45;
  }
}
