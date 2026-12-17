import { Circle, Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import {
  markedToneFinal,
  toneMatchedFinalAudio,
  type BlendItem,
} from '../content/pinyinCurriculum';
import { pickNextSticker } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { AGE_PROFILES } from '../core/Save';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import { expandVoiceAliases, type VoiceCandidate } from '../input/GestureMath';
import { recordAnswer } from '../learn/Mastery';
import {
  activePinyinUnit,
  applyJqxUStripRule,
  buildTrainPinyinSession,
  unlockedPinyinUnit,
  type TrainPhase,
  type TrainRoundPlan,
} from '../learn/PinyinSession';
import { IdleTimer, Scaffold } from '../learn/Scaffold';
import { makeDraggable, type DraggableHandle, type DropTarget } from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import { createCryingUTearsTexture } from '../ui/PinyinArtBadge';
import { UnitSelectorPill } from '../ui/UnitSelectorPill';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const PINYIN_FONT = "'Comic Sans MS', 'ZCOOL KuaiLe', 'PingFang SC', sans-serif";
const ENGINE_X = 560;
const TRACK_Y = 758;
const HITCH_1_X = 896;
const HITCH_2_X = 1152;
const HITCH_Y = 678;
const MAGNET_RADIUS = 250;
const CAR_KEYS = ['train_car_blue', 'train_car_coral', 'train_car_mint'] as const;

interface CarSlot {
  choiceKey: string;
  label: string;
  audioPath: string;
  isTarget: boolean;
  homeX: number;
  homeY: number;
  node: Container;
  shelfShadow: Graphics;
  halo: Graphics;
  labelText: Text;
  tearsSprite?: Sprite;
  handle: DraggableHandle;
}

export interface TrainDebugState {
  round: number;
  totalRounds: number;
  unitId: number;
  phase: TrainPhase;
  stepInRound: number;
  needsMedial: boolean;
  juxTransform: boolean;
  syllable: string;
  hitch: { x: number; y: number };
  slots: { final: string; isTarget: boolean; x: number; y: number }[];
  locked: boolean;
  finished: boolean;
}

/**
 * Stop 2: "Pinyin Train" (拼音小火车)
 * Deepened 3-Phase Blending Adventure:
 * - Carriage audio & tone labels strictly match the target tone (no 1st-tone mismatch)
 * - Phase 1 ('two'): Two-letter bumper-collision blending + 3D prize jumps aboard
 * - Phase 2 ('rule_or_three'): j/q/x + ü tear-drop sparkle transform & 3-letter medial + final dual coupling
 * - Phase 3 ('word_train'): 2-syllable compound word express train finale!
 */
export class TrainBlendScene implements V5Scene {
  readonly name = 'train';
  readonly root = new Container();

  private readonly progressLayer = new Container();
  private readonly trainGroup = new Container();
  private readonly engineWrap = new Container();
  private readonly hitchGlow = new Graphics();
  private readonly engineLabel = new Text({
    text: '',
    style: new TextStyle({
      fontFamily: PINYIN_FONT,
      fontSize: 78,
      fill: 0x5c3419,
      stroke: { color: 0x5c3419, width: 2.5 },
    }),
  });
  private readonly bubbleWrap = new Container();
  private readonly bubbleRipple = new Graphics();
  private readonly bubbleContent = new Container();
  private readonly blendBanner = new Container();
  private readonly shelfShadowLayer = new Container();
  private readonly carLayer = new Container();
  private readonly steamLayer = new Container();
  private readonly handHint = new HandHint();
  private unitPill!: UnitSelectorPill;
  private rewardOverlay: RewardOverlay | null = null;

  private readonly scaffold = new Scaffold();
  private readonly idleTimer: IdleTimer;
  private session: TrainRoundPlan[] = [];
  private activeUnitId = 8;
  private roundIdx = 0;
  private wordPartIdx = 0; // 0 or 1 inside word_train
  private stepInRound = 0; // 0 = medial (if 3-letter) or final; 1 = final after medial
  private get activeHitchTarget(): DropTarget {
    return {
      id: this.stepInRound === 0 ? 'train_hitch_1' : 'train_hitch_2',
      x: this.trainGroup.x + this.engineWrap.x + this.hitchGlow.x,
      y: this.trainGroup.y + this.engineWrap.y + this.hitchGlow.y,
    };
  }
  private coupledCars: Container[] = [];

  private locked = false;
  private finished = false;
  private destroyed = false;
  private slots: CarSlot[] = [];
  private beanGfx: Graphics[] = [];
  private elapsed = 0;
  private speakingPulseUntil = 0;
  private steamPuffs: { g: Graphics; vx: number; vy: number; life: number; maxLife: number }[] = [];
  private steamCooldown = 0;

  constructor(private readonly ctx: AppContext) {
    this.idleTimer = new IdleTimer(6500, () => this.handleIdleHint());
  }

  enter(): void {
    this.ctx.setBackdropEdge('bg_train', 0x9bd7f7, 0x72b652);
    this.ctx.hud.setMode('game');

    const bg = new Sprite(getTex('bg_train'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    this.buildProgressBar();
    this.root.addChild(this.progressLayer);

    this.unitPill = new UnitSelectorPill(this.ctx.tweenMgr, this.ctx.sfx, (unitId) => {
      if (this.locked) return;
      const auto = unlockedPinyinUnit(this.ctx.save.mastery);
      this.ctx.save.pinyinUnitOverride = unitId === auto ? undefined : unitId;
      this.ctx.persistSave();
      this.restartSession();
    });
    this.root.addChild(this.unitPill);

    this.root.addChild(this.steamLayer);
    this.buildTrainEngine();
    this.root.addChild(this.trainGroup);

    this.buildThoughtBubble();
    this.root.addChild(this.bubbleWrap);

    this.blendBanner.position.set(880, 345);
    this.blendBanner.visible = false;
    this.root.addChild(this.blendBanner);

    this.root.addChild(this.shelfShadowLayer);
    this.root.addChild(this.carLayer);
    this.root.addChild(this.handHint);

    this.restartSession();
  }

  private restartSession(): void {
    const unlocked = unlockedPinyinUnit(this.ctx.save.mastery);
    this.activeUnitId = activePinyinUnit(
      this.ctx.save.mastery,
      this.ctx.save.ageBand,
      this.ctx.save.pinyinUnitOverride
    );
    this.session = buildTrainPinyinSession({
      unitId: this.activeUnitId,
      ageBand: this.ctx.save.ageBand,
      mastery: this.ctx.save.mastery,
    });
    this.unitPill.setState(this.activeUnitId, Math.max(unlocked, this.activeUnitId));
    this.roundIdx = 0;
    this.finished = false;
    this.startRound(true);
  }

  private currentPlan(): TrainRoundPlan | undefined {
    return this.session[this.roundIdx];
  }

  private currentBlendItem(): BlendItem | undefined {
    const plan = this.currentPlan();
    if (!plan) return undefined;
    if (plan.phase === 'word_train' && plan.pair) {
      return plan.pair.parts[this.wordPartIdx] ?? plan.pair.parts[0];
    }
    return plan.item;
  }

  private buildProgressBar(): void {
    this.progressLayer.removeChildren();
    this.progressLayer.position.set(DESIGN_W / 2, 118);
    const track = new Graphics();
    track.roundRect(-214, -30, 428, 68, 34).fill({ color: 0x4b7e9f, alpha: 0.18 });
    track
      .roundRect(-212, -34, 424, 68, 34)
      .fill({ color: 0xc98a55 })
      .stroke({ color: 0xffe6c2, width: 5 });
    track.roundRect(-200, -24, 400, 48, 24).fill({ color: 0xfff8ea });
    this.progressLayer.addChild(track);

    this.beanGfx = [];
    const total = 5;
    for (let i = 0; i < total; i++) {
      const g = new Graphics();
      g.position.set((i - (total - 1) / 2) * 74, 0);
      this.progressLayer.addChild(g);
      this.beanGfx.push(g);
    }
    this.refreshProgressBeans();
  }

  private refreshProgressBeans(): void {
    this.beanGfx.forEach((g, i) => {
      g.clear();
      const done = i < this.roundIdx;
      const current = i === this.roundIdx && !this.finished;
      if (done) {
        const pts: number[] = [];
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? 22 : 10.5;
          const a = (k * Math.PI) / 5 - Math.PI / 2;
          pts.push(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.poly(pts).fill({ color: 0xffd23f }).stroke({ color: 0xee941b, width: 3 });
      } else {
        g.circle(0, 0, current ? 15 : 12)
          .fill({ color: current ? 0x7fd163 : 0xe5d4b2 })
          .stroke({ color: 0xffffff, width: 3 });
      }
    });
  }

  private buildTrainEngine(): void {
    this.trainGroup.position.set(0, 0);
    this.engineWrap.position.set(ENGINE_X, TRACK_Y);

    this.hitchGlow.position.set(HITCH_1_X - ENGINE_X, HITCH_Y - TRACK_Y);
    this.hitchGlow
      .roundRect(-132, -88, 264, 176, 36)
      .fill({ color: 0xffe46b, alpha: 0.24 })
      .stroke({ color: 0xfff8d6, width: 7, alpha: 0.9 });
    this.engineWrap.addChild(this.hitchGlow);

    const shadow = new Graphics();
    shadow.ellipse(-10, 6, 185, 22).fill({ color: 0x5c4228, alpha: 0.3 });
    this.engineWrap.addChild(shadow);

    const engineSp = new Sprite(getTex('train_engine'));
    engineSp.anchor.set(0.5, 0.96);
    engineSp.scale.set(440 / Math.max(1, engineSp.texture.width));
    this.engineWrap.addChild(engineSp);

    this.engineLabel.anchor.set(0.5);
    this.engineLabel.position.set(-54, -148);
    this.engineWrap.addChild(this.engineLabel);

    this.engineWrap.hitArea = new Circle(-20, -140, 175);
    this.engineWrap.eventMode = 'static';
    this.engineWrap.cursor = 'pointer';
    this.engineWrap.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.idleTimer.poke();
      this.ctx.sfx.play('whistle');
      this.spawnSteamPuff(this.trainGroup.x + ENGINE_X - 96, TRACK_Y - 285);
      this.speakCurrentPrompt(true);
    });

    this.trainGroup.addChild(this.engineWrap);
  }

  private buildThoughtBubble(): void {
    this.bubbleWrap.position.set(1235, 315);
    this.bubbleRipple.visible = false;
    this.bubbleWrap.addChild(this.bubbleRipple);

    const bg = new Sprite(getTex('prop_bubble'));
    bg.anchor.set(0.5);
    bg.scale.set(0.76);
    this.bubbleWrap.addChild(bg);

    this.bubbleContent.position.set(8, -22);
    this.bubbleWrap.addChild(this.bubbleContent);

    this.bubbleWrap.hitArea = new Circle(8, -18, 125);
    this.bubbleWrap.eventMode = 'static';
    this.bubbleWrap.cursor = 'pointer';
    this.bubbleWrap.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.idleTimer.poke();
      this.ctx.sfx.play('tap');
      this.speakCurrentPrompt();
    });
  }

  private renderThoughtBubble(item: BlendItem, pairArtKey?: string): void {
    this.bubbleContent.removeChildren();
    const profile = AGE_PROFILES[this.ctx.save.ageBand];
    if (profile.showPictureHint || pairArtKey) {
      const sp = new Sprite(getTex(pairArtKey ?? item.artKey));
      sp.anchor.set(0.5);
      sp.scale.set(112 / Math.max(1, sp.texture.width, sp.texture.height));
      this.bubbleContent.addChild(sp);
    } else {
      const sp = new Sprite(getTex('prop_speaker'));
      sp.anchor.set(0.5);
      sp.scale.set(104 / Math.max(1, sp.texture.width, sp.texture.height));
      this.bubbleContent.addChild(sp);
    }

    this.bubbleWrap.visible = true;
    this.bubbleWrap.scale.set(0.01);
    void this.ctx.tweenMgr.to(this.bubbleWrap.scale, { x: 1, y: 1 }, { duration: 340, ease: Ease.outBack });
  }

  private clearSlots(): void {
    for (const s of this.slots) s.handle.destroy();
    this.slots = [];
    this.shelfShadowLayer.removeChildren();
    this.carLayer.removeChildren();
    this.handHint.hide();
  }

  private clearCoupledCars(): void {
    for (const c of this.coupledCars) {
      if (c.parent) c.parent.removeChild(c);
      c.destroy({ children: true });
    }
    this.coupledCars = [];
  }

  private startRound(isFirst: boolean): void {
    if (this.destroyed) return;
    this.clearSlots();
    this.clearCoupledCars();
    this.blendBanner.visible = false;
    this.scaffold.reset();
    this.wordPartIdx = 0;
    this.stepInRound = 0;

    if (this.roundIdx >= this.session.length) {
      this.completeSession();
      return;
    }

    this.locked = false;
    this.refreshProgressBeans();
    const plan = this.currentPlan()!;
    const item = this.currentBlendItem()!;

    this.trainGroup.visible = true;
    this.trainGroup.x = isFirst ? 0 : 900;
    this.engineWrap.position.set(ENGINE_X, TRACK_Y);
    this.engineLabel.text = item.initial;
    if (!isFirst) {
      void this.ctx.tweenMgr.to(this.trainGroup, { x: 0 }, { duration: 480, ease: Ease.outBack });
    }

    this.renderThoughtBubble(item, plan.phase === 'word_train' ? plan.pair?.artKey : undefined);
    this.setupSubStep(item, isFirst);
  }

  private setupSubStep(item: BlendItem, isFirstRoundEntry = false): void {
    this.clearSlots();
    this.scaffold.reset();
    const profile = AGE_PROFILES[this.ctx.save.ageBand];
    const isMedialStep = Boolean(item.medial) && this.stepInRound === 0;

    // Update active hitch position behind engine or behind attached medial car
    const hitchLocalX = isMedialStep || !item.medial ? HITCH_1_X : HITCH_2_X;
    this.hitchGlow.position.set(hitchLocalX - ENGINE_X, HITCH_Y - TRACK_Y);
    this.hitchGlow.visible = true;
    this.hitchGlow.alpha = 0.7;

    let choices: Array<{ key: string; label: string; audio: string; isTarget: boolean; cryingU: boolean }> = [];
    if (isMedialStep && item.medial) {
      const altMedials = ['i', 'u', 'ü'].filter((m) => m !== item.medial);
      const pickedAlt = altMedials.slice(0, profile.optionCount - 1);
      choices = [item.medial, ...pickedAlt].map((m) => ({
        key: m,
        label: m,
        audio: toneMatchedFinalAudio(m, 1),
        isTarget: m === item.medial,
        cryingU: false,
      }));
    } else {
      const distractors = item.distractorFinals.slice(0, profile.optionCount - 1);
      choices = [
        {
          key: item.final,
          label: item.markedFinal,
          audio: item.finalAudio,
          isTarget: true,
          cryingU: Boolean(item.isJqxU),
        },
        ...distractors.map((d) => ({
          key: d.rawFinal,
          label: d.label,
          audio: d.audio,
          isTarget: false,
          cryingU: Boolean((item.initial === 'j' || item.initial === 'q' || item.initial === 'x') && d.rawFinal === 'ü'),
        })),
      ];
    }
    choices.sort(() => Math.random() - 0.5);

    const shelfY = 916;
    const xs = choices.length === 2 ? [765, 1155] : [655, 960, 1265];

    choices.forEach((choice, idx) => {
      const hx = xs[idx]!;
      const hy = shelfY;

      const shelfShadow = new Graphics();
      shelfShadow.ellipse(0, 0, 96, 18).fill({ color: 0x8f6232, alpha: 0.25 });
      shelfShadow.position.set(hx, hy + 56);
      this.shelfShadowLayer.addChild(shelfShadow);

      const node = new Container();
      node.position.set(hx, hy);

      const halo = new Graphics();
      halo
        .roundRect(-124, -84, 248, 168, 36)
        .fill({ color: 0xffe46b, alpha: 0.44 })
        .stroke({ color: 0xffffff, width: 7, alpha: 0.94 });
      halo.visible = false;
      node.addChild(halo);

      const carKey = CAR_KEYS[idx % CAR_KEYS.length]!;
      const carSp = new Sprite(getTex(carKey));
      carSp.anchor.set(0.5);
      carSp.scale.set(236 / Math.max(1, carSp.texture.width));
      node.addChild(carSp);

      const labelText = new Text({
        text: choice.label,
        style: new TextStyle({
          fontFamily: PINYIN_FONT,
          fontSize: choice.label.length >= 3 ? 58 : 72,
          fill: 0x5c3419,
          stroke: { color: 0x5c3419, width: 2.5 },
        }),
      });
      labelText.anchor.set(0.5);
      labelText.position.set(4, -6);
      node.addChild(labelText);

      let tearsSprite: Sprite | undefined;
      if (choice.cryingU) {
        tearsSprite = new Sprite(createCryingUTearsTexture());
        tearsSprite.anchor.set(0.5);
        tearsSprite.position.set(4, -56);
        tearsSprite.scale.set(0.9);
        node.addChild(tearsSprite);
      }

      node.hitArea = new Circle(0, 0, 115);
      node.scale.set(0.01);
      void this.ctx.tweenMgr.to(
        node.scale,
        { x: 1, y: 1 },
        { duration: 300, delay: idx * 75, ease: Ease.outBack }
      );

      const slot: CarSlot = {
        choiceKey: choice.key,
        label: choice.label,
        audioPath: choice.audio,
        isTarget: choice.isTarget,
        homeX: hx,
        homeY: hy,
        node,
        shelfShadow,
        halo,
        labelText,
        tearsSprite,
        handle: null as unknown as DraggableHandle,
      };

      slot.handle = makeDraggable(node, {
        homeX: hx,
        homeY: hy,
        magnetRadius: MAGNET_RADIUS,
        getTargets: () => [this.activeHitchTarget],
        tweenMgr: this.ctx.tweenMgr,
        isEnabled: () => !this.locked && !this.finished,
        onLift: () => {
          this.ctx.sfx.unlock();
          this.idleTimer.poke();
          this.ctx.sfx.play('pickup');
          this.handHint.hide();
          slot.halo.visible = false;
        },
        onMove: (_x, y, magnet) => {
          this.idleTimer.poke();
          const lift = Math.max(0, Math.min(1, (hy - y) / 210));
          slot.shelfShadow.alpha = 1 - lift * 0.88;
          slot.shelfShadow.scale.set(1 - lift * 0.4);
          this.hitchGlow.alpha = magnet ? 1 : 0.6;
          this.hitchGlow.scale.set(magnet ? 1.07 : 1);
        },
        onTap: () => {
          this.ctx.sfx.unlock();
          this.idleTimer.poke();
          this.ctx.sfx.play('pop');
          slot.shelfShadow.alpha = 1;
          slot.shelfShadow.scale.set(1);
          // Tone-matched carriage tap audio!
          void this.ctx.voice.play(slot.audioPath, slot.label, profile.speechRate);
        },
        onDrop: (hit) => {
          this.idleTimer.poke();
          this.hitchGlow.scale.set(1);
          if (!hit) {
            if (slot.isTarget && this.scaffold.hadHint) slot.halo.visible = true;
            void this.ctx.tweenMgr.to(slot.shelfShadow, { alpha: 1 }, { duration: 220 });
            void this.ctx.tweenMgr.to(slot.shelfShadow.scale, { x: 1, y: 1 }, { duration: 220 });
            void slot.handle.returnHome(240);
            return;
          }
          void this.handleCoupleAttempt(slot);
        },
      });

      this.carLayer.addChild(node);
      this.slots.push(slot);
    });

    this.idleTimer.start();
    this.speakingPulseUntil = this.elapsed + 2400;

    if (isFirstRoundEntry) {
      void this.ctx.voice.playSequence([
        { ...this.ctx.voice.line('train'), pauseMs: 120 },
        { path: item.syllableAudio, fallback: item.wordHint, rate: profile.speechRate },
      ]);
    } else if (isMedialStep) {
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_py_three_step1.mp3', fallback: '先挂上中间的介母小车厢！', pauseMs: 100 },
        { path: item.syllableAudio, fallback: item.wordHint, rate: profile.speechRate },
      ]);
    } else if (item.medial && this.stepInRound === 1) {
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_py_three_step2.mp3', fallback: '再挂上响亮的韵母大车厢！', pauseMs: 100 },
        { path: item.finalAudio, fallback: item.markedFinal, rate: profile.speechRate },
      ]);
    } else {
      this.speakCurrentPrompt();
    }
  }

  getVoiceCandidates(): VoiceCandidate[] {
    const item = this.currentBlendItem();
    if (!item) return [];
    const out: VoiceCandidate[] = this.slots.map((s) => ({
      token: s.choiceKey,
      aliases: expandVoiceAliases(s.choiceKey, [s.choiceKey, s.label]),
    }));
    const targetChoice = this.slots.find((s) => s.isTarget);
    if (targetChoice) {
      out.push({
        token: targetChoice.choiceKey,
        aliases: [item.syllable, item.markedSyllable, item.wordHint].filter(Boolean),
      });
    }
    return out;
  }

  onVoiceCommand(token: string): void {
    if (this.locked || this.finished || this.destroyed) return;
    const matched = this.slots.find((s) => s.choiceKey === token);
    if (!matched) return;
    void this.handleCoupleAttempt(matched);
  }

  private speakCurrentPrompt(withWhistle = false): void {
    const item = this.currentBlendItem();
    if (!item) return;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;
    this.speakingPulseUntil = this.elapsed + 1800;
    const seq = [
      ...(withWhistle ? [this.ctx.voice.line('ride')] : []),
      { path: item.initialAudio, fallback: item.initial, rate, pauseMs: 80 },
      ...(item.medialAudio ? [{ path: item.medialAudio, fallback: item.medial ?? '', rate, pauseMs: 80 }] : []),
      { path: item.finalAudio, fallback: item.markedFinal, rate, pauseMs: 120 },
      { path: item.syllableAudio, fallback: item.wordHint, rate },
    ];
    void this.ctx.voice.playSequence(seq);
  }

  private async handleCoupleAttempt(slot: CarSlot): Promise<void> {
    if (this.locked || this.destroyed) return;
    const plan = this.currentPlan();
    const item = this.currentBlendItem();
    if (!plan || !item) return;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;

    if (slot.isTarget) {
      this.locked = true;
      this.idleTimer.stop();
      this.handHint.hide();
      this.hitchGlow.visible = false;
      slot.shelfShadow.visible = false;

      const isMedialStep = Boolean(item.medial) && this.stepInRound === 0;
      const targetLocalX = isMedialStep || !item.medial ? HITCH_1_X : HITCH_2_X;

      // 1. Snap carriage into trainGroup & run bumper-collision fuse effect!
      this.ctx.sfx.play('clank');
      this.ctx.fx.burst(this.trainGroup.x + targetLocalX, HITCH_Y, 22, 'star');
      await Promise.all([
        this.ctx.tweenMgr.to(
          slot.node,
          { x: this.trainGroup.x + targetLocalX, y: HITCH_Y, rotation: 0 },
          { duration: 170, ease: Ease.outBack }
        ),
        this.ctx.tweenMgr.to(slot.node.scale, { x: 1.15, y: 1.15 }, { duration: 170, ease: Ease.outBack }),
      ]);
      if (this.destroyed) return;

      this.carLayer.removeChild(slot.node);
      slot.node.x = targetLocalX;
      this.trainGroup.addChild(slot.node);
      this.coupledCars.push(slot.node);
      slot.handle.destroy();

      // Bumper bounce: locomotive bumps back slightly then locks forward
      await this.ctx.tweenMgr.to(this.engineWrap, { x: ENGINE_X + 18 }, { duration: 85, ease: Ease.outQuad });
      if (this.destroyed) return;
      await this.ctx.tweenMgr.to(this.engineWrap, { x: ENGINE_X }, { duration: 120, ease: Ease.outBack });
      if (this.destroyed) return;

      // If 3-letter medial step finished -> advance to final carriage step!
      if (isMedialStep) {
        this.stepInRound = 1;
        await this.ctx.voice.playSequence([
          { path: item.initialAudio, fallback: item.initial, rate, pauseMs: 60 },
          { path: item.medialAudio!, fallback: item.medial!, rate },
        ]);
        if (this.destroyed) return;
        this.locked = false;
        this.setupSubStep(item, false);
        return;
      }

      // j/q/x + ü tear-drop sparkle animation!
      if (item.isJqxU && slot.tearsSprite) {
        const tears = slot.tearsSprite;
        this.ctx.sfx.play('sparkle');
        this.ctx.fx.burst(this.trainGroup.x + targetLocalX, HITCH_Y - 50, 26, 'star');
        void this.ctx.tweenMgr
          .to(tears, { y: -120, alpha: 0 }, { duration: 420, ease: Ease.outQuad })
          .then(() => tears.destroy());
        const stripped = applyJqxUStripRule(item.initial, item.markedFinal);
        slot.labelText.text = stripped.display.slice(item.initial.length);
      }

      recordAnswer(this.ctx.save.mastery, item.id, {
        correct: true,
        hinted: this.scaffold.hadHint,
        now: Date.now(),
      });
      this.ctx.persistSave();

      this.bubbleWrap.visible = false;
      this.showBlendBanner(item);
      this.ctx.sfx.play('sparkle');

      // Speak full blending sequence + rule narration if applicable
      const celebrationClips = [
        { path: item.initialAudio, fallback: item.initial, rate, pauseMs: 60 },
        ...(item.medialAudio ? [{ path: item.medialAudio, fallback: item.medial ?? '', rate, pauseMs: 60 }] : []),
        { path: item.finalAudio, fallback: item.markedFinal, rate, pauseMs: 80 },
        { path: item.syllableAudio, fallback: item.wordHint, rate, pauseMs: 110 },
        ...(item.isJqxU
          ? [{ path: 'tts-v5/v5_py_jux_rule.mp3', fallback: '小 ü 见到 j q x，擦掉眼泪笑嘻嘻，还念 ü！', pauseMs: 100 }]
          : item.medial
            ? [{ path: 'tts-v5/v5_py_three_rule.mp3', fallback: '声母轻，介母快，韵母响亮连起来！', pauseMs: 100 }]
            : []),
        ...(item.wordAudio ? [{ path: item.wordAudio, fallback: item.wordHint, pauseMs: 80 }] : []),
      ];
      if (plan.pair && this.wordPartIdx === 1) {
        celebrationClips.push({ path: plan.pair.wordAudio, fallback: plan.pair.word, pauseMs: 80 });
      }
      const reading = this.ctx.voice.playSequence(celebrationClips);

      // Word-train part 1 -> transition cleanly to part 2!
      if (plan.phase === 'word_train' && plan.pair && this.wordPartIdx === 0) {
        await reading;
        if (this.destroyed) return;
        await this.ctx.voice.say('pair');
        if (this.destroyed) return;
        this.wordPartIdx = 1;
        this.stepInRound = 0;
        const nextItem = plan.pair.parts[1];
        this.clearCoupledCars();
        this.blendBanner.visible = false;
        this.engineLabel.text = nextItem.initial;
        this.renderThoughtBubble(nextItem, plan.pair.artKey);
        this.locked = false;
        this.setupSubStep(nextItem, false);
        return;
      }

      if (plan.phase === 'word_train' && plan.pair) {
        this.showBlendBanner(item, plan.pair.word, plan.pair.artKey);
      }

      this.roundIdx += 1;
      this.refreshProgressBeans();
      const poppedBean = this.beanGfx[this.roundIdx - 1];
      if (poppedBean) {
        poppedBean.scale.set(0.2);
        void this.ctx.tweenMgr.to(poppedBean.scale, { x: 1, y: 1 }, { duration: 380, ease: Ease.outElastic });
      }

      await Promise.all([reading, this.ctx.tweenMgr.wait(item.isJqxU ? 900 : 420)]);
      if (this.destroyed) return;
      this.ctx.sfx.play('whistle');
      this.spawnSteamPuff(this.trainGroup.x + ENGINE_X - 96, TRACK_Y - 285);

      this.ctx.sfx.play('puff');
      await this.ctx.tweenMgr.to(this.trainGroup, { x: -1350 }, { duration: 760, ease: Ease.inQuad });
      if (this.destroyed) return;

      this.clearCoupledCars();
      this.startRound(false);
    } else {
      recordAnswer(this.ctx.save.mastery, item.id, {
        correct: false,
        hinted: false,
        now: Date.now(),
      });
      this.ctx.persistSave();

      this.ctx.sfx.play('boing');
      const stage = this.scaffold.miss();
      void this.ctx.tweenMgr.to(slot.shelfShadow, { alpha: 1 }, { duration: 240 });
      void this.ctx.tweenMgr.to(slot.shelfShadow.scale, { x: 1, y: 1 }, { duration: 240 });
      await slot.handle.returnHome(280);
      if (this.destroyed || this.locked || !this.slots.includes(slot)) return;

      const targetSlot = this.slots.find((s) => s.isTarget);
      if (stage === 'retry') {
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_train_retry.mp3', fallback: '哎呀，再听一次，换一节车厢试试吧！', pauseMs: 120 },
          { path: targetSlot?.audioPath ?? item.syllableAudio, fallback: item.wordHint, rate },
        ]);
      } else if (stage === 'highlight' && targetSlot) {
        targetSlot.halo.visible = true;
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_hint.mp3', fallback: '看，发光的这个就是哦！', pauseMs: 120 },
          { path: targetSlot.audioPath, fallback: targetSlot.label, rate },
        ]);
      } else if (stage === 'demo' && targetSlot) {
        targetSlot.halo.visible = true;
        this.handHint.dragPath(
          targetSlot.homeX,
          targetSlot.homeY,
          this.activeHitchTarget.x,
          this.activeHitchTarget.y
        );
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_demo.mp3', fallback: '跟着小手拖过来吧！', pauseMs: 120 },
          { path: targetSlot.audioPath, fallback: targetSlot.label, rate },
        ]);
      }
    }
  }

  private showBlendBanner(item: BlendItem, overrideTitle?: string, overrideArtKey?: string): void {
    this.blendBanner.removeChildren();
    const labelStr = overrideTitle ?? item.markedSyllable;
    const w = labelStr.length >= 4 ? 480 : 420;
    const pill = new Graphics();
    pill
      .roundRect(-w / 2, -82, w, 164, 48)
      .fill({ color: 0xfff8e8 })
      .stroke({ color: 0xffd23f, width: 10 });
    this.blendBanner.addChild(pill);

    const art = new Sprite(getTex(overrideArtKey ?? item.artKey));
    art.anchor.set(0.5);
    art.scale.set(112 / Math.max(1, art.texture.width, art.texture.height));
    art.position.set(-w / 2 + 104, 0);
    this.blendBanner.addChild(art);

    const txt = new Text({
      text: labelStr,
      style: new TextStyle({
        fontFamily: PINYIN_FONT,
        fontSize: labelStr.length >= 4 ? 72 : 90,
        fill: 0xd96b27,
        stroke: { color: 0x5c3419, width: 3 },
      }),
    });
    txt.anchor.set(0.5);
    txt.position.set(66, -4);
    this.blendBanner.addChild(txt);

    this.blendBanner.visible = true;
    this.blendBanner.scale.set(0.01);
    void this.ctx.tweenMgr.to(this.blendBanner.scale, { x: 1, y: 1 }, { duration: 360, ease: Ease.outBack });
  }

  private spawnSteamPuff(x: number, y: number): void {
    const g = new Graphics();
    g.circle(0, 0, 22).fill({ color: 0xffffff, alpha: 0.82 });
    g.position.set(x, y);
    this.steamLayer.addChild(g);
    this.steamPuffs.push({
      g,
      vx: 30 + Math.random() * 45,
      vy: -85 - Math.random() * 40,
      life: 0,
      maxLife: 880,
    });
  }

  private handleIdleHint(): void {
    if (this.locked || this.finished || this.destroyed) return;
    this.speakCurrentPrompt();
    const targetSlot = this.slots.find((s) => s.isTarget);
    if (targetSlot) {
      this.ctx.tweenMgr.cancelTarget(targetSlot.node.scale);
      void this.ctx.tweenMgr
        .to(targetSlot.node.scale, { x: 1.14, y: 1.14 }, { duration: 180, ease: Ease.outQuad })
        .then(() =>
          this.ctx.tweenMgr.to(targetSlot.node.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack })
        );
    }
  }

  private completeSession(): void {
    this.finished = true;
    this.locked = true;
    this.idleTimer.stop();
    this.clearSlots();
    this.clearCoupledCars();
    this.bubbleWrap.visible = false;
    this.blendBanner.visible = false;
    this.trainGroup.visible = false;
    this.unitPill.visible = false;
    this.refreshProgressBeans();

    this.ctx.save.levelStars.train = 3;
    const sticker = pickNextSticker(this.ctx.save.stickers);
    if (!this.ctx.save.stickers.includes(sticker.id)) {
      this.ctx.save.stickers.push(sticker.id);
    }
    this.ctx.persistSave();

    this.rewardOverlay = new RewardOverlay(this.ctx, sticker, {
      onReplay: () => this.ctx.goTrain(),
      onMap: () => this.ctx.goMap(),
      winVoice: {
        path: 'tts-v5/v5_train_win.mp3',
        text: '耶！小火车开到终点啦，送你一张新贴纸！',
      },
    });
    this.root.addChild(this.rewardOverlay);
  }

  getDebugState(): TrainDebugState {
    const plan = this.currentPlan();
    const item = this.currentBlendItem();
    return {
      round: this.roundIdx,
      totalRounds: this.session.length,
      unitId: this.activeUnitId,
      phase: plan?.phase ?? 'two',
      stepInRound: this.stepInRound,
      needsMedial: Boolean(item?.medial) && this.stepInRound === 0,
      juxTransform: Boolean(item?.isJqxU),
      syllable: item?.syllable ?? '',
      hitch: { x: this.activeHitchTarget.x, y: this.activeHitchTarget.y },
      slots: this.slots.map((s) => ({
        final: s.choiceKey,
        isTarget: s.isTarget,
        x: s.node.x,
        y: s.node.y,
      })),
      locked: this.locked,
      finished: this.finished,
    };
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const t = this.elapsed / 1000;

    if (!this.finished && this.trainGroup.x > -400) {
      this.steamCooldown -= dtMs;
      if (this.steamCooldown <= 0) {
        this.steamCooldown = 1150;
        this.spawnSteamPuff(this.trainGroup.x + ENGINE_X - 96, TRACK_Y - 285);
      }
    }

    if (this.steamPuffs.length) {
      const dt = Math.min(dtMs, 50) / 1000;
      const alive: typeof this.steamPuffs = [];
      for (const p of this.steamPuffs) {
        p.life += dtMs;
        if (p.life >= p.maxLife) {
          this.steamLayer.removeChild(p.g);
          p.g.destroy();
          continue;
        }
        p.g.x += p.vx * dt;
        p.g.y += p.vy * dt;
        const r = p.life / p.maxLife;
        p.g.scale.set(0.7 + r * 1.15);
        p.g.alpha = (1 - r) * 0.78;
        alive.push(p);
      }
      this.steamPuffs = alive;
    }

    if (this.hitchGlow.visible && !this.locked) {
      this.hitchGlow.alpha = 0.55 + Math.sin(t * 4) * 0.2;
    }

    if (this.bubbleWrap.visible && this.bubbleWrap.scale.x > 0.9) {
      this.bubbleWrap.y = 315 + Math.sin(t * 2.2) * 7;
      if (this.elapsed < this.speakingPulseUntil) {
        const cycle = (this.elapsed % 900) / 900;
        this.bubbleRipple.visible = true;
        this.bubbleRipple.clear();
        this.bubbleRipple
          .ellipse(8, -22, 130 + cycle * 42, 92 + cycle * 32)
          .stroke({ color: 0xffffff, alpha: (1 - cycle) * 0.75, width: 6 });
      } else {
        this.bubbleRipple.visible = false;
      }
    }

    for (const s of this.slots) {
      if (s.halo.visible) s.halo.scale.set(1 + Math.sin(t * 5.2) * 0.06);
    }

    if (!this.ctx.voice.isPlaying) this.idleTimer.step(dtMs);
    this.handHint.update(dtMs);
    this.rewardOverlay?.update(dtMs);
  }

  exit(): void {
    this.destroyed = true;
    this.idleTimer.stop();
    this.clearSlots();
    this.clearCoupledCars();
    for (const p of this.steamPuffs) p.g.destroy();
    this.steamPuffs = [];
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
