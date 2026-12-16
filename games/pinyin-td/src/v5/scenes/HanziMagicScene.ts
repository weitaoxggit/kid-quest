import { Circle, Container, FederatedPointerEvent, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { HANZI_ITEMS, type HanziItem } from '../content/hanziItems';
import { pickNextSticker } from '../content/stickers';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import type { VoiceCandidate } from '../input/GestureMath';
import { recordAnswer } from '../learn/Mastery';
import { IdleTimer } from '../learn/Scaffold';
import {
  advanceStrokeProgress,
  normalizeHanziMedians,
  samplePolyline,
  type BoardRect,
} from '../learn/StrokeMatcher';
import type { Point2D } from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const FONT = "'ZCOOL KuaiLe', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const SESSION_ROUNDS = 5;
// Matches the exact cream-parchment inner writing canvas rendered on bg_studio.webp!
const BOARD: BoardRect = { x: 624, y: 228, size: 672 };

interface HanziJson {
  strokes: string[];
  medians: number[][][];
}

export interface HanziDebugState {
  round: number;
  totalRounds: number;
  char: string;
  strokeIdx: number;
  totalStrokes: number;
  activeStroke: Point2D[];
  locked: boolean;
  finished: boolean;
}

const hanziCache = new Map<string, Point2D[][]>();

async function loadHanziStrokes(baseUrl: string, char: string): Promise<Point2D[][]> {
  const cached = hanziCache.get(char);
  if (cached) return cached;
  const b = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const url = `${b}data/hanzi/${encodeURIComponent(char)}.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Missing hanzi JSON: ${url}`);
  const data = (await res.json()) as HanziJson;
  const polylines = normalizeHanziMedians(data.medians, BOARD, 0.14);
  hanziCache.set(char, polylines);
  return polylines;
}

/**
 * Stop 4: "Hanzi Magic Draw" (汉字魔法画)
 * - Verb: Trace real Chinese pictograph strokes on a sunlit wooden clay rice-paper easel
 * - Uses offline MakeMeAHanzi stroke medians with forgiving 130px toddler trace corridor
 * - Magic payoff: finishing the last stroke transforms the written Hanzi into the glowing 3D object!
 */
export class HanziMagicScene implements V5Scene {
  readonly name = 'hanzi';
  readonly root = new Container();

  private readonly progressLayer = new Container();
  private readonly stencilLayer = new Graphics();
  private readonly doneLayer = new Graphics();
  private readonly activeLayer = new Graphics();
  private readonly startDot = new Graphics();
  private readonly morphLayer = new Container();
  private readonly clueWrap = new Container();
  private readonly doudouSp = new Sprite();
  private readonly brushCursor = new Sprite();
  private readonly handHint = new HandHint();
  private rewardOverlay: RewardOverlay | null = null;

  private readonly idleTimer: IdleTimer;
  private session: HanziItem[] = [];
  private roundIdx = 0;
  private strokes: Point2D[][] = [];
  private strokeIdx = 0;
  private strokeProg = 0;
  private tracing = false;
  private pointerId = -1;
  private locked = false;
  private finished = false;
  private destroyed = false;
  private beanGfx: Graphics[] = [];
  private lastSparkleT = 0;
  private elapsed = 0;
  private readonly baseUrl: string;

  constructor(private readonly ctx: AppContext, baseUrl = import.meta.env?.BASE_URL ?? './') {
    this.baseUrl = baseUrl;
    this.idleTimer = new IdleTimer(4800, () => this.showStrokeGuide());
  }

