import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import {
  buildCountSessionPlan,
  CANOPY_SPOTS,
  NUMBER_VOICE_CANDIDATES,
  type CountPhase,
  type CountRoundPlan,
  type OrchardFruitDef,
} from '../content/countItems';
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

const TOTAL_ROUNDS = 5;
const BASKET_POS = { x: 960, y: 856 };
const BASKET_DROP_POS = { x: 960, y: 816 };
const BASKET_HIT_R = 240;
const BOWL_LEFT_POS = { x: 690, y: 856 };
const BOWL_RIGHT_POS = { x: 1230, y: 856 };

export interface CountDebugState {
  round: number;
  totalRounds: number;
  phase: CountPhase;
  target: number;
  alreadyInBasket: number;
  picked: number;
  fruitId: string;
  locked: boolean;
  finished: boolean;
  basketPos: { x: number; y: number };
  shareTargets?: {
    left: { x: number; y: number; count: number };
    right: { x: number; y: number; count: number };
    perBowl: number;
  };
  treeFruits: Array<{ index: number; x: number; y: number }>;
}

interface TreeFruitEntry {
  index: number;
  container: Container;
  homeX: number;
  homeY: number;
  swayPhase: number;
  picked: boolean;
  dragging: boolean;
  drag: DraggableHandle;
}

/**
 * Stop 5 — 数果果 (Count Orchard)
 * Deepened 3-Phase Number Sense Adventure (inspired by DragonBox Numbers):
 * - Phase 1 ('pick'): Classic canopy picking with 10-frame subitizing dot scaffolding
 * - Phase 2 ('fill'): Count-on addition! Basket starts with `already` fruits; pick missing remainder
 * - Phase 3 ('share'): Equal sharing picnic! Split even fruits fairly between Doudou & Gulu bowls
 */
export class CountOrchardScene implements V5Scene {
  readonly name = 'count';
  readonly root = new Container();

  private readonly fruitLayer = new Container();
  private readonly basketFruitLayer = new Container();
  private readonly signGroup = new Container();
  private readonly signNumText: Text;
  private readonly signDots = new Graphics();
  private readonly progressDots: Graphics[] = [];

  private readonly basketGroup = new Container();
  private readonly basketGlow = new Graphics();
  private readonly basketCounterText: Text;

  // Fair-share picnic bowls (visible in Phase 3 'share')
  private readonly shareLayer = new Container();
  private readonly leftBowlFruits = new Container();
  private readonly rightBowlFruits = new Container();
  private readonly leftBowlCounter: Text;
  private readonly rightBowlCounter: Text;
  private readonly leftBowlGlow = new Graphics();
  private readonly rightBowlGlow = new Graphics();
  private leftCount = 0;
  private rightCount = 0;
  private perBowlTarget = 3;

  private readonly doudouWrap = new Container();
  private readonly doudouSprite: Sprite;
  private readonly guluShareSprite: Sprite;
  private readonly handHint: HandHint;

  private rounds: CountRoundPlan[] = [];
  private roundIdx = 0;
  private currentPhase: CountPhase = 'pick';
  private currentTarget = 3;
  private alreadyCount = 0;
  private currentFruit: OrchardFruitDef = {
    id: 'apple',
    tex: 'food_apple',
    label: '苹果',
    tint: 0xff5a5f,
  };
  private pickedCount = 0;
  private treeFruits: TreeFruitEntry[] = [];
  private locked = false;
  private alive = true;
  private idleMs = 0;
  private animT = 0;
  private activeReward: RewardOverlay | null = null;
  private readonly timers: number[] = [];

