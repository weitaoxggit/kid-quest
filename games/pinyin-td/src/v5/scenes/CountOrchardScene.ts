import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import {
  buildCountRounds,
  CANOPY_SPOTS,
  NUMBER_VOICE_CANDIDATES,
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
import { makeDraggable, type DraggableHandle } from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const TOTAL_ROUNDS = 5;
const BASKET_POS = { x: 960, y: 856 };
const BASKET_DROP_POS = { x: 960, y: 816 };
const BASKET_HIT_R = 240;

export interface CountDebugState {
  round: number;
  totalRounds: number;
  target: number;
  picked: number;
  fruitId: string;
  locked: boolean;
  finished: boolean;
  basketPos: { x: number; y: number };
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
 * Stop 5 — 数果果 (Count Orchard):
 * Pick exact target count (1..10) of 3D fruits from the sunlit clay tree into the woven basket.
 * Supports touch/mouse drag, air-hand pinch/fist drag, air-hand finger counting (1..5), AND voice counting!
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
  private readonly basketCounterText: Text;
  private readonly doudouWrap = new Container();
  private readonly doudouSprite: Sprite;
  private readonly handHint: HandHint;

  private rounds: Array<{ target: number; fruit: OrchardFruitDef }> = [];
  private roundIdx = 0;
  private currentTarget = 3;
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
    // 1. Studio clay orchard backdrop
    const bg = new Sprite(getTex('bg_orchard'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Top-center 5 progress dots
    const dotY = 92;
    const startX = DESIGN_W / 2 - ((TOTAL_ROUNDS - 1) * 62) / 2;
    for (let i = 0; i < TOTAL_ROUNDS; i++) {
      const dot = new Graphics();
      dot.position.set(startX + i * 62, dotY);
      this.progressDots.push(dot);
      this.root.addChild(dot);
    }

    // 3. Left wooden target sign board (chunky target number + toddler fruit-dot scaffolding)
    const signShadow = new Graphics();
    signShadow.ellipse(0, 238, 86, 22).fill({ color: 0x456b26, alpha: 0.28 });
    const signPost = new Graphics();
    signPost
      .roundRect(-20, 92, 40, 148, 16)
      .fill({ color: 0xa46838 })
      .stroke({ color: 0x7b4a23, width: 5 });
    const signBoard = new Graphics();
    signBoard
      .roundRect(-124, -108, 248, 218, 44)
      .fill({ color: 0xd99b5e })
      .stroke({ color: 0x9b5f2e, width: 8 });
    const signInner = new Graphics();
    signInner
      .roundRect(-104, -88, 208, 178, 32)
      .fill({ color: 0xfff8e8 })
      .stroke({ color: 0xebd0a7, width: 4 });

    this.signNumText = new Text({
      text: '3',
      style: new TextStyle({
        fontFamily: "'ZCOOL KuaiLe', 'Fredoka', sans-serif",
        fontSize: 112,
        fill: 0x5c3718,
      }),
    });
    this.signNumText.anchor.set(0.5);
    this.signNumText.position.set(0, -18);

    this.signDots.position.set(0, 56);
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

    // Replay sound button tucked cleanly below sign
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

    // 4. Doudou mascot cheering beside the basket on the right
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

    // 5. Center woven 3D clay basket with nestled picked-fruit layer & chunky clay counter badge!
    const basketShadow = new Graphics();
    basketShadow.ellipse(0, 118, 182, 34).fill({ color: 0x426624, alpha: 0.28 });

    const basketSprite = new Sprite(getTex('prop_basket'));
    basketSprite.anchor.set(0.5);
    basketSprite.width = 410;
    basketSprite.height = 280;

    // Front counter badge pinned to the front face of the basket
    const badgeBg = new Graphics();
    badgeBg
      .circle(0, 28, 52)
      .fill({ color: 0xfff8e6 })
      .stroke({ color: 0xffb703, width: 8 });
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
      basketSprite,
      this.basketFruitLayer,
      badgeBg,
      this.basketCounterText
    );
    this.basketGroup.position.set(BASKET_POS.x, BASKET_POS.y);
    this.root.addChild(this.basketGroup);

    // 6. Hanging fruit layer above basket so dragged fruit glides smoothly in front!
    this.root.addChild(this.fruitLayer);

    // 7. Gentle hand hint
    this.handHint = new HandHint();
    this.root.addChild(this.handHint);
  }

  enter(): void {
    this.ctx.hud.setMode('game');
    this.ctx.setBackdropEdge('bg_orchard', 0x89d1f4, 0x99c66c);
    this.rounds = buildCountRounds(this.ctx.save.ageBand);
    this.roundIdx = 0;
    this.drawProgressDots();
    this.loadRound();
    this.delay(350, () => {
      if (!this.alive) return;
      void this.ctx.voice.play('tts-v5/v5_count_intro.mp3', '小果树结满啦，快摘进篮子里数一数！');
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

    // Gentle fruit sway on the tree canopy
    for (const entry of this.treeFruits) {
      if (entry.picked || entry.dragging) continue;
      entry.container.rotation = Math.sin(this.animT + entry.swayPhase) * 0.065;
    }

    // Idle hand hint after 7s
    if (!this.locked) {
      this.idleMs += dtMs;
      if (this.idleMs >= 7000 && !this.handHint.visible) {
        const first = this.treeFruits.find((f) => !f.picked);
        if (first) {
          this.handHint.dragPath(first.homeX, first.homeY, BASKET_DROP_POS.x, BASKET_DROP_POS.y);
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
    const remaining = this.currentTarget - this.pickedCount;
    if (remaining <= 0) return;

    if (spoken === this.currentTarget || spoken === remaining) {
      this.flyMultipleFruits(remaining);
    } else if (spoken === this.pickedCount + 1) {
      this.flyMultipleFruits(1);
    }
  }

  onFingerCount(count: 1 | 2 | 3 | 4 | 5): void {
    if (this.locked || !this.alive) return;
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
      target: this.currentTarget,
      picked: this.pickedCount,
      fruitId: this.currentFruit.id,
      locked: this.locked,
      finished: this.activeReward !== null,
      basketPos: { ...BASKET_DROP_POS },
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
    for (const f of this.treeFruits) {
      f.drag.destroy();
    }
    this.treeFruits = [];
    this.fruitLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.basketFruitLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  private loadRound(): void {
    this.clearTreeFruits();
    this.handHint.hide();
    this.idleMs = 0;
    this.locked = false;
    this.pickedCount = 0;
    this.doudouSprite.texture = getTex('doudou_clay');
    this.syncDoudouScale();

    const round = this.rounds[this.roundIdx]!;
    this.currentTarget = round.target;
    this.currentFruit = round.fruit;

    // Update target wooden sign & toddler visual dot scaffolding
    this.signNumText.text = String(this.currentTarget);
    this.signDots.clear();
    if (this.currentTarget <= 5) {
      const r = 11;
      const gap = 30;
      const startX = -((this.currentTarget - 1) * gap) / 2;
      for (let i = 0; i < this.currentTarget; i++) {
        this.signDots
          .circle(startX + i * gap, 0, r)
          .fill({ color: this.currentFruit.tint })
          .stroke({ color: 0xffffff, width: 3 });
      }
      this.signNumText.position.set(0, -24);
    } else {
      const topRow = Math.ceil(this.currentTarget / 2);
      const botRow = this.currentTarget - topRow;
      const gap = 26;
      for (let i = 0; i < topRow; i++) {
        this.signDots
          .circle(-((topRow - 1) * gap) / 2 + i * gap, -12, 8.5)
          .fill({ color: this.currentFruit.tint })
          .stroke({ color: 0xffffff, width: 2.5 });
      }
      for (let i = 0; i < botRow; i++) {
        this.signDots
          .circle(-((botRow - 1) * gap) / 2 + i * gap, 12, 8.5)
          .fill({ color: this.currentFruit.tint })
          .stroke({ color: 0xffffff, width: 2.5 });
      }
      this.signNumText.position.set(0, -30);
    }

    this.basketCounterText.text = '0';
    this.drawProgressDots();

    // Always place target + 2 fruits on the canopy (capped at 12) so child learns to count & stop!
    const totalOnTree = Math.min(CANOPY_SPOTS.length, this.currentTarget + 2);
    const chosenSpots = CANOPY_SPOTS.slice(0, totalOnTree);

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

      // Pop-in animation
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
        magnetRadius: BASKET_HIT_R,
        getTargets: () => [{ id: 'basket', x: BASKET_DROP_POS.x, y: BASKET_DROP_POS.y }],
        tweenMgr: this.ctx.tweenMgr,
        isEnabled: () => !this.locked && !entry.picked,
        onLift: () => {
          entry.dragging = true;
          this.idleMs = 0;
          this.handHint.hide();
          wrap.rotation = 0;
          this.ctx.sfx.play('pickup');
          // Subtle inviting lift bounce on basket so child immediately spots the drop target!
          this.pulseNode(this.basketGroup, 1.06);
        },
        onMove: (_x, _y, magnet) => {
          const targetSc = magnet ? 1.1 : 1.0;
          this.basketGroup.scale.set(
            this.basketGroup.scale.x + (targetSc - this.basketGroup.scale.x) * 0.25
          );
        },
        onTap: () => {
          entry.dragging = false;
          this.idleMs = 0;
          this.ctx.sfx.play('pop');
          // Teach drag verb visually when a toddler taps a fruit instead of dragging!
          this.handHint.dragPath(entry.homeX, entry.homeY, BASKET_DROP_POS.x, BASKET_DROP_POS.y);
          this.speakTarget();
        },
        onDrop: (magnet) => {
          entry.dragging = false;
          this.basketGroup.scale.set(1);
          if (magnet && !this.locked && !entry.picked) {
            this.collectFruit(entry);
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

  private speakTarget(): void {
    void this.ctx.voice.play(
      `tts-v5/v5_count_ask_${this.currentTarget}.mp3`,
      `摘${this.currentTarget}个水果放进篮子里吧！`
    );
  }

  /** Automatically flies `howMany` remaining fruits off the canopy into the basket (for Finger Count / Voice!). */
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

    const nestled = new Sprite(getTex(this.currentFruit.tex));
    nestled.anchor.set(0.5);
    const targetSc = 76 / Math.max(1, nestled.texture.width, nestled.texture.height);
    const slot = (this.pickedCount - 1) % 10;
    const row = Math.floor(slot / 5);
    const col = slot % 5;
    nestled.position.set(-100 + col * 50 + (row ? 18 : 0), -70 - row * 26);
    nestled.scale.set(targetSc * 0.25);
    this.basketFruitLayer.addChild(nestled);
    void this.ctx.tweenMgr.to(nestled.scale, { x: targetSc, y: targetSc }, {
      duration: 240,
      ease: Ease.outBack,
    });

    // Basket squash-and-stretch + sparkle burst + count aloud!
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
      void this.ctx.voice.play('tts-v5/v5_count_yay.mp3', '数得真准，太棒啦！');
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
        this.rounds = buildCountRounds(this.ctx.save.ageBand);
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
