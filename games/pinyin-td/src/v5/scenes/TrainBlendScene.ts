import { Circle, Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { pickNextSticker } from '../content/stickers';
import { audioForFinal, TRAIN_ITEMS, type TrainItem } from '../content/trainItems';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { AGE_PROFILES } from '../core/Save';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import { expandVoiceAliases, type VoiceCandidate } from '../input/GestureMath';
import { recordAnswer } from '../learn/Mastery';
import { IdleTimer, Scaffold } from '../learn/Scaffold';
import {
  makeDraggable,
  type DraggableHandle,
  type DropTarget,
} from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const PINYIN_FONT = "'Comic Sans MS', 'ZCOOL KuaiLe', 'PingFang SC', sans-serif";
const SESSION_ROUNDS = 5;
const ENGINE_X = 650;
const TRACK_Y = 758;
const HITCH_SNAP_X = 986;
const HITCH_SNAP_Y = 678;
const HITCH_TARGET: DropTarget = { id: 'train_hitch', x: HITCH_SNAP_X, y: HITCH_SNAP_Y };
const MAGNET_RADIUS = 250;
const CAR_KEYS = ['train_car_blue', 'train_car_coral', 'train_car_mint'] as const;

interface CarSlot {
  finalLetter: string;
  isTarget: boolean;
  homeX: number;
  homeY: number;
  node: Container;
  shelfShadow: Graphics;
  halo: Graphics;
  handle: DraggableHandle;
}

export interface TrainDebugState {
  round: number;
  totalRounds: number;
  syllable: string;
  hitch: { x: number; y: number };
  slots: { final: string; isTarget: boolean; x: number; y: number }[];
  locked: boolean;
  finished: boolean;
}

/**
 * Stop 2: "Pinyin Train" (拼音小火车)
 * - Verb: Drag the matching vowel carriage onto the consonant steam locomotive's brass hitch
 * - On couple: magnetic CLANK -> engine speaks consonant -> carriage speaks vowel -> fused syllable + 3D picture -> train whistles & chugs off!
 * - Zero text UI, 3-stage errorless scaffold, 6s idle reminder, Leitner mastery, sticker reward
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
  private rewardOverlay: RewardOverlay | null = null;

  private readonly scaffold = new Scaffold();
  private readonly idleTimer: IdleTimer;
  private session: TrainItem[] = [];
  private roundIdx = 0;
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

    this.session = this.pickTrainSession();

    // 1. Studio 3D clay meadow + railway track + wooden siding shelf
    const bg = new Sprite(getTex('bg_train'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Progress beans at top
    this.buildProgressBar();
    this.root.addChild(this.progressLayer);

    // 3. Steam puffs & train group
    this.root.addChild(this.steamLayer);
    this.buildTrainEngine();
    this.root.addChild(this.trainGroup);

    // 4. Thought bubble showing target picture / speaker clue (tappable to replay)
    this.buildThoughtBubble();
    this.root.addChild(this.bubbleWrap);

    // 5. Fused syllable celebration badge (appears after coupling!)
    this.blendBanner.position.set(860, 355);
    this.blendBanner.visible = false;
    this.root.addChild(this.blendBanner);

    // 6. Grounded carriage shelf shadows -> draggable vowel carriages -> pointing hand
    this.root.addChild(this.shelfShadowLayer);
    this.root.addChild(this.carLayer);
    this.root.addChild(this.handHint);

    this.startRound(true);
  }

  private pickTrainSession(): TrainItem[] {
    const mastery = this.ctx.save.mastery;
    // Prioritize unmastered & least-recently-seen syllables
    const sorted = [...TRAIN_ITEMS].sort((a, b) => {
      const ma = mastery[a.id];
      const mb = mastery[b.id];
      const ba = ma?.box ?? -1;
      const bb = mb?.box ?? -1;
      if (ba !== bb) return ba - bb;
      return (ma?.last ?? 0) - (mb?.last ?? 0);
    });
    const pool = sorted.slice(0, Math.min(8, sorted.length));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    return pool.slice(0, SESSION_ROUNDS);
  }

  private buildProgressBar(): void {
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
    for (let i = 0; i < SESSION_ROUNDS; i++) {
      const g = new Graphics();
      g.position.set((i - (SESSION_ROUNDS - 1) / 2) * 74, 0);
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

    // Pulsing hitch landing slot ring right behind locomotive's brass hook
    this.hitchGlow.position.set(HITCH_SNAP_X - ENGINE_X, HITCH_SNAP_Y - TRACK_Y);
    this.hitchGlow
      .roundRect(-132, -88, 264, 176, 36)
      .fill({ color: 0xffe46b, alpha: 0.24 })
      .stroke({ color: 0xfff8d6, width: 7, alpha: 0.9 });
    this.engineWrap.addChild(this.hitchGlow);

    // Rail contact shadow
    const shadow = new Graphics();
    shadow.ellipse(-10, 6, 185, 22).fill({ color: 0x5c4228, alpha: 0.3 });
    this.engineWrap.addChild(shadow);

    // Studio 3D clay steam locomotive
    const engineSp = new Sprite(getTex('train_engine'));
    engineSp.anchor.set(0.5, 0.96);
    const eScale = 440 / Math.max(1, engineSp.texture.width);
    engineSp.scale.set(eScale);
    this.engineWrap.addChild(engineSp);

    // Consonant letter centered cleanly inside the locomotive's sculpted cream side plaque!
    this.engineLabel.anchor.set(0.5);
    this.engineLabel.position.set(-54, -148);
    this.engineWrap.addChild(this.engineLabel);

    // Tapping engine toots whistle and speaks initial + target syllable
    this.engineWrap.hitArea = new Circle(-20, -140, 175);
    this.engineWrap.eventMode = 'static';
    this.engineWrap.cursor = 'pointer';
    this.engineWrap.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.idleTimer.poke();
      this.ctx.sfx.play('whistle');
      this.spawnSteamPuff(ENGINE_X - 96, TRACK_Y - 285);
      this.speakCurrentPrompt();
    });

    this.trainGroup.addChild(this.engineWrap);
  }

  private buildThoughtBubble(): void {
    this.bubbleWrap.position.set(1175, 315);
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

  private renderThoughtBubble(item: TrainItem): void {
    this.bubbleContent.removeChildren();
    const profile = AGE_PROFILES[this.ctx.save.ageBand];

    if (profile.showPictureHint) {
      // Picture clue + subtle speaker icon for 3–5 yr olds
      const sp = new Sprite(getTex(item.artKey));
      sp.anchor.set(0.5);
      const s = 112 / Math.max(1, sp.texture.width, sp.texture.height);
      sp.scale.set(s);
      this.bubbleContent.addChild(sp);
    } else {
      const sp = new Sprite(getTex('prop_speaker'));
      sp.anchor.set(0.5);
      const s = 104 / Math.max(1, sp.texture.width, sp.texture.height);
      sp.scale.set(s);
      this.bubbleContent.addChild(sp);
    }

    this.bubbleWrap.visible = true;
    this.bubbleWrap.scale.set(0.01);
    void this.ctx.tweenMgr.to(
      this.bubbleWrap.scale,
      { x: 1, y: 1 },
      { duration: 340, ease: Ease.outBack }
    );
  }

  private clearSlots(): void {
    for (const s of this.slots) s.handle.destroy();
    this.slots = [];
    this.shelfShadowLayer.removeChildren();
    this.carLayer.removeChildren();
    this.handHint.hide();
  }

  private startRound(isFirst: boolean): void {
    if (this.destroyed) return;
    this.clearSlots();
    this.blendBanner.visible = false;
    this.scaffold.reset();

    if (this.roundIdx >= this.session.length) {
      this.completeSession();
      return;
    }

    this.locked = false;
    this.refreshProgressBeans();
    const item = this.session[this.roundIdx]!;
    const profile = AGE_PROFILES[this.ctx.save.ageBand];

    // Roll locomotive cleanly onto the track
    this.trainGroup.x = isFirst ? 0 : 900;
    this.engineWrap.position.set(ENGINE_X, TRACK_Y);
    this.engineLabel.text = item.initial;
    this.hitchGlow.visible = true;
    this.hitchGlow.alpha = 0.65;
    if (!isFirst) {
      void this.ctx.tweenMgr.to(this.trainGroup, { x: 0 }, { duration: 480, ease: Ease.outBack });
    }

    this.renderThoughtBubble(item);

    // Build 2 or 3 colorful clay vowel carriages on the wooden siding shelf (y = 918)
    const distractors = item.distractorFinals.slice(0, profile.optionCount - 1);
    const finals = [item.final, ...distractors].sort(() => Math.random() - 0.5);
    const shelfY = 916;
    const xs = finals.length === 2 ? [765, 1155] : [655, 960, 1265];

    finals.forEach((f, idx) => {
      const hx = xs[idx]!;
      const hy = shelfY;
      const isTarget = f === item.final;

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
      const cScale = 236 / Math.max(1, carSp.texture.width);
      carSp.scale.set(cScale);
      node.addChild(carSp);

      const txt = new Text({
        text: f,
        style: new TextStyle({
          fontFamily: PINYIN_FONT,
          fontSize: 72,
          fill: 0x5c3419,
          stroke: { color: 0x5c3419, width: 2.5 },
        }),
      });
      txt.anchor.set(0.5);
      txt.position.set(4, -6);
      node.addChild(txt);

      node.hitArea = new Circle(0, 0, 115);
      node.scale.set(0.01);
      void this.ctx.tweenMgr.to(
        node.scale,
        { x: 1, y: 1 },
        { duration: 300, delay: idx * 75, ease: Ease.outBack }
      );

      const slot: CarSlot = {
        finalLetter: f,
        isTarget,
        homeX: hx,
        homeY: hy,
        node,
        shelfShadow,
        halo,
        handle: null as unknown as DraggableHandle,
      };

      slot.handle = makeDraggable(node, {
        homeX: hx,
        homeY: hy,
        magnetRadius: MAGNET_RADIUS,
        getTargets: () => [HITCH_TARGET],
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
          void this.ctx.voice.play(audioForFinal(f), f, profile.speechRate);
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
    if (isFirst) {
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_train_intro.mp3', fallback: '呜呜！把正确的韵母车厢挂到火车头上吧！', pauseMs: 120 },
        { path: item.syllableAudio, fallback: item.spokenHint, rate: profile.speechRate },
      ]);
    } else {
      this.speakCurrentPrompt();
    }
  }

  getVoiceCandidates(): VoiceCandidate[] {
    const item = this.session[this.roundIdx];
    if (!item) return [];
    const out: VoiceCandidate[] = this.slots.map((s) => ({
      token: s.finalLetter,
      aliases: expandVoiceAliases(s.finalLetter, [s.finalLetter]),
    }));
    // Also match spoken target word/syllable directly to reward reading aloud!
    out.push({
      token: item.final,
      aliases: [item.syllable, item.markedSyllable, item.wordHint, item.spokenHint].filter(Boolean),
    });
    return out;
  }

  onVoiceCommand(token: string): void {
    if (this.locked || this.finished || this.destroyed) return;
    const matched = this.slots.find((s) => s.finalLetter === token);
    if (!matched) return;
    void this.handleCoupleAttempt(matched);
  }

  private speakCurrentPrompt(): void {
    const item = this.session[this.roundIdx];
    if (!item) return;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;
    this.speakingPulseUntil = this.elapsed + 1800;
    void this.ctx.voice.playSequence([
      { path: item.initialAudio, fallback: item.initial, rate, pauseMs: 90 },
      { path: item.finalAudio, fallback: item.final, rate, pauseMs: 130 },
      { path: item.syllableAudio, fallback: item.spokenHint, rate },
    ]);
  }

  private async handleCoupleAttempt(slot: CarSlot): Promise<void> {
    if (this.locked || this.destroyed) return;
    const item = this.session[this.roundIdx]!;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;

    if (slot.isTarget) {
      this.locked = true;
      this.idleTimer.stop();
      this.handHint.hide();
      this.hitchGlow.visible = false;
      slot.shelfShadow.visible = false;

      recordAnswer(this.ctx.save.mastery, item.id, {
        correct: true,
        hinted: this.scaffold.hadHint,
        now: Date.now(),
      });
      this.ctx.persistSave();

      // 1. Magnetic CLANK snap onto the locomotive's brass coupler!
      this.ctx.sfx.play('clank');
      this.ctx.fx.burst(ENGINE_X + 215, TRACK_Y - 62, 22, 'star');
      await Promise.all([
        this.ctx.tweenMgr.to(
          slot.node,
          { x: HITCH_SNAP_X, y: HITCH_SNAP_Y, rotation: 0 },
          { duration: 180, ease: Ease.outBack }
        ),
        this.ctx.tweenMgr.to(slot.node.scale, { x: 1.18, y: 1.18 }, { duration: 180, ease: Ease.outBack }),
      ]);
      if (this.destroyed) return;

      // Re-parent coupled carriage into trainGroup so both chug away together!
      this.carLayer.removeChild(slot.node);
      this.trainGroup.addChild(slot.node);

      // 2. Rhythmic blending celebration: engine bounce -> carriage bounce -> fused syllable badge!
      this.bubbleWrap.visible = false;
      this.showBlendBanner(item);
      this.ctx.sfx.play('sparkle');
      void this.ctx.voice.playSequence([
        { path: item.initialAudio, fallback: item.initial, rate, pauseMs: 70 },
        { path: item.finalAudio, fallback: item.final, rate, pauseMs: 90 },
        { path: item.syllableAudio, fallback: item.spokenHint, rate, pauseMs: 120 },
        { path: 'tts-v5/v5_train_go.mp3', fallback: '咔嚓！挂好啦，小火车出发咯！' },
      ]);

      await this.ctx.tweenMgr.to(this.engineWrap.scale, { x: 1.08, y: 0.94 }, { duration: 120, ease: Ease.outQuad });
      if (this.destroyed) return;
      await this.ctx.tweenMgr.to(this.engineWrap.scale, { x: 1, y: 1 }, { duration: 140, ease: Ease.outBack });
      if (this.destroyed) return;

      // Pop progress star
      this.roundIdx += 1;
      this.refreshProgressBeans();
      const poppedBean = this.beanGfx[this.roundIdx - 1];
      if (poppedBean) {
        poppedBean.scale.set(0.2);
        void this.ctx.tweenMgr.to(poppedBean.scale, { x: 1, y: 1 }, { duration: 380, ease: Ease.outElastic });
      }

      // 3. Whistle & chug joyfully off the left side of the railway!
      this.ctx.sfx.play('whistle');
      this.spawnSteamPuff(ENGINE_X - 96, TRACK_Y - 285);
      await this.ctx.tweenMgr.wait(320);
      if (this.destroyed) return;

      await this.ctx.tweenMgr.to(this.trainGroup, { x: -1350 }, { duration: 760, ease: Ease.inQuad });
      if (this.destroyed) return;

      // Remove coupled carriage before next locomotive rolls in
      this.trainGroup.removeChild(slot.node);
      slot.node.destroy({ children: true });

      this.startRound(false);
    } else {
      // Errorless bounce-back + 3-stage scaffold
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
      if (this.destroyed) return;

      const targetSlot = this.slots.find((s) => s.isTarget);
      if (stage === 'retry') {
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_train_retry.mp3', fallback: '哎呀，再听一次，换一节车厢试试吧！', pauseMs: 120 },
          { path: item.syllableAudio, fallback: item.spokenHint, rate },
        ]);
      } else if (stage === 'highlight' && targetSlot) {
        targetSlot.halo.visible = true;
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_hint.mp3', fallback: '看，发光的这个就是哦！', pauseMs: 120 },
          { path: item.finalAudio, fallback: item.final, rate },
        ]);
      } else if (stage === 'demo' && targetSlot) {
        targetSlot.halo.visible = true;
        this.handHint.dragPath(targetSlot.homeX, targetSlot.homeY, HITCH_TARGET.x, HITCH_TARGET.y);
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_demo.mp3', fallback: '跟着小手拖过来吧！', pauseMs: 120 },
          { path: item.syllableAudio, fallback: item.spokenHint, rate },
        ]);
      }
    }
  }

  private showBlendBanner(item: TrainItem): void {
    this.blendBanner.removeChildren();
    const pill = new Graphics();
    pill
      .roundRect(-210, -82, 420, 164, 48)
      .fill({ color: 0xfff8e8 })
      .stroke({ color: 0xffd23f, width: 10 });
    this.blendBanner.addChild(pill);

    const art = new Sprite(getTex(item.artKey));
    art.anchor.set(0.5);
    const s = 112 / Math.max(1, art.texture.width, art.texture.height);
    art.scale.set(s);
    art.position.set(-108, 0);
    this.blendBanner.addChild(art);

    const txt = new Text({
      text: item.markedSyllable,
      style: new TextStyle({
        fontFamily: PINYIN_FONT,
        fontSize: 92,
        fill: 0xd96b27,
        stroke: { color: 0x5c3419, width: 3 },
      }),
    });
    txt.anchor.set(0.5);
    txt.position.set(66, -4);
    this.blendBanner.addChild(txt);

    this.blendBanner.visible = true;
    this.blendBanner.scale.set(0.01);
    void this.ctx.tweenMgr.to(
      this.blendBanner.scale,
      { x: 1, y: 1 },
      { duration: 360, ease: Ease.outBack }
    );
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
    this.bubbleWrap.visible = false;
    this.blendBanner.visible = false;
    this.trainGroup.visible = false;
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
    return {
      round: this.roundIdx,
      totalRounds: this.session.length,
      syllable: this.session[this.roundIdx]?.syllable ?? '',
      hitch: { x: HITCH_TARGET.x, y: HITCH_TARGET.y },
      slots: this.slots.map((s) => ({
        final: s.finalLetter,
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

    // Gentle living steam puff from chimney every ~1.2s
    if (!this.finished && this.trainGroup.x > -400) {
      this.steamCooldown -= dtMs;
      if (this.steamCooldown <= 0) {
        this.steamCooldown = 1150;
        this.spawnSteamPuff(this.trainGroup.x + ENGINE_X - 96, TRACK_Y - 285);
      }
    }

    // Step rising steam puffs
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

    // Hitch slot gentle shimmer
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

    this.idleTimer.step(dtMs);
    this.handHint.update(dtMs);
    this.rewardOverlay?.update(dtMs);
  }

  exit(): void {
    this.destroyed = true;
    this.idleTimer.stop();
    this.clearSlots();
    for (const p of this.steamPuffs) p.g.destroy();
    this.steamPuffs = [];
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