  constructor(private readonly ctx: AppContext) {
    const bg = new Sprite(getTex('bg_orchard'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    const dotY = 92;
    const startX = DESIGN_W / 2 - ((TOTAL_ROUNDS - 1) * 62) / 2;
    for (let i = 0; i < TOTAL_ROUNDS; i++) {
      const dot = new Graphics();
      dot.position.set(startX + i * 62, dotY);
      this.progressDots.push(dot);
      this.root.addChild(dot);
    }

    // Left wooden target sign board with 10-frame subitizing grid
    const signShadow = new Graphics();
    signShadow.ellipse(0, 238, 86, 22).fill({ color: 0x456b26, alpha: 0.28 });
    const signPost = new Graphics();
    signPost
      .roundRect(-20, 92, 40, 148, 16)
      .fill({ color: 0xa46838 })
      .stroke({ color: 0x7b4a23, width: 5 });
    const signBoard = new Graphics();
    signBoard
      .roundRect(-128, -114, 256, 228, 44)
      .fill({ color: 0xd99b5e })
      .stroke({ color: 0x9b5f2e, width: 8 });
    const signInner = new Graphics();
    signInner
      .roundRect(-108, -94, 216, 188, 32)
      .fill({ color: 0xfff8e8 })
      .stroke({ color: 0xebd0a7, width: 4 });

    this.signNumText = new Text({
      text: '3',
      style: new TextStyle({
        fontFamily: "'ZCOOL KuaiLe', 'Fredoka', sans-serif",
        fontSize: 96,
        fill: 0x5c3718,
      }),
    });
    this.signNumText.anchor.set(0.5);
    this.signNumText.position.set(0, -34);

    this.signDots.position.set(0, 46);
    this.signGroup.addChild(signShadow, signPost, signBoard, signInner, this.signNumText, this.signDots);
    this.signGroup.position.set(295, 505);
    this.signGroup.eventMode = 'static';
    this.signGroup.cursor = 'pointer';
    this.signGroup.on('pointertap', () => {
      this.idleMs = 0;
      this.pulseNode(this.signGroup, 1.09);
      this.speakTarget();
    });
    this.root.addChild(this.signGroup);

    const replayBtn = new ClayButton({
      texture: getTex('btn_replay'),
      size: 112,
      tweenMgr: ctx.tweenMgr,
      sfx: ctx.sfx,
      onPress: () => {
        this.idleMs = 0;
        this.speakTarget();
      },
    });
    replayBtn.position.set(295, 818);
    this.root.addChild(replayBtn);

    // Doudou mascot (right) & Gulu buddy (left-inner during share)
    const doudouShadow = new Graphics();
    doudouShadow.ellipse(1615, 922, 128, 32).fill({ color: 0x456b26, alpha: 0.25 });
    this.root.addChild(doudouShadow);

    this.doudouWrap.position.set(1615, 924);
    this.doudouSprite = new Sprite(getTex('doudou_clay'));
    this.doudouSprite.anchor.set(0.5, 0.94);
    this.syncDoudouScale();
    this.doudouWrap.addChild(this.doudouSprite);
    this.doudouWrap.eventMode = 'static';
    this.doudouWrap.cursor = 'pointer';
    this.doudouWrap.on('pointertap', () => {
      this.ctx.sfx.play('pop');
      this.pulseNode(this.doudouWrap, 1.08);
      this.speakTarget();
    });
    this.root.addChild(this.doudouWrap);

    this.guluShareSprite = new Sprite(getTex('gulu_happy'));
    this.guluShareSprite.anchor.set(0.5, 0.94);
    this.guluShareSprite.scale.set(250 / Math.max(1, this.guluShareSprite.texture.height));
    this.guluShareSprite.position.set(470, 920);
    this.guluShareSprite.visible = false;
    this.root.addChild(this.guluShareSprite);

    // Center basket
    const basketShadow = new Graphics();
    basketShadow.ellipse(0, 118, 182, 34).fill({ color: 0x426624, alpha: 0.28 });

    this.basketGlow
      .ellipse(0, -18, 224, 146)
      .fill({ color: 0xffe46b, alpha: 0.28 })
      .stroke({ color: 0xffffff, width: 8, alpha: 0.88 });
    this.basketGlow.visible = false;

    const basketSprite = new Sprite(getTex('prop_basket'));
    basketSprite.anchor.set(0.5);
    basketSprite.width = 410;
    basketSprite.height = 280;

    const badgeBg = new Graphics();
    badgeBg.circle(0, 28, 52).fill({ color: 0xfff8e6 }).stroke({ color: 0xffb703, width: 8 });
    this.basketCounterText = new Text({
      text: '0',
      style: new TextStyle({
        fontFamily: "'ZCOOL KuaiLe', 'Fredoka', sans-serif",
        fontSize: 64,
        fill: 0x6b3e1b,
      }),
    });
    this.basketCounterText.anchor.set(0.5);
    this.basketCounterText.position.set(0, 28);

    this.basketGroup.addChild(
      basketShadow,
      this.basketGlow,
      basketSprite,
      this.basketFruitLayer,
      badgeBg,
      this.basketCounterText
    );
    this.basketGroup.position.set(BASKET_POS.x, BASKET_POS.y);
    this.root.addChild(this.basketGroup);

    // Fair-share picnic bowls (left = Gulu, right = Doudou)
    const buildBowl = (
      x: number,
      y: number,
      glow: Graphics,
      fruitLayer: Container,
      accent: number
    ): Text => {
      const wrap = new Container();
      wrap.position.set(x, y);
      const sh = new Graphics();
      sh.ellipse(0, 88, 136, 26).fill({ color: 0x426624, alpha: 0.26 });
      glow
        .ellipse(0, -10, 168, 114)
        .fill({ color: 0xffe46b, alpha: 0.28 })
        .stroke({ color: 0xffffff, width: 7 });
      glow.visible = false;
      const bsp = new Sprite(getTex('prop_basket'));
      bsp.anchor.set(0.5);
      bsp.width = 290;
      bsp.height = 200;
      const bgBadge = new Graphics();
      bgBadge.circle(0, 22, 42).fill({ color: 0xfff8e6 }).stroke({ color: accent, width: 7 });
      const txt = new Text({
        text: '0',
        style: new TextStyle({ fontFamily: "'ZCOOL KuaiLe', sans-serif", fontSize: 48, fill: 0x6b3e1b }),
      });
      txt.anchor.set(0.5);
      txt.position.set(0, 22);
      wrap.addChild(sh, glow, bsp, fruitLayer, bgBadge, txt);
      this.shareLayer.addChild(wrap);
      return txt;
    };
    this.leftBowlCounter = buildBowl(BOWL_LEFT_POS.x, BOWL_LEFT_POS.y, this.leftBowlGlow, this.leftBowlFruits, 0x62cc54);
    this.rightBowlCounter = buildBowl(BOWL_RIGHT_POS.x, BOWL_RIGHT_POS.y, this.rightBowlGlow, this.rightBowlFruits, 0xff9a3c);
    this.shareLayer.visible = false;
    this.root.addChild(this.shareLayer);

    this.root.addChild(this.fruitLayer);
    this.handHint = new HandHint();
    this.root.addChild(this.handHint);
  }

  enter(): void {
    this.ctx.hud.setMode('game');
    this.ctx.setBackdropEdge('bg_orchard', 0x89d1f4, 0x99c66c);
    this.rounds = buildCountSessionPlan(this.ctx.save.ageBand);
    this.roundIdx = 0;
    this.drawProgressDots();
    this.loadRound();
    this.delay(350, () => {
      if (!this.alive) return;
      void this.ctx.voice.play('tts-v5/v5_count_intro.mp3', '摘下果子放到篮子里，一起大声数一数吧！');
      this.delay(2400, () => {
        if (this.alive && this.roundIdx === 0 && this.pickedCount === 0) {
          this.speakTarget();
        }
      });
    });
  }

  exit(): void {
    this.alive = false;
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.length = 0;
    this.clearTreeFruits();
    this.handHint.hide();
    this.activeReward?.destroy();
    this.ctx.voice.stop();
  }

  update(dtMs: number): void {
    if (!this.alive) return;
    this.animT += dtMs * 0.004;
    this.handHint.update(dtMs);
    this.activeReward?.update(dtMs);

    for (const entry of this.treeFruits) {
      if (entry.picked || entry.dragging) continue;
      entry.container.rotation = Math.sin(this.animT + entry.swayPhase) * 0.065;
    }

    if (!this.locked) {
      this.idleMs += dtMs;
      if (this.idleMs >= 7000 && !this.handHint.visible) {
        const first = this.treeFruits.find((f) => !f.picked);
        if (first) {
          const tgt =
            this.currentPhase === 'share'
              ? this.leftCount < this.perBowlTarget
                ? BOWL_LEFT_POS
                : BOWL_RIGHT_POS
              : BASKET_DROP_POS;
          this.handHint.dragPath(first.homeX, first.homeY, tgt.x, tgt.y);
        }
      }
    }
  }

  getVoiceCandidates(): VoiceCandidate[] {
    return NUMBER_VOICE_CANDIDATES;
  }

  onVoiceCommand(token: string): void {
    if (this.locked || !this.alive) return;
    const spoken = Number(token);
    if (!Number.isFinite(spoken) || spoken < 1 || spoken > 10) return;

    if (this.currentPhase === 'share') {
      const avail = this.treeFruits.find((f) => !f.picked);
      if (avail) {
        const targetId = this.leftCount <= this.rightCount ? 'bowl_left' : 'bowl_right';
        this.collectIntoShareBowl(avail, targetId);
      }
      return;
    }

    const remaining = this.currentTarget - this.pickedCount;
    if (remaining <= 0) return;
    if (spoken === this.currentTarget || spoken === remaining) {
      this.flyMultipleFruits(remaining);
    } else if (spoken === this.pickedCount + 1) {
      this.flyMultipleFruits(1);
    }
  }

  onFingerCount(count: 1 | 2 | 3 | 4 | 5): void {
    if (this.locked || !this.alive || this.currentPhase === 'share') return;
    const remaining = this.currentTarget - this.pickedCount;
    if (remaining <= 0) return;

    if (count === this.currentTarget || count === remaining) {
      this.flyMultipleFruits(remaining);
    } else if (count < remaining) {
      this.flyMultipleFruits(count);
    } else {
      this.ctx.sfx.play('boing');
      this.pulseNode(this.signGroup, 1.12);
      this.speakTarget();
    }
  }

  getDebugState(): CountDebugState {
    return {
      round: this.roundIdx + 1,
      totalRounds: TOTAL_ROUNDS,
      phase: this.currentPhase,
      target: this.currentTarget,
      alreadyInBasket: this.alreadyCount,
      picked: this.pickedCount,
      fruitId: this.currentFruit.id,
      locked: this.locked,
      finished: this.activeReward !== null,
      basketPos: { ...BASKET_DROP_POS },
      shareTargets:
        this.currentPhase === 'share'
          ? {
              left: { ...BOWL_LEFT_POS, count: this.leftCount },
              right: { ...BOWL_RIGHT_POS, count: this.rightCount },
              perBowl: this.perBowlTarget,
            }
          : undefined,
      treeFruits: this.treeFruits
        .filter((f) => !f.picked)
        .map((f) => ({ index: f.index, x: f.homeX, y: f.homeY })),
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

  private clearTreeFruits(): void {
    for (const f of this.treeFruits) f.drag.destroy();
    this.treeFruits = [];
    this.fruitLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.basketFruitLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.leftBowlFruits.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.rightBowlFruits.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  private addFruitToContainer(layer: Container, index: number, cols = 5): void {
    const nestled = new Sprite(getTex(this.currentFruit.tex));
    nestled.anchor.set(0.5);
    const targetSc = 72 / Math.max(1, nestled.texture.width, nestled.texture.height);
    const slot = index % 10;
    const row = Math.floor(slot / cols);
    const col = slot % cols;
    const startX = -((Math.min(cols, 5) - 1) * 44) / 2;
    nestled.position.set(startX + col * 44 + (row ? 14 : 0), -66 - row * 26);
    nestled.scale.set(targetSc * 0.25);
    layer.addChild(nestled);
    void this.ctx.tweenMgr.to(nestled.scale, { x: targetSc, y: targetSc }, {
      duration: 240,
      ease: Ease.outBack,
    });
  }

  private renderSignTenFrame(): void {
    this.signDots.clear();
    const cols = 5;
    const rows = this.currentTarget > 5 ? 2 : 1;
    const gapX = 32;
    const gapY = 26;
    const currentFilled = this.currentPhase === 'share' ? 0 : this.pickedCount;

    for (let i = 0; i < this.currentTarget; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const inRow = r === 0 ? Math.min(cols, this.currentTarget) : this.currentTarget - cols;
      const dx = -((inRow - 1) * gapX) / 2 + c * gapX;
      const dy = rows === 2 ? (r === 0 ? -12 : 14) : 0;

      const filled = i < currentFilled;
      this.signDots
        .circle(dx, dy, 10)
        .fill({ color: filled ? this.currentFruit.tint : 0xfff8e8 })
        .stroke({ color: filled ? 0xffffff : this.currentFruit.tint, width: 3.5 });
    }
  }

  private loadRound(): void {
    this.clearTreeFruits();
    this.handHint.hide();
    this.idleMs = 0;
    this.locked = false;
    this.doudouSprite.texture = getTex('doudou_clay');
    this.syncDoudouScale();

    const plan = this.rounds[this.roundIdx]!;
    this.currentPhase = plan.phase;
    this.currentTarget = plan.target;
    this.alreadyCount = plan.already;
    this.currentFruit = plan.fruit;
    this.pickedCount = plan.already;
    this.leftCount = 0;
    this.rightCount = 0;
    this.perBowlTarget = Math.floor(plan.target / 2);

    const isShare = plan.phase === 'share';
    this.basketGroup.visible = !isShare;
    this.shareLayer.visible = isShare;
    this.guluShareSprite.visible = isShare;

    // Pre-populate basket in Phase 2 ('fill') so child counts on from existing fruits!
    if (plan.phase === 'fill' && plan.already > 0) {
      for (let i = 0; i < plan.already; i++) {
        this.addFruitToContainer(this.basketFruitLayer, i, 5);
      }
    }

    this.signNumText.text = isShare
      ? `${this.perBowlTarget} + ${this.perBowlTarget}`
      : plan.phase === 'fill'
        ? `${plan.already}+?=${plan.target}`
        : String(plan.target);
    this.signNumText.style.fontSize = isShare || plan.phase === 'fill' ? 62 : 96;
    this.renderSignTenFrame();

    this.basketCounterText.text = String(this.pickedCount);
    this.leftBowlCounter.text = `0/${this.perBowlTarget}`;
    this.rightBowlCounter.text = `0/${this.perBowlTarget}`;
    this.drawProgressDots();

    const needed = isShare ? plan.target : plan.target - plan.already;
    const totalOnTree = isShare ? needed : Math.min(CANOPY_SPOTS.length, needed + 2);
    const chosenSpots = CANOPY_SPOTS.slice(0, totalOnTree);

    const dropTargets: DropTarget[] = isShare
      ? [
          { id: 'bowl_left', x: BOWL_LEFT_POS.x, y: BOWL_LEFT_POS.y - 20 },
          { id: 'bowl_right', x: BOWL_RIGHT_POS.x, y: BOWL_RIGHT_POS.y - 20 },
        ]
      : [{ id: 'basket', x: BASKET_DROP_POS.x, y: BASKET_DROP_POS.y }];

    for (let i = 0; i < chosenSpots.length; i++) {
      const spot = chosenSpots[i]!;
      const wrap = new Container();
      wrap.position.set(spot.x, spot.y);

      const shadow = new Graphics();
      shadow.ellipse(4, 52, 40, 14).fill({ color: 0x355e1c, alpha: 0.28 });

      const sp = new Sprite(getTex(this.currentFruit.tex));
      sp.anchor.set(0.5);
      sp.width = 122;
      sp.height = 122;

      wrap.addChild(shadow, sp);
      this.fruitLayer.addChild(wrap);

      wrap.scale.set(0.05);
      void this.ctx.tweenMgr.to(wrap.scale, { x: 1, y: 1 }, {
        duration: 320,
        delay: i * 45,
        ease: Ease.outBack,
      });

      const entry: TreeFruitEntry = {
        index: i,
        container: wrap,
        homeX: spot.x,
        homeY: spot.y,
        swayPhase: i * 0.9,
        picked: false,
        dragging: false,
        drag: null as unknown as DraggableHandle,
      };

      entry.drag = makeDraggable(wrap, {
        homeX: spot.x,
        homeY: spot.y,
        magnetRadius: isShare ? 210 : BASKET_HIT_R,
        getTargets: () => dropTargets,
        tweenMgr: this.ctx.tweenMgr,
        isEnabled: () => !this.locked && !entry.picked,
        onLift: () => {
          entry.dragging = true;
          this.idleMs = 0;
          this.handHint.hide();
          wrap.rotation = 0;
          this.ctx.sfx.play('pickup');
          if (isShare) {
            this.leftBowlGlow.visible = this.leftCount < this.perBowlTarget;
            this.rightBowlGlow.visible = this.rightCount < this.perBowlTarget;
          } else {
            this.basketGlow.visible = true;
            this.basketGlow.alpha = 0.65;
            this.pulseNode(this.basketGroup, 1.07);
          }
        },
        onMove: (_x, _y, magnet) => {
          if (isShare) {
            this.leftBowlGlow.alpha = magnet?.id === 'bowl_left' ? 1 : 0.45;
            this.rightBowlGlow.alpha = magnet?.id === 'bowl_right' ? 1 : 0.45;
          } else {
            const targetSc = magnet ? 1.12 : 1.02;
            this.basketGlow.alpha = magnet ? 1 : 0.62;
            this.basketGroup.scale.set(
              this.basketGroup.scale.x + (targetSc - this.basketGroup.scale.x) * 0.25
            );
          }
        },
        onTap: () => {
          entry.dragging = false;
          this.basketGlow.visible = false;
          this.leftBowlGlow.visible = false;
          this.rightBowlGlow.visible = false;
          this.idleMs = 0;
          this.ctx.sfx.play('pop');
          const hintPos = isShare
            ? this.leftCount < this.perBowlTarget
              ? BOWL_LEFT_POS
              : BOWL_RIGHT_POS
            : BASKET_DROP_POS;
          this.handHint.dragPath(entry.homeX, entry.homeY, hintPos.x, hintPos.y);
          this.speakTarget();
        },
        onDrop: (magnet) => {
          entry.dragging = false;
          this.basketGlow.visible = false;
          this.leftBowlGlow.visible = false;
          this.rightBowlGlow.visible = false;
          this.basketGroup.scale.set(1);
          if (magnet && !this.locked && !entry.picked) {
            if (isShare) {
              this.collectIntoShareBowl(entry, magnet.id);
            } else {
              this.collectFruit(entry);
            }
          } else {
            void entry.drag.returnHome(240);
          }
        },
      });

      this.treeFruits.push(entry);
    }

    if (this.roundIdx > 0) {
      this.delay(240, () => {
        if (this.alive) this.speakTarget();
      });
    }
  }

  private collectIntoShareBowl(entry: TreeFruitEntry, targetId: string): void {
    const isLeft = targetId === 'bowl_left';
    if ((isLeft && this.leftCount >= this.perBowlTarget) || (!isLeft && this.rightCount >= this.perBowlTarget)) {
      this.ctx.sfx.play('boing');
      void entry.drag.returnHome(240);
      return;
    }

    entry.picked = true;
    entry.drag.destroy();
    entry.container.visible = false;

    if (isLeft) {
      this.leftCount += 1;
      this.leftBowlCounter.text = `${this.leftCount}/${this.perBowlTarget}`;
      this.addFruitToContainer(this.leftBowlFruits, this.leftCount - 1, 3);
      this.ctx.fx.burst(BOWL_LEFT_POS.x, BOWL_LEFT_POS.y - 20, 10, 'star');
      void this.ctx.voice.play(`tts-v5/v5_num_${this.leftCount}.mp3`, String(this.leftCount));
    } else {
      this.rightCount += 1;
      this.rightBowlCounter.text = `${this.rightCount}/${this.perBowlTarget}`;
      this.addFruitToContainer(this.rightBowlFruits, this.rightCount - 1, 3);
      this.ctx.fx.burst(BOWL_RIGHT_POS.x, BOWL_RIGHT_POS.y - 20, 10, 'star');
      void this.ctx.voice.play(`tts-v5/v5_num_${this.rightCount}.mp3`, String(this.rightCount));
    }

    this.pickedCount = this.leftCount + this.rightCount;
    this.ctx.sfx.play('pop');

    if (this.leftCount >= this.perBowlTarget && this.rightCount >= this.perBowlTarget) {
      this.locked = true;
      this.handleRoundComplete();
    }
  }

  private speakTarget(): void {
    if (this.currentPhase === 'fill') {
      void this.ctx.voice.play(
        'tts-v5/v5_count_fill_intro.mp3',
        `篮子里已经有${this.alreadyCount}个果子啦，再摘几个凑成${this.currentTarget}个吧！`
      );
    } else if (this.currentPhase === 'share') {
      void this.ctx.voice.play(
        'tts-v5/v5_count_share_intro.mp3',
        '野餐时间！把果子一人一半公平分给豆豆和咕噜吧！'
      );
    } else {
      void this.ctx.voice.play(
        `tts-v5/v5_count_ask_${this.currentTarget}.mp3`,
        `摘${this.currentTarget}个水果放进篮子里吧！`
      );
    }
  }

  private flyMultipleFruits(howMany: number): void {
    const avail = this.treeFruits.filter((f) => !f.picked).slice(0, howMany);
    if (avail.length === 0) return;

    this.locked = true;
    this.idleMs = 0;
    this.handHint.hide();

    avail.forEach((entry, idx) => {
      entry.picked = true;
      entry.drag.destroy();
      this.delay(idx * 240, () => {
        if (!this.alive) return;
        this.ctx.sfx.play('pop');
        void this.ctx.tweenMgr
          .to(entry.container, { x: BASKET_DROP_POS.x, y: BASKET_DROP_POS.y - 24 }, {
            duration: 280,
            ease: Ease.outBack,
          })
          .then(() => {
            if (!this.alive) return;
            this.finishSingleCollect(entry, idx === avail.length - 1);
          });
      });
    });
  }

  private collectFruit(entry: TreeFruitEntry): void {
    entry.picked = true;
    entry.drag.destroy();
    this.finishSingleCollect(entry, true);
  }

  private finishSingleCollect(entry: TreeFruitEntry, unlockIfNotDone: boolean): void {
    entry.container.visible = false;
    this.pickedCount += 1;
    this.basketCounterText.text = String(this.pickedCount);
    this.addFruitToContainer(this.basketFruitLayer, this.pickedCount - 1, 5);
    this.renderSignTenFrame();

    this.pulseNode(this.basketGroup, 1.1);
    this.ctx.fx.burst(BASKET_DROP_POS.x, BASKET_DROP_POS.y - 20, 10, 'star');
    this.ctx.sfx.play('pop');
    void this.ctx.voice.play(`tts-v5/v5_num_${this.pickedCount}.mp3`, String(this.pickedCount));

    if (this.pickedCount >= this.currentTarget) {
      this.locked = true;
      this.handleRoundComplete();
    } else if (unlockIfNotDone) {
      this.locked = false;
    }
  }

  private syncDoudouScale(): void {
    const sc = 310 / Math.max(1, this.doudouSprite.texture.height);
    this.doudouSprite.scale.set(sc);
  }

  private handleRoundComplete(): void {
    this.doudouSprite.texture = getTex('doudou_cheer');
    this.syncDoudouScale();
    this.pulseNode(this.doudouWrap, 1.12);
    this.ctx.fx.burst(BASKET_POS.x, BASKET_POS.y - 60, 24, 'star');
    this.ctx.sfx.play('sparkle');

    const key = `count_${this.currentTarget}`;
    recordAnswer(this.ctx.save.mastery, key, { correct: true, hinted: false, now: Date.now() });
    this.ctx.persistSave();

    this.delay(520, () => {
      if (!this.alive) return;
      if (this.currentPhase === 'share') {
        void this.ctx.voice.play('tts-v5/v5_count_share_yay.mp3', '一人一半刚刚好，豆豆和咕噜都好开心！');
      } else {
        void this.ctx.voice.play('tts-v5/v5_count_yay.mp3', '数得真准，太棒啦！');
      }
    });

    this.delay(1650, () => {
      if (!this.alive) return;
      this.roundIdx += 1;
      if (this.roundIdx >= TOTAL_ROUNDS) {
        this.finishSession();
      } else {
        this.loadRound();
      }
    });
  }

  private finishSession(): void {
    this.drawProgressDots();
    this.ctx.save.levelStars.count = 3;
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
        this.rounds = buildCountSessionPlan(this.ctx.save.ageBand);
        this.roundIdx = 0;
        this.loadRound();
      },
      onMap: () => {
        this.activeReward = null;
        this.ctx.goMap();
      },
      winVoice: {
        path: 'tts-v5/v5_count_win.mp3',
        text: '耶！篮子装满啦，你是小小数学家，送你一张新贴纸！',
      },
    });
    this.root.addChild(this.activeReward);
  }

  private delay(ms: number, fn: () => void): void {
    const id = window.setTimeout(fn, ms);
    this.timers.push(id);
  }
}