  enter(): void {
    this.ctx.setBackdropEdge('bg_studio', 0x9bd7f7, 0xa86a38);
    this.ctx.hud.setMode('game');

    this.session = this.pickSession();

    // 1. Studio 3D clay blurred garden + carved wood artist desk + rice-paper 米-grid board
    const bg = new Sprite(getTex('bg_studio'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Top 5-bean wooden progress tracker
    this.buildProgressBar();
    this.root.addChild(this.progressLayer);

    // 3. Cheerful Doudou artist cheering beside the easel (left side)
    this.doudouSp.texture = getTex('doudou_clay');
    this.doudouSp.anchor.set(0.5, 0.96);
    this.doudouSp.scale.set(310 / Math.max(1, this.doudouSp.texture.height));
    this.doudouSp.position.set(295, 895);
    this.doudouSp.eventMode = 'static';
    this.doudouSp.cursor = 'pointer';
    this.doudouSp.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.ctx.sfx.play('giggle');
      this.speakCurrentChar();
    });
    this.root.addChild(this.doudouSp);

    // 4. Pictograph preview medallion on the right side (tappable to replay character sound!)
    this.clueWrap.position.set(1618, 540);
    this.clueWrap.eventMode = 'static';
    this.clueWrap.cursor = 'pointer';
    this.clueWrap.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.idleTimer.poke();
      this.ctx.sfx.play('pop');
      this.speakCurrentChar();
    });
    this.root.addChild(this.clueWrap);

    // 5. Layered calligraphy graphics on the rice-paper easel
    this.root.addChild(this.stencilLayer);
    this.root.addChild(this.doneLayer);
    this.root.addChild(this.activeLayer);
    this.root.addChild(this.startDot);
    this.root.addChild(this.morphLayer);

    // Magic paintbrush following fingertip while tracing
    this.brushCursor.texture = getTex('prop_brush');
    this.brushCursor.anchor.set(0.15, 0.85);
    this.brushCursor.scale.set(0.46);
    this.brushCursor.visible = false;
    this.root.addChild(this.brushCursor);
    this.root.addChild(this.handHint);

    // Pointer listeners on full stage for uninterrupted finger tracing
    this.root.eventMode = 'static';
    this.root.on('pointerdown', this.onPointerDown);
    this.root.on('globalpointermove', this.onPointerMove);
    this.root.on('pointerup', this.onPointerUp);
    this.root.on('pointerupoutside', this.onPointerUp);

    void this.startRound(true);
  }

  private pickSession(): HanziItem[] {
    const mastery = this.ctx.save.mastery;
    const sorted = [...HANZI_ITEMS].sort((a, b) => {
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
    this.progressLayer.position.set(DESIGN_W / 2, 108);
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

  private async startRound(isFirst: boolean): Promise<void> {
    if (this.destroyed) return;
    this.stencilLayer.clear();
    this.doneLayer.clear();
    this.activeLayer.clear();
    this.startDot.clear();
    this.morphLayer.removeChildren();
    this.handHint.hide();
    this.brushCursor.visible = false;
    this.tracing = false;

    if (this.roundIdx >= this.session.length) {
      this.completeSession();
      return;
    }

    this.locked = true;
    this.refreshProgressBeans();
    const item = this.session[this.roundIdx]!;
    this.strokes = await loadHanziStrokes(this.baseUrl, item.char);
    if (this.destroyed) return;

    this.strokeIdx = 0;
    this.strokeProg = 0;
    this.lastSparkleT = 0;
    this.locked = false;
    this.doudouSp.texture = getTex('doudou_clay');

    // Render warm pictograph preview medallion on the right
    this.renderClueMedallion(item);

    // Draw full character soft tan stencil + highlight stroke 0
    this.redrawCanvas();

    this.idleTimer.start();
    if (isFirst) {
      this.showStrokeGuide();
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_hanzi_intro.mp3', fallback: '用手指跟着发光的星星写一写，汉字会变魔法哦！', pauseMs: 120 },
        { path: item.sayAudio, fallback: item.char },
      ]);
    } else {
      this.speakCurrentChar();
    }
  }

  private renderClueMedallion(item: HanziItem): void {
    this.clueWrap.removeChildren();
    const card = new Graphics();
    card.circle(0, 10, 128).fill({ color: 0x5c3c1e, alpha: 0.22 });
    card.circle(0, 0, 126).fill({ color: 0xc98a55 }).stroke({ color: 0xffe6c2, width: 5 });
    card.circle(0, 0, 110).fill({ color: 0xfff8ea });
    this.clueWrap.addChild(card);

    const art = new Sprite(getTex(item.artKey));
    art.anchor.set(0.5);
    const s = 148 / Math.max(1, art.texture.width, art.texture.height);
    art.scale.set(s);
    art.position.set(0, -14);
    this.clueWrap.addChild(art);

    const py = new Text({
      text: item.pinyin,
      style: new TextStyle({ fontFamily: FONT, fontSize: 38, fill: 0x6b4324 }),
    });
    py.anchor.set(0.5);
    py.position.set(0, 74);
    this.clueWrap.addChild(py);

    this.clueWrap.hitArea = new Circle(0, 0, 132);
    this.clueWrap.scale.set(0.01);
    void this.ctx.tweenMgr.to(this.clueWrap.scale, { x: 1, y: 1 }, { duration: 340, ease: Ease.outBack });
  }

  private drawPolyline(g: Graphics, pts: readonly Point2D[], width: number, color: number, alpha = 1): void {
    if (pts.length < 2) return;
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) {
      g.lineTo(pts[i]!.x, pts[i]!.y);
    }
    g.stroke({ color, width, cap: 'round', join: 'round', alpha });
  }

  private redrawCanvas(): void {
    this.stencilLayer.clear();
    this.doneLayer.clear();
    this.activeLayer.clear();
    this.startDot.clear();

    // 1. All strokes as gentle warm sand-cream stencil guide
    for (const st of this.strokes) {
      this.drawPolyline(this.stencilLayer, st, 56, 0xead9bb, 0.92);
    }

    // 2. Completed strokes in rich calligraphy cocoa ink
    for (let i = 0; i < this.strokeIdx; i++) {
      const st = this.strokes[i]!;
      this.drawPolyline(this.doneLayer, st, 52, 0x5c3419, 1);
      this.drawPolyline(this.doneLayer, st, 18, 0x875532, 0.35);
    }

    // 3. Current active stroke: soft glowing golden track + painted golden magic ink up to strokeProg!
    const active = this.strokes[this.strokeIdx];
    if (!active || active.length < 2) return;

    this.drawPolyline(this.activeLayer, active, 62, 0xffe37d, 0.52);

    if (this.strokeProg > 0.01) {
      const steps = Math.max(2, Math.round(this.strokeProg * 24));
      const partial: Point2D[] = [];
      for (let i = 0; i <= steps; i++) {
        partial.push(samplePolyline(active, (this.strokeProg * i) / steps));
      }
      this.drawPolyline(this.activeLayer, partial, 54, 0xff9a3c, 1);
      this.drawPolyline(this.activeLayer, partial, 24, 0xffe478, 0.85);
    }

    // Bright pulsing coral-orange start star beacon at stroke start (or tip)
    const tip = samplePolyline(active, this.strokeProg);
    this.startDot
      .circle(0, 0, 26)
      .fill({ color: 0xff7b54 })
      .stroke({ color: 0xffffff, width: 6 });
    this.startDot.position.set(tip.x, tip.y);
  }

  private speakCurrentChar(): void {
    const item = this.session[this.roundIdx];
    if (!item) return;
    void this.ctx.voice.play(item.sayAudio, item.char);
  }

  private showStrokeGuide(): void {
    if (this.locked || this.finished) return;
    const active = this.strokes[this.strokeIdx];
    if (!active || active.length < 2) return;
    const p0 = samplePolyline(active, this.strokeProg);
    const p1 = samplePolyline(active, 1);
    this.handHint.dragPath(p0.x, p0.y, p1.x, p1.y);
  }

  private onPointerDown = (e: FederatedPointerEvent): void => {
    if (this.locked || this.finished) return;
    const active = this.strokes[this.strokeIdx];
    if (!active) return;
    const pos = this.root.toLocal(e.global);
    if (
      pos.x < BOARD.x - 40 ||
      pos.x > BOARD.x + BOARD.size + 40 ||
      pos.y < BOARD.y - 40 ||
      pos.y > BOARD.y + BOARD.size + 40
    ) {
      return;
    }

    this.ctx.sfx.unlock();
    this.tracing = true;
    this.pointerId = e.pointerId;
    this.handHint.hide();
    this.idleTimer.poke();
    this.brushCursor.visible = true;
    this.brushCursor.position.set(pos.x, pos.y);
    this.processTracePoint(pos);
  };

  private onPointerMove = (e: FederatedPointerEvent): void => {
    if (!this.tracing || e.pointerId !== this.pointerId || this.locked || this.finished) return;
    const pos = this.root.toLocal(e.global);
    this.idleTimer.poke();
    this.brushCursor.position.set(pos.x, pos.y);
    this.processTracePoint(pos);
  };

  private onPointerUp = (e: FederatedPointerEvent): void => {
    if (!this.tracing || e.pointerId !== this.pointerId) return;
    this.tracing = false;
    this.pointerId = -1;
    this.brushCursor.visible = false;
  };

  private processTracePoint(pos: Point2D): void {
    const active = this.strokes[this.strokeIdx];
    if (!active) return;
    const next = advanceStrokeProgress(pos, active, this.strokeProg, 138);
    if (next <= this.strokeProg) return;

    this.strokeProg = next;
    this.redrawCanvas();

    if (this.strokeProg - this.lastSparkleT >= 0.16) {
      this.lastSparkleT = this.strokeProg;
      const tip = samplePolyline(active, this.strokeProg);
      this.ctx.sfx.play('brush');
      this.ctx.fx.burst(tip.x, tip.y, 4, 'star');
    }

    if (this.strokeProg >= 0.84) {
      this.completeCurrentStroke();
    }
  }

  private completeCurrentStroke(): void {
    const active = this.strokes[this.strokeIdx];
    const endPt = active ? samplePolyline(active, 1) : { x: 960, y: 564 };
    this.strokeIdx += 1;
    this.strokeProg = 0;
    this.lastSparkleT = 0;
    this.tracing = false;
    this.brushCursor.visible = false;
    this.ctx.sfx.play('pop');
    this.ctx.fx.burst(endPt.x, endPt.y, 14, 'star');
    this.redrawCanvas();

    if (this.strokeIdx >= this.strokes.length) {
      void this.triggerMagicTransformation();
    }
  }

  /** Magic payoff: written Hanzi flashes gold and transforms right into the glossy 3D object! */
  private async triggerMagicTransformation(): Promise<void> {
    this.locked = true;
    this.idleTimer.stop();
    this.handHint.hide();
    this.startDot.clear();
    this.activeLayer.clear();

    const item = this.session[this.roundIdx]!;
    recordAnswer(this.ctx.save.mastery, item.id, {
      correct: true,
      hinted: false,
      now: Date.now(),
    });
    this.ctx.persistSave();

    const cx = BOARD.x + BOARD.size / 2;
    const cy = BOARD.y + BOARD.size / 2;

    // 1. Brief proud display of finished calligraphy -> golden magic explosion!
    this.doudouSp.texture = getTex('doudou_cheer');
    this.ctx.sfx.play('sparkle');
    this.ctx.fx.burst(cx, cy, 34, 'star');
    this.ctx.fx.burst(cx, cy, 18, 'confetti');

    void this.ctx.voice.play(item.magicAudio, item.magicText);

    await this.ctx.tweenMgr.wait(280);
    if (this.destroyed) return;

    // 2. Transform character on the easel into the giant radiant 3D Fluent illustration + character badge!
    this.stencilLayer.clear();
    this.doneLayer.clear();
    this.morphLayer.removeChildren();

    const glow = new Graphics();
    glow.circle(0, 0, 220).fill({ color: 0xffe478, alpha: 0.35 });
    glow.circle(0, 0, 165).fill({ color: 0xfff5c2, alpha: 0.5 });
    glow.position.set(cx, cy - 20);
    this.morphLayer.addChild(glow);

    const art = new Sprite(getTex(item.artKey));
    art.anchor.set(0.5);
    const s = 330 / Math.max(1, art.texture.width, art.texture.height);
    art.scale.set(0.01);
    art.position.set(cx, cy - 35);
    this.morphLayer.addChild(art);

    const badge = new Text({
      text: `${item.char}  ${item.pinyin}`,
      style: new TextStyle({
        fontFamily: FONT,
        fontSize: 78,
        fill: 0x5c3419,
      }),
    });
    badge.anchor.set(0.5);
    badge.position.set(cx, cy + 195);
    this.morphLayer.addChild(badge);

    // Pop progress star
    this.roundIdx += 1;
    this.refreshProgressBeans();
    const poppedBean = this.beanGfx[this.roundIdx - 1];
    if (poppedBean) {
      poppedBean.scale.set(0.2);
      void this.ctx.tweenMgr.to(poppedBean.scale, { x: 1, y: 1 }, { duration: 380, ease: Ease.outElastic });
    }

    await this.ctx.tweenMgr.to(art.scale, { x: s, y: s }, { duration: 480, ease: Ease.outElastic });
    if (this.destroyed) return;
    await this.ctx.tweenMgr.wait(1100);
    if (this.destroyed) return;
    void this.startRound(false);
  }

  private completeSession(): void {
    this.finished = true;
    this.locked = true;
    this.idleTimer.stop();
    this.stencilLayer.clear();
    this.doneLayer.clear();
    this.activeLayer.clear();
    this.startDot.clear();
    this.morphLayer.removeChildren();
    this.clueWrap.visible = false;
    this.doudouSp.visible = false;
    this.refreshProgressBeans();

    this.ctx.save.levelStars.hanzi = 3;
    const sticker = pickNextSticker(this.ctx.save.stickers);
    if (!this.ctx.save.stickers.includes(sticker.id)) {
      this.ctx.save.stickers.push(sticker.id);
    }
    this.ctx.persistSave();

    this.rewardOverlay = new RewardOverlay(this.ctx, sticker, {
      onReplay: () => this.ctx.goHanzi(),
      onMap: () => this.ctx.goMap(),
      winVoice: {
        path: 'tts-v5/v5_hanzi_win.mp3',
        text: '哇！你是小小魔法书法家，送你一张新贴纸！',
      },
    });
    this.root.addChild(this.rewardOverlay);
  }

  getVoiceCandidates(): VoiceCandidate[] {
    const item = this.session[this.roundIdx];
    if (!item) return [];
    return [
      {
        token: item.char,
        aliases: [item.char, item.pinyin, item.magicText].filter(Boolean),
      },
    ];
  }

  onVoiceCommand(token: string): void {
    if (this.locked || this.finished || this.destroyed) return;
    const item = this.session[this.roundIdx];
    if (!item || token !== item.char) return;
    const active = this.strokes[this.strokeIdx];
    if (!active) return;
    this.idleTimer.poke();
    this.handHint.hide();
    // Reading the Hanzi aloud magically paints the current glowing stroke!
    const prog = { t: this.strokeProg };
    void this.ctx.tweenMgr
      .to(prog, { t: 0.9 }, {
        duration: 360,
        ease: Ease.outQuad,
        onUpdate: () => {
          if (this.locked || this.destroyed) return;
          this.strokeProg = prog.t;
          this.redrawCanvas();
        },
      })
      .then(() => {
        if (!this.locked && !this.destroyed) this.completeCurrentStroke();
      });
  }

  getDebugState(): HanziDebugState {
    const item = this.session[this.roundIdx];
    return {
      round: this.roundIdx,
      totalRounds: this.session.length,
      char: item?.char ?? '',
      strokeIdx: this.strokeIdx,
      totalStrokes: this.strokes.length,
      activeStroke: this.strokes[this.strokeIdx] ?? [],
      locked: this.locked,
      finished: this.finished,
    };
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const t = this.elapsed / 1000;
    if (!this.locked && this.startDot.visible) {
      const p = 1 + Math.sin(t * 5.2) * 0.14;
      this.startDot.scale.set(p);
    }
    if (this.doudouSp.visible) {
      const base = 310 / Math.max(1, this.doudouSp.texture.height);
      const b = Math.sin(t * 2.6);
      this.doudouSp.scale.set(base * (1 - b * 0.018), base * (1 + b * 0.022));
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
