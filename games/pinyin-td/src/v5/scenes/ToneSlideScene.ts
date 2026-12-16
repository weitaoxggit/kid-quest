import { Circle, Container, FederatedPointerEvent, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { pickNextSticker } from '../content/stickers';
import { TONE_ITEMS, type ToneItem } from '../content/toneItems';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import type { VoiceCandidate } from '../input/GestureMath';
import { recordAnswer } from '../learn/Mastery';
import { IdleTimer } from '../learn/Scaffold';
import {
  pointAtT,
  projectAlongTone,
  sampleToneCurve,
  type ToneNumber,
} from '../learn/TonePath';
import { HandHint } from '../ui/HandHint';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const PINYIN_FONT = "'Comic Sans MS', 'ZCOOL KuaiLe', 'PingFang SC', sans-serif";
const SESSION_ROUNDS = 5;
const STAR_POSITIONS = [0.16, 0.3, 0.44, 0.58, 0.72, 0.86];

export interface SlideDebugState {
  round: number;
  totalRounds: number;
  tone: ToneNumber;
  marked: string;
  progress: number;
  curve: { x: number; y: number }[];
  locked: boolean;
  finished: boolean;
}

/**
 * Stop 3: "Tone Slide" (声调滑滑梯)
 * - Kinesthetic verb: drag Doudou smoothly along the colorful 3D clay tone-shaped playground slide
 * - Real-time musical pitch chime tracks the tone contour height (flat / rising / dip-rise / falling)
 * - Lighting up stepping stars along the chute triggers sparkles & cheerful landing celebration!
 */
export class ToneSlideScene implements V5Scene {
  readonly name = 'slide';
  readonly root = new Container();

  private readonly progressLayer = new Container();
  private readonly slideLayer = new Container();
  private readonly starLayer = new Container();
  private readonly signWrap = new Container();
  private readonly doudouWrap = new Container();
  private readonly doudouSp = new Sprite();
  private readonly handHint = new HandHint();
  private rewardOverlay: RewardOverlay | null = null;

  private readonly idleTimer: IdleTimer;
  private session: ToneItem[] = [];
  private roundIdx = 0;
  private progress = 0;
  private dragging = false;
  private pointerId = -1;
  private locked = false;
  private finished = false;
  private destroyed = false;
  private stars: { t: number; hit: boolean; g: Graphics; x: number; y: number }[] = [];
  private beanGfx: Graphics[] = [];
  private lastPitchT = -1;
  private elapsed = 0;

  constructor(private readonly ctx: AppContext) {
    this.idleTimer = new IdleTimer(5500, () => this.showSlideGuide());
  }

  enter(): void {
    this.ctx.setBackdropEdge('bg_playground', 0x9bd7f7, 0x72b652);
    this.ctx.hud.setMode('game');

    this.session = this.buildSession();

    // 1. Studio 3D clay park & golden sandbox backdrop
    const bg = new Sprite(getTex('bg_playground'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Top 5-bean wooden progress bar
    this.buildProgressBar();
    this.root.addChild(this.progressLayer);

    // 3. Tone sign plaque (tappable to replay the tone!)
    this.signWrap.position.set(DESIGN_W / 2, 248);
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

    // 4. Slide structure, stepping stars, Doudou rider & hand guide
    this.root.addChild(this.slideLayer);
    this.root.addChild(this.starLayer);

    this.doudouSp.anchor.set(0.5, 0.88);
    this.doudouWrap.addChild(this.doudouSp);
    this.doudouWrap.hitArea = new Circle(0, -85, 160);
    this.doudouWrap.eventMode = 'static';
    this.doudouWrap.cursor = 'grab';
    this.root.addChild(this.doudouWrap);
    this.root.addChild(this.handHint);

    // Allow grabbing either Doudou OR directly anywhere near the glowing slide start/track!
    this.root.eventMode = 'static';
    this.root.on('pointerdown', this.onPointerDown);
    this.root.on('globalpointermove', this.onPointerMove);
    this.root.on('pointerup', this.onPointerUp);
    this.root.on('pointerupoutside', this.onPointerUp);

    this.startRound(true);
  }

  private buildSession(): ToneItem[] {
    // Guarantee all 4 tones appear in every 5-round session!
    const tones: ToneNumber[] = [1, 2, 3, 4];
    const picked: ToneItem[] = [];
    for (const t of tones) {
      const candidates = TONE_ITEMS.filter((i) => i.tone === t);
      picked.push(candidates[Math.floor(Math.random() * candidates.length)]!);
    }
    // 5th round: random tone from the pool (preferring 'a' or least-seen)
    const remaining = TONE_ITEMS.filter((i) => !picked.some((p) => p.id === i.id));
    picked.push(remaining[Math.floor(Math.random() * remaining.length)]!);
    return picked;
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

  private startRound(isFirst: boolean): void {
    if (this.destroyed) return;
    this.slideLayer.removeChildren();
    this.starLayer.removeChildren();
    this.handHint.hide();
    this.dragging = false;
    this.progress = 0;
    this.lastPitchT = -1;

    if (this.roundIdx >= this.session.length) {
      this.completeSession();
      return;
    }

    this.locked = false;
    this.refreshProgressBeans();
    const item = this.session[this.roundIdx]!;

    // 1. Render chunky wooden clay tone sign plaque
    this.signWrap.removeChildren();
    const plaque = new Graphics();
    plaque.roundRect(-114, -58, 228, 128, 38).fill({ color: 0x4b7e9f, alpha: 0.2 });
    plaque
      .roundRect(-114, -64, 228, 128, 38)
      .fill({ color: 0xc98a55 })
      .stroke({ color: 0xffe6c2, width: 5 });
    plaque.roundRect(-100, -52, 200, 104, 28).fill({ color: 0xfff8ea });
    this.signWrap.addChild(plaque);

    const toneTxt = new Text({
      text: item.marked,
      style: new TextStyle({
        fontFamily: PINYIN_FONT,
        fontSize: 82,
        fill: item.slideShadow,
        stroke: { color: item.slideShadow, width: 2 },
      }),
    });
    toneTxt.anchor.set(0.5);
    toneTxt.position.set(0, -6);
    this.signWrap.addChild(toneTxt);
    this.signWrap.scale.set(0.01);
    void this.ctx.tweenMgr.to(this.signWrap.scale, { x: 1, y: 1 }, { duration: 340, ease: Ease.outBack });

    // 2. Sculpt colorful 3D clay playground slide along the tone curve!
    this.drawClaySlide(item);

    // 3. Place glowing collectible stepping stars along the chute
    this.stars = [];
    for (const st of STAR_POSITIONS) {
      const pt = pointAtT(item.tone, st);
      const g = new Graphics();
      this.drawStarGraphic(g, false);
      g.position.set(pt.x, pt.y);
      this.starLayer.addChild(g);
      this.stars.push({ t: st, hit: false, g, x: pt.x, y: pt.y });
    }

    // 4. Place Doudou eagerly at the slide starting platform!
    this.doudouSp.texture = getTex('doudou_clay');
    const ds = 232 / Math.max(1, this.doudouSp.texture.height);
    this.doudouSp.scale.set(ds);
    const startPt = pointAtT(item.tone, 0);
    this.doudouWrap.position.set(startPt.x, startPt.y - 6);
    this.doudouWrap.rotation = startPt.angle * 0.45;
    this.doudouWrap.visible = true;

    this.idleTimer.start();
    if (isFirst) {
      this.showSlideGuide();
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_slide_intro.mp3', fallback: '拉着豆豆沿着滑滑梯滑下去，一起学声调吧！', pauseMs: 120 },
        { path: item.audioPath, fallback: item.marked, pauseMs: 110 },
        { path: item.rhymeAudio, fallback: item.rhymeText },
      ]);
    } else {
      this.speakCurrentTone();
    }
  }

  private drawClaySlide(item: ToneItem): void {
    const pts = sampleToneCurve(item.tone, 44);
    const g = new Graphics();

    // Wooden clay support legs anchored down into the meadow (y = 870)
    const legIndices = [3, 15, 29, 41];
    for (const li of legIndices) {
      const p = pts[li]!;
      const groundY = 868;
      if (groundY - p.y > 40) {
        g.ellipse(p.x, groundY + 4, 30, 10).fill({ color: 0x45792e, alpha: 0.25 });
        g.roundRect(p.x - 16, p.y + 12, 32, groundY - p.y - 6, 12)
          .fill({ color: 0xc98a55 })
          .stroke({ color: 0x9b6030, width: 4 });
        // Subtle sunlit wood highlight stripe
        g.roundRect(p.x - 10, p.y + 18, 9, groundY - p.y - 20, 4).fill({ color: 0xebb984, alpha: 0.5 });
      }
    }

    const strokeCurve = (width: number, color: number, yOff = 0, alpha = 1) => {
      g.moveTo(pts[0]!.x, pts[0]!.y + yOff);
      for (let i = 1; i < pts.length; i++) {
        g.lineTo(pts[i]!.x, pts[i]!.y + yOff);
      }
      g.stroke({ color, width, cap: 'round', join: 'round', alpha });
    };

    // Soft cast shadow beneath chute
    strokeCurve(118, 0x3b6e28, 30, 0.2);
    // Deep clay underside thickness rim
    strokeCurve(110, item.slideShadow, 14, 1);
    // Chunky cream-white side guard rails
    strokeCurve(106, 0xfff7e6, 0, 1);
    // Main vibrant colorful clay chute bed
    strokeCurve(82, item.slideColor, 0, 1);
    // Glossy sunlit top center sheen stripe
    strokeCurve(28, 0xffffff, -14, 0.28);

    // Start & finish round platform caps
    const p0 = pts[0]!;
    const pEnd = pts[pts.length - 1]!;
    g.circle(p0.x, p0.y, 46).fill({ color: 0xfff8ea }).stroke({ color: item.slideColor, width: 10 });
    g.circle(pEnd.x, pEnd.y, 48).fill({ color: 0xffd23f }).stroke({ color: 0xffffff, width: 8 });

    this.slideLayer.addChild(g);
  }

  private drawStarGraphic(g: Graphics, lit: boolean): void {
    g.clear();
    const pts: number[] = [];
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? (lit ? 28 : 22) : (lit ? 13 : 10);
      const a = (k * Math.PI) / 5 - Math.PI / 2;
      pts.push(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.poly(pts)
      .fill({ color: lit ? 0xffd23f : 0xfff8e6 })
      .stroke({ color: lit ? 0xffffff : 0xffd23f, width: 4 });
  }

  private speakCurrentTone(): void {
    const item = this.session[this.roundIdx];
    if (!item) return;
    void this.ctx.voice.playSequence([
      { path: item.audioPath, fallback: item.marked, pauseMs: 110 },
      { path: item.rhymeAudio, fallback: item.rhymeText },
    ]);
  }

  private showSlideGuide(): void {
    if (this.locked || this.finished) return;
    const item = this.session[this.roundIdx];
    if (!item) return;
    const p0 = pointAtT(item.tone, Math.min(0.75, this.progress));
    const p1 = pointAtT(item.tone, Math.min(1, this.progress + 0.45));
    this.handHint.dragPath(p0.x, p0.y, p1.x, p1.y);
  }

  private onPointerDown = (e: FederatedPointerEvent): void => {
    if (this.locked || this.finished) return;
    const item = this.session[this.roundIdx];
    if (!item) return;
    const pos = this.root.toLocal(e.global);
    // Ignore HUD corner touches (including top-left Home + Hand + Mic buttons & top-right Book + Gear)
    if (pos.y < 215 && (pos.x < 520 || pos.x > 1480)) return;

    const cur = pointAtT(item.tone, this.progress);
    const distDoudou = Math.hypot(pos.x - cur.x, pos.y - cur.y);
    const projected = projectAlongTone(pos, item.tone, this.progress, 170);
    if (distDoudou <= 200 || projected > this.progress) {
      this.ctx.sfx.unlock();
      this.dragging = true;
      this.pointerId = e.pointerId;
      this.handHint.hide();
      this.idleTimer.poke();
      this.ctx.sfx.play('pickup');
      // Reinforce exact native tone sound right as child starts sliding Doudou along the curve!
      if (this.progress < 0.12) {
        void this.ctx.voice.play(item.audioPath, item.marked);
      }
      this.doudouWrap.cursor = 'grabbing';
      this.advanceTo(Math.max(this.progress, projected));
    }
  };

  private onPointerMove = (e: FederatedPointerEvent): void => {
    if (!this.dragging || e.pointerId !== this.pointerId || this.locked || this.finished) return;
    const item = this.session[this.roundIdx];
    if (!item) return;
    const pos = this.root.toLocal(e.global);
    this.idleTimer.poke();
    const nextT = projectAlongTone(pos, item.tone, this.progress, 175);
    if (nextT > this.progress) {
      this.advanceTo(nextT);
    }
  };

  private onPointerUp = (e: FederatedPointerEvent): void => {
    if (!this.dragging || e.pointerId !== this.pointerId) return;
    this.dragging = false;
    this.pointerId = -1;
    this.doudouWrap.cursor = 'grab';
  };

  private advanceTo(nextT: number): void {
    const item = this.session[this.roundIdx];
    if (!item) return;
    this.progress = Math.min(1, nextT);
    const sample = pointAtT(item.tone, this.progress);
    this.doudouWrap.position.set(sample.x, sample.y - 6);
    this.doudouWrap.rotation = sample.angle * 0.45;

    // Play real-time musical pitch cue every ~12% progress so child hears the tone shape!
    if (this.progress - this.lastPitchT >= 0.12) {
      this.lastPitchT = this.progress;
      this.ctx.sfx.playTonePitch(sample.normHeight);
    }

    // Pop stars passed along the chute!
    for (const s of this.stars) {
      if (!s.hit && this.progress >= s.t) {
        s.hit = true;
        this.drawStarGraphic(s.g, true);
        this.ctx.fx.burst(s.x, s.y, 10, 'star');
        void this.ctx.tweenMgr
          .to(s.g.scale, { x: 1.35, y: 1.35 }, { duration: 130, ease: Ease.outQuad })
          .then(() => this.ctx.tweenMgr.to(s.g.scale, { x: 1, y: 1 }, { duration: 200, ease: Ease.outBack }));
      }
    }

    if (this.progress >= 0.92 && !this.locked) {
      void this.finishRound(item);
    }
  }

  private async finishRound(item: ToneItem): Promise<void> {
    this.locked = true;
    this.dragging = false;
    this.idleTimer.stop();
    this.handHint.hide();

    // Snap smoothly to finish star
    const endPt = pointAtT(item.tone, 1);
    this.doudouWrap.position.set(endPt.x, endPt.y - 6);
    this.doudouWrap.rotation = 0;

    // Light any remaining stars
    for (const s of this.stars) {
      if (!s.hit) {
        s.hit = true;
        this.drawStarGraphic(s.g, true);
      }
    }

    recordAnswer(this.ctx.save.mastery, item.id, {
      correct: true,
      hinted: false,
      now: Date.now(),
    });
    this.ctx.persistSave();

    // Cheerful Doudou leap off the slide into celebration!
    this.doudouSp.texture = getTex('doudou_cheer');
    const cs = 240 / Math.max(1, this.doudouSp.texture.height);
    this.doudouSp.scale.set(cs);
    this.ctx.sfx.play('sparkle');
    this.ctx.fx.burst(endPt.x, endPt.y - 40, 28, 'star');
    this.ctx.fx.burst(endPt.x, endPt.y - 10, 14, 'confetti');

    void this.ctx.voice.playSequence([
      { path: item.audioPath, fallback: item.marked, pauseMs: 110 },
      { path: 'tts-v5/v5_slide_yay.mp3', fallback: '咻！滑得真棒！' },
    ]);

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
    await this.ctx.tweenMgr.wait(420);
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

  getVoiceCandidates(): VoiceCandidate[] {
    const item = this.session[this.roundIdx];
    if (!item) return [];
    const toneWords: Record<ToneNumber, string[]> = {
      1: ['一声', '第一声', '平平', '一'],
      2: ['二声', '第二声', '上坡', '二'],
      3: ['三声', '第三声', '拐弯', '三'],
      4: ['四声', '第四声', '下坡', '四'],
    };
    return [
      {
        token: 'slide_go',
        aliases: [item.marked, item.vowel, ...toneWords[item.tone], '滑', '滑下去'],
      },
    ];
  }

  onVoiceCommand(token: string): void {
    if (token !== 'slide_go' || this.locked || this.finished || this.destroyed) return;
    this.idleTimer.poke();
    this.handHint.hide();
    // Joyfully glide Doudou along the tone slide step-by-step when child chants the tone!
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
    const item = this.session[this.roundIdx];
    const tone: ToneNumber = item?.tone ?? 1;
    return {
      round: this.roundIdx,
      totalRounds: this.session.length,
      tone,
      marked: item?.marked ?? '',
      progress: this.progress,
      curve: sampleToneCurve(tone, 12).map((p) => ({ x: p.x, y: p.y })),
      locked: this.locked,
      finished: this.finished,
    };
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const t = this.elapsed / 1000;
    if (!this.dragging && !this.locked && this.doudouWrap.visible) {
      const b = Math.sin(t * 3.2);
      this.doudouWrap.scale.set(1 - b * 0.02, 1 + b * 0.025);
    }
    this.idleTimer.step(dtMs);
    this.handHint.update(dtMs);
    this.rewardOverlay?.update(dtMs);
  }

  exit(): void {
    this.destroyed = true;
    this.idleTimer.stop();
    this.root.off('pointerdown', this.onPointerDown);
    this.root.off('globalpointermove', this.onPointerMove);
    this.root.off('pointerup', this.onPointerUp);
    this.root.off('pointerupoutside', this.onPointerUp);
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
