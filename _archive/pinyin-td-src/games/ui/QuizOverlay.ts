import Phaser from 'phaser';
import type { QuizQuestion } from '@/games/content/questions';
import { playTts } from '@/games/kit/audio';
import { addWrong } from '@/games/kit/save';
import { asrAvailable, listenOnce } from '@/app/speech/asr';
import { bumpCombo, resetCombo } from '@/app/effects';
import { maybeReadAlong } from '@/app/guide/ReadAlong';
import { playQuestionVoice } from '@/app/voice';
import { BLEND_LABEL } from '@/app/speech/blends';

export type QuizDoneHandler = (correct: boolean) => void;

/**
 * 儿童答题叠层：大按钮、语音读题、答错可重试、两次后给提示并可跳过。
 * 用法：new QuizOverlay(scene, question, (correct) => {...})
 */
export class QuizOverlay extends Phaser.GameObjects.Container {
  private readonly question: QuizQuestion;
  private readonly onDone: QuizDoneHandler;
  private readonly hostScene: Phaser.Scene;

  private resolved = false;
  private wrongCount = 0;
  private optionNodes: Phaser.GameObjects.Container[] = [];
  private hitZones: Phaser.GameObjects.Zone[] = [];
  private hintLabel: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private skipLabel: Phaser.GameObjects.Text | null = null;
  private keyHandlers: Array<{ name: string; fn: () => void }> = [];
  private cardX = 400;
  private cardY = 294;
  private focusIndex = 0;
  private focusG: Phaser.GameObjects.Graphics | null = null;
  private optionPos: Array<{ x: number; y: number; w: number; h: number }> = [];
  /** DOM 命中层：让手势磁吸/停留也能选中答题选项 */
  private overlays: HTMLButtonElement[] = [];
  private overlayTimer = 0;
  private destroyed = false;

  constructor(scene: Phaser.Scene, question: QuizQuestion, onDone: QuizDoneHandler) {
    super(scene, 0, 0);
    this.hostScene = scene;
    this.question = question;
    this.onDone = onDone;

    scene.add.existing(this);
    // 注意：Ga 命中测试使用世界坐标，而 GameScene 相机有滚动，
    // 因此按相机滚动量定位（等价于固定在屏幕上），不要用 scrollFactor(0)。
    const cam = scene.cameras.main;
    this.setPosition(cam.scrollX, cam.scrollY);
    this.setDepth(2000);

    this.build();
    this.bindKeys();
    this.buildOverlays();
    scene.time.delayedCall(250, () => playQuestionVoice(question.speakId));
    // 题目念完后开麦：孩子直接读，读对就自动选中
    scene.time.delayedCall(2200, () => void this.startVoiceAnswer());
  }

  private async startVoiceAnswer(): Promise<void> {
    if (this.destroyed || this.resolved) return;
    const ok = await asrAvailable();
    if (!ok || this.destroyed || this.resolved) return;
    if (this.hintLabel) this.hintLabel.setText('🎤 我在听……读出来也可以');
    const res = await listenOnce(
      this.question.options.map((o) => o.label),
      6500
    );
    if (this.destroyed || this.resolved) return;
    if (res?.index != null) {
      this.choose(res.index);
      return;
    }
    if (this.hintLabel) this.hintLabel.setText('选一个，点一下 · 也可以读出来');
  }

  /**
   * 透明 DOM 命中层：手势光标只能吸附 DOM 元素，画布内绘制的按钮它看不见。
   * 每 200ms 同步一次位置，窗口/画布尺寸变化也能跟上。
   */
  private buildOverlays(): void {
    this.optionPos.forEach((p, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-hit';
      btn.dataset.gestureTarget = '';
      btn.setAttribute('aria-label', this.question.options[i]?.label ?? `选项 ${i + 1}`);
      btn.addEventListener('click', () => this.choose(i));
      document.body.appendChild(btn);
      this.overlays.push(btn);
    });
    this.syncOverlays();
    this.overlayTimer = window.setInterval(() => this.syncOverlays(), 200);
  }

  private syncOverlays(): void {
    if (this.destroyed) return;
    const rect = this.hostScene.game.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const cam = this.hostScene.cameras.main;
    const sx = rect.width / this.hostScene.scale.width;
    const sy = rect.height / this.hostScene.scale.height;
    this.overlays.forEach((el, i) => {
      const p = this.optionPos[i];
      if (!p) return;
      const wx = this.x + this.cardX + p.x;
      const wy = this.y + this.cardY + p.y;
      el.style.left = `${rect.left + (wx - cam.scrollX) * sx - (p.w * sx) / 2}px`;
      el.style.top = `${rect.top + (wy - cam.scrollY) * sy - (p.h * sy) / 2}px`;
      el.style.width = `${p.w * sx}px`;
      el.style.height = `${p.h * sy}px`;
    });
  }

  private removeOverlays(): void {
    window.clearInterval(this.overlayTimer);
    this.overlayTimer = 0;
    this.overlays.forEach((el) => el.remove());
    this.overlays = [];
  }

