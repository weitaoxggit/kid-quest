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

    // Section 3: Learning Progress Snapshot
    this.addSectionLabel(px + 64, py + 506, '学习进度概览');
    const tier = currentTier(FEED_ITEMS, this.ctx.save.mastery);
    const tierSummary = ([1, 2, 3] as const).map((t) => {
      const list = FEED_ITEMS.filter((i) => i.tier === t);
      const mastered = list.filter((i) => (this.ctx.save.mastery[i.id]?.box ?? 0) >= 2).length;
      return { t, mastered, total: list.length };
    });

    const statsBox = new Graphics();
    statsBox.roundRect(px + 64, py + 564, pw - 128, 136, 28).fill({ color: 0xf7ebd2 });
    this.root.addChild(statsBox);

    const names = ['档1 听词识物', '档2 声母饼干', '档3 韵母饼干'];
    tierSummary.forEach((row, i) => {
      const label = new Text({
        text: `${names[i]}：已掌握 ${row.mastered}/${row.total}`,
        style: new TextStyle({
          fontFamily: FONT,
          fontSize: 30,
          fill: row.t === tier ? 0xd96b27 : 0x5a3a22,
          fontWeight: row.t === tier ? '700' : '400',
        }),
      });
      label.position.set(px + 96 + i * 380, py + 592);
      this.root.addChild(label);
    });

    const stickerStat = new Text({
      text: `当前推荐：第 ${tier} 档    ·    已收集贴纸：${this.ctx.save.stickers.length}/${STICKER_CATALOG.length}`,
      style: new TextStyle({ fontFamily: FONT, fontSize: 28, fill: 0x7b5c42 }),
    });
    stickerStat.position.set(px + 96, py + 646);
    this.root.addChild(stickerStat);

    // Section 4: Safe two-step Reset button
    this.addPill(
      px + 64,
      py + 732,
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
