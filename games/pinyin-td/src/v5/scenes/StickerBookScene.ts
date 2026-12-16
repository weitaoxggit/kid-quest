import { Circle, Container, Graphics, Sprite } from 'pixi.js';
import { STICKER_CATALOG } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import type { AppContext } from './AppContext';

/**
 * Zero-text tactile Clay Sticker Book:
 * - Warm wooden album frame with cream spread & 12 circular sticker slots
 * - Collected 3D stickers pop with white die-cut rims and play sparkle + name on tap
 */
export class StickerBookScene implements V5Scene {
  readonly name = 'book';
  readonly root = new Container();
  private sparkleT = 0;
  private ownedSprites: { sp: Sprite; baseScale: number; phase: number }[] = [];

  constructor(private readonly ctx: AppContext) {}

  enter(): void {
    this.ctx.setBackdropEdge(null, 0xa6dfff, 0xa6dfff);
    this.ctx.hud.setMode('book');
    this.ctx.hud.setNewStickerBadge(false);

    // Soft sunny sky backdrop
    const bg = new Graphics();
    bg.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0xa6dfff });
    this.root.addChild(bg);

    // Subtle decorative 3D clay clouds behind album
    const c1 = new Sprite(getTex('prop_fog_cloud'));
    c1.anchor.set(0.5);
    c1.position.set(160, 895);
    c1.scale.set(0.95);
    c1.alpha = 0.88;
    this.root.addChild(c1);

    const c2 = new Sprite(getTex('prop_fog_cloud'));
    c2.anchor.set(0.5);
    c2.position.set(1760, 910);
    c2.scale.set(1.0);
    c2.alpha = 0.88;
    this.root.addChild(c2);

    // Thick 3D wooden clay album cover
    const bx = 220;
    const by = 135;
    const bw = 1480;
    const bh = 860;
    const book = new Graphics();
    // Shadow
    book.roundRect(bx + 10, by + 22, bw, bh, 56).fill({ color: 0x3b76a1, alpha: 0.25 });
    // Caramel wooden cover
    book.roundRect(bx, by, bw, bh, 52).fill({ color: 0xd08d52 }).stroke({ color: 0xffe2be, width: 6 });
    // Inner warm cream double-page spread
    book.roundRect(bx + 36, by + 32, bw - 72, bh - 64, 38).fill({ color: 0xfff8e8 });
    // Center book spine crease shadow
    book.rect(DESIGN_W / 2 - 14, by + 32, 28, bh - 64).fill({ color: 0xe7d6b5, alpha: 0.65 });
    book.rect(DESIGN_W / 2 - 3, by + 32, 6, bh - 64).fill({ color: 0xc9af82, alpha: 0.45 });
    this.root.addChild(book);

    // Top progress star pips (12 dots showing collection progress, zero text!)
    const ownedSet = new Set(this.ctx.save.stickers);
    const pipBar = new Container();
    pipBar.position.set(DESIGN_W / 2, by + 84);
    for (let i = 0; i < STICKER_CATALOG.length; i++) {
      const filled = i < ownedSet.size;
      const dot = new Graphics();
      dot
        .circle((i - (STICKER_CATALOG.length - 1) / 2) * 34, 0, filled ? 11 : 8)
        .fill({ color: filled ? 0xffd23f : 0xe5d4b2 })
        .stroke({ color: 0xffffff, width: 3 });
      pipBar.addChild(dot);
    }
    this.root.addChild(pipBar);

    // 4 x 3 Sticker Grid
    const cols = 4;
    const startX = 450;
    const startY = 338;
    const gapX = 340;
    const gapY = 248;

    STICKER_CATALOG.forEach((st, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const sx = startX + col * gapX + (col >= 2 ? 40 : -40);
      const sy = startY + row * gapY;
      const owned = ownedSet.has(st.id);

      const slot = new Container();
      slot.position.set(sx, sy);

      // Soft circular recessed sticker bed
      const bed = new Graphics();
      bed
        .circle(0, 0, 96)
        .fill({ color: owned ? 0xfff2cc : 0xf4e7cc })
        .stroke({ color: owned ? 0xffd23f : 0xe4d2af, width: owned ? 6 : 4 });
      slot.addChild(bed);

      if (owned) {
        // Thick white die-cut sticker backing circle
        const backing = new Graphics();
        backing.circle(0, 6, 82).fill({ color: 0xc9ad81, alpha: 0.25 });
        backing.circle(0, 0, 82).fill({ color: 0xffffff });
        slot.addChild(backing);

        const sp = new Sprite(getTex(st.artKey));
        sp.anchor.set(0.5);
        const sScale = 136 / Math.max(1, sp.texture.width, sp.texture.height);
        sp.scale.set(0.01);
        slot.addChild(sp);

        // Joyful staggered pop-in animation
        void this.ctx.tweenMgr.to(
          sp.scale,
          { x: sScale, y: sScale },
          { duration: 360, delay: idx * 45, ease: Ease.outBack }
        );
        this.ownedSprites.push({ sp, baseScale: sScale, phase: idx * 0.9 });

        slot.hitArea = new Circle(0, 0, 102);
        slot.eventMode = 'static';
        slot.cursor = 'pointer';
        slot.on('pointerdown', () => {
          this.ctx.sfx.unlock();
          this.ctx.sfx.play('sparkle');
          this.ctx.fx.burst(sx, sy, 18, 'star');
          this.ctx.tweenMgr.cancelTarget(slot.scale);
          void this.ctx.tweenMgr
            .to(slot.scale, { x: 1.22, y: 1.22 }, { duration: 150, ease: Ease.outQuad })
            .then(() => this.ctx.tweenMgr.to(slot.scale, { x: 1, y: 1 }, { duration: 280, ease: Ease.outBack }));
          void this.ctx.voice.play('tts-v5/v5_yum_3.mp3', st.spokenName);
        });
      } else {
        // Soft silhouette placeholder (inviting, never a grey padlock)
        const ghost = new Sprite(getTex(st.artKey));
        ghost.anchor.set(0.5);
        const gScale = 112 / Math.max(1, ghost.texture.width, ghost.texture.height);
        ghost.scale.set(gScale);
        ghost.tint = 0xdbc8a6;
        ghost.alpha = 0.35;
        slot.addChild(ghost);
      }

      this.root.addChild(slot);
    });

    if (ownedSet.size > 0) {
      void this.ctx.voice.play('tts-v5/v5_book.mp3', '这是你的贴纸册，点贴纸听听看！');
    } else {
      void this.ctx.voice.play('tts-v5/v5_book_empty.mp3', '去玩游戏，就可以收集好多漂亮贴纸哦！');
    }
  }

  update(dtMs: number): void {
    this.sparkleT += dtMs / 1000;
    for (const item of this.ownedSprites) {
      item.sp.rotation = Math.sin(this.sparkleT * 2 + item.phase) * 0.05;
    }
  }

  exit(): void {
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