  private build(): void {
    const w = this.hostScene.scale.width;
    const h = this.hostScene.scale.height;

    // 半透明遮罩（阻断下层点击）
    const dim = this.hostScene.add
      .rectangle(w / 2, h / 2, w, h, 0x0b1220, 0.55)
      .setInteractive();
    this.add(dim);

    const card = this.hostScene.add.container(w / 2, h / 2 - 6);
    this.cardX = w / 2;
    this.cardY = h / 2 - 6;
    this.add(card);

    const bg = this.hostScene.add.graphics();
    bg.fillStyle(0xfff7e6, 1);
    bg.fillRoundedRect(-350, -215, 700, 430, 26);
    bg.lineStyle(6, 0xf59e0b, 1);
    bg.strokeRoundedRect(-350, -215, 700, 430, 26);
    card.add(bg);

    const prompt = this.hostScene.add
      .text(0, -178, this.question.prompt, {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '32px',
        color: '#6d28d9',
        fontStyle: 'bold',
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5);
    card.add(prompt);
    this.promptText = prompt;

    // 重听按钮
    const replay = this.hostScene.add.container(300, -184);
    const replayBg = this.hostScene.add.graphics();
    replayBg.fillStyle(0xfde68a, 1);
    replayBg.fillCircle(0, 0, 24);
    replay.add(replayBg);
    replay.add(
      this.hostScene.add.text(0, 0, '🔊', { fontSize: '26px' }).setOrigin(0.5)
    );
    replay
      .setSize(52, 52)
      .setInteractive(
        new Phaser.Geom.Rectangle(-26, -26, 52, 52),
        Phaser.Geom.Rectangle.Contains
      )
      .on('pointerdown', () => playQuestionVoice(this.question.speakId));
    card.add(replay);

    // 2×2 大按钮：手势横移距离短一半，捏合更容易命中
    const n = this.question.options.length;
    const cols = 2;
    const rows = Math.ceil(n / cols);
    const btnW = n === 2 ? 300 : 282;
    const btnH = n === 2 ? 184 : 148;
    const gapX = 26;
    const gapY = 16;
    const totalW = cols * btnW + (cols - 1) * gapX;
    const totalH = rows * btnH + (rows - 1) * gapY;
    const startX = -totalW / 2 + btnW / 2;
    const startY = -totalH / 2 + btnH / 2 + 8;

    this.question.options.forEach((opt, i) => {
      const x =
        n === 3 && i === 2 ? 0 : startX + (i % cols) * (btnW + gapX);
      const y = startY + Math.floor(i / cols) * (btnH + gapY);
      const node = this.hostScene.add.container(x, y);
      const g = this.hostScene.add.graphics();
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 20);
      g.lineStyle(4, 0xc4b5fd, 1);
      g.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 20);
      node.add(g);

      if (opt.emoji) {
        node.add(
          this.hostScene.add
            .text(-btnW * 0.2, 0, opt.emoji, { fontSize: '64px' })
            .setOrigin(0.5)
        );
        node.add(
          this.hostScene.add
            .text(btnW * 0.22, 0, opt.label, {
              fontFamily: 'Microsoft YaHei, sans-serif',
              fontSize: '28px',
              color: '#1f2937',
              wordWrap: { width: btnW * 0.5 },
            })
            .setOrigin(0.5)
        );
      } else {
        node.add(
          this.hostScene.add
            .text(0, 0, opt.label, {
              fontFamily: 'Microsoft YaHei, sans-serif',
              fontSize: '96px',
              color: '#111827',
              fontStyle: 'bold',
            })
            .setOrigin(0.5)
        );
      }

      node
        .setSize(btnW, btnH)
        .on('pointerover', () => node.setScale(1.04))
        .on('pointerout', () => node.setScale(1));

      card.add(node);
      this.optionNodes.push(node);
      this.optionPos.push({ x, y, w: btnW, h: btnH });

      // 顶层命中区（避免容器嵌套导致遮罩抢走点击；与画面同步定位）
      const zone = this.hostScene.add
        .zone(this.x + this.cardX + x, this.y + this.cardY + y, btnW, btnH)
        .setOrigin(0.5)
        .setDepth(2100)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => {
        node.setScale(1.04);
        this.setFocus(i);
      });
      zone.on('pointerout', () => node.setScale(1));
      zone.on('pointerdown', () => this.choose(i));
      this.hitZones.push(zone);
    });

    // TV 遥控焦点框
    this.focusG = this.hostScene.add.graphics();
    card.add(this.focusG);
    this.setFocus(0);

    this.hintLabel = this.hostScene.add
      .text(0, 178, '选一个，点一下', {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '18px',
        color: '#92400e',
      })
      .setOrigin(0.5);
    card.add(this.hintLabel);

    // 调试/自动化钩子：记录实际世界坐标，便于 E2E 校验
    (window as any).__kidQuestQuizUI = {
      scrollX: this.hostScene.cameras.main.scrollX,
      scrollY: this.hostScene.cameras.main.scrollY,
      cardX: card.x,
      cardY: card.y,
      options: this.optionNodes.map((node) => ({
        x: node.x,
        y: node.y,
        w: node.width,
        h: node.height,
      })),
    };

    // 入场动画
    card.setScale(0.85);
    card.setAlpha(0);
    this.hostScene.tweens.add({
      targets: card,
      scale: 1,
      alpha: 1,
      duration: 260,
      ease: 'Back.easeOut',
    });
  }

  private setFocus(index: number): void {
    if (!this.focusG || this.optionPos.length === 0) return;
    this.focusIndex = Phaser.Math.Clamp(index, 0, this.optionPos.length - 1);
    const p = this.optionPos[this.focusIndex];
    this.focusG.clear();
    this.focusG.lineStyle(8, 0x7c3aed, 0.9);
    this.focusG.strokeRoundedRect(p.x - p.w / 2 - 6, p.y - p.h / 2 - 6, p.w + 12, p.h + 12, 24);
  }

  private bindKeys(): void {
    const kb = this.hostScene.input.keyboard;
    if (!kb) return;
    const on = (name: string, fn: () => void) => {
      kb.on(name, fn);
      this.keyHandlers.push({ name, fn });
    };
    on('keydown-ONE', () => this.choose(0));
    on('keydown-TWO', () => this.choose(1));
    on('keydown-THREE', () => this.choose(2));
    // TV 遥控：方向键移动焦点，确认键作答
    on('keydown-LEFT', () => this.setFocus(this.focusIndex - 1));
    on('keydown-RIGHT', () => this.setFocus(this.focusIndex + 1));
    on('keydown-UP', () => this.setFocus(this.focusIndex - 1));
    on('keydown-DOWN', () => this.setFocus(this.focusIndex + 1));
    on('keydown-ENTER', () => this.choose(this.focusIndex));
    on('keydown-SPACE', () => this.choose(this.focusIndex));
  }

  private choose(index: number): void {
    if (this.resolved) return;
    if (index === this.question.answer) {
      this.resolved = true;
      bumpCombo();
      playTts(this.hostScene, 'ui_correct');
      // 拼读题：答对时把 b + a = ba 合成结果亮出来
      const blend = BLEND_LABEL[this.question.speakId];
      if (blend && this.promptText) {
        this.promptText.setText(`${blend.initial} + ${blend.final} = ${blend.syllable}`);
        this.hostScene.tweens.add({
          targets: this.promptText,
          scale: 1.18,
          duration: 200,
          yoyo: true,
        });
      }
      const node = this.optionNodes[index];
      if (node) {
        const g = node.getAt(0) as Phaser.GameObjects.Graphics;
        g.clear();
        g.fillStyle(0xdcfce7, 1);
        g.fillRoundedRect(-node.width / 2, -node.height / 2, node.width, node.height, 20);
        g.lineStyle(6, 0x22c55e, 1);
        g.strokeRoundedRect(-node.width / 2, -node.height / 2, node.width, node.height, 20);
        this.hostScene.tweens.add({
          targets: node,
          scale: 1.18,
          duration: 140,
          yoyo: true,
          repeat: 1,
        });
      }
      this.hostScene.time.delayedCall(780, () => {
        const label = this.question.options[this.question.answer]?.label ?? '';
        // 答对后跟读一次：把选择变成开口
        maybeReadAlong(label, () => this.finish(true));
      });
    } else {
      this.wrongCount++;
      resetCombo();
      addWrong(this.question.id);
      playTts(this.hostScene, 'ui_wrong');
      const node = this.optionNodes[index];
      if (node) {
        this.hostScene.tweens.add({
          targets: node,
          x: node.x + 10,
          duration: 60,
          yoyo: true,
          repeat: 3,
          ease: 'Sine.easeInOut',
        });
      }
      if (this.wrongCount >= 2) this.showHint();
    }
  }

  private showHint(): void {
    if (!this.hintLabel || this.skipLabel) return;
    this.hintLabel.setText('是这个哦，听一听～');
    // 再念一遍正确读音，让孩子把"形状"和"声音"对上
    this.hostScene.time.delayedCall(320, () => playQuestionVoice(this.question.speakId));
    const correct = this.optionNodes[this.question.answer];
    if (correct) {
      this.hostScene.tweens.add({
        targets: correct,
        scale: 1.08,
        duration: 380,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    this.skipLabel = this.hostScene.add
      .text(0, 208, '先跳过，下次再答 →', {
        fontFamily: 'Microsoft YaHei, sans-serif',
        fontSize: '18px',
        color: '#64748b',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.finish(false));
    this.add(this.skipLabel);
  }

  private finish(correct: boolean): void {
    this.removeKeys();
    this.destroy();
    this.onDone(correct);
  }

  private removeKeys(): void {
    const kb = this.hostScene.input.keyboard;
    if (!kb) return;
    for (const { name, fn } of this.keyHandlers) kb.off(name, fn);
    this.keyHandlers = [];
  }

  public destroy(fromScene?: boolean): void {
    this.destroyed = true;
    this.removeOverlays();
    this.removeKeys();
    this.hitZones.forEach((z) => z.destroy());
    this.hitZones = [];
    super.destroy(fromScene);
  }
}
