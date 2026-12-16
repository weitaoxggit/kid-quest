import { Circle, Container, Graphics, Sprite } from 'pixi.js';
import { STICKER_CATALOG, type StickerDef } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import { makeDraggable, type DraggableHandle } from '../ui/DragController';
import type { AppContext } from './AppContext';

export type BookViewMode = 'album' | 'stage';

export interface StickerBookDebugState {
  mode: BookViewMode;
  ownedCount: number;
  placedCount: number;
  toggleAlbumPos: { x: number; y: number };
  toggleStagePos: { x: number; y: number };
  dockItems: Array<{ id: string; x: number; y: number }>;
  stageItems: Array<{ id: string; x: number; y: number }>;
}

const DOCK_Y = 930;
const GULU_STAGE_POS = { x: 265, y: 635 };
const DOUDOU_STAGE_POS = { x: 1655, y: 635 };

/**
 * Dual-Mode Clay Sticker Book & Sago-Mini-Style Interactive Sandbox Stage:
 * - Mode 1 ('album'): 6x3 wooden die-cut sticker collection (18 stickers), tap any owned sticker to hear its voice & cheer
 * - Mode 2 ('stage'): Open picnic island where kids drag owned stickers onto grass/sky, persist layout, and trigger buddy reactions!
 */
export class StickerBookScene implements V5Scene {
  readonly name = 'book';
  readonly root = new Container();

  private mode: BookViewMode = 'album';
  private readonly viewLayer = new Container();
  private readonly toggleLayer = new Container();
  private sparkleT = 0;
  private ownedSprites: { sp: Sprite; baseScale: number; phase: number }[] = [];
  private activeDrags: DraggableHandle[] = [];
  private dockItemsMeta: Array<{ id: string; x: number; y: number }> = [];
  private stageItemsMeta: Array<{ id: string; x: number; y: number }> = [];
  private stageGulu?: Sprite;
  private stageDoudou?: Sprite;

  constructor(private readonly ctx: AppContext) {}

  enter(): void {
    this.ctx.setBackdropEdge(null, 0xa6dfff, 0xa6dfff);
    this.ctx.hud.setMode('book');
    this.ctx.hud.setNewStickerBadge(false);

    // Default to Interactive Stage if child already placed toys or switch effortlessly via top toggle
    this.mode = this.ctx.save.stickerStage.length > 0 ? 'stage' : 'album';

    this.root.addChild(this.viewLayer);
    this.buildModeToggle();
    this.root.addChild(this.toggleLayer);

    this.renderCurrentMode(true);
  }

  private buildModeToggle(): void {
    this.toggleLayer.position.set(DESIGN_W / 2, 102);
    const pill = new Graphics();
    pill.roundRect(-146, -42, 292, 84, 42).fill({ color: 0xc98a55 }).stroke({ color: 0xffe6c2, width: 5 });
    pill.roundRect(-136, -34, 272, 68, 34).fill({ color: 0xfff8ea });
    this.toggleLayer.addChild(pill);

    const addSwitch = (key: string, xPos: number, targetMode: BookViewMode) => {
      const btn = new Container();
      btn.position.set(xPos, 0);
      const hi = new Graphics();
      hi.circle(0, 0, 32).fill({ color: 0xffd23f, alpha: 0.45 });
      hi.name = `hi_${targetMode}`;
      btn.addChild(hi);

      const icon = new Sprite(getTex(key));
      icon.anchor.set(0.5);
      icon.scale.set(52 / Math.max(1, icon.texture.width, icon.texture.height));
      btn.addChild(icon);

      btn.hitArea = new Circle(0, 0, 56);
      btn.eventMode = 'static';
      btn.cursor = 'pointer';
      btn.on('pointerdown', () => {
        this.ctx.sfx.unlock();
        if (this.mode === targetMode) return;
        this.ctx.sfx.play('pop');
        this.mode = targetMode;
        this.renderCurrentMode(false);
      });
      this.toggleLayer.addChild(btn);
    };

    addSwitch('prop_book', -68, 'album');
    addSwitch('sticker_star', 68, 'stage');
  }

