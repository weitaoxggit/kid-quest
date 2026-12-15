import Phaser from 'phaser';
import { loadSave, addStars } from '@/games/kit/save';
import { playTts, preloadTts } from '@/games/kit/audio';

const W = 800;
const H = 600;

interface CardSpec {
  pairId: string;
  face: string;
  kind: 'emoji' | 'text';
  wordTts?: string;
}

interface CardNode {
  container: Phaser.GameObjects.Container;
  spec: CardSpec;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  revealed: boolean;
  matched: boolean;
}

const MIDDLE_PAIRS: Array<{ emoji: string; word: string; tts: string }> = [
  { emoji: '🍎', word: '苹果', tts: 'word_apple' },
  { emoji: '🍌', word: '香蕉', tts: 'word_banana' },
  { emoji: '🐱', word: '小猫', tts: 'word_cat' },
  { emoji: '🐶', word: '小狗', tts: 'word_dog' },
  { emoji: '🐰', word: '兔子', tts: 'word_rabbit' },
  { emoji: '🍇', word: '葡萄', tts: 'word_grape' },
];

const SENIOR_PAIRS: Array<{ emoji: string; word: string; tts: string }> = [
  ...MIDDLE_PAIRS,
  { emoji: '🐘', word: '大象', tts: 'word_elephant' },
  { emoji: '🐟', word: '小鱼', tts: 'word_fish' },
];

export class MemoryMatchScene extends Phaser.Scene {
  private cards: CardNode[] = [];
  private firstPick: CardNode | null = null;
  private lock = false;
  private matchedPairs = 0;
  private totalPairs = 0;
  private wordTtsByPair = new Map<string, string>();
  private boardLayer!: Phaser.GameObjects.Container;
  private cursor = 0;
  private cursorRing!: Phaser.GameObjects.Graphics;

  constructor() {
    super({ key: 'MemoryMatchScene' });
  }

  preload(): void {
    preloadTts(this, [
      'mem_intro',
      'mem_pair',
      'ui_star',
      'ui_back',
      'ui_correct',
      ...SENIOR_PAIRS.map((p) => p.tts),
    ]);
  }

  create(): void {
    // 场景可能被重复进入（再玩一局）：先重置状态
    this.cards = [];
    this.firstPick = null;
    this.lock = false;
    this.matchedPairs = 0;

    this.createBackground();
    this.add
      .text(W / 2, 52, '记忆翻牌', {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '42px',
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#b45309',
        strokeThickness: 8,
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 96, '翻开两张一样的卡片，配成一对（方向键 + 确认键也可以哦）', {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '18px',
        color: '#475569',
      })
      .setOrigin(0.5);

    this.createBackButton();
    this.buildDeck();
    this.cursor = 0;
    this.cursorRing = this.add.graphics().setDepth(50);
    this.drawCursor();
    this.bindKeys();
    this.time.delayedCall(400, () => playTts(this, 'mem_intro'));
  }

  /** TV 遥控/键盘：方向键移动焦点，确认键翻牌 */
  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    kb.removeAllListeners('keydown-LEFT');
    kb.removeAllListeners('keydown-RIGHT');
    kb.removeAllListeners('keydown-UP');
    kb.removeAllListeners('keydown-DOWN');
    kb.removeAllListeners('keydown-ENTER');
    kb.removeAllListeners('keydown-SPACE');
    kb.removeAllListeners('keydown-ESC');

    const cols = 4;
    const count = this.cards.length;
    kb.on('keydown-LEFT', () => this.setCursor(this.cursor - 1));
    kb.on('keydown-RIGHT', () => this.setCursor(this.cursor + 1));
    kb.on('keydown-UP', () => this.setCursor(this.cursor - cols));
    kb.on('keydown-DOWN', () => this.setCursor(this.cursor + cols));
    kb.on('keydown-ENTER', () => this.flipAt(this.cursor));
    kb.on('keydown-SPACE', () => this.flipAt(this.cursor));
    kb.on('keydown-ESC', () => {
      playTts(this, 'ui_back');
      this.game.events.emit('kidquest:home');
    });
    void count;
  }

  private setCursor(index: number): void {
    if (this.cards.length === 0) return;
    this.cursor = (index + this.cards.length) % this.cards.length;
    this.drawCursor();
  }

  private flipAt(index: number): void {
    const card = this.cards[index];
    if (!card) return;
    const size = card.container.getData('size') as number;
    this.pick(card, size);
  }

