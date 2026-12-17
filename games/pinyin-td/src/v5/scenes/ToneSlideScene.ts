import { Circle, Container, FederatedPointerEvent, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { TONE_CONTRAST_GROUPS } from '../content/pinyinCurriculum';
import { pickNextSticker } from '../content/stickers';
import { TONE_ITEMS, type ToneItem } from '../content/toneItems';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import type { VoiceCandidate } from '../input/GestureMath';
import { recordAnswer } from '../learn/Mastery';
import { buildTonePinyinSession, type TonePhase, type ToneRoundPlan } from '../learn/PinyinSession';
import { IdleTimer, Scaffold } from '../learn/Scaffold';
import {
  FULL_TONE_LANE,
  pointAtLaneT,
  projectAlongLane,
  sampleLaneCurve,
  type ToneLaneRect,
  type ToneNumber,
} from '../learn/TonePath';
import { setSceneInteractionPhase, type Point2D } from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import { createToneFlagTexture } from '../ui/PinyinArtBadge';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const PINYIN_FONT = "'Comic Sans MS', 'ZCOOL KuaiLe', 'PingFang SC', sans-serif";
const SESSION_ROUNDS = 5;
const STAR_POSITIONS = [0.16, 0.3, 0.44, 0.58, 0.72, 0.86];
const WAITING_STUMP = { x: 300, y: 575 };

const TONE_PALETTE: Record<ToneNumber, { color: number; shadow: number }> = {
  1: { color: 0xff9552, shadow: 0xc95e22 },
  2: { color: 0x4db5ff, shadow: 0x247cc2 },
  3: { color: 0x55cc88, shadow: 0x2b9459 },
  4: { color: 0xff6e9a, shadow: 0xc73b69 },
};

interface LaneRuntime {
  tone: ToneNumber;
  isTarget: boolean;
  rect: ToneLaneRect;
  color: number;
  shadow: number;
  halo: Graphics;
  flagSprite?: Sprite;
  stars: { t: number; hit: boolean; g: Graphics; x: number; y: number }[];
}

export interface SlideDebugState {
  round: number;
  totalRounds: number;
  phase: TonePhase;
  tone: ToneNumber;
  marked: string;
  progress: number;
  doudou: Point2D;
  curve: Point2D[];
  tracks: Array<{ tone: ToneNumber; isTarget: boolean; curve: Point2D[] }>;
  locked: boolean;
  finished: boolean;
}

/**
 * Stop 3: "Tone Slide" (声调滑滑梯)
 * Deepened 3-Phase Tone Playground:
 * - Phase 1 ('warmup'): Single large slide contour mastery (including ü)
 * - Phase 2 ('pick'): Multi-track listening discrimination (2 tracks 3-4 yr, 3 tracks 4-6 yr)
 * - Phase 3 ('meaning'): Homophone tone-meaning reveal (mā vs mǎ, bā vs bá)
 */
export class ToneSlideScene implements V5Scene {
  readonly name = 'slide';
  readonly root = new Container();

  private readonly progressLayer = new Container();
  private readonly slideLayer = new Container();
  private readonly starLayer = new Container();
  private readonly signWrap = new Container();
  private readonly meaningPopLayer = new Container();
  private readonly doudouWrap = new Container();
  private readonly doudouAura = new Graphics();
  private readonly doudouSp = new Sprite();
  private readonly handHint = new HandHint();
  private rewardOverlay: RewardOverlay | null = null;

  private readonly scaffold = new Scaffold();
  private readonly idleTimer: IdleTimer;
  private session: ToneRoundPlan[] = [];
  private roundIdx = 0;
  private lanes: LaneRuntime[] = [];
  private activeLaneIdx = -1;
  private progress = 0;
  private targetProgress = 0;
  private dragging = false;
  private pointerId = -1;
  private locked = false;
  private finished = false;
  private destroyed = false;
  private beanGfx: Graphics[] = [];
  private lastPitchT = -1;
  private slideSparkAcc = 0;
  private elapsed = 0;

  constructor(private readonly ctx: AppContext) {
    this.idleTimer = new IdleTimer(5500, () => this.showSlideGuide());
  }

  enter(): void {
    this.ctx.setBackdropEdge('bg_playground', 0x9bd7f7, 0x72b652);
    this.ctx.hud.setMode('game');

    this.session = buildTonePinyinSession({
      ageBand: this.ctx.save.ageBand,
      mastery: this.ctx.save.mastery,
    });

    const bg = new Sprite(getTex('bg_playground'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    this.buildProgressBar();
    this.root.addChild(this.progressLayer);

    this.signWrap.position.set(DESIGN_W / 2, 224);
    this.signWrap.eventMode = 'static';
    this.signWrap.cursor = 'pointer';
    this.signWrap.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.idleTimer.poke();
      this.ctx.sfx.play('tap');
      this.speakCurrentTone();
    });
    this.root.addChild(this.signWrap);

    this.root.addChild(this.slideLayer);
    this.root.addChild(this.starLayer);
    this.root.addChild(this.meaningPopLayer);

    this.doudouAura
      .circle(0, -100, 134)
      .fill({ color: 0xffe46b, alpha: 0.34 })
      .stroke({ color: 0xffb703, width: 7, alpha: 0.92 });
    this.doudouAura.visible = false;
    this.doudouWrap.addChild(this.doudouAura);

    this.doudouSp.anchor.set(0.5, 0.88);
    this.doudouWrap.addChild(this.doudouSp);
    this.doudouWrap.hitArea = new Circle(0, -85, 160);
    this.doudouWrap.eventMode = 'static';
    this.doudouWrap.cursor = 'grab';
    this.root.addChild(this.doudouWrap);
    this.root.addChild(this.handHint);

    this.root.eventMode = 'static';
    this.root.on('pointerdown', this.onPointerDown);
    this.root.on('globalpointermove', this.onPointerMove);
    this.root.on('pointerup', this.onPointerUp);
    this.root.on('pointerupoutside', this.onPointerUp);

    this.startRound(true);
  }

  private buildProgressBar(): void {
    this.progressLayer.position.set(DESIGN_W / 2, 114);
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

  private computeLaneRects(count: number): ToneLaneRect[] {
    if (count <= 1) return [FULL_TONE_LANE];
    if (count === 2) {
      return [
        { x0: 520, x1: 1460, yTop: 340, yBot: 515 },
        { x0: 520, x1: 1460, yTop: 620, yBot: 795 },
      ];
    }
    return [
      { x0: 520, x1: 1460, yTop: 292, yBot: 416 },
      { x0: 520, x1: 1460, yTop: 500, yBot: 624 },
      { x0: 520, x1: 1460, yTop: 708, yBot: 832 },
    ];
  }

  private startRound(isFirst: boolean): void {
    if (this.destroyed) return;
    this.slideLayer.removeChildren();
    this.starLayer.removeChildren();
    this.meaningPopLayer.removeChildren();
    this.handHint.hide();
    this.scaffold.reset();
    this.lanes = [];
    this.activeLaneIdx = -1;
    this.dragging = false;
    this.progress = 0;
    this.targetProgress = 0;
    this.lastPitchT = -1;

    if (this.roundIdx >= this.session.length) {
      this.completeSession();
      return;
    }

    this.locked = false;
    this.refreshProgressBeans();
    const plan = this.session[this.roundIdx]!;
    const item = plan.item;
    const isMulti = plan.laneTones.length > 1;

    // 1. Render plaque (warmup shows marked letter; pick hides tone mark & shows speaker cue!)
    this.renderPlaque(plan);

    // 2. Build 1 or N clay slide lanes
    const rects = this.computeLaneRects(plan.laneTones.length);
    plan.laneTones.forEach((tone, idx) => {
      const rect = rects[idx]!;
      const pal = TONE_PALETTE[tone];
      const halo = new Graphics();
      const stars: LaneRuntime['stars'] = [];
      const lane: LaneRuntime = {
        tone,
        isTarget: tone === item.tone,
        rect,
        color: pal.color,
        shadow: pal.shadow,
        halo,
        stars,
      };
      this.drawClayLane(lane, isMulti);
      this.lanes.push(lane);
    });

    // 3. Position Doudou at start platform (warmup) or central waiting stump (multi-lane pick/meaning)
    this.doudouSp.texture = getTex('doudou_clay');
    this.doudouSp.scale.set((isMulti ? 196 : 232) / Math.max(1, this.doudouSp.texture.height));
    if (isMulti) {
      this.activeLaneIdx = -1;
      this.doudouWrap.position.set(WAITING_STUMP.x, WAITING_STUMP.y);
      this.doudouWrap.rotation = 0;
    } else {
      this.activeLaneIdx = 0;
      const startPt = pointAtLaneT(item.tone, this.lanes[0]!.rect, 0);
      this.doudouWrap.position.set(startPt.x, startPt.y - 6);
      this.doudouWrap.rotation = startPt.angle * 0.45;
    }
    this.doudouWrap.visible = true;

    this.idleTimer.start();
    if (isFirst) {
      this.showSlideGuide();
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_slide_intro.mp3', fallback: '拉着豆豆沿着滑滑梯滑下去，一起学声调吧！', pauseMs: 120 },
        { path: item.audioPath, fallback: item.marked, pauseMs: 110 },
        { path: item.rhymeAudio, fallback: item.rhymeText },
      ]);
    } else if (plan.phase === 'pick') {
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_slide_pick.mp3', fallback: '听听这个声音，拉着豆豆滑对的滑梯吧！', pauseMs: 120 },
        { path: item.audioPath, fallback: item.marked, pauseMs: 220 },
        { path: item.audioPath, fallback: item.marked },
      ]);
    } else {
      this.speakCurrentTone();
    }
  }

  private renderPlaque(plan: ToneRoundPlan): void {
    const item = plan.item;
    this.signWrap.removeChildren();
    const plaque = new Graphics();
    plaque.roundRect(-124, -56, 248, 120, 36).fill({ color: 0x4b7e9f, alpha: 0.2 });
    plaque
      .roundRect(-124, -62, 248, 120, 36)
      .fill({ color: 0xc98a55 })
      .stroke({ color: 0xffe6c2, width: 5 });
    plaque.roundRect(-110, -50, 220, 96, 26).fill({ color: 0xfff8ea });
    this.signWrap.addChild(plaque);

    if (plan.phase === 'pick') {
      const sp = new Sprite(getTex('prop_speaker'));
      sp.anchor.set(0.5);
      sp.scale.set(66 / Math.max(1, sp.texture.width, sp.texture.height));
      sp.position.set(-48, -2);
      this.signWrap.addChild(sp);

      const baseTxt = new Text({
        text: item.vowel,
        style: new TextStyle({
          fontFamily: PINYIN_FONT,
          fontSize: 70,
          fill: 0x5c3419,
          stroke: { color: 0x5c3419, width: 2 },
        }),
      });
      baseTxt.anchor.set(0.5);
      baseTxt.position.set(42, -6);
      this.signWrap.addChild(baseTxt);
    } else {
      const toneTxt = new Text({
        text: item.marked,
        style: new TextStyle({
          fontFamily: PINYIN_FONT,
          fontSize: item.marked.length > 1 ? 66 : 80,
          fill: item.slideShadow,
          stroke: { color: item.slideShadow, width: 2 },
        }),
      });
      toneTxt.anchor.set(0.5);
      toneTxt.position.set(-28, -6);
      this.signWrap.addChild(toneTxt);

      const flag = new Sprite(createToneFlagTexture(item.tone, item.slideColor));
      flag.anchor.set(0.5);
      flag.scale.set(0.56);
      flag.position.set(62, -2);
      this.signWrap.addChild(flag);
    }

    this.signWrap.scale.set(0.01);
    void this.ctx.tweenMgr.to(this.signWrap.scale, { x: 1, y: 1 }, { duration: 340, ease: Ease.outBack });
  }

  private drawClayLane(lane: LaneRuntime, isMulti: boolean): void {
    const pts = sampleLaneCurve(lane.tone, lane.rect, 40);
    const g = new Graphics();

    const strokeW = isMulti ? 64 : 106;
    const innerW = isMulti ? 46 : 82;

    if (!isMulti) {
      const legIndices = [3, 15, 29, 40];
      for (const li of legIndices) {
        const p = pts[li]!;
        const groundY = 868;
        if (groundY - p.y > 40) {
          g.ellipse(p.x, groundY + 4, 30, 10).fill({ color: 0x45792e, alpha: 0.25 });
          g.roundRect(p.x - 16, p.y + 12, 32, groundY - p.y - 6, 12)
            .fill({ color: 0xc98a55 })
            .stroke({ color: 0x9b6030, width: 4 });
        }
      }
    }

    const strokeCurve = (width: number, color: number, yOff = 0, alpha = 1) => {
      g.moveTo(pts[0]!.x, pts[0]!.y + yOff);
      for (let i = 1; i < pts.length; i++) {
        g.lineTo(pts[i]!.x, pts[i]!.y + yOff);
      }
      g.stroke({ color, width, cap: 'round', join: 'round', alpha });
    };

    strokeCurve(strokeW + 10, 0x3b6e28, isMulti ? 14 : 30, 0.18);
    strokeCurve(strokeW + 4, lane.shadow, isMulti ? 8 : 14, 1);
    strokeCurve(strokeW, 0xfff7e6, 0, 1);
    strokeCurve(innerW, lane.color, 0, 1);
    strokeCurve(innerW * 0.34, 0xffffff, isMulti ? -6 : -14, 0.28);

    const p0 = pts[0]!;
    const pEnd = pts[pts.length - 1]!;
    const capR = isMulti ? 30 : 46;
    g.circle(p0.x, p0.y, capR).fill({ color: 0xfff8ea }).stroke({ color: lane.color, width: isMulti ? 7 : 10 });
    g.circle(pEnd.x, pEnd.y, capR + 2).fill({ color: 0xffd23f }).stroke({ color: 0xffffff, width: isMulti ? 6 : 8 });

    // Target highlight halo (hidden until scaffold Stage 2)
    lane.halo.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) {
      lane.halo.lineTo(pts[i]!.x, pts[i]!.y);
    }
    lane.halo.stroke({ color: 0xffe46b, width: strokeW + 24, cap: 'round', join: 'round', alpha: 0.65 });
    lane.halo.visible = false;
    this.slideLayer.addChild(lane.halo);
    this.slideLayer.addChild(g);

    if (isMulti) {
      const flag = new Sprite(createToneFlagTexture(lane.tone, lane.color));
      flag.anchor.set(0.5);
      flag.scale.set(0.76);
      flag.position.set(pEnd.x + 115, pEnd.y);
      flag.eventMode = 'static';
      flag.cursor = 'pointer';
      flag.on('pointerdown', () => {
        this.ctx.sfx.unlock();
        if (this.locked || this.finished) return;
        this.ctx.sfx.playTonePitch(lane.tone === 1 ? 0.85 : lane.tone === 2 ? 0.55 : lane.tone === 3 ? 0.25 : 0.7);
      });
      this.slideLayer.addChild(flag);
      lane.flagSprite = flag;
    }

    const stepIndices = isMulti ? [0.22, 0.48, 0.74] : STAR_POSITIONS;
    for (const st of stepIndices) {
      const pt = pointAtLaneT(lane.tone, lane.rect, st);
      const sg = new Graphics();
      this.drawStarGraphic(sg, false, isMulti ? 0.78 : 1);
      sg.position.set(pt.x, pt.y);
      this.starLayer.addChild(sg);
      lane.stars.push({ t: st, hit: false, g: sg, x: pt.x, y: pt.y });
    }
  }

  private drawStarGraphic(g: Graphics, lit: boolean, scale = 1): void {
    g.clear();
    const pts: number[] = [];
    for (let k = 0; k < 10; k++) {
      const r = (k % 2 === 0 ? (lit ? 28 : 22) : lit ? 13 : 10) * scale;
      const a = (k * Math.PI) / 5 - Math.PI / 2;
      pts.push(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.poly(pts)
      .fill({ color: lit ? 0xffd23f : 0xfff8e6 })
      .stroke({ color: lit ? 0xffffff : 0xffd23f, width: 4 });
  }

  private speakCurrentTone(): void {
    const plan = this.session[this.roundIdx];
    if (!plan) return;
    const item = plan.item;
    if (plan.phase === 'pick') {
      void this.ctx.voice.playSequence([
        { path: item.audioPath, fallback: item.marked, pauseMs: 220 },
        { path: item.audioPath, fallback: item.marked },
      ]);
    } else {
      void this.ctx.voice.playSequence([
        { path: item.audioPath, fallback: item.marked, pauseMs: 110 },
        { path: item.rhymeAudio, fallback: item.rhymeText },
      ]);
    }
  }

  private showSlideGuide(): void {
    if (this.locked || this.finished) return;
    const targetLane = this.lanes.find((l) => l.isTarget) ?? this.lanes[0];
    if (!targetLane) return;
    if (this.activeLaneIdx === -1 && this.lanes.length > 1) {
      const pStart = pointAtLaneT(targetLane.tone, targetLane.rect, 0.25);
      this.handHint.dragPath(WAITING_STUMP.x, WAITING_STUMP.y, pStart.x, pStart.y);
    } else {
      const p0 = pointAtLaneT(targetLane.tone, targetLane.rect, Math.min(0.75, this.progress));
      const p1 = pointAtLaneT(targetLane.tone, targetLane.rect, Math.min(1, this.progress + 0.45));
      this.handHint.dragPath(p0.x, p0.y, p1.x, p1.y);
    }
  }

  private findClosestLaneEntry(pos: Point2D): { idx: number; t: number } | null {
    // Wait until child actually reaches a lane's entrance platform (x0 = 520 in multi-lane, 430 in single-lane)
    // so diagonal drags from WAITING_STUMP toward top/bottom lanes never get hijacked by an adjacent lane.
    const isMulti = this.lanes.length > 1;
    const minX = isMulti ? 485 : 410;
    const maxRadius = isMulti ? 72 : 115;
    if (pos.x < minX) return null;
    let bestIdx = -1;
    let bestDist = Infinity;
    let bestT = 0;
    this.lanes.forEach((lane, idx) => {
      for (const tSample of [0, 0.05]) {
        const pt = pointAtLaneT(lane.tone, lane.rect, tSample);
        const d = Math.hypot(pos.x - pt.x, pos.y - pt.y);
        if (d <= maxRadius && d < bestDist) {
          bestDist = d;
          bestIdx = idx;
          bestT = tSample;
        }
      }
    });
    return bestIdx >= 0 ? { idx: bestIdx, t: bestT } : null;
  }

  private onPointerDown = (e: FederatedPointerEvent): void => {
    if (this.locked || this.finished) return;
    const plan = this.session[this.roundIdx];
    if (!plan) return;
    const pos = this.root.toLocal(e.global);
    if (pos.y < 215 && (pos.x < 520 || pos.x > 1480)) return;

    const curX = this.doudouWrap.x;
    const curY = this.doudouWrap.y;
    const distDoudou = Math.hypot(pos.x - curX, pos.y - curY);
    if (distDoudou <= 220) {
      this.ctx.sfx.unlock();
      this.dragging = true;
      this.pointerId = e.pointerId;
      this.handHint.hide();
      this.idleTimer.poke();
      this.ctx.sfx.play('pickup');
      setSceneInteractionPhase('grab');
      this.doudouAura.visible = true;
      this.doudouWrap.scale.set(1.14);
      this.ctx.fx.burst(curX, curY - 70, 8, 'star');
      if (this.progress < 0.12) {
        void this.ctx.voice.play(plan.item.audioPath, plan.item.marked);
      }
      this.doudouWrap.cursor = 'grabbing';
      if (this.activeLaneIdx >= 0) {
        const lane = this.lanes[this.activeLaneIdx]!;
        const projected = projectAlongLane(pos, lane.tone, lane.rect, this.progress, 170);
        this.targetProgress = Math.max(this.progress, Math.min(this.progress + 0.16, projected));
      }
    }
  };

  private onPointerMove = (e: FederatedPointerEvent): void => {
    const plan = this.session[this.roundIdx];
    if (!plan || this.locked || this.finished) {
      setSceneInteractionPhase('idle');
      return;
    }
    const pos = this.root.toLocal(e.global);
    if (!this.dragging) {
      const nearDoudou = Math.hypot(pos.x - this.doudouWrap.x, pos.y - this.doudouWrap.y) <= 220;
      const hover = !(pos.y < 215 && (pos.x < 520 || pos.x > 1480)) && nearDoudou;
      this.doudouAura.visible = hover;
      this.doudouAura.alpha = hover ? 0.52 : 1;
      setSceneInteractionPhase(hover ? 'hover' : 'idle');
      return;
    }
    if (e.pointerId !== this.pointerId) return;
    this.idleTimer.poke();

    if (this.activeLaneIdx === -1) {
      // Allow gliding smoothly from waiting stump toward any lane entry
      this.doudouWrap.position.set(
        Math.max(220, Math.min(720, pos.x)),
        Math.max(240, Math.min(860, pos.y))
      );
      const hitLane = this.findClosestLaneEntry(pos);
      if (hitLane) {
        this.activeLaneIdx = hitLane.idx;
        this.progress = hitLane.t;
        const lane = this.lanes[hitLane.idx]!;
        this.targetProgress = Math.max(hitLane.t, projectAlongLane(pos, lane.tone, lane.rect, hitLane.t, 145));
        this.ctx.sfx.play('pop');
      }
      return;
    }

    const lane = this.lanes[this.activeLaneIdx]!;
    const corridor = this.lanes.length > 1 ? 115 : 175;
    const nextT = projectAlongLane(pos, lane.tone, lane.rect, Math.max(this.progress, this.targetProgress), corridor);
    if (nextT > this.targetProgress) {
      this.targetProgress = nextT;
    }
  };

  private onPointerUp = (e: FederatedPointerEvent): void => {
    if (!this.dragging || e.pointerId !== this.pointerId) return;
    this.dragging = false;
    this.pointerId = -1;
    this.doudouWrap.cursor = 'grab';
    this.doudouAura.visible = false;
    this.doudouWrap.scale.set(1);
    setSceneInteractionPhase('idle');

    if (this.activeLaneIdx === -1) {
      void this.ctx.tweenMgr.to(this.doudouWrap, { x: WAITING_STUMP.x, y: WAITING_STUMP.y }, { duration: 240, ease: Ease.outBack });
      return;
    }

    if (this.targetProgress >= 0.9) {
      this.advanceTo(this.targetProgress);
      return;
    }

    if (this.lanes.length > 1) {
      this.activeLaneIdx = -1;
      this.progress = 0;
      this.targetProgress = 0;
      void this.ctx.tweenMgr.to(
        this.doudouWrap,
        { x: WAITING_STUMP.x, y: WAITING_STUMP.y, rotation: 0 },
        { duration: 240, ease: Ease.outBack }
      );
      return;
    }

    const lane = this.lanes[this.activeLaneIdx]!;
    if (!this.locked && this.progress > 0.04 && this.progress < 0.9) {
      const sample = pointAtLaneT(lane.tone, lane.rect, this.progress);
      if (sample.angle < -0.1) {
        this.targetProgress = Math.max(0, this.progress - 0.06);
      } else if (sample.angle > 0.14 && this.progress > 0.35) {
        this.targetProgress = Math.min(0.86, this.progress + 0.05);
      } else {
        this.targetProgress = this.progress;
      }
    }
  };

  private advanceTo(nextT: number, allowBack = false): void {
    const plan = this.session[this.roundIdx];
    const lane = this.lanes[this.activeLaneIdx];
    if (!plan || !lane) return;

    const prev = this.progress;
    this.progress = allowBack ? Math.max(0, Math.min(1, nextT)) : Math.max(prev, Math.min(1, nextT));
    const sample = pointAtLaneT(lane.tone, lane.rect, this.progress);
    const speedTilt = (this.progress - prev) * 1.4;
    this.doudouWrap.position.set(sample.x, sample.y - 6);
    this.doudouWrap.rotation = sample.angle * 0.45 + Math.max(-0.18, Math.min(0.18, speedTilt));

    if (this.progress - this.lastPitchT >= 0.12) {
      this.lastPitchT = this.progress;
      this.ctx.sfx.playTonePitch(sample.normHeight);
    }

    if (Math.abs(this.progress - prev) > 0.004) {
      this.slideSparkAcc += Math.abs(this.progress - prev);
      if (this.slideSparkAcc >= 0.06) {
        this.slideSparkAcc = 0;
        this.ctx.fx.burst(sample.x, sample.y + 8, 3, 'star');
      }
    }

    for (const s of lane.stars) {
      if (!s.hit && this.progress >= s.t) {
        s.hit = true;
        this.drawStarGraphic(s.g, true, this.lanes.length > 1 ? 0.78 : 1);
        this.ctx.fx.burst(s.x, s.y, 10, 'star');
        void this.ctx.tweenMgr
          .to(s.g.scale, { x: 1.35, y: 1.35 }, { duration: 130, ease: Ease.outQuad })
          .then(() => this.ctx.tweenMgr.to(s.g.scale, { x: 1, y: 1 }, { duration: 200, ease: Ease.outBack }));
      }
    }

    if (this.progress >= 0.9 && !this.locked) {
      if (lane.isTarget) {
        void this.finishRound(plan, lane);
      } else {
        void this.handleWrongLane(plan, lane);
      }
    }
  }

  private async handleWrongLane(plan: ToneRoundPlan, wrongLane: LaneRuntime): Promise<void> {
    this.locked = true;
    this.dragging = false;
    this.doudouAura.visible = false;
    this.doudouWrap.scale.set(1);
    setSceneInteractionPhase('idle');

    recordAnswer(this.ctx.save.mastery, plan.item.id, {
      correct: false,
      hinted: false,
      now: Date.now(),
    });
    this.ctx.persistSave();

    this.ctx.sfx.play('boing');
    const stage = this.scaffold.miss();

    for (const s of wrongLane.stars) {
      s.hit = false;
      this.drawStarGraphic(s.g, false, 0.78);
    }

    this.activeLaneIdx = -1;
    this.progress = 0;
    this.targetProgress = 0;
    await this.ctx.tweenMgr.to(
      this.doudouWrap,
      { x: WAITING_STUMP.x, y: WAITING_STUMP.y, rotation: 0 },
      { duration: 320, ease: Ease.outBack }
    );
    if (this.destroyed) return;
    this.locked = false;

    const targetLane = this.lanes.find((l) => l.isTarget);
    const wasPath = `tts-v5/v5_slide_was_${wrongLane.tone}.mp3`;
    if (stage === 'retry') {
      void this.ctx.voice.playSequence([
        { path: wasPath, fallback: '再听听我们要找哪条滑梯！', pauseMs: 120 },
        { path: plan.item.audioPath, fallback: plan.item.marked },
      ]);
    } else if (stage === 'highlight' && targetLane) {
      targetLane.halo.visible = true;
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_hint.mp3', fallback: '看，发光的这个就是哦！', pauseMs: 120 },
        { path: plan.item.audioPath, fallback: plan.item.marked },
      ]);
    } else if (stage === 'demo' && targetLane) {
      targetLane.halo.visible = true;
      const p0 = pointAtLaneT(targetLane.tone, targetLane.rect, 0.15);
      this.handHint.dragPath(WAITING_STUMP.x, WAITING_STUMP.y, p0.x, p0.y);
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_demo.mp3', fallback: '跟着小手滑过来吧！', pauseMs: 120 },
        { path: plan.item.audioPath, fallback: plan.item.marked },
      ]);
    }
  }

  private async finishRound(plan: ToneRoundPlan, lane: LaneRuntime): Promise<void> {
    this.locked = true;
    this.dragging = false;
    this.doudouAura.visible = false;
    this.doudouWrap.scale.set(1);
    setSceneInteractionPhase('idle');
    this.idleTimer.stop();
    this.handHint.hide();

    const item = plan.item;
    const endPt = pointAtLaneT(lane.tone, lane.rect, 1);
    this.doudouWrap.position.set(endPt.x, endPt.y - 6);
    this.doudouWrap.rotation = 0;

    for (const s of lane.stars) {
      if (!s.hit) {
        s.hit = true;
        this.drawStarGraphic(s.g, true, this.lanes.length > 1 ? 0.78 : 1);
      }
    }

    recordAnswer(this.ctx.save.mastery, item.id, {
      correct: true,
      hinted: this.scaffold.hadHint,
      now: Date.now(),
    });
    this.ctx.persistSave();

    this.doudouSp.texture = getTex('doudou_cheer');
    this.doudouSp.scale.set((this.lanes.length > 1 ? 204 : 240) / Math.max(1, this.doudouSp.texture.height));
    this.ctx.sfx.play('sparkle');
    this.ctx.fx.burst(endPt.x, endPt.y - 40, 28, 'star');
    this.ctx.fx.burst(endPt.x, endPt.y - 10, 14, 'confetti');

    let feedback: Promise<void>;
    if (plan.phase === 'meaning' && plan.contrastVariant) {
      const prize = new Sprite(getTex(plan.contrastVariant.artKey));
      prize.anchor.set(0.5);
      prize.position.set(endPt.x - 95, endPt.y - 95);
      const s = 152 / Math.max(1, prize.texture.width, prize.texture.height);
      prize.scale.set(0.01);
      this.meaningPopLayer.addChild(prize);
      void this.ctx.tweenMgr.to(prize.scale, { x: s, y: s }, { duration: 360, ease: Ease.outBack });

      feedback = this.ctx.voice.playSequence([
        { path: plan.contrastVariant.wordAudio, fallback: plan.contrastVariant.wordText, pauseMs: 110 },
        { path: 'tts-v5/v5_slide_meaning.mp3', fallback: '瞧，声调变一变，礼物也跟着变魔法啦！' },
      ]);
    } else {
      feedback = this.ctx.voice.playSequence([
        { path: item.audioPath, fallback: item.marked, pauseMs: 110 },
        this.ctx.voice.line('slide'),
      ]);
    }

    this.roundIdx += 1;
    this.refreshProgressBeans();
    const poppedBean = this.beanGfx[this.roundIdx - 1];
    if (poppedBean) {
      poppedBean.scale.set(0.2);
      void this.ctx.tweenMgr.to(poppedBean.scale, { x: 1, y: 1 }, { duration: 380, ease: Ease.outElastic });
    }

    await this.ctx.tweenMgr.to(this.doudouWrap, { y: endPt.y - 72 }, { duration: 200, ease: Ease.outQuad });
    if (this.destroyed) return;
    await this.ctx.tweenMgr.to(this.doudouWrap, { y: endPt.y - 6 }, { duration: 260, ease: Ease.outBack });
    if (this.destroyed) return;
    await Promise.all([feedback, this.ctx.tweenMgr.wait(plan.phase === 'meaning' ? 1100 : 450)]);
    if (this.destroyed) return;
    this.startRound(false);
  }

  private completeSession(): void {
    this.finished = true;
    this.locked = true;
    this.idleTimer.stop();
    this.slideLayer.visible = false;
    this.starLayer.visible = false;
    this.signWrap.visible = false;
    this.meaningPopLayer.visible = false;
    this.doudouWrap.visible = false;
    this.refreshProgressBeans();

    this.ctx.save.levelStars.slide = 3;
    const sticker = pickNextSticker(this.ctx.save.stickers);
    if (!this.ctx.save.stickers.includes(sticker.id)) {
      this.ctx.save.stickers.push(sticker.id);
    }
    this.ctx.persistSave();

    this.rewardOverlay = new RewardOverlay(this.ctx, sticker, {
      onReplay: () => this.ctx.goSlide(),
      onMap: () => this.ctx.goMap(),
      winVoice: {
        path: 'tts-v5/v5_slide_win.mp3',
        text: '太棒啦！四声滑梯全都会滑了，送你一张新贴纸！',
      },
    });
    this.root.addChild(this.rewardOverlay);
  }

  getToneTarget(): ToneNumber | undefined {
    if (this.locked || this.finished || this.dragging) return;
    return this.session[this.roundIdx]?.item.tone;
  }

  // 声调练习只给方向提示，不代替答题，也不把哼唱当作正确读音。
  respondToTone(spoken: ToneNumber): void {
    const target = this.getToneTarget();
    const plan = this.session[this.roundIdx];
    if (!target || !plan) return;
    this.idleTimer.poke();
    if (spoken === target) {
      this.ctx.fx.burst(this.doudouWrap.x, this.doudouWrap.y, 10, 'star');
      void this.ctx.voice.say('toneGood');
    } else {
      const hints = { 1: 'toneFlat', 2: 'toneUp', 3: 'toneDip', 4: 'toneDown' } as const;
      this.showSlideGuide();
      void this.ctx.voice.playSequence([
        this.ctx.voice.line(hints[target]),
        { path: plan.item.audioPath, fallback: plan.item.marked },
      ]);
    }
  }

  getVoiceCandidates(): VoiceCandidate[] {
    const plan = this.session[this.roundIdx];
    if (!plan) return [];
    const item = plan.item;
    const toneWords: Record<ToneNumber, string[]> = {
      1: ['一声', '第一声', '平平', '一'],
      2: ['二声', '第二声', '上坡', '二'],
      3: ['三声', '第三声', '拐弯', '三'],
      4: ['四声', '第四声', '下坡', '四'],
    };
    const contrast = TONE_CONTRAST_GROUPS.find((g) => g.baseSyllable === item.vowel);
    const wordExtra = contrast?.variants.find((v) => v.tone === item.tone)?.word;
    return [
      {
        token: 'slide_go',
        aliases: [item.marked, item.vowel, ...toneWords[item.tone], wordExtra ?? '', '滑', '滑下去'].filter(Boolean),
      },
    ];
  }

  onVoiceCommand(token: string): void {
    if (token !== 'slide_go' || this.locked || this.finished || this.destroyed) return;
    this.idleTimer.poke();
    this.handHint.hide();
    const targetIdx = this.lanes.findIndex((l) => l.isTarget);
    if (targetIdx < 0) return;
    this.activeLaneIdx = targetIdx;
    const step = { t: this.progress };
    void this.ctx.tweenMgr.to(step, { t: 0.96 }, {
      duration: 650,
      ease: Ease.inOutSine,
      onUpdate: () => {
        if (!this.locked && !this.destroyed) this.advanceTo(step.t);
      },
    });
  }

  getDebugState(): SlideDebugState {
    const plan = this.session[this.roundIdx];
    const targetLane = this.lanes.find((l) => l.isTarget) ?? this.lanes[0];
    const tone: ToneNumber = plan?.item.tone ?? 1;
    const targetCurve = targetLane
      ? sampleLaneCurve(targetLane.tone, targetLane.rect, 12).map((p) => ({ x: p.x, y: p.y }))
      : [];
    return {
      round: this.roundIdx,
      totalRounds: this.session.length,
      phase: plan?.phase ?? 'warmup',
      tone,
      marked: plan?.item.marked ?? '',
      progress: this.progress,
      doudou: { x: this.doudouWrap.x, y: this.doudouWrap.y },
      curve: targetCurve,
      tracks: this.lanes.map((l) => ({
        tone: l.tone,
        isTarget: l.isTarget,
        curve: sampleLaneCurve(l.tone, l.rect, 12).map((p) => ({ x: p.x, y: p.y })),
      })),
      locked: this.locked,
      finished: this.finished,
    };
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const t = this.elapsed / 1000;
    if (!this.locked && !this.finished && this.activeLaneIdx >= 0 && Math.abs(this.targetProgress - this.progress) > 0.002) {
      const rate = this.dragging ? Math.min(1, dtMs * 0.026) : Math.min(1, dtMs * 0.012);
      const next = this.progress + (this.targetProgress - this.progress) * rate;
      this.advanceTo(next, !this.dragging);
    }
    if (!this.dragging && !this.locked && this.doudouWrap.visible) {
      const b = Math.sin(t * 3.2);
      this.doudouWrap.scale.set(1 - b * 0.02, 1 + b * 0.025);
    }
    if (!this.ctx.voice.isPlaying) this.idleTimer.step(dtMs);
    this.handHint.update(dtMs);
    this.rewardOverlay?.update(dtMs);
  }

  exit(): void {
    this.destroyed = true;
    setSceneInteractionPhase('idle');
    this.idleTimer.stop();
    this.root.off('pointerdown', this.onPointerDown);
    this.root.off('globalpointermove', this.onPointerMove);
    this.root.off('pointerup', this.onPointerUp);
    this.root.off('pointerupoutside', this.onPointerUp);
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