  private syncToggleHighlight(): void {
    for (const c of this.toggleLayer.children) {
      const hiAlbum = c.getChildByName('hi_album');
      const hiStage = c.getChildByName('hi_stage');
      if (hiAlbum) hiAlbum.visible = this.mode === 'album';
      if (hiStage) hiStage.visible = this.mode === 'stage';
    }
  }

  private clearView(): void {
    for (const d of this.activeDrags) d.destroy();
    this.activeDrags = [];
    this.ownedSprites = [];
    this.dockItemsMeta = [];
    this.stageItemsMeta = [];
    this.stageGulu = undefined;
    this.stageDoudou = undefined;
    this.viewLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  private renderCurrentMode(isInitial: boolean): void {
    this.clearView();
    this.syncToggleHighlight();
    if (this.mode === 'album') {
      this.renderAlbumView(isInitial);
    } else {
      this.renderStageView(isInitial);
    }
  }

  private renderAlbumView(isInitial: boolean): void {
    this.ctx.setBackdropEdge(null, 0xa6dfff, 0xa6dfff);
    const bg = new Graphics();
    bg.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0xa6dfff });
    this.viewLayer.addChild(bg);

    for (const cfg of [
      { x: 160, y: 895, s: 0.95 },
      { x: 1760, y: 910, s: 1.0 },
    ]) {
      const cl = new Sprite(getTex('prop_fog_cloud'));
      cl.anchor.set(0.5);
      cl.position.set(cfg.x, cfg.y);
      cl.scale.set(cfg.s);
      cl.alpha = 0.88;
      this.viewLayer.addChild(cl);
    }

    const bx = 180;
    const by = 165;
    const bw = 1560;
    const bh = 845;
    const book = new Graphics();
    book.roundRect(bx + 10, by + 22, bw, bh, 56).fill({ color: 0x3b76a1, alpha: 0.25 });
    book.roundRect(bx, by, bw, bh, 52).fill({ color: 0xd08d52 }).stroke({ color: 0xffe2be, width: 6 });
    book.roundRect(bx + 36, by + 32, bw - 72, bh - 64, 38).fill({ color: 0xfff8e8 });
    book.rect(DESIGN_W / 2 - 14, by + 32, 28, bh - 64).fill({ color: 0xe7d6b5, alpha: 0.65 });
    book.rect(DESIGN_W / 2 - 3, by + 32, 6, bh - 64).fill({ color: 0xc9af82, alpha: 0.45 });
    this.viewLayer.addChild(book);

    const ownedSet = new Set(this.ctx.save.stickers);
    const pipBar = new Container();
    pipBar.position.set(DESIGN_W / 2, by + 72);
    for (let i = 0; i < STICKER_CATALOG.length; i++) {
      const filled = i < ownedSet.size;
      const dot = new Graphics();
      dot
        .circle((i - (STICKER_CATALOG.length - 1) / 2) * 28, 0, filled ? 10 : 7)
        .fill({ color: filled ? 0xffd23f : 0xe5d4b2 })
        .stroke({ color: 0xffffff, width: 2.5 });
      pipBar.addChild(dot);
    }
    this.viewLayer.addChild(pipBar);

    const cols = 6;
    const startX = 345;
    const startY = 345;
    const gapX = 238;
    const gapY = 232;

