import { Circle, Container, FederatedPointerEvent, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import {
  buildHanziSessionPlan,
  HANZI_ITEMS,
  type HanziCombineDef,
  type HanziItem,
  type HanziPhase,
  type HanziRoundPlan,
  type HanziWordPuzzle,
} from '../content/hanziItems';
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
import { makeDraggable, setSceneInteractionPhase, type DraggableHandle, type Point2D } from '../ui/DragController';
import { HandHint } from '../ui/HandHint';
import { createPictographHintTexture } from '../ui/HanziPictographArt';
import type { AppContext } from './AppContext';
import { RewardOverlay } from './RewardOverlay';

const FONT = "'ZCOOL KuaiLe', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const SESSION_ROUNDS = 5;
const BOARD: BoardRect = { x: 624, y: 228, size: 672 };

interface HanziJson {
  strokes: string[];
  medians: number[][][];
}

export interface HanziDebugState {
  round: number;
  totalRounds: number;
  phase: HanziPhase;
  char: string;
  strokeIdx: number;
  totalStrokes: number;
  activeStroke: Point2D[];
  combineCards?: Array<{ char: string; x: number; y: number }>;
  wordTarget?: { x: number; y: number; missingChar: string };
  wordOptions?: Array<{ char: string; isTarget: boolean; x: number; y: number }>;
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
 * Deepened 3-Phase Literacy Adventure:
 * - Phase 1 ('trace'): Subtle pictograph illustration under rice-paper stroke tracing -> 3D object magic morph!
 * - Phase 2 ('combine'): Drag two radical/character wooden tiles together to forge a compound Hanzi (木+木=林, 日+月=明)!
 * - Phase 3 ('word'): Complete a 2-character Chinese word matching the picture clue (火+山=火山)!
 */
export class HanziMagicScene implements V5Scene {
  readonly name = 'hanzi';
  readonly root = new Container();

  private readonly progressLayer = new Container();
  private readonly pictoLayer = new Container();
  private readonly stencilLayer = new Graphics();
  private readonly doneLayer = new Graphics();
  private readonly activeLayer = new Graphics();
  private readonly startDot = new Graphics();
  private readonly interactiveLayer = new Container();
  private readonly morphLayer = new Container();
  private readonly clueWrap = new Container();
  private readonly doudouSp = new Sprite();
  private readonly brushCursor = new Sprite();
  private readonly handHint = new HandHint();
  private rewardOverlay: RewardOverlay | null = null;

  private readonly idleTimer: IdleTimer;
  private session: HanziRoundPlan[] = [];
  private roundIdx = 0;
  private strokes: Point2D[][] = [];
  private strokeIdx = 0;
  private strokeProg = 0;
  private tracing = false;
  private pointerId = -1;
  private lastBrushX = 0;
  private locked = false;
  private finished = false;
  private destroyed = false;
  private beanGfx: Graphics[] = [];
  private lastSparkleT = 0;
  private elapsed = 0;
  private readonly baseUrl: string;

  private activeDrags: DraggableHandle[] = [];
  private combineCardMeta: Array<{ char: string; x: number; y: number }> = [];
  private wordTargetMeta: { x: number; y: number; missingChar: string } | undefined;
  private wordOptionMeta: Array<{ char: string; isTarget: boolean; x: number; y: number }> = [];

  constructor(private readonly ctx: AppContext, baseUrl = import.meta.env?.BASE_URL ?? './') {
    this.baseUrl = baseUrl;
    this.idleTimer = new IdleTimer(4800, () => this.showRoundGuide());
  }

  enter(): void {
    this.ctx.setBackdropEdge('bg_studio', 0x9bd7f7, 0xa86a38);
    this.ctx.hud.setMode('game');

    this.session = buildHanziSessionPlan(this.ctx.save.ageBand, this.ctx.save.mastery);

    const bg = new Sprite(getTex('bg_studio'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    this.buildProgressBar();
    this.root.addChild(this.progressLayer);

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
      this.speakCurrentRound();
    });
    this.root.addChild(this.doudouSp);

    this.clueWrap.position.set(1618, 540);
    this.clueWrap.eventMode = 'static';
    this.clueWrap.cursor = 'pointer';
    this.clueWrap.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (this.locked || this.finished) return;
      this.idleTimer.poke();
      this.ctx.sfx.play('pop');
      this.speakCurrentRound();
    });
    this.root.addChild(this.clueWrap);

    this.root.addChild(this.pictoLayer);
    this.root.addChild(this.stencilLayer);
    this.root.addChild(this.doneLayer);
    this.root.addChild(this.activeLayer);
    this.root.addChild(this.startDot);
    this.root.addChild(this.interactiveLayer);
    this.root.addChild(this.morphLayer);

    this.brushCursor.texture = getTex('prop_brush');
    this.brushCursor.anchor.set(0.15, 0.85);
    this.brushCursor.scale.set(0.46);
    this.brushCursor.visible = false;
    this.root.addChild(this.brushCursor);
    this.root.addChild(this.handHint);

    this.root.eventMode = 'static';
    this.root.on('pointerdown', this.onPointerDown);
    this.root.on('globalpointermove', this.onPointerMove);
    this.root.on('pointerup', this.onPointerUp);
    this.root.on('pointerupoutside', this.onPointerUp);

    void this.startRound(true);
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

  private clearInteractive(): void {
    for (const d of this.activeDrags) d.destroy();
    this.activeDrags = [];
    this.interactiveLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.combineCardMeta = [];
    this.wordTargetMeta = undefined;
    this.wordOptionMeta = [];
  }

  private async startRound(isFirst: boolean): Promise<void> {
    if (this.destroyed) return;
    this.pictoLayer.removeChildren();
    this.stencilLayer.clear();
    this.doneLayer.clear();
    this.activeLayer.clear();
    this.startDot.clear();
    this.morphLayer.removeChildren();
    this.clearInteractive();
    this.handHint.hide();
    this.brushCursor.visible = false;
    this.tracing = false;

    if (this.roundIdx >= this.session.length) {
      this.completeSession();
      return;
    }

    this.locked = true;
    this.refreshProgressBeans();
    const plan = this.session[this.roundIdx]!;
    const item = plan.item;

    this.doudouSp.texture = getTex('doudou_clay');

    if (plan.phase === 'trace') {
      this.strokes = await loadHanziStrokes(this.baseUrl, item.char);
      if (this.destroyed) return;
      this.strokeIdx = 0;
      this.strokeProg = 0;
      this.lastSparkleT = 0;
      this.locked = false;

      // Subtle pictograph underlay behind the rice paper strokes!
      const picto = new Sprite(createPictographHintTexture(item.pictographHint));
      picto.anchor.set(0.5);
      picto.position.set(BOARD.x + BOARD.size / 2, BOARD.y + BOARD.size / 2);
      picto.scale.set(1.1);
      this.pictoLayer.addChild(picto);

      this.renderClueMedallion(item);
      this.redrawCanvas();

      this.idleTimer.start();
      if (isFirst) {
        this.showRoundGuide();
        void this.ctx.voice.playSequence([
          { path: 'tts-v5/v5_hanzi_intro.mp3', fallback: '用手指跟着发光的星星写一写，汉字会变魔法哦！', pauseMs: 120 },
          { path: item.sayAudio, fallback: item.char },
        ]);
      } else {
        this.speakCurrentRound();
      }
      return;
    }

    this.strokes = [];
    this.locked = false;
    if (plan.phase === 'combine' && plan.combine) {
      this.renderClueMedallion(item);
      this.setupCombinePhase(item, plan.combine);
      this.idleTimer.start();
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_hz_combine_intro.mp3', fallback: '把两个小字卡碰在一起，变出神奇新汉字！', pauseMs: 100 },
        { path: item.sayAudio, fallback: item.char },
      ]);
      return;
    }

    if (plan.phase === 'word' && plan.wordPuzzle) {
      this.renderWordClueMedallion(plan.wordPuzzle);
      this.setupWordPhase(item, plan.wordPuzzle);
      this.idleTimer.start();
      void this.ctx.voice.playSequence([
        { path: 'tts-v5/v5_hz_word_intro.mp3', fallback: '看看图画，找对汉字好朋友组成词语吧！', pauseMs: 100 },
        { path: plan.wordPuzzle.wordAudio, fallback: plan.wordPuzzle.wordText },
      ]);
    }
  }

  private createWoodTile(ch: string, color = 0xfff8ea, strokeColor = 0xc98a55, size = 190): Container {
    const node = new Container();
    const g = new Graphics();
    g.roundRect(-size / 2, -size / 2 + 10, size, size, 38).fill({ color: 0x5c3c1e, alpha: 0.22 });
    g.roundRect(-size / 2, -size / 2, size, size, 36)
      .fill({ color })
      .stroke({ color: strokeColor, width: 8 });
    node.addChild(g);

    const txt = new Text({
      text: ch,
      style: new TextStyle({ fontFamily: FONT, fontSize: size * 0.56, fill: 0x5c3419 }),
    });
    txt.anchor.set(0.5);
    node.addChild(txt);
    node.hitArea = new Circle(0, 0, size * 0.58);
    return node;
  }

  private setupCombinePhase(item: HanziItem, combine: HanziCombineDef): void {
    const cx = BOARD.x + BOARD.size / 2;
    const cy = BOARD.y + BOARD.size / 2;
    const leftPos = { x: cx - 175, y: cy };
    const rightPos = { x: cx + 175, y: cy };

    // Plus sign glowing gently in the middle
    const plus = new Text({
      text: '+',
      style: new TextStyle({ fontFamily: FONT, fontSize: 84, fill: 0xff9a3c }),
    });
    plus.anchor.set(0.5);
    plus.position.set(cx, cy - 6);
    this.interactiveLayer.addChild(plus);

    const rightTile = this.createWoodTile(combine.parts[1], 0xfff8ea, 0x62cc54, 196);
    rightTile.position.set(rightPos.x, rightPos.y);
    this.interactiveLayer.addChild(rightTile);

    const leftTile = this.createWoodTile(combine.parts[0], 0xfff3d4, 0xff9a3c, 196);
    leftTile.position.set(leftPos.x, leftPos.y);
    this.interactiveLayer.addChild(leftTile);

    this.combineCardMeta = [
      { char: combine.parts[0], x: leftPos.x, y: leftPos.y },
      { char: combine.parts[1], x: rightPos.x, y: rightPos.y },
    ];

    const drag = makeDraggable(leftTile, {
      homeX: leftPos.x,
      homeY: leftPos.y,
      magnetRadius: 190,
      getTargets: () => [{ id: 'combine_right', x: rightPos.x, y: rightPos.y }],
      tweenMgr: this.ctx.tweenMgr,
      isEnabled: () => !this.locked && !this.finished,
      onLift: () => {
        this.ctx.sfx.unlock();
        this.idleTimer.poke();
        this.handHint.hide();
        this.ctx.sfx.play('pickup');
      },
      onTap: () => {
        this.ctx.sfx.play('pop');
        const partItem = HANZI_ITEMS.find((h) => h.char === combine.parts[0]);
        if (partItem) void this.ctx.voice.play(partItem.sayAudio, partItem.char);
      },
      onDrop: (hit) => {
        if (!hit) {
          void drag.returnHome(240);
          return;
        }
        void this.completeCombine(item, combine, leftTile, rightTile, plus);
      },
    });
    this.activeDrags.push(drag);
    this.handHint.dragPath(leftPos.x, leftPos.y, rightPos.x, rightPos.y);
  }

  private async completeCombine(
    item: HanziItem,
    combine: HanziCombineDef,
    leftTile: Container,
    rightTile: Container,
    plus: Text
  ): Promise<void> {
    if (this.locked || this.destroyed) return;
    this.locked = true;
    this.idleTimer.stop();
    this.handHint.hide();

    const cx = BOARD.x + BOARD.size / 2;
    const cy = BOARD.y + BOARD.size / 2;
    plus.visible = false;

    this.ctx.sfx.play('clank');
    await Promise.all([
      this.ctx.tweenMgr.to(leftTile, { x: cx - 28, y: cy }, { duration: 190, ease: Ease.outBack }),
      this.ctx.tweenMgr.to(rightTile, { x: cx + 28, y: cy }, { duration: 190, ease: Ease.outBack }),
    ]);
    if (this.destroyed) return;

    this.clearInteractive();
    this.doudouSp.texture = getTex('doudou_cheer');
    this.ctx.sfx.play('sparkle');
    this.ctx.fx.burst(cx, cy, 32, 'star');
    this.ctx.fx.burst(cx, cy, 18, 'confetti');

    recordAnswer(this.ctx.save.mastery, item.id, { correct: true, hinted: false, now: Date.now() });
    this.ctx.persistSave();

    // Show combined Hanzi + 3D magic transformation!
    const resultCard = this.createWoodTile(combine.targetChar, 0xfff8ea, 0xffd23f, 220);
    resultCard.position.set(cx, cy - 88);
    resultCard.scale.set(0.01);
    this.morphLayer.addChild(resultCard);

    const art = new Sprite(getTex(combine.artKey));
    art.anchor.set(0.5);
    const s = 175 / Math.max(1, art.texture.width, art.texture.height);
    art.scale.set(0.01);
    art.position.set(cx, cy + 145);
    this.morphLayer.addChild(art);

    const feedback = this.ctx.voice.play(combine.magicAudio, combine.magicText);
    await Promise.all([
      this.ctx.tweenMgr.to(resultCard.scale, { x: 1, y: 1 }, { duration: 420, ease: Ease.outElastic }),
      this.ctx.tweenMgr.to(art.scale, { x: s, y: s }, { duration: 460, ease: Ease.outBack }),
    ]);
    if (this.destroyed) return;

    this.advanceProgressBean();
    await Promise.all([feedback, this.ctx.tweenMgr.wait(1200)]);
    if (this.destroyed) return;
    void this.startRound(false);
  }

  private setupWordPhase(item: HanziItem, puzzle: HanziWordPuzzle): void {
    const cx = BOARD.x + BOARD.size / 2;
    const slotY = BOARD.y + 185;
    const fixedPos = { x: cx - 125, y: slotY };
    const dropPos = { x: cx + 125, y: slotY };

    const fixedTile = this.createWoodTile(puzzle.fixedChar, 0xfff8ea, 0xc98a55, 190);
    fixedTile.position.set(fixedPos.x, fixedPos.y);
    this.interactiveLayer.addChild(fixedTile);

    const dropSlot = new Graphics();
    dropSlot.roundRect(-95, -95, 190, 190, 36).fill({ color: 0xffe46b, alpha: 0.25 }).stroke({
      color: 0xff9a3c,
      width: 7,
    });
    dropSlot.position.set(dropPos.x, dropPos.y);
    this.interactiveLayer.addChild(dropSlot);

    const qMark = new Text({
      text: '?',
      style: new TextStyle({ fontFamily: FONT, fontSize: 96, fill: 0xd9873d }),
    });
    qMark.anchor.set(0.5);
    qMark.position.set(dropPos.x, dropPos.y);
    this.interactiveLayer.addChild(qMark);

    this.wordTargetMeta = { x: dropPos.x, y: dropPos.y, missingChar: puzzle.missingChar };

    const opts = [...puzzle.options].sort(() => Math.random() - 0.5);
    const trayY = BOARD.y + 520;
    const xs = opts.length === 2 ? [cx - 140, cx + 140] : [cx - 210, cx, cx + 210];

    opts.forEach((ch, idx) => {
      const ox = xs[idx]!;
      const tile = this.createWoodTile(ch, 0xfff8ea, 0x62cc54, 168);
      tile.position.set(ox, trayY);
      this.interactiveLayer.addChild(tile);

      const isTarget = ch === puzzle.missingChar;
      this.wordOptionMeta.push({ char: ch, isTarget, x: ox, y: trayY });

      const drag = makeDraggable(tile, {
        homeX: ox,
        homeY: trayY,
        magnetRadius: 195,
        getTargets: () => [{ id: 'word_slot', x: dropPos.x, y: dropPos.y }],
        tweenMgr: this.ctx.tweenMgr,
        isEnabled: () => !this.locked && !this.finished,
        onLift: () => {
          this.ctx.sfx.unlock();
          this.idleTimer.poke();
          this.handHint.hide();
          this.ctx.sfx.play('pickup');
        },
        onTap: () => {
          this.ctx.sfx.play('pop');
          const hi = HANZI_ITEMS.find((h) => h.char === ch);
          if (hi) void this.ctx.voice.play(hi.sayAudio, ch);
        },
        onDrop: (hit) => {
          if (!hit || !isTarget) {
            this.ctx.sfx.play('boing');
            void drag.returnHome(240);
            if (hit && !isTarget) {
              void this.ctx.voice.play(puzzle.wordAudio, puzzle.wordText);
            }
            return;
          }
          void this.completeWordPuzzle(item, puzzle, tile, dropPos);
        },
      });
      this.activeDrags.push(drag);
    });
  }

  private async completeWordPuzzle(
    item: HanziItem,
    puzzle: HanziWordPuzzle,
    tile: Container,
    dropPos: Point2D
  ): Promise<void> {
    if (this.locked || this.destroyed) return;
    this.locked = true;
    this.idleTimer.stop();
    this.handHint.hide();

    await this.ctx.tweenMgr.to(tile, { x: dropPos.x, y: dropPos.y, rotation: 0 }, { duration: 180, ease: Ease.outBack });
    if (this.destroyed) return;

    recordAnswer(this.ctx.save.mastery, item.id, { correct: true, hinted: false, now: Date.now() });
    this.ctx.persistSave();

    this.doudouSp.texture = getTex('doudou_cheer');
    this.ctx.sfx.play('sparkle');
    const cx = BOARD.x + BOARD.size / 2;
    this.ctx.fx.burst(cx, dropPos.y, 30, 'confetti');

    const art = new Sprite(getTex(puzzle.artKey));
    art.anchor.set(0.5);
    const s = 185 / Math.max(1, art.texture.width, art.texture.height);
    art.scale.set(0.01);
    art.position.set(cx, BOARD.y + 495);
    this.morphLayer.addChild(art);

    const feedback = this.ctx.voice.play(puzzle.wordAudio, puzzle.wordText);
    await this.ctx.tweenMgr.to(art.scale, { x: s, y: s }, { duration: 420, ease: Ease.outElastic });
    if (this.destroyed) return;

    this.advanceProgressBean();
    await Promise.all([feedback, this.ctx.tweenMgr.wait(1100)]);
    if (this.destroyed) return;
    void this.startRound(false);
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
    art.scale.set(148 / Math.max(1, art.texture.width, art.texture.height));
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

  private renderWordClueMedallion(puzzle: HanziWordPuzzle): void {
    this.clueWrap.removeChildren();
    const card = new Graphics();
    card.circle(0, 10, 128).fill({ color: 0x5c3c1e, alpha: 0.22 });
    card.circle(0, 0, 126).fill({ color: 0xc98a55 }).stroke({ color: 0xffe6c2, width: 5 });
    card.circle(0, 0, 110).fill({ color: 0xfff8ea });
    this.clueWrap.addChild(card);

    const art = new Sprite(getTex(puzzle.artKey));
    art.anchor.set(0.5);
    art.scale.set(158 / Math.max(1, art.texture.width, art.texture.height));
    this.clueWrap.addChild(art);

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

    for (const st of this.strokes) {
      this.drawPolyline(this.stencilLayer, st, 56, 0xead9bb, 0.88);
    }
    for (let i = 0; i < this.strokeIdx; i++) {
      const st = this.strokes[i]!;
      this.drawPolyline(this.doneLayer, st, 52, 0x5c3419, 1);
      this.drawPolyline(this.doneLayer, st, 18, 0x875532, 0.35);
    }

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

    const tip = samplePolyline(active, this.strokeProg);
    this.startDot
      .circle(0, 0, 26)
      .fill({ color: 0xff7b54 })
      .stroke({ color: 0xffffff, width: 6 });
    this.startDot.position.set(tip.x, tip.y);
  }

  private speakCurrentRound(): void {
    const plan = this.session[this.roundIdx];
    if (!plan) return;
    if (plan.phase === 'word' && plan.wordPuzzle) {
      void this.ctx.voice.play(plan.wordPuzzle.wordAudio, plan.wordPuzzle.wordText);
    } else {
      void this.ctx.voice.play(plan.item.sayAudio, plan.item.char);
    }
  }

  private showRoundGuide(): void {
    if (this.locked || this.finished) return;
    const plan = this.session[this.roundIdx];
    if (!plan) return;
    if (plan.phase === 'trace') {
      const active = this.strokes[this.strokeIdx];
      if (!active || active.length < 2) return;
      const p0 = samplePolyline(active, this.strokeProg);
      const p1 = samplePolyline(active, 1);
      this.handHint.dragPath(p0.x, p0.y, p1.x, p1.y);
    } else if (plan.phase === 'combine' && this.combineCardMeta.length >= 2) {
      this.handHint.dragPath(
        this.combineCardMeta[0]!.x,
        this.combineCardMeta[0]!.y,
        this.combineCardMeta[1]!.x,
        this.combineCardMeta[1]!.y
      );
    } else if (plan.phase === 'word' && this.wordTargetMeta) {
      const tgt = this.wordOptionMeta.find((o) => o.isTarget);
      if (tgt) {
        this.handHint.dragPath(tgt.x, tgt.y, this.wordTargetMeta.x, this.wordTargetMeta.y);
      }
    }
  }

  private advanceProgressBean(): void {
    this.roundIdx += 1;
    this.refreshProgressBeans();
    const poppedBean = this.beanGfx[this.roundIdx - 1];
    if (poppedBean) {
      poppedBean.scale.set(0.2);
      void this.ctx.tweenMgr.to(poppedBean.scale, { x: 1, y: 1 }, { duration: 380, ease: Ease.outElastic });
    }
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
    const tip = samplePolyline(active, this.strokeProg);
    if (Math.hypot(pos.x - tip.x, pos.y - tip.y) > 210) return;

    this.ctx.sfx.unlock();
    this.tracing = true;
    this.pointerId = e.pointerId;
    this.lastBrushX = pos.x;
    this.handHint.hide();
    this.idleTimer.poke();
    setSceneInteractionPhase('grab');
    this.brushCursor.visible = true;
    this.brushCursor.position.set(pos.x, pos.y);
    this.brushCursor.rotation = 0;
    this.processTracePoint(pos);
  };

  private onPointerMove = (e: FederatedPointerEvent): void => {
    if (this.locked || this.finished) {
      setSceneInteractionPhase('idle');
      return;
    }
    const pos = this.root.toLocal(e.global);
    if (!this.tracing) {
      const active = this.strokes[this.strokeIdx];
      const tip = active ? samplePolyline(active, this.strokeProg) : null;
      const nearTip = Boolean(tip && Math.hypot(pos.x - tip.x, pos.y - tip.y) <= 210);
      setSceneInteractionPhase(nearTip ? 'hover' : 'idle');
      return;
    }
    if (e.pointerId !== this.pointerId) return;
    this.idleTimer.poke();
    const vx = pos.x - this.lastBrushX;
    this.lastBrushX = pos.x;
    this.brushCursor.position.set(pos.x, pos.y);
    this.brushCursor.rotation = Math.max(-0.28, Math.min(0.28, vx * 0.015));
    this.processTracePoint(pos);
  };

  private onPointerUp = (e: FederatedPointerEvent): void => {
    if (!this.tracing || e.pointerId !== this.pointerId) return;
    this.tracing = false;
    this.pointerId = -1;
    this.brushCursor.visible = false;
    setSceneInteractionPhase('idle');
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
    setSceneInteractionPhase('idle');
    this.ctx.sfx.play('pop');
    this.ctx.fx.burst(endPt.x, endPt.y, 14, 'star');
    this.redrawCanvas();

    if (this.strokeIdx >= this.strokes.length) {
      void this.triggerMagicTransformation();
    }
  }

  private async triggerMagicTransformation(): Promise<void> {
    this.locked = true;
    this.idleTimer.stop();
    this.handHint.hide();
    this.startDot.clear();
    this.activeLayer.clear();

    const item = this.session[this.roundIdx]!.item;
    recordAnswer(this.ctx.save.mastery, item.id, { correct: true, hinted: false, now: Date.now() });
    this.ctx.persistSave();

    const cx = BOARD.x + BOARD.size / 2;
    const cy = BOARD.y + BOARD.size / 2;

    this.doudouSp.texture = getTex('doudou_cheer');
    this.ctx.sfx.play('sparkle');
    this.ctx.fx.burst(cx, cy, 34, 'star');
    this.ctx.fx.burst(cx, cy, 18, 'confetti');

    const feedback = this.ctx.voice.play(item.magicAudio, item.magicText);

    await this.ctx.tweenMgr.wait(280);
    if (this.destroyed) return;

    this.pictoLayer.removeChildren();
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
      style: new TextStyle({ fontFamily: FONT, fontSize: 78, fill: 0x5c3419 }),
    });
    badge.anchor.set(0.5);
    badge.position.set(cx, cy + 195);
    this.morphLayer.addChild(badge);

    this.advanceProgressBean();

    await this.ctx.tweenMgr.to(art.scale, { x: s, y: s }, { duration: 480, ease: Ease.outElastic });
    if (this.destroyed) return;
    await Promise.all([feedback, this.ctx.tweenMgr.wait(1100)]);
    if (this.destroyed) return;
    void this.startRound(false);
  }

  private completeSession(): void {
    this.finished = true;
    this.locked = true;
    this.idleTimer.stop();
    this.pictoLayer.removeChildren();
    this.stencilLayer.clear();
    this.doneLayer.clear();
    this.activeLayer.clear();
    this.startDot.clear();
    this.morphLayer.removeChildren();
    this.clearInteractive();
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
    const plan = this.session[this.roundIdx];
    if (!plan) return [];
    return [
      {
        token: plan.item.char,
        aliases: [
          plan.item.char,
          plan.item.pinyin,
          plan.item.magicText,
          ...(plan.wordPuzzle ? [plan.wordPuzzle.word, plan.wordPuzzle.missingChar] : []),
        ].filter(Boolean),
      },
    ];
  }

  onVoiceCommand(token: string): void {
    if (this.locked || this.finished || this.destroyed) return;
    const plan = this.session[this.roundIdx];
    if (!plan || token !== plan.item.char) return;
    if (plan.phase === 'trace') {
      const active = this.strokes[this.strokeIdx];
      if (!active) return;
      this.idleTimer.poke();
      this.handHint.hide();
      if (this.strokeIdx === 0 && this.strokes.length > 1) void this.ctx.voice.say('matched');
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
  }

  getDebugState(): HanziDebugState {
    const plan = this.session[this.roundIdx];
    return {
      round: this.roundIdx,
      totalRounds: this.session.length,
      phase: plan?.phase ?? 'trace',
      char: plan?.item.char ?? '',
      strokeIdx: this.strokeIdx,
      totalStrokes: this.strokes.length,
      activeStroke: this.strokes[this.strokeIdx] ?? [],
      combineCards: this.combineCardMeta.length ? this.combineCardMeta : undefined,
      wordTarget: this.wordTargetMeta,
      wordOptions: this.wordOptionMeta.length ? this.wordOptionMeta : undefined,
      locked: this.locked,
      finished: this.finished,
    };
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const t = this.elapsed / 1000;
    if (!this.locked && this.startDot.visible) {
      this.startDot.scale.set(1 + Math.sin(t * 5.2) * 0.14);
    }
    if (this.doudouSp.visible) {
      const base = 310 / Math.max(1, this.doudouSp.texture.height);
      const b = Math.sin(t * 2.6);
      this.doudouSp.scale.set(base * (1 - b * 0.018), base * (1 + b * 0.022));
    }
    if (!this.ctx.voice.isPlaying) this.idleTimer.step(dtMs);
    this.handHint.update(dtMs);
    this.rewardOverlay?.update(dtMs);
  }

  exit(): void {
    this.destroyed = true;
    setSceneInteractionPhase('idle');
    this.idleTimer.stop();
    this.clearInteractive();
    this.root.off('pointerdown', this.onPointerDown);
    this.root.off('globalpointermove', this.onPointerMove);
    this.root.off('pointerup', this.onPointerUp);
    this.root.off('pointerupoutside', this.onPointerUp);
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