  private drawCursor(): void {
    if (!this.cursorRing) return;
    const card = this.cards[this.cursor];
    if (!card) {
      this.cursorRing.clear();
      return;
    }
    const size = card.container.getData('size') as number;
    this.cursorRing.clear();
    this.cursorRing.lineStyle(6, 0x7c3aed, 0.9);
    this.cursorRing.strokeRoundedRect(
      card.container.x - size / 2 - 6,
      card.container.y - size / 2 - 6,
      size + 12,
      size + 12,
      22
    );
  }

  private createBackground(): void {
    const g = this.add.graphics();
    g.fillStyle(0xfff7e8, 1);
    g.fillRect(0, 0, W, H);
    g.fillStyle(0xffe8c2, 1);
    g.fillEllipse(W / 2, H - 40, W * 1.4, 160);
  }

  private createBackButton(): void {
    const node = this.add.container(70, 40);
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 0.95);
    g.fillRoundedRect(-54, -20, 108, 40, 20);
    g.lineStyle(3, 0xd97706, 1);
    g.strokeRoundedRect(-54, -20, 108, 40, 20);
    node.add(g);
    node.add(
      this.add
        .text(0, 0, '← 返回', {
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '18px',
          color: '#92400e',
        })
        .setOrigin(0.5)
    );
    node
      .setSize(108, 40)
      .setInteractive(new Phaser.Geom.Rectangle(-54, -20, 108, 40), Phaser.Geom.Rectangle.Contains)
      .on('pointerdown', () => {
        playTts(this, 'ui_back');
        this.game.events.emit('kidquest:home');
      });
  }

  private buildDeck(): void {
    const level = loadSave().settings.level;
    const pairs = level === 'senior' ? SENIOR_PAIRS : MIDDLE_PAIRS;
    this.totalPairs = pairs.length;
    this.matchedPairs = 0;
    this.firstPick = null;
    this.lock = false;

    const deck: CardSpec[] = [];
    pairs.forEach((p, idx) => {
      const pairId = `pair-${idx}`;
      this.wordTtsByPair.set(pairId, p.tts);
      if (level === 'senior') {
        deck.push({ pairId, face: p.emoji, kind: 'emoji', wordTts: p.tts });
        deck.push({ pairId, face: p.word, kind: 'text', wordTts: p.tts });
      } else {
        deck.push({ pairId, face: p.emoji, kind: 'emoji', wordTts: p.tts });
        deck.push({ pairId, face: p.emoji, kind: 'emoji', wordTts: p.tts });
      }
    });

    // 洗牌
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    const cols = 4;
    const rows = Math.ceil(deck.length / cols);
    const cardSize = rows > 3 ? 118 : 132;
    const gap = 14;
    const startX = W / 2 - ((cols - 1) * (cardSize + gap)) / 2;
    const startY = 200;

    this.boardLayer = this.add.container(0, 0);
    deck.forEach((spec, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cardSize + gap);
      const y = startY + row * (cardSize + gap);
      this.cards.push(this.createCard(x, y, cardSize, spec));
    });

    // 调试/自动化钩子
    (window as any).__kidQuestMemory = {
      cards: this.cards.map((c) => ({
        pairId: c.spec.pairId,
        x: c.container.x,
        y: c.container.y,
      })),
      matchedCount: 0,
      totalPairs: this.totalPairs,
    };
  }

  private createCard(x: number, y: number, size: number, spec: CardSpec): CardNode {
    const container = this.add.container(x, y);
    const bg = this.add.graphics();
    container.add(bg);

    const label = this.add
      .text(0, 0, '?', {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '52px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    container.add(label);

    const card: CardNode = { container, spec, bg, label, revealed: false, matched: false };
    this.drawCard(card, size);

    container
      .setSize(size, size)
      .setInteractive(
        new Phaser.Geom.Rectangle(-size / 2, -size / 2, size, size),
        Phaser.Geom.Rectangle.Contains
      )
      .on('pointerover', () => {
        if (!card.revealed && !card.matched) container.setScale(1.06);
      })
      .on('pointerout', () => container.setScale(1))
      .on('pointerdown', () => {
        const idx = this.cards.findIndex((c) => c.container === container);
        if (idx >= 0) this.setCursor(idx);
        this.pick(card, size);
      });

    container.setData('size', size);
    this.boardLayer.add(container);
    return card;
  }

  private drawCard(card: CardNode, size: number): void {
    const g = card.bg;
    g.clear();
    if (card.matched) {
      g.fillStyle(0xdcfce7, 1);
      g.fillRoundedRect(-size / 2, -size / 2, size, size, 18);
      g.lineStyle(4, 0x22c55e, 1);
      g.strokeRoundedRect(-size / 2, -size / 2, size, size, 18);
    } else if (card.revealed) {
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(-size / 2, -size / 2, size, size, 18);
      g.lineStyle(4, 0x8b5cf6, 1);
      g.strokeRoundedRect(-size / 2, -size / 2, size, size, 18);
    } else {
      g.fillStyle(0xf59e0b, 1);
      g.fillRoundedRect(-size / 2, -size / 2, size, size, 18);
      g.lineStyle(4, 0xd97706, 1);
      g.strokeRoundedRect(-size / 2, -size / 2, size, size, 18);
    }

    if (card.revealed || card.matched) {
      card.label.setText(card.spec.face);
      card.label.setFontSize(card.spec.kind === 'emoji' ? 62 : 30);
      card.label.setColor('#1f2937');
    } else {
      card.label.setText('?');
      card.label.setFontSize(52);
      card.label.setColor('#ffffff');
    }
  }

  private pick(card: CardNode, size: number): void {
    if (this.lock || card.revealed || card.matched) return;

    card.revealed = true;
    card.container.setScale(1);
    if ((window as any).__kidQuestMemory) {
      (window as any).__kidQuestMemory.revealedCount = this.cards.filter(
        (c) => c.revealed || c.matched
      ).length;
    }
    this.tweens.add({
      targets: card.container,
      scaleX: 0.05,
      duration: 110,
      yoyo: true,
      ease: 'Sine.easeInOut',
      onYoyo: () => this.drawCard(card, size),
    });

    if (!this.firstPick) {
      this.firstPick = card;
      return;
    }

    const first = this.firstPick;
    this.firstPick = null;
    this.lock = true;

    if (first.spec.pairId === card.spec.pairId) {
      this.time.delayedCall(360, () => {
        first.matched = true;
        card.matched = true;
        this.drawCard(first, size);
        this.drawCard(card, size);
        this.matchedPairs++;
        const tts = this.wordTtsByPair.get(card.spec.pairId);
        playTts(this, 'ui_correct');
        if ((window as any).__kidQuestMemory) {
          (window as any).__kidQuestMemory.matchedCount = this.matchedPairs;
        }
        if (tts) this.time.delayedCall(500, () => playTts(this, tts));
        if (this.matchedPairs === this.totalPairs) this.time.delayedCall(800, () => this.complete());
        this.lock = false;
      });
    } else {
      this.time.delayedCall(900, () => {
        first.revealed = false;
        card.revealed = false;
        this.drawCard(first, first.container.getData('size') as number);
        this.drawCard(card, card.container.getData('size') as number);
        this.lock = false;
      });
    }
  }

  private complete(): void {
    addStars('memory', 3);
    playTts(this, 'ui_star');

    const overlay = this.add.container(0, 0).setDepth(1000);
    overlay.add(
      this.add.rectangle(W / 2, H / 2, W, H, 0x0b1220, 0.55).setInteractive()
    );
    const panel = this.add.container(W / 2, H / 2);
    overlay.add(panel);
    const g = this.add.graphics();
    g.fillStyle(0xfffdf5, 1);
    g.fillRoundedRect(-240, -160, 480, 320, 24);
    g.lineStyle(6, 0x22c55e, 1);
    g.strokeRoundedRect(-240, -160, 480, 320, 24);
    panel.add(g);
    panel.add(
      this.add
        .text(0, -96, '太棒啦！', {
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '36px',
          color: '#15803d',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
    );
    panel.add(this.add.text(0, -20, '⭐ +3', { fontSize: '44px' }).setOrigin(0.5));

    const mkBtn = (x: number, text: string, cb: () => void) => {
      const btn = this.add.container(x, 100);
      const bg = this.add.graphics();
      bg.fillStyle(0x22c55e, 1);
      bg.fillRoundedRect(-100, -26, 200, 52, 26);
      btn.add(bg);
      btn.add(
        this.add
          .text(0, 0, text, {
            fontFamily: 'Microsoft YaHei, sans-serif',
            fontSize: '20px',
            color: '#ffffff',
          })
          .setOrigin(0.5)
      );
      btn
        .setSize(200, 52)
        .setInteractive(new Phaser.Geom.Rectangle(-100, -26, 200, 52), Phaser.Geom.Rectangle.Contains)
        .on('pointerdown', cb);
      panel.add(btn);
    };
    mkBtn(-110, '再玩一局', () => this.scene.restart());
    mkBtn(110, '回乐园', () => this.scene.start('HubScene'));
  }
}
