import { Circle, Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { FEED_ITEMS } from '../content/feedItems';
import { pickNextSticker } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { AGE_PROFILES } from '../core/Save';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import {
  currentTier,
  pickDistractors,
  pickSession,
  recordAnswer,
  type LearnItem,
} from '../learn/Mastery';
import { IdleTimer, Scaffold } from '../learn/Scaffold';
import {
  makeDraggable,
  type DraggableHandle,
  type DropTarget,
} from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const FONT = "'ZCOOL KuaiLe', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const SESSION_ROUNDS = 5;
const GULU_X = 960;
const GULU_Y = 468;
const MOUTH_TARGET: DropTarget = { id: 'gulu_mouth', x: GULU_X, y: GULU_Y + 8 };
const MAGNET_RADIUS = 235;

type GuluPose = 'idle' | 'open' | 'chew' | 'happy' | 'shake';

interface FoodSlot {
  item: LearnItem;
  isTarget: boolean;
  homeX: number;
  homeY: number;
  node: Container;
  halo: Graphics;
  handle: DraggableHandle;
}

export interface FeedDebugState {
  round: number;
  totalRounds: number;
  tier: number;
  targetId: string;
  mouth: { x: number; y: number };
  slots: { id: string; isTarget: boolean; x: number; y: number }[];
  locked: boolean;
  finished: boolean;
}

const YUM_LINES = [
  { path: 'tts-v5/v5_yum_1.mp3', text: '啊呜！真好吃！' },
  { path: 'tts-v5/v5_yum_2.mp3', text: '咕噜最喜欢啦！' },
  { path: 'tts-v5/v5_yum_3.mp3', text: '好香呀，你真棒！' },
];

/**
 * M1 Flagship Playable Prototype: "Feed Gulu" (喂咕噜)
 * - Direct tactile verb: drag food / pinyin cookie right into Gulu's open mouth
 * - 3 progressive Leitner tiers (daily foods -> initials -> finals)
 * - Zero text UI, 3-stage errorless scaffold, 6s gentle idle reminder, sticker reward
 */
export class FeedGuluScene implements V5Scene {
  readonly name = 'feed_gulu';
  readonly root = new Container();

  private readonly guluWrap = new Container();
  private readonly guluSprite = new Sprite();
  private readonly mouthGlow = new Graphics();
  private readonly bubbleWrap = new Container();
  private readonly bubbleContent = new Container();
  private readonly trayLayer = new Container();
  private readonly progressLayer = new Container();
  private readonly handHint = new HandHint();
  private rewardOverlay: RewardOverlay | null = null;

  private readonly scaffold = new Scaffold();
  private readonly idleTimer: IdleTimer;
  private session: LearnItem[] = [];
  private activeTier = 1;
  private roundIdx = 0;
  private locked = false;
  private finished = false;
  private destroyed = false;
  private currentPose: GuluPose = 'idle';
  private slots: FoodSlot[] = [];
  private beanGfx: Graphics[] = [];
  private elapsed = 0;

  constructor(private readonly ctx: AppContext) {
    this.idleTimer = new IdleTimer(6000, () => this.handleIdleHint());
  }

  enter(): void {
    this.ctx.setBleed(0x74c7f7, 0x58a83b);
    this.ctx.hud.setMode('game');
    this.activeTier = currentTier(FEED_ITEMS, this.ctx.save.mastery);
    this.session = pickSession(FEED_ITEMS, this.ctx.save.mastery, {
      size: SESSION_ROUNDS,
      now: Date.now(),
      tierOverride: this.activeTier as 1 | 2 | 3,
    });

    // 1. Pre-rendered sunlit clay picnic background + wooden tray
    const bg = new Sprite(getTex('bg_picnic'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Top progress beans (5 round dots, zero text)
    this.buildProgressBar();
    this.root.addChild(this.progressLayer);

    // 3. Gulu character sitting on the checkered picnic blanket
    this.buildGulu();
    this.root.addChild(this.guluWrap);

    // 4. Thought bubble floating beside Gulu (tappable to replay voice)
    this.buildThoughtBubble();
    this.root.addChild(this.bubbleWrap);

    // 5. Draggable tray items layer + pointing hand demo layer
    this.root.addChild(this.trayLayer);
    this.root.addChild(this.handHint);

    // 6. Start round 1
    this.startRound(true);
  }

  private buildProgressBar(): void {
    this.progressLayer.position.set(DESIGN_W / 2, 118);
    const track = new Graphics();
    track
      .roundRect(-210, -34, 420, 68, 34)
      .fill({ color: 0xc98a55 })
      .stroke({ color: 0xffe6c2, width: 5 });
    track.roundRect(-198, -24, 396, 48, 24).fill({ color: 0xfff7e6 });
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
        // Golden 5-point star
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

  private buildGulu(): void {
    this.guluWrap.position.set(GULU_X, GULU_Y);

    // Contact shadow on picnic blanket
    const shadow = new Graphics();
    shadow.ellipse(0, 178, 170, 44).fill({ color: 0x6f3926, alpha: 0.24 });
    this.guluWrap.addChild(shadow);

    // Soft glowing magnet aura shown when food gets near mouth
    this.mouthGlow.circle(0, 0, 165).fill({ color: 0xffe46b, alpha: 0.32 });
    this.mouthGlow.circle(0, 0, 128).stroke({ color: 0xffffff, alpha: 0.78, width: 8 });
    this.mouthGlow.visible = false;
    this.guluWrap.addChild(this.mouthGlow);

    this.guluSprite.anchor.set(0.5);
    this.guluWrap.addChild(this.guluSprite);
    this.setGuluPose('idle');

    // Tapping Gulu replays what he wants + playful tummy bounce!
    this.guluWrap.hitArea = new Circle(0, 0, 185);
    this.guluWrap.eventMode = 'static';
    this.guluWrap.cursor = 'pointer';
    this.guluWrap.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.idleTimer.poke();
      this.ctx.sfx.play('pop');
      void this.bounceGulu();
      this.speakCurrentPrompt();
    });
  }

  private setGuluPose(pose: GuluPose): void {
    if (this.currentPose === pose && this.guluSprite.texture.width > 1) return;
    this.currentPose = pose;
    const tex = getTex(`gulu_${pose}`);
    this.guluSprite.texture = tex;
    const scale = 390 / Math.max(1, tex.width, tex.height);
    this.guluSprite.scale.set(scale);
  }

  private async bounceGulu(): Promise<void> {
    this.ctx.tweenMgr.cancelTarget(this.guluWrap.scale);
    await this.ctx.tweenMgr.to(
      this.guluWrap.scale,
      { x: 1.09, y: 0.92 },
      { duration: 95, ease: Ease.outQuad }
    );
    if (this.destroyed) return;
    await this.ctx.tweenMgr.to(
      this.guluWrap.scale,
      { x: 1, y: 1 },
      { duration: 200, ease: Ease.outBack }
    );
  }

  private buildThoughtBubble(): void {
    this.bubbleWrap.position.set(1295, 290);
    const bubbleBg = new Sprite(getTex('prop_bubble'));
    bubbleBg.anchor.set(0.5);
    bubbleBg.scale.set(0.76);
    this.bubbleWrap.addChild(bubbleBg);

    this.bubbleContent.position.set(14, -14);
    this.bubbleWrap.addChild(this.bubbleContent);

    this.bubbleWrap.hitArea = new Circle(10, -10, 118);
    this.bubbleWrap.eventMode = 'static';
    this.bubbleWrap.cursor = 'pointer';
    this.bubbleWrap.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.idleTimer.poke();
      this.ctx.sfx.play('tap');
      this.ctx.tweenMgr.cancelTarget(this.bubbleWrap.scale);
      void this.ctx.tweenMgr
        .to(this.bubbleWrap.scale, { x: 1.12, y: 1.12 }, { duration: 110, ease: Ease.outQuad })
        .then(() =>
          this.ctx.tweenMgr.to(this.bubbleWrap.scale, { x: 1, y: 1 }, { duration: 220, ease: Ease.outBack })
        );
      this.speakCurrentPrompt();
    });
  }

  private renderThoughtBubble(item: LearnItem): void {
    this.bubbleContent.removeChildren();
    const profile = AGE_PROFILES[this.ctx.save.ageBand];
    const showVisualClue =
      profile.showPictureHint && (item.kind === 'food' || this.ctx.save.ageBand === '3-4');

    if (showVisualClue) {
      if (item.kind === 'food') {
        const sp = new Sprite(getTex(item.artKey));
        sp.anchor.set(0.5);
        const s = 112 / Math.max(1, sp.texture.width, sp.texture.height);
        sp.scale.set(s);
        this.bubbleContent.addChild(sp);
      } else {
        const letter = new Text({
          text: item.badgeText ?? item.display,
          style: new TextStyle({ fontFamily: FONT, fontSize: 78, fill: 0x5a3a22, fontWeight: '700' }),
        });
        letter.anchor.set(0.5);
        this.bubbleContent.addChild(letter);
      }
    } else {
      // Listening mode: friendly 3D speaker icon inside thought bubble
      const sp = new Sprite(getTex('prop_speaker'));
      sp.anchor.set(0.5);
      const s = 104 / Math.max(1, sp.texture.width, sp.texture.height);
      sp.scale.set(s);
      this.bubbleContent.addChild(sp);
    }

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
    this.trayLayer.removeChildren();
    this.handHint.hide();
  }

  private startRound(isFirst: boolean): void {
    if (this.destroyed) return;
    this.clearSlots();
    this.mouthGlow.visible = false;
    this.scaffold.reset();

    if (this.roundIdx >= this.session.length) {
      this.completeSession();
      return;
    }

    this.locked = false;
    this.setGuluPose('idle');
    this.refreshProgressBeans();

    const target = this.session[this.roundIdx]!;
    const profile = AGE_PROFILES[this.ctx.save.ageBand];
    const distractors = pickDistractors(FEED_ITEMS, target, profile.optionCount - 1);
    const options = [target, ...distractors].sort(() => Math.random() - 0.5);

    this.renderThoughtBubble(target);

    // Position foods generously on the sculpted 3D wooden tray (y = 876)
    const trayY = 874;
    const xs =
      options.length === 2 ? [760, 1160] : [610, 960, 1310];

    options.forEach((item, idx) => {
      const hx = xs[idx]!;
      const hy = trayY;
      const isTarget = item.id === target.id;

      const node = new Container();
      node.position.set(hx, hy);

      // Golden hint halo (hidden until scaffold stage 2)
      const halo = new Graphics();
      halo.circle(0, 0, 112).fill({ color: 0xffe46b, alpha: 0.48 });
      halo.circle(0, 0, 108).stroke({ color: 0xffffff, width: 7, alpha: 0.9 });
      halo.visible = false;
      node.addChild(halo);

      // Soft contact shadow on tray
      const shadow = new Graphics();
      shadow.ellipse(0, 74, 72, 20).fill({ color: 0x8f6232, alpha: 0.24 });
      node.addChild(shadow);

      // 3D food or butter cookie sprite
      const sp = new Sprite(getTex(item.artKey));
      sp.anchor.set(0.5);
      const targetDim = item.kind === 'food' ? 186 : 196;
      const s = targetDim / Math.max(1, sp.texture.width, sp.texture.height);
      sp.scale.set(s);
      node.addChild(sp);

      // Print clear bold pinyin letter on cookie icing for Tier 2 & 3
      if (item.badgeText) {
        const txt = new Text({
          text: item.badgeText,
          style: new TextStyle({
            fontFamily: FONT,
            fontSize: item.badgeText.length > 1 ? 66 : 82,
            fill: 0x5a3a22,
            fontWeight: '700',
          }),
        });
        txt.anchor.set(0.5);
        txt.position.set(0, -4);
        node.addChild(txt);
      }

      // Huge generous toddler touch target (220px diameter!)
      node.hitArea = new Circle(0, 0, 112);

      // Staggered cheerful pop-in
      node.scale.set(0.01);
      void this.ctx.tweenMgr.to(
        node.scale,
        { x: 1, y: 1 },
        { duration: 300, delay: idx * 75, ease: Ease.outBack }
      );

      const slot: FoodSlot = {
        item,
        isTarget,
        homeX: hx,
        homeY: hy,
        node,
        halo,
        handle: null as unknown as DraggableHandle,
      };

      slot.handle = makeDraggable(node, {
        homeX: hx,
        homeY: hy,
        magnetRadius: MAGNET_RADIUS,
        getTargets: () => [MOUTH_TARGET],
        tweenMgr: this.ctx.tweenMgr,
        isEnabled: () => !this.locked && !this.finished,
        onLift: () => {
          this.ctx.sfx.unlock();
          this.idleTimer.poke();
          this.ctx.sfx.play('pickup');
          this.handHint.hide();
          slot.halo.visible = false;
        },
        onMove: (_x, _y, magnet) => {
          this.idleTimer.poke();
          if (magnet) {
            this.setGuluPose('open');
            this.mouthGlow.visible = true;
          } else {
            this.setGuluPose('idle');
            this.mouthGlow.visible = false;
          }
        },
        onTap: () => {
          this.ctx.sfx.unlock();
          this.idleTimer.poke();
          this.ctx.sfx.play('pop');
          // Reward toddler curiosity: tapping any food names it gently!
          void this.ctx.voice.play(item.sayAudio, item.spokenText, profile.speechRate);
        },
        onDrop: (hit) => {
          this.idleTimer.poke();
          this.mouthGlow.visible = false;
          if (!hit) {
            this.setGuluPose('idle');
            if (slot.isTarget && this.scaffold.hadHint) {
              slot.halo.visible = true;
            }
            void slot.handle.returnHome(240);
            return;
          }
          void this.handleFeedAttempt(slot);
        },
      });

      this.trayLayer.addChild(node);
      this.slots.push(slot);
    });

    this.idleTimer.start();
    if (isFirst) {
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_feed_intro.mp3', fallback: '咕噜肚子饿啦！把好吃的拖到咕噜嘴里吧！', pauseMs: 140 },
        { path: target.promptAudio, fallback: target.spokenText, rate: profile.speechRate },
      ]);
    } else {
      this.speakCurrentPrompt();
    }
  }

  private speakCurrentPrompt(): void {
    const target = this.session[this.roundIdx];
    if (!target) return;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;
    void this.ctx.voice.play(target.promptAudio, target.spokenText, rate);
  }

  private async handleFeedAttempt(slot: FoodSlot): Promise<void> {
    if (this.locked || this.destroyed) return;
    const target = this.session[this.roundIdx]!;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;

    if (slot.isTarget) {
      this.locked = true;
      this.idleTimer.stop();
      this.handHint.hide();

      // Update Leitner mastery
      recordAnswer(this.ctx.save.mastery, target.id, {
        correct: true,
        hinted: this.scaffold.hadHint,
        now: Date.now(),
      });
      this.ctx.persistSave();

      // 1. Swoop food smoothly right into Gulu's open mouth
      this.setGuluPose('open');
      await Promise.all([
        this.ctx.tweenMgr.to(
          slot.node,
          { x: MOUTH_TARGET.x, y: MOUTH_TARGET.y + 18, rotation: 0 },
          { duration: 170, ease: Ease.inQuad }
        ),
        this.ctx.tweenMgr.to(
          slot.node.scale,
          { x: 0.15, y: 0.15 },
          { duration: 170, ease: Ease.inQuad }
        ),
      ]);
      if (this.destroyed) return;
      slot.node.visible = false;

      // 2. Juicy chew animation (3 chomps!)
      this.setGuluPose('chew');
      this.ctx.sfx.play('chew');
      for (let i = 0; i < 3; i++) {
        await this.ctx.tweenMgr.to(this.guluWrap.scale, { x: 1.12, y: 0.89 }, { duration: 105, ease: Ease.outQuad });
        if (this.destroyed) return;
        await this.ctx.tweenMgr.to(this.guluWrap.scale, { x: 0.94, y: 1.07 }, { duration: 105, ease: Ease.outQuad });
        if (this.destroyed) return;
      }
      this.guluWrap.scale.set(1);

      // 3. Cute bubbly burp + happy jump + star burst + reinforcement speech!
      this.setGuluPose('happy');
      this.ctx.sfx.play('burp');
      this.ctx.sfx.play('sparkle');
      this.ctx.fx.burst(GULU_X, GULU_Y - 40, 26, 'star');
      this.ctx.fx.burst(GULU_X, GULU_Y - 10, 10, 'bubble');

      const yum = YUM_LINES[this.roundIdx % YUM_LINES.length]!;
      void this.ctx.voice.playSequence([
        { path: yum.path, fallback: yum.text, pauseMs: 100 },
        { path: target.sayAudio, fallback: target.spokenText, rate },
      ]);

      // Advance progress bean right away with a celebratory pop
      this.roundIdx += 1;
      this.refreshProgressBeans();
      const poppedBean = this.beanGfx[this.roundIdx - 1];
      if (poppedBean) {
        poppedBean.scale.set(0.2);
        void this.ctx.tweenMgr.to(poppedBean.scale, { x: 1, y: 1 }, { duration: 380, ease: Ease.outElastic });
      }

      // Gulu happy jump
      await this.ctx.tweenMgr.to(this.guluWrap, { y: GULU_Y - 46 }, { duration: 190, ease: Ease.outQuad });
      if (this.destroyed) return;
      await this.ctx.tweenMgr.to(this.guluWrap, { y: GULU_Y }, { duration: 260, ease: Ease.outBack });
      if (this.destroyed) return;

      await this.ctx.tweenMgr.wait(360);
      if (this.destroyed) return;
      this.startRound(false);
    } else {
      // ERRORLESS LEARNING: gentle shake + soft spring bounce back + progressive scaffold
      recordAnswer(this.ctx.save.mastery, target.id, {
        correct: false,
        hinted: false,
        now: Date.now(),
      });
      this.ctx.persistSave();

      this.setGuluPose('shake');
      this.ctx.sfx.play('boing');
      const stage = this.scaffold.miss();

      // Gentle head wiggle
      void this.ctx.tweenMgr
        .to(this.guluWrap, { x: GULU_X - 18 }, { duration: 80, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(this.guluWrap, { x: GULU_X + 18 }, { duration: 110, ease: Ease.inOutSine }))
        .then(() => this.ctx.tweenMgr.to(this.guluWrap, { x: GULU_X }, { duration: 90, ease: Ease.outBack }))
        .then(() => {
          if (!this.destroyed && !this.locked) this.setGuluPose('idle');
        });

      await slot.handle.returnHome(300);
      if (this.destroyed) return;

      const targetSlot = this.slots.find((s) => s.isTarget);
      if (stage === 'retry') {
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_retry.mp3', fallback: '唔？再听一次试试吧！', pauseMs: 120 },
          { path: target.promptAudio, fallback: target.spokenText, rate },
        ]);
      } else if (stage === 'highlight' && targetSlot) {
        targetSlot.halo.visible = true;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_hint.mp3', fallback: '看，发光的这个就是哦！', pauseMs: 120 },
          { path: target.promptAudio, fallback: target.spokenText, rate },
        ]);
      } else if (stage === 'demo' && targetSlot) {
        targetSlot.halo.visible = true;
        this.handHint.dragPath(targetSlot.homeX, targetSlot.homeY, MOUTH_TARGET.x, MOUTH_TARGET.y);
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_demo.mp3', fallback: '跟着小手拖给咕噜吧！', pauseMs: 120 },
          { path: target.promptAudio, fallback: target.spokenText, rate },
        ]);
      }
    }
  }

  private handleIdleHint(): void {
    if (this.locked || this.finished || this.destroyed) return;
    this.speakCurrentPrompt();
    void this.bounceGulu();
    const targetSlot = this.slots.find((s) => s.isTarget);
    if (targetSlot) {
      this.ctx.tweenMgr.cancelTarget(targetSlot.node.scale);
      void this.ctx.tweenMgr
        .to(targetSlot.node.scale, { x: 1.15, y: 1.15 }, { duration: 180, ease: Ease.outQuad })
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
    this.setGuluPose('happy');
    this.refreshProgressBeans();

    // Award stars & next collectible sticker
    this.ctx.save.levelStars.feed_gulu = 3;
    const sticker = pickNextSticker(this.ctx.save.stickers);
    if (!this.ctx.save.stickers.includes(sticker.id)) {
      this.ctx.save.stickers.push(sticker.id);
    }
    this.ctx.persistSave();

    this.rewardOverlay = new RewardOverlay(this.ctx, sticker, {
      onReplay: () => this.ctx.goFeedGulu(),
      onMap: () => this.ctx.goMap(),
    });
    this.root.addChild(this.rewardOverlay);
  }

  /** Used only by DEV / `?e2e` automated Playwright verification to read live coordinates. */
  getDebugState(): FeedDebugState {
    return {
      round: this.roundIdx,
      totalRounds: this.session.length,
      tier: this.activeTier,
      targetId: this.session[this.roundIdx]?.id ?? '',
      mouth: { x: MOUTH_TARGET.x, y: MOUTH_TARGET.y },
      slots: this.slots.map((s) => ({
        id: s.item.id,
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

    // Gulu gentle alive breathing when calm
    if (!this.locked && this.currentPose === 'idle') {
      const b = Math.sin(t * ((Math.PI * 2) / 2.4));
      this.guluWrap.scale.set(1 - b * 0.016, 1 + b * 0.022);
    }

    // Mouth glow gentle shimmer
    if (this.mouthGlow.visible) {
      const p = 1 + Math.sin(t * 7) * 0.06;
      this.mouthGlow.scale.set(p);
    }

    // Thought bubble soft float
    if (this.bubbleWrap.visible && this.bubbleWrap.scale.x > 0.9) {
      this.bubbleWrap.y = 290 + Math.sin(t * 2.2) * 7;
    }

    // Pulsing golden hint ring
    for (const s of this.slots) {
      if (s.halo.visible) {
        const p = 1 + Math.sin(t * 5.2) * 0.07;
        s.halo.scale.set(p);
      }
    }

    this.idleTimer.step(dtMs);
    this.handHint.update(dtMs);
    this.rewardOverlay?.update(dtMs);
  }

  exit(): void {
    this.destroyed = true;
    this.idleTimer.stop();
    this.clearSlots();
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
