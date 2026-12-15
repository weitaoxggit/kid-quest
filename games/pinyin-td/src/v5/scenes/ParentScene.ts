import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { FEED_ITEMS } from '../content/feedItems';
import { STICKER_CATALOG } from '../content/stickers';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import { AGE_PROFILES, type AgeBand } from '../core/Save';
import type { V5Scene } from '../core/SceneManager';
import { currentTier } from '../learn/Mastery';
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
    this.ctx.setBleed(0x4e7999, 0x4e7999);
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
      style: new TextStyle({ fontFamily: FONT, fontSize: 48, fill: 0x5a3a22, fontWeight: '700' }),
    });
    title.position.set(px + 64, py + 44);
    this.root.addChild(title);

    // Close button (top-right inside panel)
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

    // Section 2: Audio toggles
    this.addSectionLabel(px + 64, py + 330, '声音与音乐');
    this.addPill(
      px + 64,
      py + 388,
      368,
      78,
      this.ctx.save.soundOn ? '语音与音效：开' : '语音与音效：关',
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
      px + 456,
      py + 388,
      368,
      78,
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

    // Section 3: Learning Progress Snapshot (3 roomy progress cards, zero overlap)
    this.addSectionLabel(px + 64, py + 498, '学习进度概览');
    const tier = currentTier(FEED_ITEMS, this.ctx.save.mastery);
    const tierSummary = ([1, 2, 3] as const).map((t) => {
      const list = FEED_ITEMS.filter((i) => i.tier === t);
      const mastered = list.filter((i) => (this.ctx.save.mastery[i.id]?.box ?? 0) >= 2).length;
      return { t, mastered, total: list.length };
    });

    const names = ['档 1 · 听词识物', '档 2 · 声母饼干', '档 3 · 韵母饼干'];
    tierSummary.forEach((row, i) => {
      const cx = px + 64 + i * 392;
      const cy = py + 554;
      const cw = 368;
      const ch = 122;
      const isCurrent = row.t === tier;

      const box = new Graphics();
      box
        .roundRect(cx, cy, cw, ch, 24)
        .fill({ color: isCurrent ? 0xfff1cc : 0xf6ead2 })
        .stroke({ color: isCurrent ? 0xffa63d : 0xe4d2b0, width: isCurrent ? 4 : 2 });
      this.root.addChild(box);

      const heading = new Text({
        text: names[i]!,
        style: new TextStyle({
          fontFamily: FONT,
          fontSize: 28,
          fill: isCurrent ? 0xc85e16 : 0x5a3a22,
          fontWeight: '700',
        }),
      });
      heading.position.set(cx + 24, cy + 18);
      this.root.addChild(heading);

      const countTxt = new Text({
        text: `${row.mastered} / ${row.total}`,
        style: new TextStyle({ fontFamily: FONT, fontSize: 26, fill: 0x7b5c42, fontWeight: '700' }),
      });
      countTxt.anchor.set(1, 0);
      countTxt.position.set(cx + cw - 24, cy + 20);
      this.root.addChild(countTxt);

      // Visual mastery progress bar
      const ratio = row.total > 0 ? row.mastered / row.total : 0;
      const bar = new Graphics();
      bar.roundRect(cx + 24, cy + 74, cw - 48, 22, 11).fill({ color: 0xe6d6b8 });
      if (ratio > 0) {
        bar
          .roundRect(cx + 24, cy + 74, Math.max(22, (cw - 48) * ratio), 22, 11)
          .fill({ color: isCurrent ? 0xff9a3c : 0x62cc54 });
      }
      this.root.addChild(bar);
    });

    const stickerStat = new Text({
      text: `已收集贴纸：${this.ctx.save.stickers.length} / ${STICKER_CATALOG.length}`,
      style: new TextStyle({ fontFamily: FONT, fontSize: 28, fill: 0x7b5c42, fontWeight: '700' }),
    });
    stickerStat.position.set(px + 440, py + 746);
    this.root.addChild(stickerStat);

    // Section 4: Safe two-step Reset button
    this.addPill(
      px + 64,
      py + 724,
      340,
      72,
      this.confirmReset ? '再点一次确认清空' : '重置学习进度',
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
      }
    );
  }

  private addSectionLabel(x: number, y: number, text: string): void {
    const t = new Text({
      text,
      style: new TextStyle({ fontFamily: FONT, fontSize: 32, fill: 0x7c5b40, fontWeight: '700' }),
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
    onClick: () => void
  ): void {
    const wrap = new Container();
    wrap.position.set(x, y);
    const g = new Graphics();
    g.roundRect(0, 6, w, h, 24).fill({ color: 0x5a3a22, alpha: 0.16 });
    g.roundRect(0, 0, w, h, 24).fill({ color: bgColor });
    wrap.addChild(g);

    const label = new Text({
      text,
      style: new TextStyle({ fontFamily: FONT, fontSize: 30, fill: textColor, fontWeight: '700' }),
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
