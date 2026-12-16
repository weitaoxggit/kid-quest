import { Container, Graphics, Sprite } from 'pixi.js';
import {
  isShapeMatch,
  SHAPE_CREATIONS,
  SHAPE_LABELS,
  SHAPE_VOICE_CANDIDATES,
  SHAPE_VOICE_CLIPS,
  type ShapeCreationDef,
  type ShapeKind,
  type ShapeSlotDef,
} from '../content/shapeItems';
import { pickNextSticker } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import type { VoiceCandidate } from '../input/GestureMath';
import { recordAnswer } from '../learn/Mastery';
import { ClayButton } from '../ui/ClayButton';
import { makeDraggable, type DraggableHandle, type DropTarget } from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const TRAY_Y = 876;
const MAGNET_R = 138;

export interface ShapeDebugState {
  round: number;
  totalRounds: number;
  creationId: string;
  placedCount: number;
  totalSlots: number;
  locked: boolean;
  finished: boolean;
  slots: Array<{ id: string; kind: ShapeKind; x: number; y: number; placed: boolean }>;
  pieces: Array<{ id: string; kind: ShapeKind; x: number; y: number; placed: boolean }>;
}

interface SlotRuntime {
  def: ShapeSlotDef;
  outline: Graphics;
  placed: boolean;
}

interface PieceRuntime {
  id: string;
  slotId: string;
  kind: ShapeKind;
  def: ShapeSlotDef;
  node: Container;
  trayX: number;
  trayY: number;
  trayScale: number;
  placed: boolean;
  drag: DraggableHandle;
}

/** Build star polygon points centered at (0, 0). */
function starPoints(outerR: number, innerR: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    pts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  return pts;
}

/** Draw a shape path onto `g` centered at (cx, cy). */
function traceShape(g: Graphics, kind: ShapeKind, w: number, h: number, cx = 0, cy = 0): void {
  if (kind === 'circle') {
    g.circle(cx, cy, Math.min(w, h) / 2);
  } else if (kind === 'square' || kind === 'rect') {
    const r = Math.min(w, h) * 0.22;
    g.roundRect(cx - w / 2, cy - h / 2, w, h, r);
  } else if (kind === 'triangle') {
    const hw = w / 2;
    const hh = h / 2;
    g.poly([cx, cy - hh, cx + hw, cy + hh, cx - hw, cy + hh]);
  } else {
    const r = Math.min(w, h) / 2;
    const pts = starPoints(r, r * 0.46).map((v, idx) => (idx % 2 === 0 ? v + cx : v + cy));
    g.poly(pts);
  }
}

/** Render a plush 3D clay geometric block with bevel, soft shadow & specular highlight! */
function buildClayBlock(slot: ShapeSlotDef): Container {
  const wrap = new Container();

  const shadow = new Graphics();
  traceShape(shadow, slot.kind, slot.w, slot.h, 0, 12);
  shadow.fill({ color: 0x3b2a16, alpha: 0.2 });

  const bevel = new Graphics();
  traceShape(bevel, slot.kind, slot.w, slot.h, 0, 7);
  bevel.fill({ color: slot.darkColor });

  const body = new Graphics();
  traceShape(body, slot.kind, slot.w, slot.h, 0, 0);
  body.fill({ color: slot.color }).stroke({ color: 0xffffff, width: 5, alpha: 0.78 });

  // Soft upper-left clay gloss sheen
  const sheen = new Graphics();
  if (slot.kind === 'circle') {
    sheen
      .ellipse(-slot.w * 0.16, -slot.h * 0.2, slot.w * 0.19, slot.h * 0.11)
      .fill({ color: 0xffffff, alpha: 0.36 });
  } else if (slot.kind === 'triangle') {
    sheen
      .ellipse(-slot.w * 0.05, -slot.h * 0.08, slot.w * 0.12, slot.h * 0.09)
      .fill({ color: 0xffffff, alpha: 0.3 });
  } else if (slot.kind === 'star') {
    sheen
      .circle(-slot.w * 0.06, -slot.h * 0.12, slot.w * 0.12)
      .fill({ color: 0xffffff, alpha: 0.34 });
  } else {
    sheen
      .roundRect(-slot.w * 0.36, -slot.h * 0.38, slot.w * 0.56, Math.min(22, slot.h * 0.18), 10)
      .fill({ color: 0xffffff, alpha: 0.32 });
  }

  wrap.addChild(shadow, bevel, body, sheen);
  return wrap;
}

