import { Circle, Container, Graphics, Sprite } from 'pixi.js';
import type { StickerDef } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { Ease } from '../core/Tween';
import type { AppContext } from './AppContext';

export interface RewardOverlayCallbacks {
  onReplay: () => void;
  onMap: () => void;
  winVoice?: { path: string; text: string };
}

/**
 * Exquisite Studio 3D Clay Celebration Overlay:
 * - Warm velvety dim curtain + layered golden sunlit halo (no harsh triangular spokes!)
 * - Studio clay cheering duo: gulu_happy (left) + doudou_cheer (right)
 * - Giant die-cut 3D sticker badge + glowing star orb swooping right into the top-right Sticker Book!
 * - Matching twin wooden-rim 3D clay buttons: btn_replay (mint ▶) & btn_home (house)
 */
export class RewardOverlay extends Container {
  private readonly glowHalo = new Container();
  private readonly stickerWrap = new Container();
  private readonly gulu: Sprite;
  private readonly doudou: Sprite;
  private elapsed = 0;

  constructor(
    private readonly ctx: AppContext,
    sticker: StickerDef,
    private readonly cb: RewardOverlayCallbacks
  ) {
    super();

    // Rich warm velvety scrim so background tray recedes completely behind the celebration
    const dim = new Graphics();
    dim.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x261d14, alpha: 0.62 });
    dim.eventMode = 'static';
    this.addChild(dim);

    // Soft layered golden radial sunlit glow behind the sticker (dreamy & refined)
    this.glowHalo.position.set(DESIGN_W / 2, 465);
    const halo = new Graphics();
    halo.circle(0, 0, 390).fill({ color: 0xffd966, alpha: 0.1 });
    halo.circle(0, 0, 300).fill({ color: 0xffe47a, alpha: 0.16 });
    halo.circle(0, 0, 235).fill({ color: 0xfff0a6, alpha: 0.24 });
    // Soft rotating dotted sparkle ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rad = i % 2 === 0 ? 255 : 290;
      const r = i % 2 === 0 ? 11 : 7;
      halo.circle(Math.cos(a) * rad, Math.sin(a) * rad, r).fill({ color: 0xfff5c0, alpha: 0.72 });
    }
    this.glowHalo.addChild(halo);
    this.addChild(this.glowHalo);

    // Studio 3D clay cheering duo flanking the sticker!
    this.gulu = new Sprite(getTex('gulu_happy'));
    this.gulu.anchor.set(0.5);
    this.gulu.scale.set(355 / Math.max(1, this.gulu.texture.height));
    this.gulu.position.set(545, 535);
    this.addChild(this.gulu);

    this.doudou = new Sprite(getTex('doudou_cheer'));
    this.doudou.anchor.set(0.5);
    this.doudou.scale.set(345 / Math.max(1, this.doudou.texture.height));
    this.doudou.position.set(1375, 535);
    this.addChild(this.doudou);

    // Giant die-cut 3D Sticker badge in center
    this.stickerWrap.position.set(DESIGN_W / 2, 465);
    const card = new Graphics();
    card.circle(0, 14, 192).fill({ color: 0x2a1808, alpha: 0.28 });
    card.circle(0, 0, 188).fill({ color: 0xffffff }).stroke({ color: 0xffd23f, width: 14 });
    card.circle(0, 0, 166).stroke({ color: 0xfff0b3, width: 5 });
    this.stickerWrap.addChild(card);

    const sp = new Sprite(getTex(sticker.artKey));
    sp.anchor.set(0.5);
    const stScale = 242 / Math.max(1, sp.texture.width, sp.texture.height);
    sp.scale.set(stScale);
    this.stickerWrap.addChild(sp);
    this.stickerWrap.scale.set(0.01);
    this.stickerWrap.eventMode = 'static';
    this.stickerWrap.cursor = 'pointer';
    this.stickerWrap.on('pointerdown', () => {
      this.ctx.sfx.play('sparkle');
      this.ctx.fx.burst(DESIGN_W / 2, 465, 28, 'star');
      this.ctx.tweenMgr.cancelTarget(this.stickerWrap.scale);
      void this.ctx.tweenMgr
        .to(this.stickerWrap.scale, { x: 1.16, y: 1.16 }, { duration: 130, ease: Ease.outQuad })
        .then(() =>
          this.ctx.tweenMgr.to(this.stickerWrap.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack })
        );
    });
    this.addChild(this.stickerWrap);

    // Twin matching studio 3D clay wooden-rim action buttons below: Replay & Home
    const btnRow = new Container();
    btnRow.position.set(DESIGN_W / 2, 825);
    btnRow.alpha = 0;

    const addClayAction = (texKey: string, xPos: number, onTap: () => void) => {
      const btn = new Container();
      btn.position.set(xPos, 0);
      const shadow = new Graphics();
      shadow.ellipse(0, 82, 86, 26).fill({ color: 0x1a1008, alpha: 0.36 });
      btn.addChild(shadow);

      const sprite = new Sprite(getTex(texKey));
      sprite.anchor.set(0.5);
      sprite.scale.set(192 / Math.max(1, sprite.texture.width, sprite.texture.height));
      btn.addChild(sprite);

      btn.hitArea = new Circle(0, 0, 108);
      btn.eventMode = 'static';
      btn.cursor = 'pointer';
      btn.on('pointerdown', () => {
        this.ctx.sfx.play('pop');
        void this.ctx.tweenMgr
          .to(btn.scale, { x: 0.9, y: 0.9 }, { duration: 85, ease: Ease.outQuad })
          .then(() => this.ctx.tweenMgr.to(btn.scale, { x: 1, y: 1 }, { duration: 150, ease: Ease.outBack }))
          .then(onTap);
      });
      btnRow.addChild(btn);
    };

    addClayAction('btn_replay', -150, () => this.cb.onReplay());
    addClayAction('btn_home', 150, () => this.cb.onMap());
    this.addChild(btnRow);

    // Launch celebration bursts + orb swoop into top-right Sticker Book icon!
    this.ctx.sfx.play('win');
    this.ctx.fx.burst(DESIGN_W / 2, 465, 36, 'star');
    this.ctx.fx.burst(545, 480, 18, 'confetti');
    this.ctx.fx.burst(1375, 480, 18, 'confetti');

    const winVoice = this.cb.winVoice ?? {
      path: 'tts-v5/v5_win.mp3',
      text: '耶！咕噜吃饱啦，送你一张新贴纸！',
    };
    void this.ctx.voice.play(winVoice.path, winVoice.text);
    void this.ctx.tweenMgr
      .to(this.stickerWrap.scale, { x: 1.04, y: 1.04 }, { duration: 540, ease: Ease.outElastic })
      .then(() => {
        this.launchBookSwoop();
        return this.ctx.tweenMgr.to(btnRow, { alpha: 1 }, { duration: 280, ease: Ease.outQuad });
      });
  }

  /** Golden sparkle orb flies gracefully from the earned sticker into the top-right Sticker Book button. */
  private launchBookSwoop(): void {
    const target = this.ctx.hud.getBookGlobalPos();
    const orb = new Graphics();
    orb.circle(0, 0, 26).fill({ color: 0xffd23f }).stroke({ color: 0xffffff, width: 6 });
    orb.position.set(DESIGN_W / 2, 465);
    this.addChild(orb);

    const state = { t: 0 };
    const sx = DESIGN_W / 2;
    const sy = 465;
    const cx = (sx + target.x) / 2 + 60;
    const cy = Math.min(sy, target.y) - 90;

    void this.ctx.tweenMgr
      .to(state, { t: 1 }, {
        duration: 620,
        ease: Ease.inOutSine,
        onUpdate: () => {
          const u = 1 - state.t;
          orb.x = u * u * sx + 2 * u * state.t * cx + state.t * state.t * target.x;
          orb.y = u * u * sy + 2 * u * state.t * cy + state.t * state.t * target.y;
          orb.scale.set(1 - state.t * 0.45);
        },
      })
      .then(() => {
        if (!orb.destroyed) orb.destroy();
        this.ctx.hud.setNewStickerBadge(true);
        this.ctx.fx.burst(target.x, target.y, 16, 'star');
        this.ctx.sfx.play('sparkle');
        void this.ctx.tweenMgr
          .to(this.ctx.hud.bookBtn.scale, { x: 1.2, y: 1.2 }, { duration: 140, ease: Ease.outQuad })
          .then(() =>
            this.ctx.tweenMgr.to(
              this.ctx.hud.bookBtn.scale,
              { x: 1, y: 1 },
              { duration: 260, ease: Ease.outBack }
            )
          );
      });
  }

  update(dtMs: number): void {
    this.elapsed += dtMs / 1000;
    this.glowHalo.rotation = this.elapsed * 0.32;
    // Cheerful gentle celebration bob for both Gulu & Doudou
    this.gulu.y = 535 + Math.sin(this.elapsed * 4.2) * 10;
    this.doudou.y = 535 + Math.sin(this.elapsed * 4.2 + 0.8) * 10;
  }
}
