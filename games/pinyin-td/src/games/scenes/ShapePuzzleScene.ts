import Phaser from 'phaser';
import { loadSave, addStars } from '@/games/kit/save';
import { playTts, preloadTts } from '@/games/kit/audio';

const W = 800;
const H = 600;
const BOARD_SIZE = 300;
const BOARD_CX = 400;
const BOARD_CY = 258;

export class ShapePuzzleScene extends Phaser.Scene {
  private grid = 2;
  private pieces: Phaser.GameObjects.Image[] = [];
  private lockedCount = 0;
  private totalPieces = 0;
  private title = '';
  private selected = 0;
  private holding = false;
  private cursorRing!: Phaser.GameObjects.Graphics;

  constructor() {
    super({ key: 'ShapePuzzleScene' });
  }

  preload(): void {
    preloadTts(this, ['puz_title', 'puz_intro', 'puz_done', 'ui_star', 'ui_back']);
  }

  create(): void {
    this.grid = loadSave().settings.level === 'senior' ? 3 : 2;
    this.lockedCount = 0;
    this.pieces = [];
    this.title = '图形拼图';

    this.createBackground();
    this.paintMasterpiece();
    this.createBoard();
    this.createPieces();
    this.createHud();

    this.selected = 0;
    this.holding = false;
    this.cursorRing = this.add.graphics().setDepth(60);
    this.updateRing();
    this.bindKeys();

    this.time.delayedCall(400, () => playTts(this, 'puz_intro'));
  }

  /** TV 遥控/键盘：方向键选择与移动，确认键拾取/放下 */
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