    STICKER_CATALOG.forEach((st, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const sx = startX + col * gapX + (col >= 3 ? 38 : -16);
      const sy = startY + row * gapY;
      const owned = ownedSet.has(st.id);

      const slot = new Container();
      slot.position.set(sx, sy);

      const bed = new Graphics();
      bed
        .circle(0, 0, 82)
        .fill({ color: owned ? 0xfff2cc : 0xf4e7cc })
        .stroke({ color: owned ? 0xffd23f : 0xe4d2af, width: owned ? 5 : 3.5 });
      slot.addChild(bed);

      if (owned) {
        const backing = new Graphics();
        backing.circle(0, 5, 70).fill({ color: 0xc9ad81, alpha: 0.25 });
        backing.circle(0, 0, 70).fill({ color: 0xffffff });
        slot.addChild(backing);

        const sp = new Sprite(getTex(st.artKey));
        sp.anchor.set(0.5);
        const sScale = 114 / Math.max(1, sp.texture.width, sp.texture.height);
        sp.scale.set(0.01);
        slot.addChild(sp);

        void this.ctx.tweenMgr.to(
          sp.scale,
          { x: sScale, y: sScale },
          { duration: 340, delay: idx * 35, ease: Ease.outBack }
        );
        this.ownedSprites.push({ sp, baseScale: sScale, phase: idx * 0.9 });

        slot.hitArea = new Circle(0, 0, 88);
        slot.eventMode = 'static';
        slot.cursor = 'pointer';
        slot.on('pointerdown', () => {
          this.ctx.sfx.unlock();
          this.ctx.sfx.play('sparkle');
          this.ctx.fx.burst(sx, sy, 18, 'star');
          this.ctx.tweenMgr.cancelTarget(slot.scale);
          void this.ctx.tweenMgr
            .to(slot.scale, { x: 1.22, y: 1.22 }, { duration: 150, ease: Ease.outQuad })
            .then(() => {
              if (!slot.destroyed) {
                return this.ctx.tweenMgr.to(slot.scale, { x: 1, y: 1 }, { duration: 280, ease: Ease.outBack });
              }
            });
          void this.ctx.voice.play(st.sayAudio, st.spokenName);
        });
      } else {
        const ghost = new Sprite(getTex(st.artKey));
        ghost.anchor.set(0.5);
        ghost.scale.set(96 / Math.max(1, ghost.texture.width, ghost.texture.height));
        ghost.tint = 0xdbc8a6;
        ghost.alpha = 0.34;
        slot.addChild(ghost);
      }

      this.viewLayer.addChild(slot);
    });

