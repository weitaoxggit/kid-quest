import { Circle, Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { FEED_ITEMS } from '../content/feedItems';
import type { PinyinPhoneme, WordSoundItem } from '../content/pinyinCurriculum';
import { pickNextSticker } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { AGE_PROFILES } from '../core/Save';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import { expandVoiceAliases, type VoiceCandidate } from '../input/GestureMath';
import { pickDistractors, pickSession, recordAnswer, type LearnItem } from '../learn/Mastery';
import {
  activePinyinUnit,
  buildFeedPinyinSession,
  unlockedPinyinUnit,
  type FeedPhase,
  type FeedRoundPlan,
} from '../learn/PinyinSession';
import { IdleTimer, Scaffold } from '../learn/Scaffold';
import { makeDraggable, type DraggableHandle, type DropTarget } from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import { createMnemonicBadgeTexture } from '../ui/PinyinArtBadge';
import { UnitSelectorPill } from '../ui/UnitSelectorPill';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const PINYIN_FONT = "'Comic Sans MS', 'ZCOOL KuaiLe', 'PingFang SC', sans-serif";
const GULU_X = 960;
const GULU_Y = 505;
const MOUTH_TARGET: DropTarget = { id: 'gulu_mouth', x: GULU_X, y: GULU_Y + 6 };
const MAGNET_RADIUS = 240;

type GuluPose = 'idle' | 'open' | 'chew' | 'happy' | 'shake';

interface FoodSlot {
  id: string;
  display: string;
  spokenText: string;
  sayAudio: string;
  rhymeAudio?: string;
  rhymeText?: string;
  isTarget: boolean;
  homeX: number;
  homeY: number;
  node: Container;
  trayShadow: Graphics;
  halo: Graphics;
  badgeSprite?: Sprite;
  handle: DraggableHandle;
}

interface ActiveRound {
  phase: FeedPhase | 'food';
  targetId: string;
  spokenText: string;
  promptAudio: string;
  sayAudio: string;
  rhymeAudio?: string;
  rhymeText?: string;
  visualBadgeId?: string;
  visualBadgeText?: string;
  foodArtKey?: string;
  wordClue?: WordSoundItem;
}

export interface FeedDebugState {
  round: number;
  totalRounds: number;
  tier: number;
  unitId: number;
  phase: FeedPhase | 'food';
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
 * Stop 1: "Feed Gulu" (喂咕噜)
 * Deepened 3-Phase Pinyin Perception & Discrimination Adventure:
 * - Phase 1 ('intro'): Mnemonic illustrated letter cookies + oral rhyme discovery
 * - Phase 2 ('contrast'): Confusable twins combat (b/p/d/q, zh/z, n/l, an/ang)
 * - Phase 3 ('word'): Word-to-phoneme sound matching (hear "西瓜" -> feed 'x')
 * - Preserves optional Tier 1 Food mode when parent explicitly selects Tier 1
 */
export class FeedGuluScene implements V5Scene {
  readonly name = 'feed_gulu';
  readonly root = new Container();

  private readonly guluWrap = new Container();
  private readonly guluSprite = new Sprite();
  private readonly mouthGlow = new Graphics();
  private readonly bubbleWrap = new Container();
  private readonly bubbleRipple = new Graphics();
  private readonly bubbleContent = new Container();
  private readonly trayShadowLayer = new Container();
  private readonly trayLayer = new Container();
  private readonly progressLayer = new Container();
  private readonly wordPopLayer = new Container();
  private readonly handHint = new HandHint();
  private unitPill!: UnitSelectorPill;
  private rewardOverlay: RewardOverlay | null = null;

  private readonly scaffold = new Scaffold();
  private readonly idleTimer: IdleTimer;

  private foodMode = false;
  private foodSession: LearnItem[] = [];
  private pinyinSession: FeedRoundPlan[] = [];
  private activeUnitId = 1;
  private roundIdx = 0;
  private totalRounds = 6;
  private activeRound: ActiveRound | null = null;
  private lastAnnouncedPhase: string | null = null;

  private locked = false;
  private finished = false;
  private destroyed = false;
  private currentPose: GuluPose = 'idle';
  private slots: FoodSlot[] = [];
  private beanGfx: Graphics[] = [];
  private elapsed = 0;
  private speakingPulseUntil = 0;

  constructor(private readonly ctx: AppContext) {
    this.idleTimer = new IdleTimer(6000, () => this.handleIdleHint());
  }

  enter(): void {
    this.ctx.setBackdropEdge('bg_picnic', 0x9bd7f7, 0x72b652);
    this.ctx.hud.setMode('game');

    // 1. Studio 3D clay picnic meadow + gingham cloth + wooden serving tray
    const bg = new Sprite(getTex('bg_picnic'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Interactive background flower & cloud easter eggs (Sago Mini toy feel)
    const toys = [
      { x: 175, y: 745, r: 58, kind: 'star' as const },
      { x: 325, y: 865, r: 58, kind: 'star' as const },
      { x: 1645, y: 795, r: 58, kind: 'star' as const },
      { x: 1705, y: 895, r: 56, kind: 'star' as const },
      { x: 350, y: 165, r: 95, kind: 'bubble' as const },
      { x: 1560, y: 160, r: 95, kind: 'bubble' as const },
    ];
    for (const toy of toys) {
      const hit = new Container();
      hit.position.set(toy.x, toy.y);
      hit.hitArea = new Circle(0, 0, toy.r);
      hit.eventMode = 'static';
      hit.cursor = 'pointer';
      hit.on('pointerdown', () => {
        this.ctx.sfx.unlock();
        this.ctx.sfx.play('pop');
        this.ctx.fx.burst(toy.x, toy.y, 10, toy.kind);
      });
      this.root.addChild(hit);
    }

    // 3. Progress bar + zero-text Unit Selector pill
    this.root.addChild(this.progressLayer);
    this.unitPill = new UnitSelectorPill(this.ctx.tweenMgr, this.ctx.sfx, (unitId) => {
      const auto = unlockedPinyinUnit(this.ctx.save.mastery);
      this.ctx.save.pinyinUnitOverride = unitId === auto ? undefined : unitId;
      if (this.ctx.save.tierOverride === 1) this.ctx.save.tierOverride = 2;
      this.ctx.persistSave();
      this.restartWithCurrentUnit();
    });
    this.root.addChild(this.unitPill);

    // 4. Gulu + Thought bubble + Word prize pop layer
    this.buildGulu();
    this.root.addChild(this.guluWrap);
    this.buildThoughtBubble();
    this.root.addChild(this.bubbleWrap);
    this.root.addChild(this.wordPopLayer);

    // 5. Grounded tray shadows -> Draggable items -> Hand hint
    this.root.addChild(this.trayShadowLayer);
    this.root.addChild(this.trayLayer);
    this.root.addChild(this.handHint);

    this.restartWithCurrentUnit();
  }

  private restartWithCurrentUnit(): void {
    this.roundIdx = 0;
    this.finished = false;
    this.lastAnnouncedPhase = null;
    this.foodMode = this.ctx.save.tierOverride === 1;
    const profile = AGE_PROFILES[this.ctx.save.ageBand];

    if (this.foodMode) {
      this.foodSession = pickSession(FEED_ITEMS, this.ctx.save.mastery, {
        size: 5,
        now: Date.now(),
        tierOverride: 1,
      });
      this.totalRounds = this.foodSession.length;
      this.unitPill.visible = false;
    } else {
      const unlocked = unlockedPinyinUnit(this.ctx.save.mastery);
      this.activeUnitId = activePinyinUnit(
        this.ctx.save.mastery,
        this.ctx.save.ageBand,
        this.ctx.save.pinyinUnitOverride
      );
      this.pinyinSession = buildFeedPinyinSession({
        unitId: this.activeUnitId,
        ageBand: this.ctx.save.ageBand,
        mastery: this.ctx.save.mastery,
        optionCount: profile.optionCount,
      });
      this.totalRounds = this.pinyinSession.length;
      this.unitPill.visible = true;
      this.unitPill.setState(this.activeUnitId, Math.max(unlocked, this.activeUnitId));
    }

    this.buildProgressBar();
    this.startRound(true);
  }

  private buildProgressBar(): void {
    this.progressLayer.removeChildren();
    this.progressLayer.position.set(DESIGN_W / 2, 118);
    const barW = this.totalRounds >= 6 ? 464 : 424;
    const track = new Graphics();
    track.roundRect(-barW / 2 - 2, -30, barW + 4, 68, 34).fill({ color: 0x4b7e9f, alpha: 0.18 });
    track
      .roundRect(-barW / 2, -34, barW, 68, 34)
      .fill({ color: 0xc98a55 })
      .stroke({ color: 0xffe6c2, width: 5 });
    track.roundRect(-barW / 2 + 12, -24, barW - 24, 48, 24).fill({ color: 0xfff8ea });
    this.progressLayer.addChild(track);

    this.beanGfx = [];
    const gap = this.totalRounds >= 6 ? 68 : 74;
    for (let i = 0; i < this.totalRounds; i++) {
      const g = new Graphics();
      g.position.set((i - (this.totalRounds - 1) / 2) * gap, 0);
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
          const r = k % 2 === 0 ? 21 : 10;
          const a = (k * Math.PI) / 5 - Math.PI / 2;
          pts.push(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.poly(pts).fill({ color: 0xffd23f }).stroke({ color: 0xee941b, width: 3 });
      } else {
        g.circle(0, 0, current ? 15 : 11.5)
          .fill({ color: current ? 0x7fd163 : 0xe5d4b2 })
          .stroke({ color: 0xffffff, width: 3 });
      }
    });
  }

  private buildGulu(): void {
    this.guluWrap.position.set(GULU_X, GULU_Y);
    const shadow = new Graphics();
    shadow.ellipse(0, 170, 168, 42).fill({ color: 0x7c3e2e, alpha: 0.25 });
    this.guluWrap.addChild(shadow);

    this.mouthGlow.circle(0, 0, 170).fill({ color: 0xffe46b, alpha: 0.3 });
    this.mouthGlow.circle(0, 0, 134).stroke({ color: 0xffffff, alpha: 0.78, width: 8 });
    this.mouthGlow.visible = false;
    this.guluWrap.addChild(this.mouthGlow);

    this.guluSprite.anchor.set(0.5);
    this.guluWrap.addChild(this.guluSprite);
    this.setGuluPose('idle');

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
    const scale = 385 / Math.max(1, tex.width, tex.height);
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
    this.bubbleWrap.position.set(1305, 315);
    this.bubbleRipple.visible = false;
    this.bubbleWrap.addChild(this.bubbleRipple);

    const bubbleBg = new Sprite(getTex('prop_bubble'));
    bubbleBg.anchor.set(0.5);
    bubbleBg.scale.set(0.76);
    this.bubbleWrap.addChild(bubbleBg);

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
      this.ctx.tweenMgr.cancelTarget(this.bubbleWrap.scale);
      void this.ctx.tweenMgr
        .to(this.bubbleWrap.scale, { x: 1.12, y: 1.12 }, { duration: 110, ease: Ease.outQuad })
        .then(() =>
          this.ctx.tweenMgr.to(this.bubbleWrap.scale, { x: 1, y: 1 }, { duration: 220, ease: Ease.outBack })
        );
      this.speakCurrentPrompt();
    });
  }

  private renderThoughtBubble(round: ActiveRound): void {
    this.bubbleContent.removeChildren();
    const profile = AGE_PROFILES[this.ctx.save.ageBand];

    if (round.phase === 'food' && round.foodArtKey) {
      if (profile.showPictureHint) {
        const sp = new Sprite(getTex(round.foodArtKey));
        sp.anchor.set(0.5);
        sp.scale.set(114 / Math.max(1, sp.texture.width, sp.texture.height));
        this.bubbleContent.addChild(sp);
      } else {
        this.addSpeakerIcon();
      }
    } else if (round.phase === 'word' && round.wordClue) {
      const sp = new Sprite(getTex(round.wordClue.artKey));
      sp.anchor.set(0.5);
      sp.scale.set(112 / Math.max(1, sp.texture.width, sp.texture.height));
      this.bubbleContent.addChild(sp);
    } else if (round.phase === 'intro' || (round.phase === 'contrast' && this.ctx.save.ageBand === '3-4')) {
      if (round.visualBadgeId && round.phase === 'intro') {
        const badge = new Sprite(createMnemonicBadgeTexture(round.visualBadgeId));
        badge.anchor.set(0.5);
        badge.scale.set(0.54);
        badge.position.set(-42, 0);
        this.bubbleContent.addChild(badge);
      }
      const letter = new Text({
        text: round.visualBadgeText ?? round.spokenText,
        style: new TextStyle({
          fontFamily: PINYIN_FONT,
          fontSize: (round.visualBadgeText?.length ?? 1) > 2 ? 52 : 70,
          fill: 0x5c3419,
          stroke: { color: 0x5c3419, width: 2 },
        }),
      });
      letter.anchor.set(0.5);
      letter.position.set(round.phase === 'intro' ? 30 : 0, 0);
      this.bubbleContent.addChild(letter);
    } else {
      this.addSpeakerIcon();
    }

    this.bubbleWrap.visible = true;
    this.bubbleWrap.scale.set(0.01);
    void this.ctx.tweenMgr.to(this.bubbleWrap.scale, { x: 1, y: 1 }, { duration: 340, ease: Ease.outBack });
  }

  private addSpeakerIcon(): void {
    const sp = new Sprite(getTex('prop_speaker'));
    sp.anchor.set(0.5);
    sp.scale.set(104 / Math.max(1, sp.texture.width, sp.texture.height));
    this.bubbleContent.addChild(sp);
  }

  private clearSlots(): void {
    for (const s of this.slots) s.handle.destroy();
    this.slots = [];
    this.trayShadowLayer.removeChildren();
    this.trayLayer.removeChildren();
    this.wordPopLayer.removeChildren();
    this.handHint.hide();
  }

  private startRound(isFirst: boolean): void {
    if (this.destroyed) return;
    this.clearSlots();
    this.mouthGlow.visible = false;
    this.scaffold.reset();

    if (this.roundIdx >= this.totalRounds) {
      this.completeSession();
      return;
    }

    this.locked = false;
    this.setGuluPose('idle');
    this.refreshProgressBeans();

    const profile = AGE_PROFILES[this.ctx.save.ageBand];

    if (this.foodMode) {
      const target = this.foodSession[this.roundIdx]!;
      const distractors = pickDistractors(FEED_ITEMS, target, profile.optionCount - 1);
      const options = [target, ...distractors].sort(() => Math.random() - 0.5);
      this.activeRound = {
        phase: 'food',
        targetId: target.id,
        spokenText: target.spokenText,
        promptAudio: target.promptAudio,
        sayAudio: target.sayAudio,
        foodArtKey: target.artKey,
      };
      this.renderThoughtBubble(this.activeRound);
      this.spawnSlots(
        options.map((item) => ({
          id: item.id,
          display: item.display,
          spokenText: item.spokenText,
          artKey: item.artKey,
          badgeText: item.badgeText,
          sayAudio: item.sayAudio,
          isTarget: item.id === target.id,
        })),
        false
      );
    } else {
      const plan = this.pinyinSession[this.roundIdx]!;
      const t = plan.target;
      this.activeRound = {
        phase: plan.phase,
        targetId: t.id,
        spokenText: t.spokenText,
        promptAudio: plan.phase === 'word' && plan.wordClue ? plan.wordClue.promptAudio : t.sayAudio,
        sayAudio: t.sayAudio,
        rhymeAudio: t.rhymeAudio,
        rhymeText: t.rhymeText,
        visualBadgeId: t.id,
        visualBadgeText: t.glyph,
        wordClue: plan.wordClue,
      };
      this.renderThoughtBubble(this.activeRound);
      this.spawnSlots(
        plan.options.map((p: PinyinPhoneme) => ({
          id: p.id,
          display: p.glyph,
          spokenText: p.spokenText,
          artKey: 'prop_cookie_blank',
          badgeText: p.glyph,
          sayAudio: p.sayAudio,
          rhymeAudio: p.rhymeAudio,
          rhymeText: p.rhymeText,
          phonemeId: p.id,
          isTarget: p.id === t.id,
        })),
        plan.showMnemonicBadge
      );
    }

    this.idleTimer.start();
    this.speakingPulseUntil = this.elapsed + 2600;
    this.announceRound(isFirst);
  }

  private announceRound(isFirst: boolean): void {
    const r = this.activeRound;
    if (!r) return;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;
    const phaseChanged = this.lastAnnouncedPhase !== r.phase;
    this.lastAnnouncedPhase = r.phase;

    if (r.phase === 'food') {
      if (isFirst) {
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_feed_intro.mp3', fallback: '咕噜肚子饿啦！把好吃的拖到咕噜嘴里吧！', pauseMs: 140 },
          { path: r.promptAudio, fallback: r.spokenText, rate },
        ]);
      } else {
        this.speakCurrentPrompt();
      }
      return;
    }

    if (r.phase === 'intro') {
      const clips = isFirst || phaseChanged
        ? [
            { path: 'tts-v5/v5_feed_intro_card.mp3', fallback: '先点一点认识新朋友，再拖给咕噜尝一尝吧！', pauseMs: 120 },
            { path: r.sayAudio, fallback: r.spokenText, rate, pauseMs: 100 },
            ...(r.rhymeAudio ? [{ path: r.rhymeAudio, fallback: r.rhymeText ?? r.spokenText }] : []),
          ]
        : [
            { path: r.sayAudio, fallback: r.spokenText, rate, pauseMs: 100 },
            ...(r.rhymeAudio ? [{ path: r.rhymeAudio, fallback: r.rhymeText ?? r.spokenText }] : []),
          ];
      void this.ctx.voice.playSequence(clips);
    } else if (r.phase === 'contrast') {
      const clips = phaseChanged
        ? [
            { path: 'tts-v5/v5_feed_contrast.mp3', fallback: '双胞胎来啦！仔细听一听，喂对的那一个！', pauseMs: 140 },
            { path: r.sayAudio, fallback: r.spokenText, rate, pauseMs: 240 },
            { path: r.sayAudio, fallback: r.spokenText, rate },
          ]
        : [
            { path: r.sayAudio, fallback: r.spokenText, rate, pauseMs: 240 },
            { path: r.sayAudio, fallback: r.spokenText, rate },
          ];
      void this.ctx.voice.playSequence(clips);
    } else if (r.phase === 'word') {
      const clips = phaseChanged
        ? [
            { path: 'tts-v5/v5_feed_word.mp3', fallback: '听听这个词，找出它的拼音宝宝喂给咕噜！', pauseMs: 120 },
            { path: r.promptAudio, fallback: r.wordClue?.word ?? r.spokenText, rate },
          ]
        : [{ path: r.promptAudio, fallback: r.wordClue?.word ?? r.spokenText, rate }];
      void this.ctx.voice.playSequence(clips);
    }
  }

  private spawnSlots(
    entries: Array<{
      id: string;
      display: string;
      spokenText: string;
      artKey: string;
      badgeText?: string;
      sayAudio: string;
      rhymeAudio?: string;
      rhymeText?: string;
      phonemeId?: string;
      isTarget: boolean;
    }>,
    showMnemonicBadge: boolean
  ): void {
    const profile = AGE_PROFILES[this.ctx.save.ageBand];
    const trayY = 886;
    const xs = entries.length === 2 ? [765, 1155] : [640, 960, 1280];

    entries.forEach((item, idx) => {
      const hx = xs[idx]!;
      const hy = trayY;

      const trayShadow = new Graphics();
      trayShadow.ellipse(0, 0, 74, 20).fill({ color: 0x8f6232, alpha: 0.28 });
      trayShadow.position.set(hx, hy + 68);
      this.trayShadowLayer.addChild(trayShadow);

      const node = new Container();
      node.position.set(hx, hy);

      const halo = new Graphics();
      halo.circle(0, 0, 108).fill({ color: 0xffe46b, alpha: 0.45 });
      halo.circle(0, 0, 104).stroke({ color: 0xffffff, width: 7, alpha: 0.92 });
      halo.visible = false;
      node.addChild(halo);

      const sp = new Sprite(getTex(item.artKey));
      sp.anchor.set(0.5);
      const targetDim = item.artKey === 'prop_cookie_blank' ? 194 : 176;
      sp.scale.set(targetDim / Math.max(1, sp.texture.width, sp.texture.height));
      node.addChild(sp);

      if (item.badgeText) {
        const len = item.badgeText.length;
        const fontSize = len >= 4 ? 46 : len === 3 ? 54 : len === 2 ? 64 : 80;
        const txt = new Text({
          text: item.badgeText,
          style: new TextStyle({
            fontFamily: PINYIN_FONT,
            fontSize,
            fill: 0x5c3419,
            stroke: { color: 0x5c3419, width: 2.5 },
            dropShadow: {
              color: 0xffffff,
              alpha: 0.65,
              blur: 0,
              distance: 2,
              angle: Math.PI / 2,
            },
          }),
        });
        txt.anchor.set(0.5);
        txt.position.set(0, -10);
        node.addChild(txt);
      }

      let badgeSprite: Sprite | undefined;
      if (showMnemonicBadge && item.phonemeId) {
        badgeSprite = new Sprite(createMnemonicBadgeTexture(item.phonemeId));
        badgeSprite.anchor.set(0.5);
        badgeSprite.scale.set(0.52);
        badgeSprite.position.set(-66, -66);
        node.addChild(badgeSprite);
      }

      node.hitArea = new Circle(0, 0, 110);
      node.scale.set(0.01);
      void this.ctx.tweenMgr.to(
        node.scale,
        { x: 1, y: 1 },
        { duration: 300, delay: idx * 75, ease: Ease.outBack }
      );

      const slot: FoodSlot = {
        id: item.id,
        display: item.display,
        spokenText: item.spokenText,
        sayAudio: item.sayAudio,
        rhymeAudio: item.rhymeAudio,
        rhymeText: item.rhymeText,
        isTarget: item.isTarget,
        homeX: hx,
        homeY: hy,
        node,
        trayShadow,
        halo,
        badgeSprite,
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
          this.mouthGlow.visible = true;
          this.mouthGlow.alpha = 0.45;
          void this.ctx.tweenMgr.to(slot.trayShadow, { alpha: 0.35 }, { duration: 120 });
        },
        onMove: (_x, y, magnet) => {
          this.idleTimer.poke();
          const lift = Math.max(0, Math.min(1, (hy - y) / 220));
          slot.trayShadow.alpha = 1 - lift * 0.88;
          slot.trayShadow.scale.set(1 - lift * 0.4);
          if (magnet) {
            this.setGuluPose('open');
            this.mouthGlow.visible = true;
            this.mouthGlow.alpha = 1;
          } else {
            this.setGuluPose('idle');
            this.mouthGlow.visible = true;
            this.mouthGlow.alpha = 0.42;
          }
        },
        onTap: () => {
          this.ctx.sfx.unlock();
          this.idleTimer.poke();
          this.mouthGlow.visible = false;
          this.ctx.sfx.play('pop');
          slot.trayShadow.alpha = 1;
          slot.trayShadow.scale.set(1);
          if (this.activeRound?.phase === 'intro' && slot.rhymeAudio) {
            void this.ctx.voice.playSequence([
              { path: slot.sayAudio, fallback: slot.spokenText, rate: profile.speechRate, pauseMs: 80 },
              { path: slot.rhymeAudio, fallback: slot.rhymeText ?? slot.spokenText },
            ]);
          } else {
            void this.ctx.voice.play(slot.sayAudio, slot.spokenText, profile.speechRate);
          }
        },
        onDrop: (hit) => {
          this.idleTimer.poke();
          this.mouthGlow.visible = false;
          if (!hit) {
            this.setGuluPose('idle');
            if (slot.isTarget && this.scaffold.hadHint) slot.halo.visible = true;
            void this.ctx.tweenMgr.to(slot.trayShadow, { alpha: 1 }, { duration: 220 });
            void this.ctx.tweenMgr.to(slot.trayShadow.scale, { x: 1, y: 1 }, { duration: 220 });
            void slot.handle.returnHome(240);
            return;
          }
          void this.handleFeedAttempt(slot);
        },
      });

      this.trayLayer.addChild(node);
      this.slots.push(slot);
    });
  }

  getVoiceCandidates(): VoiceCandidate[] {
    const wordExtra = this.activeRound?.wordClue ? [this.activeRound.wordClue.word] : [];
    return this.slots.map((s) => ({
      token: s.id,
      aliases: expandVoiceAliases(s.id, [
        s.display,
        s.spokenText,
        ...(s.isTarget ? wordExtra : []),
      ]),
    }));
  }

  onVoiceCommand(token: string): void {
    if (this.locked || this.finished || this.destroyed) return;
    const matched = this.slots.find((s) => s.id === token);
    if (!matched) return;
    void this.handleFeedAttempt(matched);
  }

  private speakCurrentPrompt(): void {
    const r = this.activeRound;
    if (!r) return;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;
    this.speakingPulseUntil = this.elapsed + 1800;
    if (r.phase === 'intro' && r.rhymeAudio) {
      void this.ctx.voice.playSequence([
        { path: r.sayAudio, fallback: r.spokenText, rate, pauseMs: 110 },
        { path: r.rhymeAudio, fallback: r.rhymeText ?? r.spokenText },
      ]);
    } else if (r.phase === 'contrast') {
      void this.ctx.voice.playSequence([
        { path: r.promptAudio, fallback: r.spokenText, rate, pauseMs: 240 },
        { path: r.promptAudio, fallback: r.spokenText, rate },
      ]);
    } else {
      void this.ctx.voice.play(r.promptAudio, r.spokenText, rate);
    }
  }

  private async handleFeedAttempt(slot: FoodSlot): Promise<void> {
    if (this.locked || this.destroyed || !this.activeRound) return;
    const r = this.activeRound;
    const rate = AGE_PROFILES[this.ctx.save.ageBand].speechRate;

    if (slot.isTarget) {
      this.locked = true;
      this.idleTimer.stop();
      this.handHint.hide();
      slot.trayShadow.visible = false;

      recordAnswer(this.ctx.save.mastery, r.targetId, {
        correct: true,
        hinted: this.scaffold.hadHint,
        now: Date.now(),
      });
      this.ctx.persistSave();

      this.setGuluPose('open');
      await Promise.all([
        this.ctx.tweenMgr.to(
          slot.node,
          { x: MOUTH_TARGET.x, y: MOUTH_TARGET.y + 18, rotation: 0 },
          { duration: 170, ease: Ease.inQuad }
        ),
        this.ctx.tweenMgr.to(slot.node.scale, { x: 0.15, y: 0.15 }, { duration: 170, ease: Ease.inQuad }),
      ]);
      if (this.destroyed) return;
      slot.node.visible = false;

      this.setGuluPose('chew');
      this.ctx.sfx.play('chew');
      for (let i = 0; i < 3; i++) {
        await this.ctx.tweenMgr.to(this.guluWrap.scale, { x: 1.12, y: 0.89 }, { duration: 105, ease: Ease.outQuad });
        if (this.destroyed) return;
        await this.ctx.tweenMgr.to(this.guluWrap.scale, { x: 0.94, y: 1.07 }, { duration: 105, ease: Ease.outQuad });
        if (this.destroyed) return;
      }
      this.guluWrap.scale.set(1);

      this.setGuluPose('happy');
      this.ctx.sfx.play('burp');
      this.ctx.sfx.play('sparkle');
      this.ctx.fx.burst(GULU_X, GULU_Y - 40, 26, 'star');
      this.ctx.fx.burst(GULU_X, GULU_Y - 10, 10, 'bubble');

      if (r.phase === 'word' && r.wordClue) {
        const prize = new Sprite(getTex(r.wordClue.artKey));
        prize.anchor.set(0.5);
        prize.position.set(GULU_X, GULU_Y - 135);
        const targetS = 148 / Math.max(1, prize.texture.width, prize.texture.height);
        prize.scale.set(0.01);
        this.wordPopLayer.addChild(prize);
        void this.ctx.tweenMgr.to(prize.scale, { x: targetS, y: targetS }, { duration: 320, ease: Ease.outBack });
      }

      const yum = YUM_LINES[this.roundIdx % YUM_LINES.length]!;
      void this.ctx.voice.playSequence([
        { path: yum.path, fallback: yum.text, pauseMs: 100 },
        { path: r.sayAudio, fallback: r.spokenText, rate },
      ]);

      this.roundIdx += 1;
      this.refreshProgressBeans();
      const poppedBean = this.beanGfx[this.roundIdx - 1];
      if (poppedBean) {
        poppedBean.scale.set(0.2);
        void this.ctx.tweenMgr.to(poppedBean.scale, { x: 1, y: 1 }, { duration: 380, ease: Ease.outElastic });
      }

      await this.ctx.tweenMgr.to(this.guluWrap, { y: GULU_Y - 46 }, { duration: 190, ease: Ease.outQuad });
      if (this.destroyed) return;
      await this.ctx.tweenMgr.to(this.guluWrap, { y: GULU_Y }, { duration: 260, ease: Ease.outBack });
      if (this.destroyed) return;

      await this.ctx.tweenMgr.wait(360);
      if (this.destroyed) return;
      this.startRound(false);
    } else {
      recordAnswer(this.ctx.save.mastery, r.targetId, {
        correct: false,
        hinted: false,
        now: Date.now(),
      });
      this.ctx.persistSave();

      this.setGuluPose('shake');
      this.ctx.sfx.play('boing');
      const stage = this.scaffold.miss();

      void this.ctx.tweenMgr
        .to(this.guluWrap, { x: GULU_X - 18 }, { duration: 80, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(this.guluWrap, { x: GULU_X + 18 }, { duration: 110, ease: Ease.inOutSine }))
        .then(() => this.ctx.tweenMgr.to(this.guluWrap, { x: GULU_X }, { duration: 90, ease: Ease.outBack }))
        .then(() => {
          if (!this.destroyed && !this.locked) this.setGuluPose('idle');
        });

      void this.ctx.tweenMgr.to(slot.trayShadow, { alpha: 1 }, { duration: 260 });
      void this.ctx.tweenMgr.to(slot.trayShadow.scale, { x: 1, y: 1 }, { duration: 260 });
      await slot.handle.returnHome(300);
      if (this.destroyed) return;

      const targetSlot = this.slots.find((s) => s.isTarget);
      if (stage === 'retry') {
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_retry.mp3', fallback: '唔？再听一次试试吧！', pauseMs: 120 },
          { path: r.promptAudio, fallback: r.spokenText, rate },
        ]);
      } else if (stage === 'highlight' && targetSlot) {
        targetSlot.halo.visible = true;
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_hint.mp3', fallback: '看，发光的这个就是哦！', pauseMs: 120 },
          ...(r.rhymeAudio
            ? [{ path: r.rhymeAudio, fallback: r.rhymeText ?? r.spokenText }]
            : [{ path: r.promptAudio, fallback: r.spokenText, rate }]),
        ]);
      } else if (stage === 'demo' && targetSlot) {
        targetSlot.halo.visible = true;
        this.handHint.dragPath(targetSlot.homeX, targetSlot.homeY, MOUTH_TARGET.x, MOUTH_TARGET.y);
        this.speakingPulseUntil = this.elapsed + 1800;
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_demo.mp3', fallback: '跟着小手拖给咕噜吧！', pauseMs: 120 },
          { path: r.promptAudio, fallback: r.spokenText, rate },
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
    this.guluWrap.visible = false;
    this.unitPill.visible = false;
    this.refreshProgressBeans();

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

  getDebugState(): FeedDebugState {
    return {
      round: this.roundIdx,
      totalRounds: this.totalRounds,
      tier: this.foodMode ? 1 : 2,
      unitId: this.activeUnitId,
      phase: this.activeRound?.phase ?? 'intro',
      targetId: this.activeRound?.targetId ?? '',
      mouth: { x: MOUTH_TARGET.x, y: MOUTH_TARGET.y },
      slots: this.slots.map((s) => ({
        id: s.id,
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

    if (!this.locked && this.currentPose === 'idle') {
      const b = Math.sin(t * ((Math.PI * 2) / 2.4));
      this.guluWrap.scale.set(1 - b * 0.016, 1 + b * 0.022);
    }

    if (this.mouthGlow.visible) {
      this.mouthGlow.scale.set(1 + Math.sin(t * 7) * 0.06);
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
      if (s.halo.visible) {
        s.halo.scale.set(1 + Math.sin(t * 5.2) * 0.07);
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