    const move = (dx: number, dy: number) => {
      const piece = this.pieces[this.selected];
      if (!piece || piece.getData('locked')) return;
      piece.x += dx;
      piece.y += dy;
      this.updateRing();
    };
    kb.on('keydown-LEFT', () => (this.holding ? move(-30, 0) : this.selectPiece(-1)));
    kb.on('keydown-RIGHT', () => (this.holding ? move(30, 0) : this.selectPiece(1)));
    kb.on('keydown-UP', () => (this.holding ? move(0, -30) : this.selectPiece(-1)));
    kb.on('keydown-DOWN', () => (this.holding ? move(0, 30) : this.selectPiece(1)));
    kb.on('keydown-ENTER', () => this.toggleGrab());
    kb.on('keydown-SPACE', () => this.toggleGrab());
    kb.on('keydown-ESC', () => {
      playTts(this, 'ui_back');
      this.game.events.emit('kidquest:home');
    });
  }

  private selectPiece(dir: number): void {
    if (this.pieces.length === 0) return;
    for (let i = 0; i < this.pieces.length; i++) {
      this.selected = (this.selected + dir + this.pieces.length) % this.pieces.length;
      if (!this.pieces[this.selected].getData('locked')) break;
    }
    this.updateRing();
  }

  private toggleGrab(): void {
    const piece = this.pieces[this.selected];
    if (!piece || piece.getData('locked')) return;
    if (!this.holding) {
      this.holding = true;
      piece.setDepth(30);
      this.updateRing();
      return;
    }
    this.holding = false;
    const snapped = this.trySnap(piece);
    if (snapped) {
      this.selectPiece(1);
      this.updateRing();
    }
  }

  private updateRing(): void {
    if (!this.cursorRing) return;
    const piece = this.pieces[this.selected];
    this.cursorRing.clear();
    if (!piece) return;
    const half = piece.displayWidth / 2 + 6;
    this.cursorRing.lineStyle(this.holding ? 7 : 5, this.holding ? 0x22c55e : 0x7c3aed, 0.95);
    this.cursorRing.strokeRect(piece.x - half, piece.y - half, half * 2, half * 2);

    // 实时状态供自动化/调试使用
    const hook = (window as any).__kidQuestPuzzle;
    if (hook) {
      hook.selected = this.selected;
      hook.holding = this.holding;
      hook.pieces = this.pieces.map((p) => ({
        x: p.x,
        y: p.y,
        locked: !!p.getData('locked'),
        slotX: p.getData('slotX'),
        slotY: p.getData('slotY'),
      }));
    }
  }

  private createBackground(): void {
    const g = this.add.graphics();
    g.fillStyle(0xeaf4ff, 1);
    g.fillRect(0, 0, W, H);
    g.fillStyle(0xd7ecff, 1);
    g.fillEllipse(W / 2, H - 60, W * 1.5, 180);
  }

  private createHud(): void {
    this.add
      .text(W / 2, 50, this.title, {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '42px',
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#2563eb',
        strokeThickness: 8,
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 82, '拖动小图块拼回原处（遥控：方向键选择/移动，确认键拾取/放下）', {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '16px',
        color: '#475569',
      })
      .setOrigin(0.5);

    const back = this.add.container(70, 40);
    const bg = this.add.graphics();
    bg.fillStyle(0xffffff, 0.95);
    bg.fillRoundedRect(-54, -20, 108, 40, 20);
    bg.lineStyle(3, 0x2563eb, 1);
    bg.strokeRoundedRect(-54, -20, 108, 40, 20);
    back.add(bg);
    back.add(
      this.add
        .text(0, 0, '← 返回', {
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '18px',
          color: '#1e40af',
        })
        .setOrigin(0.5)
    );
    back
      .setSize(108, 40)
      .setInteractive(new Phaser.Geom.Rectangle(-54, -20, 108, 40), Phaser.Geom.Rectangle.Contains)
      .on('pointerdown', () => {
        playTts(this, 'ui_back');
        this.game.events.emit('kidquest:home');
      });
  }

  /** 用 Canvas 画一张 Q 版风景图，切成拼图块（无需外部素材） */
  private paintMasterpiece(): void {
    const size = 480;
    const tex = this.textures.createCanvas('puzzle-source', size, size);
    if (!tex) return;
    const ctx = tex.getContext();

    const sky = ctx.createLinearGradient(0, 0, 0, size);
    sky.addColorStop(0, '#b3e5ff');
    sky.addColorStop(1, '#eef9ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size, size);

    // 太阳
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath();
    ctx.arc(392, 82, 46, 0, Math.PI * 2);
    ctx.fill();

    // 云
    ctx.fillStyle = '#ffffff';
    const cloud = (x: number, y: number, r: number) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.arc(x + r * 0.9, y - r * 0.3, r * 0.75, 0, Math.PI * 2);
      ctx.arc(x - r * 0.9, y - r * 0.2, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    };
    cloud(120, 90, 26);
    cloud(300, 60, 18);

    // 草地与山丘
    ctx.fillStyle = '#8bd17c';
    ctx.beginPath();
    ctx.ellipse(120, 470, 220, 120, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6fbf5f';
    ctx.beginPath();
    ctx.ellipse(400, 490, 240, 140, 0, 0, Math.PI * 2);
    ctx.fill();

    // 房子
    ctx.fillStyle = '#f7b267';
    ctx.fillRect(170, 300, 140, 110);
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(158, 302);
    ctx.lineTo(240, 242);
    ctx.lineTo(322, 302);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8d5524';
    ctx.fillRect(222, 344, 36, 66);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(262, 320, 34, 30);

    // 树
    ctx.fillStyle = '#8d5524';
    ctx.fillRect(78, 330, 20, 80);
    ctx.fillStyle = '#4caf50';
    ctx.beginPath();
    ctx.arc(88, 310, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#66bb6a';
    ctx.beginPath();
    ctx.arc(112, 290, 36, 0, Math.PI * 2);
    ctx.fill();

    // 小花
    ctx.fillStyle = '#f06292';
    ctx.beginPath();
    ctx.arc(360, 400, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(400, 430, 8, 0, Math.PI * 2);
    ctx.fill();

    tex.refresh();
  }

  private createBoard(): void {
    const boardX = BOARD_CX - BOARD_SIZE / 2;
    const boardY = BOARD_CY - BOARD_SIZE / 2;
    const cell = BOARD_SIZE / this.grid;

    const g = this.add.graphics();
    g.fillStyle(0xffffff, 0.55);
    g.fillRoundedRect(boardX - 12, boardY - 12, BOARD_SIZE + 24, BOARD_SIZE + 24, 18);
    g.lineStyle(4, 0x93c5fd, 1);
    g.strokeRoundedRect(boardX - 12, boardY - 12, BOARD_SIZE + 24, BOARD_SIZE + 24, 18);

    for (let r = 0; r < this.grid; r++) {
      for (let c = 0; c < this.grid; c++) {
        g.lineStyle(2, 0xbfdbfe, 1);
        g.strokeRect(boardX + c * cell, boardY + r * cell, cell, cell);
      }
    }
  }

  private createPieces(): void {
    const source = this.textures.get('puzzle-source').getSourceImage() as HTMLCanvasElement;
    const grid = this.grid;
    const cell = BOARD_SIZE / grid;
    const srcPiece = source.width / grid;
    const boardX = BOARD_CX - BOARD_SIZE / 2;
    const boardY = BOARD_CY - BOARD_SIZE / 2;

    this.totalPieces = grid * grid;

    const slots: Array<{ x: number; y: number }> = [];
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        slots.push({ x: boardX + c * cell + cell / 2, y: boardY + r * cell + cell / 2 });
      }
    }

    slots.forEach((slot, i) => {
      const r = Math.floor(i / grid);
      const c = i % grid;
      const key = `pz-${r}-${c}`;
      if (!this.textures.exists(key)) {
        const t = this.textures.createCanvas(key, cell, cell);
        if (t) {
          t.getContext().drawImage(
            source,
            c * srcPiece,
            r * srcPiece,
            srcPiece,
            srcPiece,
            0,
            0,
            cell,
            cell
          );
          t.refresh();
        }
      }

      const idx = i;
      let startX: number;
      let startY: number;
      if (grid === 2) {
        // 2x2：一排 4 块，尺寸 150
        startX = 110 + idx * 165;
        startY = 520;
      } else {
        // 3x3：两排（5 + 4），尺寸 100
        const trayCol = idx % 5;
        const trayRow = Math.floor(idx / 5);
        startX = 90 + trayCol * 155;
        startY = 455 + trayRow * 95;
      }

      const piece = this.add.image(startX, startY, key);
      piece.setDisplaySize(cell, cell);
      piece.setData('slotX', slot.x);
      piece.setData('slotY', slot.y);
      piece.setData('locked', false);
      piece.setDepth(10);
      piece.setInteractive({ draggable: true, useHandCursor: true });

      this.input.setDraggable(piece);
      piece.on('drag', (_p: Phaser.Input.Pointer, dragX: number, dragY: number) => {
        if (piece.getData('locked')) return;
        piece.setPosition(dragX, dragY);
        piece.setDepth(20);
      });
      piece.on('dragend', () => {
        this.trySnap(piece);
      });

      this.pieces.push(piece);
    });

    // 调试/自动化钩子
    (window as any).__kidQuestPuzzle = {
      pieces: this.pieces.map((p) => ({
        x: p.x,
        y: p.y,
        slotX: p.getData('slotX'),
        slotY: p.getData('slotY'),
      })),
      lockedCount: 0,
      totalPieces: this.totalPieces,
      grid,
    };
  }

  /** 若拼图块靠近目标槽位则吸附锁定（鼠标拖拽与遥控放下共用） */
  private trySnap(piece: Phaser.GameObjects.Image): boolean {
    if (piece.getData('locked')) return false;
    const dx = piece.x - (piece.getData('slotX') as number);
    const dy = piece.y - (piece.getData('slotY') as number);
    if (Math.hypot(dx, dy) >= 52) {
      piece.setDepth(10);
      return false;
    }
    piece.setPosition(piece.getData('slotX') as number, piece.getData('slotY') as number);
    piece.setData('locked', true);
    piece.disableInteractive();
    piece.setDepth(5);
    this.tweens.add({
      targets: piece,
      scale: { from: piece.scale * 1.08, to: piece.scale },
      duration: 180,
      ease: 'Back.easeOut',
    });
    this.lockedCount++;
    if ((window as any).__kidQuestPuzzle) {
      (window as any).__kidQuestPuzzle.lockedCount = this.lockedCount;
    }
    if (this.lockedCount === this.totalPieces) {
      this.time.delayedCall(300, () => this.complete());
    }
    return true;
  }

  private complete(): void {
    addStars('puzzle', 3);
    playTts(this, 'puz_done');

    const overlay = this.add.container(0, 0).setDepth(1000);
    overlay.add(this.add.rectangle(W / 2, H / 2, W, H, 0x0b1220, 0.5).setInteractive());
    const panel = this.add.container(W / 2, H / 2);
    overlay.add(panel);
    const g = this.add.graphics();
    g.fillStyle(0xfffdf5, 1);
    g.fillRoundedRect(-240, -160, 480, 320, 24);
    g.lineStyle(6, 0x2563eb, 1);
    g.strokeRoundedRect(-240, -160, 480, 320, 24);
    panel.add(g);
    panel.add(
      this.add
        .text(0, -96, '拼好啦！', {
          fontFamily: 'Microsoft YaHei, sans-serif',
          fontSize: '36px',
          color: '#1e40af',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
    );
    panel.add(this.add.text(0, -20, '⭐ +3', { fontSize: '44px' }).setOrigin(0.5));

    const mkBtn = (x: number, text: string, cb: () => void) => {
      const btn = this.add.container(x, 100);
      const bg = this.add.graphics();
      bg.fillStyle(0x2563eb, 1);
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
    mkBtn(-110, '再拼一次', () => this.scene.restart());
    mkBtn(110, '回乐园', () => this.scene.start('HubScene'));
  }
}
