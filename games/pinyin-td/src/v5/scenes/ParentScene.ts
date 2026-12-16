import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { FEED_ITEMS } from '../content/feedItems';
import { HANZI_ITEMS } from '../content/hanziItems';
import {
  PINYIN_PHONEMES,
  PINYIN_UNITS,
  THREE_LETTER_BLENDS,
  TWO_LETTER_BLENDS,
} from '../content/pinyinCurriculum';
import { SHAPE_CREATIONS } from '../content/shapeItems';
import { STICKER_CATALOG } from '../content/stickers';
import { TONE_ITEMS } from '../content/toneItems';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { AGE_PROFILES, type AgeBand } from '../core/Save';
import type { V5Scene } from '../core/SceneManager';
import { currentTier } from '../learn/Mastery';
import { unlockedPinyinUnit } from '../learn/PinyinSession';
import type { AppContext } from './AppContext';

const FONT = "'ZCOOL KuaiLe', 'PingFang SC', 'Microsoft YaHei', sans-serif";

/**
 * Parent Settings & Learning Snapshot (accessible ONLY after 3-second hold on gear icon).
 * Clean readable Chinese UI for parents: AgeBand, Audio toggles, Mastery snapshot, and safe Reset.
 */
export class ParentScene implements V5Scene {
  readonly name = 'parent';
  readonly root = new Container();
  private confirmReset = false;

  constructor(private readonly ctx: AppContext) {}

  enter(): void {
    this.ctx.setBackdropEdge(null, 0x4e7999, 0x4e7999);
    this.ctx.hud.setMode('parent');
    this.confirmReset = false;
    this.renderPanel();
  }

