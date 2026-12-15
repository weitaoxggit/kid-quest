import Phaser from 'phaser';
import { loadSave, updateSave } from '@/games/kit/save';
import { playTts, preloadTts } from '@/games/kit/audio';

const W = 800;
const H = 600;

interface CardDef {
  starKey: string;
  emoji: string;
  title: string;
  color: number;
  scene: string;
  data?: Record<string, unknown>;
}

const CARDS: CardDef[] = [
  {
    starKey: 'pinyin-td',
    emoji: '🌻',
    title: '拼音保卫战',
    color: 0x22c55e,
    scene: 'GameScene',
    data: { levelId: '1-1' },
  },
  { starKey: 'memory', emoji: '🃏', title: '记忆翻牌', color: 0xf59e0b, scene: 'MemoryMatchScene' },
  { starKey: 'puzzle', emoji: '🧩', title: '图形拼图', color: 0x3b82f6, scene: 'ShapePuzzleScene' },
];

export class HubScene extends Phaser.Scene {
  private focusIndex = 0;
  private cardNodes: { node: Phaser.GameObjects.Container; def: CardDef }[] = [];
  private parentNode: Phaser.GameObjects.Container | null = null;
  private focusRing!: Phaser.GameObjects.Graphics;
  private modal: Phaser.GameObjects.Container | null = null;
  private resetArmed = false;

  constructor() {
    super({ key: 'HubScene' });
  }

  preload(): void {
    preloadTts(this, [
      'ui_welcome',
      'ui_pick_game',
      'ui_parent',
      'ui_back',
      'ui_correct',
      'ui_star',
    ]);
  }

  create(): void {
    // 场景可能被重复进入：先重置所有状态，避免旧引用累积
    this.focusIndex = 0;
    this.cardNodes = [];
    this.parentNode = null;
    this.modal = null;
    this.resetArmed = false;

    this.createBackground();
    this.createTitle();
    this.createCards();
    this.createParentButton();
    this.createFocusRing();
    this.bindKeyboard();

    this.time.delayedCall(500, () => playTts(this, 'ui_welcome'));
  }