/**
 * Stop 6 — 形状拼拼乐 (Shape Castle):
 * Assemble 5 delightful 3D clay creations (house, rocket, castle, boat, robot) by dragging
 * geometric clay blocks from the lower wooden tray into recessed blueprint slots — or calling out the shape!
 */
export class ShapeCastleScene implements V5Scene {
  readonly name = 'shape';
  readonly root = new Container();

  private readonly progressDots: Graphics[] = [];
  private readonly blueprintGroup = new Container();
  private readonly slotLayer = new Container();
  private readonly placedLayer = new Container();
  private readonly trayLayer = new Container();
  private readonly doudouWrap = new Container();
  private readonly doudouSprite: Sprite;
  private readonly handHint: HandHint;

  private roundIdx = 0;
  private currentCreation: ShapeCreationDef = SHAPE_CREATIONS[0]!;
  private slots: SlotRuntime[] = [];
  private pieces: PieceRuntime[] = [];
  private locked = false;
  private alive = true;
  private idleMs = 0;
  private wrongDropCount = 0;
  private activeReward: RewardOverlay | null = null;
  private readonly timers: number[] = [];

  constructor(private readonly ctx: AppContext) {
    // 1. Soft sunlit studio craft garden + framed blueprint mat + wooden block tray
    const bg = new Sprite(getTex('bg_shapes'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Top-center 5 progress dots
    const dotY = 92;
    const total = SHAPE_CREATIONS.length;
    const startX = DESIGN_W / 2 - ((total - 1) * 62) / 2;
    for (let i = 0; i < total; i++) {
      const dot = new Graphics();
      dot.position.set(startX + i * 62, dotY);
      this.progressDots.push(dot);
      this.root.addChild(dot);
    }

    // 3. Left replay button tucked cleanly beside blueprint frame
    const replayBtn = new ClayButton({
      texture: getTex('btn_replay'),
      size: 112,
      tweenMgr: ctx.tweenMgr,
      sfx: ctx.sfx,
      onPress: () => {
        this.idleMs = 0;
        this.speakNextHintShape();
      },
    });
    replayBtn.position.set(295, 515);
    this.root.addChild(replayBtn);

    // 4. Doudou mascot cheering to the right of the blueprint mat
    const doudouShadow = new Graphics();
    doudouShadow.ellipse(1640, 742, 118, 28).fill({ color: 0x456b26, alpha: 0.24 });
    this.root.addChild(doudouShadow);

    this.doudouWrap.position.set(1640, 742);
    this.doudouSprite = new Sprite(getTex('doudou_clay'));
    this.doudouSprite.anchor.set(0.5, 0.94);
    this.syncDoudouScale();
    this.doudouWrap.addChild(this.doudouSprite);
    this.doudouWrap.eventMode = 'static';
    this.doudouWrap.cursor = 'pointer';
    this.doudouWrap.on('pointertap', () => {
      this.ctx.sfx.play('pop');
      this.pulseNode(this.doudouWrap, 1.08);
      this.speakNextHintShape();
    });
    this.root.addChild(this.doudouWrap);

    // 5. Blueprint assembly layers: slotLayer ABOVE placedLayer so placing big base (wall/hull/body)
    // NEVER hides inner detail slot outlines (door/window/star)! Completed outlines hide automatically.
    this.blueprintGroup.position.set(DESIGN_W / 2, 448);
    this.blueprintGroup.pivot.set(DESIGN_W / 2, 448);
    this.blueprintGroup.addChild(this.placedLayer, this.slotLayer);
    this.root.addChild(this.blueprintGroup);

    // 6. Draggable block tray layer on top
    this.root.addChild(this.trayLayer);

    // 7. Gentle HandHint
    this.handHint = new HandHint();
    this.root.addChild(this.handHint);
  }

  enter(): void {
    this.ctx.hud.setMode('game');
    this.ctx.setBackdropEdge('bg_shapes', 0x99d6f2, 0x9ac66e);
    this.roundIdx = 0;
    this.loadRound();
    this.delay(350, () => {
      if (!this.alive) return;
      void this.ctx.voice.play('tts-v5/v5_shape_intro.mp3', '把彩色积木拖到亮亮的框框里，拼出好玩的图形吧！');
    });
  }

  exit(): void {
    this.alive = false;
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.length = 0;
    this.clearRound();
    this.handHint.hide();
    this.activeReward?.destroy();
    this.ctx.voice.stop();
  }

  update(dtMs: number): void {
    if (!this.alive) return;
    this.handHint.update(dtMs);
    this.activeReward?.update(dtMs);

    if (!this.locked) {
      this.idleMs += dtMs;
      if (this.idleMs >= 7000 && !this.handHint.visible) {
        const piece = this.pieces.find((p) => !p.placed);
        const slot = piece ? this.findMatchingOpenSlot(piece.kind, piece.slotId) : null;
        if (piece && slot) {
          this.handHint.dragPath(piece.trayX, piece.trayY, slot.def.x, slot.def.y);
        }
      }
    }
  }

  getVoiceCandidates(): VoiceCandidate[] {
    return SHAPE_VOICE_CANDIDATES;
  }

  onVoiceCommand(token: string): void {
    if (this.locked || !this.alive) return;
    const kind = token as ShapeKind;
    const piece = this.pieces.find((p) => !p.placed && p.kind === kind);
    if (!piece) return;
    const slot = this.findMatchingOpenSlot(kind, piece.slotId);
    if (!slot) return;
    this.autoFlyPieceToSlot(piece, slot);
  }

  getDebugState(): ShapeDebugState {
    return {
      round: this.roundIdx + 1,
      totalRounds: SHAPE_CREATIONS.length,
      creationId: this.currentCreation.id,
      placedCount: this.slots.filter((s) => s.placed).length,
      totalSlots: this.slots.length,
      locked: this.locked,
      finished: this.activeReward !== null,
      slots: this.slots.map((s) => ({
        id: s.def.id,
        kind: s.def.kind,
        x: s.def.x,
        y: s.def.y,
        placed: s.placed,
      })),
      pieces: this.pieces.map((p) => ({
        id: p.id,
        kind: p.kind,
        x: p.trayX,
        y: p.trayY,
        placed: p.placed,
      })),
    };
  }

  private pulseNode(node: Container, peak = 1.1): void {
    this.ctx.tweenMgr.cancelTarget(node.scale);
    void this.ctx.tweenMgr
      .to(node.scale, { x: peak, y: peak }, { duration: 110, ease: Ease.outQuad })
      .then(() =>
        this.ctx.tweenMgr.to(node.scale, { x: 1, y: 1 }, { duration: 180, ease: Ease.outBack })
      );
  }

  private drawProgressDots(): void {
    for (let i = 0; i < this.progressDots.length; i++) {
      const g = this.progressDots[i]!;
      g.clear();
      const done = i < this.roundIdx;
      const active = i === this.roundIdx;
      g.circle(0, 0, active ? 19 : 15)
        .fill({ color: done ? 0xffd23f : active ? 0xff9f43 : 0xffffff, alpha: done || active ? 1 : 0.72 })
        .stroke({ color: done || active ? 0xffffff : 0xd0e2bc, width: 4 });
    }
  }

  private clearRound(): void {
    for (const p of this.pieces) {
      p.drag.destroy();
    }
    this.pieces = [];
    this.slots = [];
    this.slotLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.placedLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.trayLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.blueprintGroup.position.set(DESIGN_W / 2, 448);
    this.blueprintGroup.rotation = 0;
    this.blueprintGroup.scale.set(1);
  }

  private loadRound(): void {
    this.clearRound();
    this.handHint.hide();
    this.idleMs = 0;
    this.wrongDropCount = 0;
    this.locked = false;
    this.doudouSprite.texture = getTex('doudou_clay');
    this.syncDoudouScale();

    this.currentCreation = SHAPE_CREATIONS[this.roundIdx]!;
    this.drawProgressDots();

    // Sort slots back-to-front by zOrder so overlays (door, porthole, chest star) sit cleanly in front!
    const sorted = [...this.currentCreation.slots].sort((a, b) => a.zOrder - b.zOrder);

    for (const def of sorted) {
      const outline = new Graphics();
      this.drawSlotOutline(outline, def, false);
      outline.position.set(def.x, def.y);
      this.slotLayer.addChild(outline);
      this.slots.push({ def, outline, placed: false });
    }

    // Shuffle tray order deterministically per round so pieces aren't always left-to-right
    const trayOrder = [...sorted];
    if (this.roundIdx % 2 === 1) trayOrder.reverse();
    else if (trayOrder.length >= 4) {
      [trayOrder[0], trayOrder[2]] = [trayOrder[2]!, trayOrder[0]!];
    }

    const traySpacing = 240;
    const trayStartX = DESIGN_W / 2 - ((trayOrder.length - 1) * traySpacing) / 2;

    trayOrder.forEach((def, idx) => {
      const tx = trayStartX + idx * traySpacing;
      const ty = TRAY_Y;
      // Fit block crisply inside the 200px tall wooden tray while keeping real proportions
      const maxDim = Math.max(def.w, def.h);
      const trayScale = Math.min(1, 146 / maxDim);

      const node = new Container();
      node.position.set(tx, ty);
      const block = buildClayBlock(def);
      block.scale.set(trayScale);
      node.addChild(block);
      this.trayLayer.addChild(node);

      // Pop-in animation
      node.scale.set(0.05);
      void this.ctx.tweenMgr.to(node.scale, { x: 1, y: 1 }, {
        duration: 320,
        delay: idx * 65,
        ease: Ease.outBack,
      });

      const piece: PieceRuntime = {
        id: `piece_${def.id}`,
        slotId: def.id,
        kind: def.kind,
        def,
        node,
        trayX: tx,
        trayY: ty,
        trayScale,
        placed: false,
        drag: null as unknown as DraggableHandle,
      };

      piece.drag = makeDraggable(node, {
        homeX: tx,
        homeY: ty,
        magnetRadius: MAGNET_R,
        getTargets: () => this.getOpenTargetsForKind(piece.kind),
        tweenMgr: this.ctx.tweenMgr,
        isEnabled: () => !this.locked && !piece.placed,
        onLift: () => {
          this.idleMs = 0;
          this.handHint.hide();
          this.ctx.sfx.play('pickup');
          // Expand inner block smoothly to full 1:1 blueprint scale as soon as child lifts it!
          void this.ctx.tweenMgr.to(block.scale, { x: 1, y: 1 }, { duration: 150, ease: Ease.outBack });
        },
        onMove: (_x, _y, magnet) => {
          this.highlightMagnetSlot(magnet?.id ?? null);
        },
        onTap: () => {
          this.idleMs = 0;
          void this.ctx.tweenMgr.to(block.scale, { x: trayScale, y: trayScale }, { duration: 160 });
          this.ctx.sfx.play('pop');
          this.speakShape(piece.kind);
        },
        onDrop: (magnet) => {
          this.highlightMagnetSlot(null);
          if (magnet && !this.locked && !piece.placed) {
            const slot = this.slots.find((s) => s.def.id === magnet.id && !s.placed);
            if (slot && isShapeMatch(piece.kind, slot.def.kind)) {
              this.placePieceInSlot(piece, slot);
              return;
            }
          }
          // Check if child dropped onto a non-matching open slot -> warm errorless scaffold + glow true slot!
          const nearWrongSlot = this.slots.some(
            (s) => !s.placed && Math.hypot(node.x - s.def.x, node.y - s.def.y) <= MAGNET_R + 24
          );
          this.ctx.sfx.play('boing');
          void this.ctx.tweenMgr.to(block.scale, { x: trayScale, y: trayScale }, { duration: 220 });
          void piece.drag.returnHome(240);
          if (nearWrongSlot) {
            this.wrongDropCount += 1;
            const trueSlot = this.findMatchingOpenSlot(piece.kind, piece.slotId);
            if (trueSlot) {
              this.highlightMagnetSlot(trueSlot.def.id);
              this.delay(1400, () => {
                if (this.alive) this.highlightMagnetSlot(null);
              });
              if (this.wrongDropCount >= 2) {
                this.handHint.dragPath(piece.trayX, piece.trayY, trueSlot.def.x, trueSlot.def.y);
              }
            }
            void this.ctx.voice.play(
              'tts-v5/v5_shape_retry.mp3',
              '形状不太一样哦，看看发光的框框再试试！'
            );
          }
        },
      });

      this.pieces.push(piece);
    });
  }

  private drawSlotOutline(g: Graphics, def: ShapeSlotDef, glowing: boolean): void {
    g.clear();
    traceShape(g, def.kind, def.w, def.h, 0, 0);
    g.fill({ color: glowing ? def.color : 0xffffff, alpha: glowing ? 0.36 : 0.3 }).stroke({
      color: glowing ? 0xffb703 : def.darkColor,
      width: glowing ? 9 : 6,
      alpha: glowing ? 0.98 : 0.85,
    });
  }

  private highlightMagnetSlot(activeSlotId: string | null): void {
    for (const s of this.slots) {
      if (s.placed) continue;
      this.drawSlotOutline(s.outline, s.def, s.def.id === activeSlotId);
    }
  }

  private getOpenTargetsForKind(kind: ShapeKind): DropTarget[] {
    return this.slots
      .filter((s) => !s.placed && isShapeMatch(kind, s.def.kind))
      .map((s) => ({ id: s.def.id, x: s.def.x, y: s.def.y }));
  }

  private findMatchingOpenSlot(kind: ShapeKind, preferredSlotId?: string): SlotRuntime | null {
    if (preferredSlotId) {
      const exact = this.slots.find(
        (s) => !s.placed && s.def.id === preferredSlotId && isShapeMatch(kind, s.def.kind)
      );
      if (exact) return exact;
    }
    return this.slots.find((s) => !s.placed && isShapeMatch(kind, s.def.kind)) ?? null;
  }

  private autoFlyPieceToSlot(piece: PieceRuntime, slot: SlotRuntime): void {
    this.idleMs = 0;
    this.handHint.hide();
    piece.placed = true;
    piece.drag.destroy();
    this.ctx.sfx.play('pickup');
    void this.ctx.tweenMgr
      .to(piece.node, { x: slot.def.x, y: slot.def.y }, { duration: 300, ease: Ease.outBack })
      .then(() => {
        if (!this.alive) return;
        this.finalizePlacement(piece, slot);
      });
  }

  private placePieceInSlot(piece: PieceRuntime, slot: SlotRuntime): void {
    piece.placed = true;
    piece.drag.destroy();
    this.finalizePlacement(piece, slot);
  }

  private finalizePlacement(piece: PieceRuntime, slot: SlotRuntime): void {
    slot.placed = true;
    slot.outline.visible = false;
    piece.node.visible = false;

    // Render crisp full-scale 3D clay piece locked onto the blueprint creation in exact zOrder!
    // When placing into a twin identical-size slot (e.g. Castle turrets), honor the child's chosen piece color!
    const sameSize = piece.def.w === slot.def.w && piece.def.h === slot.def.h;
    const renderDef = sameSize
      ? { ...slot.def, color: piece.def.color, darkColor: piece.def.darkColor }
      : slot.def;
    const placedBlock = buildClayBlock(renderDef);
    placedBlock.position.set(slot.def.x, slot.def.y);
    placedBlock.zIndex = slot.def.zOrder;
    placedBlock.scale.set(0.84);
    this.placedLayer.sortableChildren = true;
    this.placedLayer.addChild(placedBlock);
    void this.ctx.tweenMgr.to(placedBlock.scale, { x: 1, y: 1 }, {
      duration: 240,
      ease: Ease.outBack,
    });

    this.ctx.sfx.play('clank');
    this.ctx.fx.burst(slot.def.x, slot.def.y, 14, 'star');
    this.speakShape(slot.def.kind);

    const shapeKey = `shape_${slot.def.kind}`;
    recordAnswer(this.ctx.save.mastery, shapeKey, { correct: true, hinted: false, now: Date.now() });
    this.ctx.persistSave();

    // Check if entire creation is complete!
    if (this.slots.every((s) => s.placed)) {
      this.locked = true;
      this.playCreationAliveFinale();
    }
  }

  private speakShape(kind: ShapeKind): void {
    void this.ctx.voice.play(SHAPE_VOICE_CLIPS[kind], SHAPE_LABELS[kind]);
  }

  private speakNextHintShape(): void {
    const next = this.slots.find((s) => !s.placed);
    if (next) this.speakShape(next.def.kind);
  }

  private syncDoudouScale(): void {
    const sc = 295 / Math.max(1, this.doudouSprite.texture.height);
    this.doudouSprite.scale.set(sc);
  }

  private playCreationAliveFinale(): void {
    this.doudouSprite.texture = getTex('doudou_cheer');
    this.syncDoudouScale();
    this.pulseNode(this.doudouWrap, 1.12);
    this.ctx.sfx.play('sparkle');
    this.ctx.fx.burst(DESIGN_W / 2, 440, 28, 'confetti');

    const creation = this.currentCreation;
    this.delay(380, () => {
      if (!this.alive) return;
      void this.ctx.voice.play(creation.voiceClip, `哇！${creation.label}拼好啦！`);
    });

    // Bring the assembled 3D clay toy to life!
    if (creation.aliveAnim === 'lift') {
      void this.ctx.tweenMgr
        .to(this.blueprintGroup, { y: 404 }, { duration: 700, ease: Ease.outBack })
        .then(() => {
          this.ctx.fx.burst(DESIGN_W / 2, 560, 22, 'star');
        });
    } else if (creation.aliveAnim === 'rock') {
      void this.ctx.tweenMgr
        .to(this.blueprintGroup, { rotation: 0.08 }, { duration: 280, ease: Ease.inOutSine })
        .then(() =>
          this.ctx.tweenMgr.to(this.blueprintGroup, { rotation: -0.08 }, { duration: 420, ease: Ease.inOutSine })
        )
        .then(() =>
          this.ctx.tweenMgr.to(this.blueprintGroup, { rotation: 0 }, { duration: 280, ease: Ease.inOutSine })
        );
    } else {
      void this.ctx.tweenMgr
        .to(this.blueprintGroup.scale, { x: 1.09, y: 1.09 }, { duration: 220, ease: Ease.outBack })
        .then(() =>
          this.ctx.tweenMgr.to(this.blueprintGroup.scale, { x: 1, y: 1 }, { duration: 260, ease: Ease.outBack })
        );
    }

    this.delay(1900, () => {
      if (!this.alive) return;
      this.roundIdx += 1;
      if (this.roundIdx >= SHAPE_CREATIONS.length) {
        this.finishSession();
      } else {
        this.loadRound();
      }
    });
  }

  private finishSession(): void {
    this.drawProgressDots();
    this.ctx.save.levelStars.shape = 3;
    const sticker = pickNextSticker(this.ctx.save.stickers);
    if (!this.ctx.save.stickers.includes(sticker.id)) {
      this.ctx.save.stickers.push(sticker.id);
    }
    this.ctx.persistSave();

    this.activeReward = new RewardOverlay(this.ctx, sticker, {
      onReplay: () => {
        if (this.activeReward) {
          this.root.removeChild(this.activeReward);
          this.activeReward.destroy({ children: true });
          this.activeReward = null;
        }
        this.roundIdx = 0;
        this.loadRound();
      },
      onMap: () => {
        this.activeReward = null;
        this.ctx.goMap();
      },
      winVoice: {
        path: 'tts-v5/v5_shape_win.mp3',
        text: '太厉害啦！小小建筑师，送你一张新贴纸！',
      },
    });
    this.root.addChild(this.activeReward);
  }

  private delay(ms: number, fn: () => void): void {
    const id = window.setTimeout(fn, ms);
    this.timers.push(id);
  }
}
