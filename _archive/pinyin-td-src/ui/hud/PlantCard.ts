import Phaser from 'phaser';

export interface PlantCardConfig {
  id: string;
  name: string;
  cost: number;
  color: number;
  icon?: string;
}

/**
 * 植物选择卡片组件
 */
export class PlantCard extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private costText: Phaser.GameObjects.Text;
  private config: PlantCardConfig;
  private isAvailable: boolean = true;
  private cooldownOverlay: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    config: PlantCardConfig,
    onClick: (id: string, cost: number) => void
  ) {
    super(scene, x, y);
    this.config = config;

    // 背景
    this.bg = scene.add.graphics();
    this.drawBackground(0xfffdf5); // 奶油白卡片
    this.add(this.bg);

    // 植物图标（真实贴图）
    const iconKey = `plants/${config.id}`;
    const plantIcon = scene.add.image(0, -10, iconKey);
    plantIcon.setDisplaySize(50, 50);
    this.add(plantIcon);

    if (!scene.textures.exists(iconKey)) {
      console.warn(`Missing texture: ${iconKey}`);
      // 调试用：显示一个明显的红色方块表示资源缺失
      const debugRect = scene.add.rectangle(0, -10, 40, 40, 0xff0000, 0.8);
      this.add(debugRect);
    }

    // 阳光成本
    const sunIcon = scene.add.circle(-15, 25, 8, 0xffc02e);
    this.add(sunIcon);

    this.costText = scene.add.text(5, 25, config.cost.toString(), {
      fontSize: '14px',
      color: '#8a5b12',
      fontStyle: 'bold',
    });
    this.costText.setOrigin(0, 0.5);
    this.add(this.costText);

    // 冷却遮罩
    this.cooldownOverlay = scene.add.graphics();
    this.add(this.cooldownOverlay);

    // 交互
    const hitArea = new Phaser.Geom.Rectangle(-30, -40, 60, 80);
    this.setInteractive(hitArea, Phaser.Geom.Rectangle.Contains);
    if (this.input) this.input.cursor = 'pointer';

    this.on('pointerover', () => {
      if (this.isAvailable) {
        this.drawBackground(0xfff1d2);
        this.setScale(1.05);
      }
    });

    this.on('pointerout', () => {
      this.drawBackground(0xfffdf5);
      this.setScale(1.0);
    });

    this.on('pointerdown', () => {
      if (this.isAvailable) {
        this.setScale(0.95);
        onClick(this.config.id, this.config.cost);
      }
    });

    this.on('pointerup', () => {
      this.setScale(1.05);
    });

    scene.add.existing(this);
  }

  private drawBackground(color: number): void {
    this.bg.clear();
    this.bg.fillStyle(color, 0.97);
    this.bg.fillRoundedRect(-30, -40, 60, 80, 10);
    this.bg.lineStyle(2.6, 0xffc24b, 1);
    this.bg.strokeRoundedRect(-30, -40, 60, 80, 10);
    this.bg.fillStyle(0xffffff, 0.55);
    this.bg.fillRoundedRect(-26, -36, 52, 22, 8);
  }

  public setAffordable(canAfford: boolean): void {
    if (canAfford) {
      this.setAlpha(1);
      this.costText.setColor('#8a5b12');
    } else {
      this.setAlpha(0.55);
      this.costText.setColor('#d13b3b');
    }
  }

  public setCooldown(progress: number): void {
    this.cooldownOverlay.clear();
    if (progress > 0 && progress < 1) {
      this.cooldownOverlay.fillStyle(0x000000, 0.5);
      // 绘制扇形冷却效果
      this.cooldownOverlay.beginPath();
      this.cooldownOverlay.moveTo(0, -10);
      this.cooldownOverlay.arc(
        0,
        -10,
        30,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (1 - progress),
        false
      );
      this.cooldownOverlay.lineTo(0, -10);
      this.cooldownOverlay.closePath();
      this.cooldownOverlay.fillPath();
      this.isAvailable = false;
    } else {
      this.isAvailable = true;
    }
  }
}