  private renderPanel(): void {
    this.root.removeChildren();

    // Soft sky + dimmed backdrop
    const bg = new Graphics();
    bg.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x6ba7cf });
    bg.rect(0, 0, DESIGN_W, DESIGN_H).fill({ color: 0x26394a, alpha: 0.42 });
    this.root.addChild(bg);

    // Main warm cream clay card
    const px = 310;
    const py = 120;
    const pw = 1300;
    const ph = 840;
    const card = new Graphics();
    card.roundRect(px + 8, py + 18, pw, ph, 44).fill({ color: 0x233442, alpha: 0.26 });
    card.roundRect(px, py, pw, ph, 42).fill({ color: 0xfff8ea }).stroke({ color: 0xc98a55, width: 12 });
    this.root.addChild(card);

    // Header title
    const title = new Text({
      text: '家长设置 · 豆豆黏土岛',
      style: new TextStyle({ fontFamily: FONT, fontSize: 48, fill: 0x5a3a22 }),
    });
    title.position.set(px + 64, py + 44);
    this.root.addChild(title);

    // Exit & Close buttons (top-right inside panel)
    this.addPill(px + pw - 420, py + 44, 190, 68, '退出应用', 0xe85a4f, 0xffffff, () => {
      this.ctx.sfx.play('tap');
      void this.ctx.quitNow();
    });
    this.addPill(px + pw - 210, py + 44, 150, 68, '返回', 0xff9a3c, 0xffffff, () => {
      this.ctx.sfx.play('tap');
      this.ctx.goMap();
    });

    // Section 1: Age Band
    this.addSectionLabel(px + 64, py + 148, '宝贝年龄段（控制选项数量与提示）');
    const bands: AgeBand[] = ['3-4', '4-5', '5-6'];
    bands.forEach((band, idx) => {
      const prof = AGE_PROFILES[band];
      const active = this.ctx.save.ageBand === band;
      this.addPill(
        px + 64 + idx * 392,
        py + 206,
        368,
        82,
        prof.label,
        active ? 0x62cc54 : 0xefe1c4,
        active ? 0xffffff : 0x5a3a22,
        () => {
          this.ctx.sfx.play('pop');
          this.ctx.save.ageBand = band;
          this.ctx.persistSave();
          this.renderPanel();
        }
      );
    });

    // Section 2: Audio & Multimodal toggles (4 clean balanced pills)
    this.addSectionLabel(px + 64, py + 330, '声音、体感手势与语音互动');
    const toggleW = 274;
    const toggleGap = 25;
    this.addPill(
      px + 64,
      py + 388,
      toggleW,
      76,
      this.ctx.save.soundOn ? '语音音效：开' : '语音音效：关',
      this.ctx.save.soundOn ? 0x4db5ff : 0xe4d6bc,
      this.ctx.save.soundOn ? 0xffffff : 0x6d5743,
      () => {
        this.ctx.save.soundOn = !this.ctx.save.soundOn;
        this.ctx.sfx.setSoundOn(this.ctx.save.soundOn);
        this.ctx.voice.setSoundOn(this.ctx.save.soundOn);
        this.ctx.persistSave();
        this.ctx.sfx.play('tap');
        this.renderPanel();
      }
    );

    this.addPill(
      px + 64 + (toggleW + toggleGap),
      py + 388,
      toggleW,
      76,
      this.ctx.save.musicOn ? '轻音乐：开' : '轻音乐：关',
      this.ctx.save.musicOn ? 0x4db5ff : 0xe4d6bc,
      this.ctx.save.musicOn ? 0xffffff : 0x6d5743,
      () => {
        this.ctx.save.musicOn = !this.ctx.save.musicOn;
        this.ctx.sfx.setMusicOn(this.ctx.save.musicOn);
        this.ctx.persistSave();
        this.ctx.sfx.play('tap');
        this.renderPanel();
      }
    );

    const handActive = this.ctx.getGestureStatus() === 'active';
    this.addPill(
      px + 64 + (toggleW + toggleGap) * 2,
      py + 388,
      toggleW,
      76,
      handActive ? '体感手势：开' : '体感手势：关',
      handActive ? 0x62cc54 : 0xe4d6bc,
      handActive ? 0xffffff : 0x6d5743,
      () => {
        this.ctx.sfx.play('tap');
        void this.ctx.toggleGesture().then(() => this.renderPanel());
      }
    );

    const voiceActive = this.ctx.getVoiceStatus() === 'active';
    this.addPill(
      px + 64 + (toggleW + toggleGap) * 3,
      py + 388,
      toggleW,
      76,
      voiceActive ? '语音互动：开' : '语音互动：关',
      voiceActive ? 0x62cc54 : 0xe4d6bc,
      voiceActive ? 0xffffff : 0x6d5743,
      () => {
        this.ctx.sfx.play('tap');
        void this.ctx.toggleVoice().then(() => this.renderPanel());
      }
    );

    // Section 3: Learning Progress Snapshot + Pinyin Unit Selector
    const autoTier = currentTier(FEED_ITEMS, this.ctx.save.mastery);
    const activeTier = this.ctx.save.tierOverride ?? autoTier;
    const autoUnit = unlockedPinyinUnit(this.ctx.save.mastery);
    const activeUnit = this.ctx.save.pinyinUnitOverride ?? autoUnit;
    this.addSectionLabel(px + 64, py + 486, '喂咕噜模式与拼音 9 大单元（点击可直接切换）');
    const tierSummary = ([1, 2, 3] as const).map((t) => {
      const list = FEED_ITEMS.filter((i) => i.tier === t);
      const mastered = list.filter((i) => (this.ctx.save.mastery[i.id]?.box ?? 0) >= 2).length;
      return { t, mastered, total: list.length };
    });

    const names = ['档 1 · 食物启蒙', '档 2 · 拼音单元', '档 3 · 韵母进阶'];
    tierSummary.forEach((row, i) => {
      const cx = px + 64 + i * 392;
      const cy = py + 536;
      const cw = 368;
      const ch = 98;
      const isCurrent = row.t === activeTier;

      const cardWrap = new Container();
      cardWrap.position.set(cx, cy);

      const box = new Graphics();
      box
        .roundRect(0, 0, cw, ch, 22)
        .fill({ color: isCurrent ? 0xfff1cc : 0xf6ead2 })
        .stroke({ color: isCurrent ? 0xff9a3c : 0xe4d2b0, width: isCurrent ? 5 : 2 });
      cardWrap.addChild(box);

      const heading = new Text({
        text: names[i]!,
        style: new TextStyle({
          fontFamily: FONT,
          fontSize: 26,
          fill: isCurrent ? 0xc85e16 : 0x5a3a22,
        }),
      });
      heading.position.set(20, 14);
      cardWrap.addChild(heading);

      const countTxt = new Text({
        text: `${row.mastered} / ${row.total}`,
        style: new TextStyle({ fontFamily: FONT, fontSize: 24, fill: 0x7b5c42 }),
      });
      countTxt.anchor.set(1, 0);
      countTxt.position.set(cw - 20, 16);
      cardWrap.addChild(countTxt);

      const ratio = row.total > 0 ? row.mastered / row.total : 0;
      const bar = new Graphics();
      bar.roundRect(20, 60, cw - 40, 18, 9).fill({ color: 0xe6d6b8 });
      if (ratio > 0) {
        bar
          .roundRect(20, 60, Math.max(18, (cw - 40) * ratio), 18, 9)
          .fill({ color: isCurrent ? 0xff9a3c : 0x62cc54 });
      }
      cardWrap.addChild(bar);

      cardWrap.eventMode = 'static';
      cardWrap.cursor = 'pointer';
      cardWrap.on('pointerdown', () => {
        this.ctx.sfx.play('pop');
        this.ctx.save.tierOverride = row.t === autoTier ? undefined : row.t;
        this.ctx.persistSave();
        this.renderPanel();
      });
      this.root.addChild(cardWrap);
    });

    // Quick 9-Unit Pinyin Selector row
    PINYIN_UNITS.forEach((unit, idx) => {
      const ux = px + 64 + idx * 131;
      const uy = py + 648;
      const isSelected = unit.id === activeUnit;
      this.addPill(
        ux,
        uy,
        121,
        56,
        `U${unit.id} ${unit.badge.split(' ')[0]}`,
        isSelected ? 0xff9a3c : 0xefe1c4,
        isSelected ? 0xffffff : 0x5a3a22,
        () => {
          this.ctx.sfx.play('pop');
          this.ctx.save.pinyinUnitOverride = unit.id === autoUnit ? undefined : unit.id;
          if (this.ctx.save.tierOverride === 1) {
            this.ctx.save.tierOverride = 2;
          }
          this.ctx.persistSave();
          this.renderPanel();
        },
        20
      );
    });

    const phonemeMastered = PINYIN_PHONEMES.filter((p) => (this.ctx.save.mastery[p.id]?.box ?? 0) >= 1).length;
    const initMastered = PINYIN_PHONEMES.filter((p) => p.category === 'initial' && (this.ctx.save.mastery[p.id]?.box ?? 0) >= 1).length;
    const finMastered = PINYIN_PHONEMES.filter((p) => p.category === 'final' && (this.ctx.save.mastery[p.id]?.box ?? 0) >= 1).length;
    const wholeMastered = PINYIN_PHONEMES.filter((p) => p.category === 'whole' && (this.ctx.save.mastery[p.id]?.box ?? 0) >= 1).length;
    const trainMastered = [...TWO_LETTER_BLENDS, ...THREE_LETTER_BLENDS].filter(
      (i) => (this.ctx.save.mastery[i.id]?.box ?? 0) >= 1
    ).length;
    const toneMastered = TONE_ITEMS.filter((i) => (this.ctx.save.mastery[i.id]?.box ?? 0) >= 1).length;
    const hanziMastered = HANZI_ITEMS.filter((i) => (this.ctx.save.mastery[i.id]?.box ?? 0) >= 1).length;
    const countMastered = Object.keys(this.ctx.save.mastery).filter(
      (k) => k.startsWith('count_') && (this.ctx.save.mastery[k]?.box ?? 0) >= 1
    ).length;
    const shapeMastered = Object.keys(this.ctx.save.mastery).filter(
      (k) => k.startsWith('shape_') && (this.ctx.save.mastery[k]?.box ?? 0) >= 1
    ).length;

    const weakPhonemes = PINYIN_PHONEMES.filter((p) => {
      const m = this.ctx.save.mastery[p.id];
      return m && m.seen > 0 && m.box <= 1;
    })
      .slice(0, 4)
      .map((p) => p.glyph);

    const statLine1 = new Text({
      text: `声母 ${initMastered}/23 · 韵母 ${finMastered}/24 · 整读 ${wholeMastered}/16 · 拼读 ${trainMastered}/${TWO_LETTER_BLENDS.length + THREE_LETTER_BLENDS.length} · 声调 ${toneMastered}/${TONE_ITEMS.length}`,
      style: new TextStyle({ fontFamily: FONT, fontSize: 19, fill: 0x7b5c42 }),
    });
    statLine1.position.set(px + 346, py + 712);
    this.root.addChild(statLine1);

    const statLine2 = new Text({
      text: `汉字 ${hanziMastered}/${HANZI_ITEMS.length} · 数数 ${countMastered}/10 · 形状 ${shapeMastered}/${SHAPE_CREATIONS.length} · 贴纸 ${this.ctx.save.stickers.length}/${STICKER_CATALOG.length}`,
      style: new TextStyle({ fontFamily: FONT, fontSize: 19, fill: 0x7b5c42 }),
    });
    statLine2.position.set(px + 346, py + 738);
    this.root.addChild(statLine2);

    const weakHint = new Text({
      text: `拼音总掌握 ${phonemeMastered}/63 · ${weakPhonemes.length ? `近期需巩固：${weakPhonemes.join('、')}` : '当前进度很稳健！'}`,
      style: new TextStyle({ fontFamily: FONT, fontSize: 20, fill: weakPhonemes.length ? 0xc85e16 : 0x3b8c32 }),
    });
    weakHint.position.set(px + 346, py + 766);
    this.root.addChild(weakHint);

    // Eyecare playtime reminder pill (cycles 10 -> 15 -> 20 -> 30 mins)
    const timeOptions = [10, 15, 20, 30];
    this.addPill(
      px + pw - 270,
      py + 724,
      206,
      72,
      `护眼 ${this.ctx.save.playMinutesLimit}分`,
      0x4db5ff,
      0xffffff,
      () => {
        const curIdx = timeOptions.indexOf(this.ctx.save.playMinutesLimit);
        this.ctx.save.playMinutesLimit = timeOptions[(curIdx + 1) % timeOptions.length]!;
        this.ctx.persistSave();
        this.ctx.sfx.play('pop');
        this.renderPanel();
      },
      24
    );

    // Section 4: Safe two-step Reset button
    this.addPill(
      px + 64,
      py + 724,
      258,
      72,
      this.confirmReset ? '再点一次确认' : '重置学习进度',
      this.confirmReset ? 0xe85a4f : 0xead8b9,
      this.confirmReset ? 0xffffff : 0x7b4c32,
      () => {
        if (!this.confirmReset) {
          this.confirmReset = true;
          this.ctx.sfx.play('tap');
          this.renderPanel();
        } else {
          this.ctx.sfx.play('pop');
          this.ctx.resetAllSave();
          this.confirmReset = false;
          this.renderPanel();
        }
      },
      26
    );
  }

  private addSectionLabel(x: number, y: number, text: string): void {
    const t = new Text({
      text,
      style: new TextStyle({ fontFamily: FONT, fontSize: 32, fill: 0x7c5b40 }),
    });
    t.position.set(x, y);
    this.root.addChild(t);
  }

  private addPill(
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    bgColor: number,
    textColor: number,
    onClick: () => void,
    fontSize = 30
  ): void {
    const wrap = new Container();
    wrap.position.set(x, y);
    const g = new Graphics();
    g.roundRect(0, 6, w, h, 24).fill({ color: 0x5a3a22, alpha: 0.16 });
    g.roundRect(0, 0, w, h, 24).fill({ color: bgColor });
    wrap.addChild(g);

    const label = new Text({
      text,
      style: new TextStyle({ fontFamily: FONT, fontSize, fill: textColor }),
    });
    label.anchor.set(0.5);
    label.position.set(w / 2, h / 2);
    wrap.addChild(label);

    wrap.eventMode = 'static';
    wrap.cursor = 'pointer';
    wrap.on('pointerdown', onClick);
    this.root.addChild(wrap);
  }

  exit(): void {
    this.ctx.tweenMgr.cancelAll();
  }
}