    if (isInitial) {
      if (ownedSet.size > 0) {
        void this.ctx.voice.play('tts-v5/v5_book.mp3', '这是你的贴纸册，点贴纸听听看！');
      } else {
        void this.ctx.voice.play('tts-v5/v5_book_empty.mp3', '去玩游戏，就可以收集好多漂亮贴纸哦！');
      }
    }
  }

  private renderStageView(isInitial: boolean): void {
    this.ctx.setBackdropEdge('bg_picnic', 0x9bd7f7, 0x72b652);
    const bg = new Sprite(getTex('bg_picnic'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.viewLayer.addChild(bg);

    // Interactive Gulu & Doudou playground hosts on the grass edges
    const gulu = new Sprite(getTex('gulu_idle'));
    gulu.anchor.set(0.5);
    gulu.scale.set(275 / Math.max(1, gulu.texture.height));
    gulu.position.set(GULU_STAGE_POS.x, GULU_STAGE_POS.y);
    gulu.eventMode = 'static';
    gulu.cursor = 'pointer';
    gulu.on('pointerdown', () => {
      this.ctx.sfx.play('burp');
      this.ctx.fx.burst(GULU_STAGE_POS.x, GULU_STAGE_POS.y - 40, 14, 'bubble');
      gulu.texture = getTex('gulu_happy');
      window.setTimeout(() => {
        if (!gulu.destroyed) gulu.texture = getTex('gulu_idle');
      }, 900);
    });
    this.viewLayer.addChild(gulu);
    this.stageGulu = gulu;

    const doudou = new Sprite(getTex('doudou_clay'));
    doudou.anchor.set(0.5);
    doudou.scale.set(275 / Math.max(1, doudou.texture.height));
    doudou.position.set(DOUDOU_STAGE_POS.x, DOUDOU_STAGE_POS.y);
    doudou.eventMode = 'static';
    doudou.cursor = 'pointer';
    doudou.on('pointerdown', () => {
      this.ctx.sfx.play('giggle');
      this.ctx.fx.burst(DOUDOU_STAGE_POS.x, DOUDOU_STAGE_POS.y - 40, 14, 'star');
      void this.ctx.voice.play('tts-v5/v5_doudou_giggle.mp3', '嘻嘻，我在这里呀！');
    });
    this.viewLayer.addChild(doudou);
    this.stageDoudou = doudou;

    // Bottom wooden dock for owned stickers
    const dock = new Graphics();
    dock.roundRect(140, 845, 1640, 175, 42).fill({ color: 0xc98a55 }).stroke({ color: 0xffe6c2, width: 5 });
    dock.roundRect(156, 858, 1608, 149, 32).fill({ color: 0xfff8ea });
    this.viewLayer.addChild(dock);

    const stickerById = Object.fromEntries(STICKER_CATALOG.map((s) => [s.id, s]));
    const ownedDefs = this.ctx.save.stickers
      .map((id) => stickerById[id])
      .filter((s): s is StickerDef => Boolean(s));

    // Render placed stage stickers
    this.ctx.save.stickerStage.forEach((placed, idx) => {
      const def = stickerById[placed.id];
      if (def) this.mountStageSticker(def, placed.x, placed.y, idx);
    });

    // Render draggable dock items (up to 12 visible cleanly in row)
    const shownDock = ownedDefs.slice(0, 12);
    const spacing = shownDock.length > 8 ? 124 : 148;
    const startX = DESIGN_W / 2 - ((shownDock.length - 1) * spacing) / 2;

    shownDock.forEach((def, idx) => {
      const dx = startX + idx * spacing;
      const dy = DOCK_Y;
      this.dockItemsMeta.push({ id: def.id, x: dx, y: dy });

      const itemNode = new Container();
      itemNode.position.set(dx, dy);
      const circle = new Graphics();
      circle.circle(0, 0, 56).fill({ color: 0xffffff }).stroke({ color: 0xffd23f, width: 5 });
      itemNode.addChild(circle);

      const sp = new Sprite(getTex(def.artKey));
      sp.anchor.set(0.5);
      sp.scale.set(84 / Math.max(1, sp.texture.width, sp.texture.height));
      itemNode.addChild(sp);
      itemNode.hitArea = new Circle(0, 0, 62);
      this.viewLayer.addChild(itemNode);

      const drag = makeDraggable(itemNode, {
        homeX: dx,
        homeY: dy,
        magnetRadius: 1,
        getTargets: () => [],
        tweenMgr: this.ctx.tweenMgr,
        onLift: () => {
          this.ctx.sfx.play('pickup');
        },
        onTap: () => {
          this.ctx.sfx.play('pop');
          void this.ctx.voice.play(def.sayAudio, def.spokenName);
        },
        onDrop: () => {
          if (itemNode.y < 800) {
            const px = Math.max(180, Math.min(1740, Math.round(itemNode.x)));
            const py = Math.max(180, Math.min(790, Math.round(itemNode.y)));
            this.handlePlaceFromDock(def, px, py);
          }
          if (!itemNode.destroyed) {
            itemNode.position.set(dx, dy);
            itemNode.rotation = 0;
            itemNode.scale.set(1);
          }
        },
      });
      this.activeDrags.push(drag);
    });

    if (isInitial || this.ctx.save.stickerStage.length === 0) {
      void this.ctx.voice.play('tts-v5/v5_stage_intro.mp3', '把贴纸拖到草地上，打造你的黏土小乐园吧！');
    }
  }

  private handlePlaceFromDock(def: StickerDef, x: number, y: number): void {
    // Check food feed easter egg on stage Gulu!
    if (def.isFood && Math.hypot(x - GULU_STAGE_POS.x, y - GULU_STAGE_POS.y) < 185 && this.stageGulu) {
      this.ctx.sfx.play('chew');
      this.ctx.fx.burst(GULU_STAGE_POS.x, GULU_STAGE_POS.y - 30, 18, 'star');
      this.stageGulu.texture = getTex('gulu_happy');
      void this.ctx.voice.play(def.sayAudio, def.spokenName);
      window.setTimeout(() => {
        if (this.stageGulu && !this.stageGulu.destroyed) this.stageGulu.texture = getTex('gulu_idle');
      }, 1000);
      return;
    }

    if (this.ctx.save.stickerStage.length >= 20) {
      this.ctx.save.stickerStage.shift();
    }
    this.ctx.save.stickerStage.push({ id: def.id, x, y });
    this.ctx.persistSave();
    this.ctx.sfx.play('sparkle');
    this.ctx.fx.burst(x, y, 16, 'star');
    void this.ctx.voice.play(def.sayAudio, def.spokenName);
    this.renderCurrentMode(false);
  }

  private mountStageSticker(def: StickerDef, x: number, y: number, idx: number): void {
    const node = new Container();
    node.position.set(x, y);

    const backing = new Graphics();
    backing.circle(0, 6, 72).fill({ color: 0x3b2a16, alpha: 0.22 });
    backing.circle(0, 0, 70).fill({ color: 0xffffff }).stroke({ color: 0xffd23f, width: 6 });
    node.addChild(backing);

    const sp = new Sprite(getTex(def.artKey));
    sp.anchor.set(0.5);
    const sScale = 110 / Math.max(1, sp.texture.width, sp.texture.height);
    sp.scale.set(sScale);
    node.addChild(sp);
    node.hitArea = new Circle(0, 0, 76);

    this.stageItemsMeta.push({ id: def.id, x, y });
    this.viewLayer.addChild(node);

    const drag = makeDraggable(node, {
      homeX: x,
      homeY: y,
      magnetRadius: 1,
      getTargets: () => [],
      tweenMgr: this.ctx.tweenMgr,
      onLift: () => {
        this.ctx.sfx.play('pickup');
      },
      onTap: () => {
        this.ctx.sfx.play('sparkle');
        this.ctx.fx.burst(node.x, node.y, 14, 'star');
        void this.ctx.voice.play(def.sayAudio, def.spokenName);
        if (this.stageDoudou) {
          this.stageDoudou.texture = getTex('doudou_cheer');
          window.setTimeout(() => {
            if (this.stageDoudou && !this.stageDoudou.destroyed) this.stageDoudou.texture = getTex('doudou_clay');
          }, 800);
        }
      },
      onDrop: () => {
        if (node.y >= 800) {
          // Dragged back down to dock -> remove from stage cleanly
          this.ctx.save.stickerStage.splice(idx, 1);
          this.ctx.persistSave();
          this.ctx.sfx.play('pop');
          this.renderCurrentMode(false);
          return;
        }
        const nx = Math.max(180, Math.min(1740, Math.round(node.x)));
        const ny = Math.max(180, Math.min(790, Math.round(node.y)));
        if (def.isFood && Math.hypot(nx - GULU_STAGE_POS.x, ny - GULU_STAGE_POS.y) < 185 && this.stageGulu) {
          this.ctx.save.stickerStage.splice(idx, 1);
          this.ctx.persistSave();
          this.ctx.sfx.play('chew');
          this.ctx.fx.burst(GULU_STAGE_POS.x, GULU_STAGE_POS.y - 30, 18, 'star');
          this.stageGulu.texture = getTex('gulu_happy');
          this.renderCurrentMode(false);
          return;
        }
        const entry = this.ctx.save.stickerStage[idx];
        if (entry) {
          entry.x = nx;
          entry.y = ny;
          this.ctx.persistSave();
          this.stageItemsMeta[idx] = { id: def.id, x: nx, y: ny };
        }
        if (!node.destroyed) {
          node.position.set(nx, ny);
          node.rotation = 0;
        }
      },
    });
    this.activeDrags.push(drag);
  }

  getDebugState(): StickerBookDebugState {
    return {
      mode: this.mode,
      ownedCount: this.ctx.save.stickers.length,
      placedCount: this.ctx.save.stickerStage.length,
      toggleAlbumPos: { x: DESIGN_W / 2 - 68, y: 102 },
      toggleStagePos: { x: DESIGN_W / 2 + 68, y: 102 },
      dockItems: this.dockItemsMeta,
      stageItems: this.stageItemsMeta,
    };
  }

  update(dtMs: number): void {
    this.sparkleT += dtMs / 1000;
    for (const item of this.ownedSprites) {
      if (!item.sp.destroyed) {
        item.sp.rotation = Math.sin(this.sparkleT * 2 + item.phase) * 0.05;
      }
    }
  }

  exit(): void {
    this.clearView();
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