  private createBackground(): void {
    const g = this.add.graphics();
    const bands = 6;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0x8fd8ff),
        Phaser.Display.Color.ValueToColor(0xeaf9ff),
        bands - 1,
        i
      );
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
      g.fillRect(0, (H * i) / bands, W, H / bands + 1);
      void t;
    }
    // 草地
    g.fillStyle(0x8bd17c, 1);
    g.fillRect(0, H - 120, W, 120);
    g.fillStyle(0x6fbf5f, 1);
    g.fillEllipse(W * 0.5, H - 120, W * 1.3, 90);

    // 云朵
    const cloud = (x: number, y: number, s: number) => {
      const cg = this.add.graphics();
      cg.fillStyle(0xffffff, 0.9);
      cg.fillCircle(0, 0, 26 * s);
      cg.fillCircle(30 * s, -8 * s, 20 * s);
      cg.fillCircle(-30 * s, -4 * s, 18 * s);
      cg.setPosition(x, y);
    };
    cloud(120, 90, 1);
    cloud(660, 130, 0.8);
    cloud(420, 60, 0.6);

    // 太阳
    const sun = this.add.graphics();
    sun.fillStyle(0xffd93d, 1);
    sun.fillCircle(0, 0, 34);
    sun.fillStyle(0xffe885, 1);
    sun.fillCircle(0, 0, 24);
    sun.setPosition(740, 150);
  }

  private createTitle(): void {
    this.add
      .text(W / 2, 66, '宝贝闯关', {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '54px',
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#7c3aed',
        strokeThickness: 10,
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 112, '学一学 · 玩一玩', {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '22px',
        color: '#475569',
      })
      .setOrigin(0.5);
  }

  private createCards(): void {
    const save = loadSave();
    const gap = 28;
    const cardW = 210;
    const cardH = 224;
    const total = CARDS.length * cardW + (CARDS.length - 1) * gap;
    const startX = W / 2 - total / 2 + cardW / 2;

    CARDS.forEach((def, i) => {
      const x = startX + i * (cardW + gap);
      const y = 330;
      const node = this.add.container(x, y);

      const g = this.add.graphics();
      g.fillStyle(0xffffff, 0.96);
      g.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 24);
      g.lineStyle(6, def.color, 1);
      g.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 24);
      node.add(g);

      node.add(this.add.text(0, -56, def.emoji, { fontSize: '72px' }).setOrigin(0.5));
      node.add(
        this.add
          .text(0, 34, def.title, {
            fontFamily: 'Microsoft YaHei, sans-serif',
            fontSize: '26px',
            color: '#1f2937',
            fontStyle: 'bold',
          })
          .setOrigin(0.5)
      );
      const stars = save.stars[def.starKey] ?? 0;
      node.add(
        this.add
          .text(0, 78, `⭐ ${stars}`, {
            fontFamily: 'Microsoft YaHei, sans-serif',
            fontSize: '22px',
            color: '#b45309',
          })
          .setOrigin(0.5)
      );

      node
        .setSize(cardW, cardH)
        .setInteractive(
          new Phaser.Geom.Rectangle(-cardW / 2, -cardH / 2, cardW, cardH),
          Phaser.Geom.Rectangle.Contains
        )
        .on('pointerover', () => node.setScale(1.04))
        .on('pointerout', () => node.setScale(1))
        .on('pointerdown', () => this.openCard(i));

      this.cardNodes.push({ node, def });
    });
  }

  private createParentButton(): void {
    const node = this.add.container(724, 34);
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 0.9);
    g.fillRoundedRect(-58, -20, 116, 40, 20);
    g.lineStyle(3, 0x94a3b8, 1);
    g.strokeRoundedRect(-58, -20, 116, 40, 20);
    node.add(g);
    node.add(
      this.add
        .text(0, 0, '👨‍👩‍👧 家长', {
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '16px',
          color: '#334155',
        })
        .setOrigin(0.5)
    );
    node
      .setSize(116, 40)
      .setInteractive(new Phaser.Geom.Rectangle(-58, -20, 116, 40), Phaser.Geom.Rectangle.Contains)
      .on('pointerdown', () => this.openParent());
    this.parentNode = node;
  }

  private createFocusRing(): void {
    this.focusRing = this.add.graphics();
    this.updateFocusRing();
  }

  private updateFocusRing(): void {
    this.focusRing.clear();
    if (this.focusIndex < this.cardNodes.length) {
      const { node } = this.cardNodes[this.focusIndex];
      this.focusRing.lineStyle(6, 0x7c3aed, 0.9);
      this.focusRing.strokeRoundedRect(node.x - 112, node.y - 119, 224, 238, 26);
    } else if (this.parentNode) {
      const n = this.parentNode;
      this.focusRing.lineStyle(5, 0x7c3aed, 0.9);
      this.focusRing.strokeRoundedRect(n.x - 62, n.y - 24, 124, 48, 24);
    }
  }

  private bindKeyboard(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    kb.removeAllListeners('keydown-LEFT');
    kb.removeAllListeners('keydown-RIGHT');
    kb.removeAllListeners('keydown-UP');
    kb.removeAllListeners('keydown-DOWN');
    kb.removeAllListeners('keydown-ENTER');
    kb.removeAllListeners('keydown-SPACE');
    kb.removeAllListeners('keydown-ESC');
    kb.on('keydown-LEFT', () => {
      if (this.modal) return;
      this.focusIndex = (this.focusIndex + 3) % 4;
      this.updateFocusRing();
    });
    kb.on('keydown-RIGHT', () => {
      if (this.modal) return;
      this.focusIndex = (this.focusIndex + 1) % 4;
      this.updateFocusRing();
    });
    kb.on('keydown-UP', () => {
      if (this.modal) return;
      this.focusIndex = 3;
      this.updateFocusRing();
    });
    kb.on('keydown-DOWN', () => {
      if (this.modal) return;
      if (this.focusIndex === 3) this.focusIndex = 0;
      this.updateFocusRing();
    });
    kb.on('keydown-ENTER', () => this.activateFocus());
    kb.on('keydown-SPACE', () => this.activateFocus());
    kb.on('keydown-ESC', () => {
      if (this.modal) this.closeParent();
    });
  }

  private activateFocus(): void {
    if (this.modal) return;
    if (this.focusIndex < this.cardNodes.length) this.openCard(this.focusIndex);
    else this.openParent();
  }

  private openCard(index: number): void {
    const def = this.cardNodes[index]?.def;
    if (!def) return;
    playTts(this, 'ui_pick_game');
    this.scene.start(def.scene, def.data ?? {});
  }

  private openParent(): void {
    if (this.modal) return;
    playTts(this, 'ui_parent');
    this.resetArmed = false;

    const modal = this.add.container(0, 0).setDepth(3000);
    const dim = this.add
      .rectangle(W / 2, H / 2, W, H, 0x0b1220, 0.6)
      .setInteractive()
      .on('pointerdown', () => this.closeParent());
    modal.add(dim);

    const panel = this.add.container(W / 2, H / 2);
    modal.add(panel);
    const g = this.add.graphics();
    g.fillStyle(0xfffdf5, 1);
    g.fillRoundedRect(-280, -220, 560, 440, 26);
    g.lineStyle(6, 0xf59e0b, 1);
    g.strokeRoundedRect(-280, -220, 560, 440, 26);
    panel.add(g);

    panel.add(
      this.add
        .text(0, -180, '家长设置', {
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '30px',
          color: '#92400e',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
    );

    const rows: Array<{
      label: string;
      value: () => string;
      onTap: () => void;
    }> = [
      {
        label: '难度',
        value: () => (loadSave().settings.level === 'senior' ? '大班' : '中班'),
        onTap: () => {
          updateSave((d) => {
            d.settings.level = d.settings.level === 'senior' ? 'middle' : 'senior';
          });
          this.refreshModal(modal);
        },
      },
      {
        label: '语音',
        value: () => (loadSave().settings.voiceOn ? '开' : '关'),
        onTap: () => {
          updateSave((d) => {
            d.settings.voiceOn = !d.settings.voiceOn;
          });
          this.refreshModal(modal);
        },
      },
      {
        label: '每天时长',
        value: () => `${loadSave().settings.dailyMinutes} 分钟`,
        onTap: () => {
          updateSave((d) => {
            const options = [10, 15, 20, 30];
            const i = options.indexOf(d.settings.dailyMinutes);
            d.settings.dailyMinutes = options[(i + 1) % options.length];
          });
          this.refreshModal(modal);
        },
      },
      {
        label: '重置星星',
        value: () => (this.resetArmed ? '再点一次确认' : '点击重置'),
        onTap: () => {
          if (!this.resetArmed) {
            this.resetArmed = true;
            this.refreshModal(modal);
            return;
          }
          updateSave((d) => {
            d.stars = {};
            d.wrongBook = [];
          });
          this.resetArmed = false;
          this.refreshModal(modal);
        },
      },
    ];

    rows.forEach((row, i) => {
      const y = -110 + i * 62;
      const rowNode = this.add.container(0, y);
      const rg = this.add.graphics();
      rg.fillStyle(0xffffff, 1);
      rg.fillRoundedRect(-240, -25, 480, 50, 14);
      rg.lineStyle(2, 0xe5e7eb, 1);
      rg.strokeRoundedRect(-240, -25, 480, 50, 14);
      rowNode.add(rg);
      rowNode.add(
        this.add
          .text(-220, 0, row.label, {
            fontFamily: 'Microsoft YaHei, sans-serif',
            fontSize: '22px',
            color: '#374151',
          })
          .setOrigin(0, 0.5)
      );
      const valueText = this.add
        .text(230, 0, row.value(), {
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '22px',
          color: '#7c3aed',
          fontStyle: 'bold',
        })
        .setOrigin(1, 0.5)
        .setName('value');
      rowNode.add(valueText);
      rowNode
        .setSize(480, 50)
        .setInteractive(
          new Phaser.Geom.Rectangle(-240, -25, 480, 50),
          Phaser.Geom.Rectangle.Contains
        )
        .on('pointerdown', row.onTap);
      panel.add(rowNode);
    });

    const close = this.add.container(0, 186);
    const cg = this.add.graphics();
    cg.fillStyle(0x7c3aed, 1);
    cg.fillRoundedRect(-90, -24, 180, 48, 24);
    close.add(cg);
    close.add(
      this.add
        .text(0, 0, '返回乐园', {
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '20px',
          color: '#ffffff',
        })
        .setOrigin(0.5)
    );
    close
      .setSize(180, 48)
      .setInteractive(new Phaser.Geom.Rectangle(-90, -24, 180, 48), Phaser.Geom.Rectangle.Contains)
      .on('pointerdown', () => this.closeParent());
    panel.add(close);

    this.modal = modal;
  }

  /** 模态框内数值刷新：重建最简单可靠 */
  private refreshModal(modal: Phaser.GameObjects.Container): void {
    if (!modal.active) return;
    this.closeParent(false);
    this.openParent();
  }

  private closeParent(playSound = true): void {
    if (!this.modal) return;
    if (playSound) playTts(this, 'ui_back');
    this.modal.destroy();
    this.modal = null;
  }
}
