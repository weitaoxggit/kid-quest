import { BaseScene } from './BaseScene';
import { Logger } from '@game/utils/Logger';
import { GridSystem } from '@systems/GridSystem';
import { EconomySystem } from '@systems/EconomySystem';
import { WaveSystem } from '@systems/WaveSystem';
import { CombatSystem } from '@systems/CombatSystem';
import { PlantFactory } from '@entities/plants/PlantFactory';
import { ZombieFactory } from '@entities/zombies/ZombieFactory';
import { Pea, SnowPea } from '@entities/projectiles/Projectile';
import {
  GRID_CONFIG,
  GameEvents,
  ECONOMY_CONFIG,
  EntityState,
} from '@/types/index';
import { plantConfigs, zombieConfigs } from '@data/plants/plantConfigs';
import type { LevelConfig } from '@/types/config';
import { Plant } from '@entities/plants/Plant';
import { Zombie } from '@entities/zombies/Zombie';
import { AudioManager } from '@managers/AudioManager';

/** 手势模式：屏幕顶部这一比例映射到 HUD（植物卡/铲子/暂停） */
const GESTURE_HUD_RATIO = 0.16;
import { SoundEffect, BackgroundMusic } from '@config/AudioConfig';
import { ProjectilePool } from '@game/utils/ObjectPool';
import { SunDisplay } from '@ui/hud/SunDisplay';
import { PlantSelector } from '@ui/hud/PlantSelector';
import { ProgressBar } from '@ui/hud/ProgressBar';
import { SeedPicker } from '@ui/hud/SeedPicker';
import { GameButton } from '@ui/components/GameButton';
import { QuizOverlay } from '@/games/ui/QuizOverlay';
import {
  questionsForLevel,
  ALL_SPEAK_IDS,
  type QuizQuestion,
} from '@/games/content/questions';
import { loadSave } from '@/games/kit/save';
import { preloadTts } from '@/games/kit/audio';

/**
 * 游戏场景
 * 主游戏战斗场景
 */
export class GameScene extends BaseScene {
  private readonly gameEventListeners: Array<{
    event: string;
    handler: (...args: any[]) => void;
  }> = [];

  public gridSystem!: GridSystem;
  public economySystem!: EconomySystem;
  public waveSystem!: WaveSystem;
  public combatSystem!: CombatSystem;
  public spine: any;

  private plantFactory!: PlantFactory;
  private zombieFactory!: ZombieFactory;
  private projectilePool!: ProjectilePool;
  private audioManager!: AudioManager;

  private gameContainer: Phaser.GameObjects.Container | null = null;
  private plantLayer: Phaser.Physics.Arcade.StaticGroup | null = null;
  private zombieLayer: Phaser.Physics.Arcade.Group | null = null;
  private projectileLayer: Phaser.Physics.Arcade.Group | null = null;
  private uiLayer: Phaser.GameObjects.Container | null = null;

  private plants: Map<string, Plant> = new Map();
  private platforms: Map<string, Plant> = new Map(); // 专门存储睡莲等平台
  private zombies: Zombie[] = [];
  public zombiesByRow: Map<number, any[]> = new Map();
  private projectilesByRow: Map<number, any[]> = new Map();
  private lawnMowers: Phaser.GameObjects.Container[] = [];
  private activeMowerRows: Set<number> = new Set();
  private selectedPlant: string | null = null;
  private selectedPlantCost: number = 0;
  private isPaused: boolean = false;
  // 遥控/键盘的格子光标
  private kbRow = 2;
  private kbCol = 4;
  private kbCursor: Phaser.GameObjects.Graphics | null = null;
  // 手势吸附的格子（孩子只需把高亮移到目标，不必精确点）
  private gestureCell: { row: number; col: number } | null = null;
  private gestureG: Phaser.GameObjects.Graphics | null = null;
  private gestureScrollTarget = 0;
  private isGameOver: boolean = false;

  private plantPreview: Phaser.GameObjects.Container | null = null;
  private sunDisplayComp!: SunDisplay;
  private plantSelectorComp!: PlantSelector;
  private progressBarComp!: ProgressBar;

  private currentLevelId: string = '1-1';
  private levelData: LevelConfig | null = null;

  // 教育化：答题流程
  private quizActive: boolean = false;
  private quizQueue: QuizQuestion[] = [];
  private quizLoop: Phaser.Time.TimerEvent | null = null;
  private rescueTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data: { levelId?: string }): void {
    super.init(data);
    if (data.levelId) this.currentLevelId = data.levelId;
  }

  protected onInit(): void {
    this.audioManager = this.game.registry.get('audioManager') as AudioManager;
    if (!this.audioManager) this.audioManager = new AudioManager(this);
  }

  protected onPreload(): void {
    this.load.json('levelsData', 'assets/data/compiled/levels.json');
    preloadTts(this, [...ALL_SPEAK_IDS, 'ui_correct', 'ui_wrong', 'ui_star']);
    this.createProjectileTextures();
  }

  private createProjectileTextures(): void {
    if (this.textures.exists('pea')) return;
    const g = this.make.graphics({ fillStyle: { color: 0x4ade80 } }, false);
    g.fillCircle(10, 10, 8).generateTexture('pea', 20, 20);
    g.clear()
      .fillStyle(0xaaddff)
      .fillCircle(10, 10, 8)
      .generateTexture('snow_pea', 20, 20);
    g.destroy();
  }

  protected onCreate(): void {
    const allLevels = this.cache.json.get('levelsData');
    this.levelData = allLevels ? allLevels[this.currentLevelId] : null;

    this.createLayers();
    this.initializeSystems();

    // 初始化地形与分路数据结构
    for (let i = 0; i < GRID_CONFIG.ROWS; i++) {
      this.zombiesByRow.set(i, []);
      this.projectilesByRow.set(i, []);
    }

    if (this.levelData) {
      this.gridSystem.initializeGrid(this.levelData.background);
    }

    // 设置摄像机边界，这对于正确的坐标映射至关重要
    this.cameras.main.setBounds(0, 0, 1400, 600);

    this.createGridVisuals();
    this.initializeFactories();
    this.createUI();
    this.setupEventListeners();
    this.setupCollisions();
    this.setupDebugCommands();
    this.startGame();
    this.transitionIn(300);
  }

  protected onUpdate(time: number, delta: number): void {
    if (this.isPaused || this.isGameOver) return;

    // 清空分路缓存
    this.zombiesByRow.forEach((arr) => (arr.length = 0));
    this.projectilesByRow.forEach((arr) => (arr.length = 0));

    this.economySystem.update(delta);
    this.waveSystem.update(delta);
    this.combatSystem.update(delta);

    this.plants.forEach((p) => p.active && p.update(time, delta));
    this.platforms.forEach((p) => p.active && p.update(time, delta));

    this.zombies = this.zombies.filter((z) => {
      if (z.active && z.isZombieAlive()) {
        z.update(time, delta);
        // 填充到对应的路
        this.zombiesByRow.get(z.getRow())?.push(z);
        return true;
      }
      return false;
    });

    this.projectileLayer?.children.iterate((c: any) => {
      if (c.active && c.update) {
        // 先记旧位置，再移动：下一帧用「旧→新」线段做碰撞
        (c as { __prevX?: number }).__prevX = c.x;
        c.update();
        this.projectilesByRow.get(c.getRow())?.push(c);
      }
      return true;
    });

    this.updatePlantPreview();

    // 手势高亮格子时，相机平滑跟随，保证 9 列里靠右的格子也能看到
    if (this.gestureCell) {
      const cam = this.cameras.main;
      if (Math.abs(cam.scrollX - this.gestureScrollTarget) > 0.6) {
        cam.scrollX = Phaser.Math.Linear(cam.scrollX, this.gestureScrollTarget, 0.16);
        this.drawGestureCell();
      }
    }

    // 执行分路碰撞检测
    this.handleLaneCollisions();

    // 调试/自动化：观察战斗是否在推进（每 32 帧一次，避免 GC 压力）
    if ((this.game.loop.frame & 31) === 0) {
      (window as any).__kidQuestDebug = {
        paused: this.isPaused,
        plants: this.plants.size,
        zombies: this.zombies.map((z) => ({
          x: Math.round(z.x),
          row: z.getRow(),
          hp: (z as unknown as { currentHealth?: number }).currentHealth,
        })),
        shots: this.projectileLayer?.children.size ?? 0,
        rows: [0, 1, 2, 3, 4].map((i) => ({
          z: (this.zombiesByRow.get(i) ?? []).map((z) => Math.round(z.x)),
          p: (this.projectilesByRow.get(i) ?? [])
            .filter((p) => p.active)
            .map((p) => Math.round(p.x)),
        })),
      };
    }
  }

  private handleLaneCollisions(): void {
    for (let i = 0; i < GRID_CONFIG.ROWS; i++) {
      const rowZombies = this.zombiesByRow.get(i) || [];
      const rowProjectiles = this.projectilesByRow.get(i) || [];

      // Torchwood transformation logic
      if (rowProjectiles.length > 0) {
        // Find torchwoods in this row
        const torchwoods: Plant[] = [];
        this.plants.forEach((p) => {
          if (p.getRow() === i && p.getConfig().id === 'torchwood') {
            torchwoods.push(p);
          }
        });

        if (torchwoods.length > 0) {
          for (const proj of rowProjectiles) {
            const pType = proj.getProjectileType();
            if (pType === 'pea' || pType === 'snow_pea') {
              for (const tw of torchwoods) {
                // If projectile passes the torchwood
                if (Math.abs(proj.x - tw.x) < 20) {
                  // Transform to fire pea
                  const data = {
                    damage: 40,
                    speed: 300,
                    row: proj.getRow(),
                    type: 'fire_pea',
                  };
                  // Recycle old projectile and fire a new fire_pea
                  this.fireProjectile({ x: proj.x, y: proj.y, ...data });
                  proj.recycle();
                  break;
                }
              }
            }
          }
        }
      }

      if (rowZombies.length === 0 || rowProjectiles.length === 0) continue;

      for (const proj of rowProjectiles) {
        if (!proj.active) continue; // Might have been recycled by torchwood
        for (const zombie of rowZombies) {
          // 扫掠碰撞：低帧率下子弹一帧可能跨过僵尸，不能只比较当前点
          const prevX = (proj as unknown as { __prevX?: number }).__prevX ?? proj.x;
          const lo = Math.min(prevX, proj.x) - 30;
          const hi = Math.max(prevX, proj.x) + 30;
          if (zombie.x >= lo && zombie.x <= hi) {
            zombie.takeDamage(proj.getDamage(), proj.getProjectileType());
            if (proj.getIsSlowing()) zombie.applySlow(3000);

            // Fire pea splash damage
            if (proj.getProjectileType() === 'fire_pea') {
              this.handleExplosion({
                x: zombie.x,
                y: zombie.y,
                damage: 20,
                type: 'explosion',
                radius: 60,
              });
            }

            proj.hit(zombie);
            break; // 一个子弹通常只打一个僵尸
          }
        }
      }
    }
  }

  private createLayers(): void {
    this.gameContainer = this.add.container(0, 0);
    const bgLayer = this.add.container(0, 0);
    this.gameContainer.add(bgLayer);

    const bgKey = this.levelData?.background || 'day-grass';
    // 背景图现在是 1400 宽，中心点在 700
    const bgImage = this.add.image(700, 300, bgKey);
    bgLayer.add(bgImage);

    // 显式设置背景深度
    bgLayer.setDepth(-10);

    // 植物使用静态组以优化碰撞
    this.plantLayer = this.physics.add.staticGroup();
    this.zombieLayer = this.physics.add.group();
    this.projectileLayer = this.physics.add.group();
    this.uiLayer = this.add.container(0, 0);
    this.uiLayer.setDepth(100);
    this.uiLayer.setScrollFactor(0); // 确保 UI 不随镜头滚动
  }

  private createGridVisuals(): void {
    const { OFFSET_X, OFFSET_Y, ROWS, COLS, CELL_WIDTH, CELL_HEIGHT } =
      GRID_CONFIG;

    const graphics = this.add.graphics();
    graphics.setDepth(-5);

    for (let row = 0; row < ROWS; row++) {
      // 绘制行与行之间的浅色分割线，增强道路区分度
      graphics.lineStyle(2.4, 0xffffff, 0.16);
      graphics.strokeLineShape(
        new Phaser.Geom.Line(
          OFFSET_X,
          OFFSET_Y + row * CELL_HEIGHT,
          OFFSET_X + COLS * CELL_WIDTH,
          OFFSET_Y + row * CELL_HEIGHT
        )
      );

      for (let col = 0; col < COLS; col++) {
        const x = OFFSET_X + col * CELL_WIDTH;
        const y = OFFSET_Y + row * CELL_HEIGHT;

        // 交替的浅色格子直接画在可交互方块上，确保一定可见
        const even = (row + col) % 2 === 0;
        const cell = this.add.rectangle(
          x + CELL_WIDTH / 2,
          y + CELL_HEIGHT / 2,
          CELL_WIDTH - 2,
          CELL_HEIGHT - 2,
          even ? 0xffffff : 0x2f8f46,
          even ? 0.12 : 0.05
        );
        cell.setStrokeStyle(2, 0xffffff, 0.45);
        cell.setInteractive({ useHandCursor: true });
        cell.on('pointerdown', () => this.onGridCellClick(row, col));
      }
    }

    // 最后一条水平分割线
    graphics.lineStyle(2.4, 0xffffff, 0.16);
    graphics.strokeLineShape(
      new Phaser.Geom.Line(
        OFFSET_X,
        OFFSET_Y + ROWS * CELL_HEIGHT,
        OFFSET_X + COLS * CELL_WIDTH,
        OFFSET_Y + ROWS * CELL_HEIGHT
      )
    );

    this.addLawnDecorations();
  }

  private addLawnDecorations(): void {
    const { OFFSET_Y, CELL_HEIGHT, ROWS } = GRID_CONFIG;
    for (let row = 0; row < ROWS; row++) {
      if (this.gridSystem.getTerrainType(row, 0) === 'water') continue;
      this.createLawnMower(
        335, // 紧贴 340 虚线
        OFFSET_Y + row * CELL_HEIGHT + CELL_HEIGHT / 2,
        row
      );
      this.activeMowerRows.add(row);
    }
  }

  private createLawnMower(x: number, y: number, row: number): void {
    const mower = this.add.container(x, y);
    const sprite = this.add.image(0, 0, 'ui/lawn_mower');
    sprite.setDisplaySize(60, 50);
    mower.add(sprite);
    mower.setData('row', row).setData('isActive', false);
    this.lawnMowers.push(mower);
  }

  private activateLawnMower(
    mower: Phaser.GameObjects.Container,
    row: number
  ): void {
    mower.setData('isActive', true);
    this.tweens.add({
      targets: mower,
      x: 900,
      duration: 2000,
      onUpdate: () => {
        // 使用物理系统重叠检测或者手动遍历该行僵尸
        this.zombies.forEach((z) => {
          if (z.getRow() === row && z.x < mower.x + 50 && z.x > mower.x - 50) {
            z.takeDamage(9999, 'explosion');
          }
        });
      },
      onComplete: () => {
        mower.destroy();
        this.lawnMowers = this.lawnMowers.filter((m) => m !== mower);
      },
    });
    this.audioManager?.playSfx(SoundEffect.LAWN_MOWER);
  }

  private initializeSystems(): void {
    this.gridSystem = new GridSystem(this);
    this.economySystem = new EconomySystem(this);
    this.waveSystem = new WaveSystem(this);
    this.combatSystem = new CombatSystem(this);
  }

  private initializeFactories(): void {
    this.plantFactory = new PlantFactory(this);
    this.zombieFactory = new ZombieFactory(this);
    this.projectilePool = new ProjectilePool(this);
  }

  private registerGameEvent(
    event: string,
    handler: (...args: any[]) => void
  ): void {
    this.game.events.on(event, handler);
    this.gameEventListeners.push({ event, handler });
  }

  private setupEventListeners(): void {
    this.registerGameEvent(GameEvents.ZOMBIE_SPAWNED, (d: any) =>
      this.spawnZombie(d.zombieType, d.row)
    );
    this.registerGameEvent(GameEvents.PROJECTILE_FIRED, (d: any) =>
      this.fireProjectile(d)
    );
    this.registerGameEvent(GameEvents.PROJECTILE_HIT, (d: any) =>
      this.handleExplosion(d)
    );
    this.registerGameEvent('projectile:lane_explosion', (d: any) =>
      this.handleLaneExplosion(d)
    );
    this.registerGameEvent(GameEvents.ALL_WAVES_COMPLETED, () =>
      this.time.delayedCall(3000, () => this.gameOver(true))
    );
    this.registerGameEvent(GameEvents.ZOMBIE_DIED, () =>
      this.waveSystem.onZombieKilled()
    );
    this.registerGameEvent('plant:check_target', (d: any) =>
      this.findTargetForPlant(d.row, d.plant)
    );
    this.registerGameEvent('zombie:reached_house', (z: Zombie) =>
      this.handleZombieReachedHouse(z)
    );
  }

  private handleLaneExplosion(data: { row: number; damage: number }): void {
    this.audioManager?.playSfx(SoundEffect.EXPLOSION);

    // Create a visual fire effect across the whole lane
    const { OFFSET_Y, CELL_HEIGHT } = GRID_CONFIG;
    const y = OFFSET_Y + data.row * CELL_HEIGHT + CELL_HEIGHT / 2;

    const fireEffect = this.add.rectangle(
      400,
      y,
      800,
      CELL_HEIGHT,
      0xef4444,
      0.7
    );
    fireEffect.setDepth(10);
    this.tweens.add({
      targets: fireEffect,
      alpha: 0,
      scaleY: 0,
      duration: 800,
      onComplete: () => fireEffect.destroy(),
    });

    // Damage all zombies in this row
    this.zombies.forEach((zombie) => {
      if (zombie.getRow() === data.row) {
        zombie.takeDamage(data.damage, 'explosion');
      }
    });
  }

  private handleZombieReachedHouse(zombie: Zombie): void {
    if (this.isGameOver) return;
    const row = zombie.getRow();
    const mower = this.lawnMowers.find(
      (m) => m.getData('row') === row && !m.getData('isActive')
    );
    if (mower) {
      this.activateLawnMower(mower, row);
    } else {
      this.gameOver(false);
    }
  }

  private setupCollisions(): void {
    // 僵尸啃食植物
    this.physics.add.overlap(this.zombieLayer!, this.plantLayer!, (z, p) => {
      const zombie = z as Zombie;
      const plant = p as Plant;
      if (
        zombie.getRow() === plant.getRow() &&
        Math.abs(zombie.x - plant.x) < 40
      ) {
        zombie.startAttacking(plant);
      }
    });
  }

  private createUI(): void {
    this.bindGestureInput();
    this.bindKeyboardPlanting();
    this.sunDisplayComp = new SunDisplay(this, 80, 40);
    this.uiLayer?.add(this.sunDisplayComp);
    this.registerGameEvent(GameEvents.SUN_CHANGED, (sun: number) =>
      this.sunDisplayComp.updateSun(sun)
    );

    this.plantSelectorComp = new PlantSelector(this, 160, 45, [], (id, cost) =>
      this.selectPlant(id, cost)
    );
    this.uiLayer?.add(this.plantSelectorComp);

    this.progressBarComp = new ProgressBar(this, 700, 40);
    this.uiLayer?.add(this.progressBarComp);
    this.registerGameEvent(GameEvents.WAVE_STARTED, (d: any) =>
      this.progressBarComp.setProgress(d.waveNumber / d.totalWaves)
    );

    const shovelBtn = new GameButton(
      this,
      600,
      40,
      { text: '🥄', width: 50, height: 50, borderRadius: 25 },
      () => {
        this.selectedPlant = 'shovel';
        this.showPlantPreview();
      }
    );
    this.uiLayer?.add(shovelBtn);

    const pauseBtn = new GameButton(
      this,
      780,
      40,
      { text: '⏸', width: 40, height: 40 },
      () => this.pauseGame()
    );
    this.uiLayer?.add(pauseBtn);
  }

  /**
   * 手势体感：DOM 光标派发屏幕坐标。
   *
   * 幼儿不需要"精确点到某一格"：手势移动时把整块屏幕映射成 9×5 的靶区，
   * 自动高亮最近格子并让相机跟过去；孩子看清高亮后捏一下即可。
   */
  private bindGestureInput(): void {
    this.gestureG = this.add.graphics().setDepth(64);

    const readPoint = (ev: Event) => {
      const detail = (ev as CustomEvent<{ x: number; y: number }>).detail;
      if (!detail) return null;
      return { sx: detail.x, sy: detail.y };
    };

    const moveHandler = (ev: Event) => {
      const p = readPoint(ev);
      if (!p || this.isPaused || this.isGameOver) return;
      const nx = Phaser.Math.Clamp(p.sx / window.innerWidth, 0, 0.999);
      const ny = Phaser.Math.Clamp(p.sy / window.innerHeight, 0, 0.999);
      if (ny < GESTURE_HUD_RATIO) {
        this.gestureCell = null;
        this.gestureG?.clear();
        return;
      }
      const col = Phaser.Math.Clamp(
        Math.floor(nx * GRID_CONFIG.COLS),
        0,
        GRID_CONFIG.COLS - 1
      );
      const row = Phaser.Math.Clamp(
        Math.floor(((ny - GESTURE_HUD_RATIO) / (1 - GESTURE_HUD_RATIO)) * GRID_CONFIG.ROWS),
        0,
        GRID_CONFIG.ROWS - 1
      );
      this.gestureCell = { row, col };
      this.drawGestureCell();

      // 9 列比画布宽，相机跟着高亮走，孩子才看得见
      const cx = GRID_CONFIG.OFFSET_X + col * GRID_CONFIG.CELL_WIDTH + GRID_CONFIG.CELL_WIDTH / 2;
      const maxScroll = Math.max(
        0,
        GRID_CONFIG.OFFSET_X + GRID_CONFIG.COLS * GRID_CONFIG.CELL_WIDTH - this.scale.width
      );
      this.gestureScrollTarget = Phaser.Math.Clamp(cx - this.scale.width * 0.55, 0, maxScroll);
    };

    const tapHandler = (ev: Event) => {
      const p = readPoint(ev);
      if (!p || this.isPaused || this.isGameOver) return;
      const ny = p.sy / window.innerHeight;
      const nx = p.sx / window.innerWidth;

      // 顶部：植物卡 / 铲子 / 暂停（屏幕顶部比例映射到 HUD 条，孩子抬手就够得到）
      if (ny < GESTURE_HUD_RATIO) {
        const gx = nx * this.scale.width;
        const gy = (ny / GESTURE_HUD_RATIO) * 95;
        this.handleHudTap(gx, gy);
        return;
      }

      // 草坪：优先用已经高亮的格子
      if (this.gestureCell) {
        this.onGridCellClick(this.gestureCell.row, this.gestureCell.col);
        return;
      }
      this.gestureCell = {
        row: Math.floor(((ny - GESTURE_HUD_RATIO) / (1 - GESTURE_HUD_RATIO)) * GRID_CONFIG.ROWS),
        col: Math.floor(nx * GRID_CONFIG.COLS),
      };
      this.onGridCellClick(this.gestureCell.row, this.gestureCell.col);
    };

    window.addEventListener('kidquest:gesture-move', moveHandler);
    window.addEventListener('kidquest:gesture-tap', tapHandler);
    const off = () => {
      window.removeEventListener('kidquest:gesture-move', moveHandler);
      window.removeEventListener('kidquest:gesture-tap', tapHandler);
    };
    this.events.once('shutdown', off);
    this.events.once('destroy', off);
  }

  private handleHudTap(gx: number, gy: number): void {
    const ids = (this.levelData?.availablePlants ?? []).slice(0, 2);
    for (let i = 0; i < ids.length; i++) {
      const x0 = 160 + i * 70;
      if (gx >= x0 && gx <= x0 + 60 && gy >= 5 && gy <= 85) {
        const cfg = plantConfigs[ids[i]];
        if (cfg) this.selectPlant(ids[i], cfg.cost);
        return;
      }
    }
    if (gx >= 570 && gx <= 630 && gy >= 10 && gy <= 70) {
      this.selectedPlant = 'shovel';
      this.showPlantPreview();
      return;
    }
    if (gx >= 755 && gx <= 805 && gy >= 15 && gy <= 65) {
      this.pauseGame();
    }
  }

  private drawGestureCell(): void {
    const g = this.gestureG;
    if (!g) return;
    if (!this.gestureCell) {
      g.clear();
      return;
    }
    const { OFFSET_X, OFFSET_Y, CELL_WIDTH, CELL_HEIGHT } = GRID_CONFIG;
    const x = OFFSET_X + this.gestureCell.col * CELL_WIDTH;
    const y = OFFSET_Y + this.gestureCell.row * CELL_HEIGHT;
    g.clear();
    g.fillStyle(0xffd45c, 0.2);
    g.fillRoundedRect(x + 3, y + 3, CELL_WIDTH - 6, CELL_HEIGHT - 6, 12);
    g.lineStyle(5, 0xffd45c, 0.95);
    g.strokeRoundedRect(x + 3, y + 3, CELL_WIDTH - 6, CELL_HEIGHT - 6, 12);
    g.lineStyle(2, 0xffffff, 0.9);
    g.strokeRoundedRect(x + 6, y + 6, CELL_WIDTH - 12, CELL_HEIGHT - 12, 10);
  }

  /** 电视遥控 / 键盘：方向键移动格子光标，数字键 1-3 选植物，Enter 种植 */
  private bindKeyboardPlanting(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    this.kbRow = 2;
    this.kbCol = 4;
    this.kbCursor = this.add.graphics().setDepth(60);
    this.drawKbCursor();

    const move = (dr: number, dc: number) => {
      if (this.isPaused || this.isGameOver) return;
      this.kbRow = Phaser.Math.Clamp(this.kbRow + dr, 0, GRID_CONFIG.ROWS - 1);
      this.kbCol = Phaser.Math.Clamp(this.kbCol + dc, 0, GRID_CONFIG.COLS - 1);
      this.drawKbCursor();
    };
    kb.on('keydown-LEFT', () => move(0, -1));
    kb.on('keydown-RIGHT', () => move(0, 1));
    kb.on('keydown-UP', () => move(-1, 0));
    kb.on('keydown-DOWN', () => move(1, 0));
    kb.on('keydown-ENTER', () => {
      if (!this.isPaused && !this.isGameOver) this.onGridCellClick(this.kbRow, this.kbCol);
    });
    kb.on('keydown-SPACE', () => {
      if (!this.isPaused && !this.isGameOver) this.onGridCellClick(this.kbRow, this.kbCol);
    });
    kb.on('keydown-ONE', () => this.selectQuickPlant(0));
    kb.on('keydown-TWO', () => this.selectQuickPlant(1));
    kb.on('keydown-THREE', () => this.selectQuickPlant(2));
    kb.on('keydown-ESC', () => this.game.events.emit('kidquest:home'));
  }

  private selectQuickPlant(index: number): void {
    if (this.isPaused || this.isGameOver) return;
    const id = (this.levelData?.availablePlants ?? [])[index];
    if (!id) return;
    const cfg = plantConfigs[id];
    if (cfg) this.selectPlant(id, cfg.cost);
  }

  private drawKbCursor(): void {
    const g = this.kbCursor;
    if (!g) return;
    const { OFFSET_X, OFFSET_Y, CELL_WIDTH, CELL_HEIGHT } = GRID_CONFIG;
    const x = OFFSET_X + this.kbCol * CELL_WIDTH;
    const y = OFFSET_Y + this.kbRow * CELL_HEIGHT;
    g.clear();
    g.lineStyle(4, 0xffffff, 0.92);
    g.strokeRoundedRect(x + 4, y + 4, CELL_WIDTH - 8, CELL_HEIGHT - 8, 10);
    g.lineStyle(2.4, 0x2fbf61, 0.85);
    g.strokeRoundedRect(x + 1.5, y + 1.5, CELL_WIDTH - 3, CELL_HEIGHT - 3, 12);
  }

  private startGame(): void {    if (!this.levelData) return;

    this.audioManager?.playBgm(BackgroundMusic.MENU);
    this.cameras.main.scrollX = 0;

    // 在右侧生成一些“预览僵尸”，位置更靠右，展现从草地外进来的感觉
    const previewZombies: Zombie[] = [];
    const zombieTypes = this.levelData.zombieTypes || ['normal'];
    for (let i = 0; i < 8; i++) {
      const type = zombieTypes[Math.floor(Math.random() * zombieTypes.length)];
      const z = this.zombieFactory.createZombie(type, i % 5);
      if (z) {
        z.setX(1100 + Math.random() * 200);
        z.setAlpha(0.8);
        previewZombies.push(z);
      }
    }

    // 儿童版：入场巡游缩短到 ~1.8 秒，尽快让孩子开始种花
    this.time.delayedCall(150, () => {
      this.tweens.add({
        targets: this.cameras.main,
        scrollX: 600,
        duration: 800,
        ease: 'Cubic.easeInOut',
        onComplete: () => {
          this.time.delayedCall(150, () => {
            this.tweens.add({
              targets: this.cameras.main,
              scrollX: 180,
              duration: 800,
              ease: 'Cubic.easeInOut',
              onComplete: () => {
                // 清理预览僵尸
                previewZombies.forEach((z) => z.destroy());
                // 儿童模式：自动选择植物，跳过选卡界面
                this.autoStartForKids();
              },
            });
          });
        },
      });
    });
  }

  private showSeedPicker(): void {
    const available = this.levelData!.availablePlants.map((id) => {
      const cfg = plantConfigs[id];
      return {
        id,
        name: cfg.name,
        cost: cfg.cost,
        color: id === 'sunflower' ? 0xfcd34d : 0x4ade80,
      };
    });

    const picker = new SeedPicker(this, available, (selected) => {
      this.startLevelFlow(this.levelData!, selected);
    });
    picker.setScrollFactor(0); // 确保选种界面固定在屏幕中心
  }

  private startLevelFlow(
    levelConfig: LevelConfig,
    selectedPlants: any[]
  ): void {
    this.plantSelectorComp.updatePlants(selectedPlants);
    this.audioManager?.playBgm(BackgroundMusic.GAME_DAY);

    this.time.delayedCall(1000, () => {
      this.game.events.emit(GameEvents.GAME_STARTED);
      this.economySystem.start();
      this.waveSystem.loadLevel(levelConfig);
      this.waveSystem.start();
      // 儿童保底：先给每行一棵小豌豆，孩子不操作也不会立刻输
      this.seedBaseDefense();
      this.startRescueWatch();
      this.startQuizFlow();
    });
  }

  /** 开局保底防御：每行第 1 列免费种一棵豌豆 */
  private seedBaseDefense(): void {
    if (!this.levelData) return;
    const type = this.levelData.availablePlants.includes('peashooter')
      ? 'peashooter'
      : this.levelData.availablePlants[0];
    if (!type) return;
    for (let row = 0; row < GRID_CONFIG.ROWS; row++) {
      this.autoPlantFree(row, 1, type);
    }
  }

  /** 每 6 秒检查一次：哪行有僵尸却一棵植物都没有，就免费补一棵 */
  private startRescueWatch(): void {
    this.rescueTimer?.remove();
    this.rescueTimer = this.time.addEvent({
      delay: 6000,
      loop: true,
      callback: () => this.rescueIfNeeded(),
    });
  }

  private rescueIfNeeded(): void {
    if (this.isGameOver) return;
    const rows = new Set<number>();
    for (const z of this.zombies) {
      if (z.active && z.x < 980) rows.add(z.getRow());
    }
    for (const row of rows) {
      let count = 0;
      for (let c = 0; c < GRID_CONFIG.COLS; c++) {
        if (this.gridSystem.getPlant(row, c)) count++;
      }
      if (count < 2) {
        const type = this.levelData?.availablePlants.includes('peashooter')
          ? 'peashooter'
          : (this.levelData?.availablePlants[0] ?? 'peashooter');
        if (this.autoPlantFree(row, 1, type)) {
          this.showNotification('小豌豆来帮忙啦！', 1200);
        }
      }
    }
  }

  /** 免费种一棵（保底/奖励用，不扣阳光） */
  private autoPlantFree(row: number, col: number, id: string): boolean {
    if (row < 0 || row >= GRID_CONFIG.ROWS || col < 0 || col >= GRID_CONFIG.COLS) return false;
    if (this.gridSystem.getPlant(row, col)) return false;
    const plant = this.plantFactory.createPlant(id, row, col);
    if (!plant) return false;
    this.plantLayer?.add(plant);
    this.plants.set(`${row}-${col}`, plant);
    this.gridSystem.setPlant(row, col, id);
    this.audioManager?.playSfx(SoundEffect.PLANT);
    return true;
  }

  /** 答对题的奖励：在最危险的一行补种一棵豌豆 */
  private rewardPlant(): void {
    let targetRow = 2;
    let danger = Infinity;
    for (const z of this.zombies) {
      if (z.active && z.x < danger) {
        danger = z.x;
        targetRow = z.getRow();
      }
    }
    const order = [targetRow];
    for (let r = 0; r < GRID_CONFIG.ROWS; r++) if (r !== targetRow) order.push(r);
    const type = this.levelData?.availablePlants.includes('peashooter')
      ? 'peashooter'
      : (this.levelData?.availablePlants[0] ?? 'peashooter');
    for (const row of order) {
      for (let col = GRID_CONFIG.COLS - 2; col >= 0; col--) {
        if (this.autoPlantFree(row, col, type)) {
          this.showNotification('答对啦，小豌豆种下啦！', 1400);
          return;
        }
      }
    }
  }

  /** 儿童模式：自动选关卡给的前 2 个植物并开始 */
  private autoStartForKids(): void {
    if (!this.levelData) return;
    const available = this.levelData.availablePlants.slice(0, 2).map((id) => {
      const cfg = plantConfigs[id];
      return {
        id,
        name: cfg.name,
        cost: cfg.cost,
        color: id === 'sunflower' ? 0xfcd34d : 0x4ade80,
      };
    });
    this.startLevelFlow(this.levelData, available);
  }

  /** 答题流程：8 秒后第一题，之后每 25 秒一题（给孩子留出看花园的时间） */
  private startQuizFlow(): void {
    this.quizQueue = questionsForLevel(loadSave().settings.level);
    this.time.delayedCall(8000, () => this.showQuiz());
    this.quizLoop?.remove();
    this.quizLoop = this.time.addEvent({
      delay: 18000,
      loop: true,
      callback: () => this.showQuiz(),
    });
  }

  private showQuiz(): void {
    if (this.quizActive || this.isGameOver || !this.levelData) return;
    if (this.quizQueue.length === 0) {
      this.quizQueue = questionsForLevel(loadSave().settings.level);
    }
    const question = this.quizQueue.shift();
    if (!question) return;

    this.quizActive = true;
    this.isPaused = true;
    // 调试/自动化测试钩子
    (window as any).__kidQuestQuiz = {
      id: question.id,
      answer: question.answer,
      options: question.options.map((o) => o.label),
      state: 'open',
    };

    new QuizOverlay(this, question, (correct) => {
      this.quizActive = false;
      this.isPaused = false;
      (window as any).__kidQuestQuiz = {
        id: question.id,
        answer: question.answer,
        state: correct ? 'correct' : 'skipped',
      };
      if (correct) {
        this.economySystem.addSun(50);
        // 答对直接变成花园里的植物：孩子看得到自己的学习成果
        this.rewardPlant();
      }
    });
  }

  private selectPlant(plantId: string, cost: number): void {
    if (!this.economySystem.canAfford(cost)) {
      this.audioManager?.playSfx(SoundEffect.ERROR);
      this.showNotification('阳光不足！', 1000);
      return;
    }
    this.selectedPlant = plantId;
    this.selectedPlantCost = cost;
    this.showPlantPreview();
  }

  private showPlantPreview(): void {
    this.plantPreview?.destroy();
    if (!this.selectedPlant) return;
    this.plantPreview = this.add.container(0, 0);
    const color = this.selectedPlant === 'shovel' ? 0xffffff : 0x4ade80;
    this.plantPreview.add(this.add.rectangle(0, 0, 60, 80, color, 0.5));
  }

  private updatePlantPreview(): void {
    if (!this.plantPreview || !this.selectedPlant) return;

    // 手势模式：预览跟着高亮格子，孩子看到哪格，种的就是哪格
    if (this.gestureCell) {
      const { OFFSET_X, OFFSET_Y, CELL_WIDTH, CELL_HEIGHT } = GRID_CONFIG;
      const snapX = OFFSET_X + this.gestureCell.col * CELL_WIDTH + CELL_WIDTH / 2;
      const snapY = OFFSET_Y + this.gestureCell.row * CELL_HEIGHT + CELL_HEIGHT / 2;
      this.plantPreview.setPosition(snapX, snapY);
      const rect = this.plantPreview.list[0] as Phaser.GameObjects.Rectangle;
      rect.fillColor =
        this.selectedPlant === 'shovel'
          ? 0xffffff
          : this.canPlaceAt(this.gestureCell.row, this.gestureCell.col)
            ? 0x4ade80
            : 0xef4444;
      return;
    }

    const pointer = this.input.activePointer;
    // 使用 worldX 和 worldY 替代 x 和 y
    const gridPos = this.gridSystem.screenToGrid(
      pointer.worldX,
      pointer.worldY
    );

    if (gridPos) {
      // Snap to grid
      const { OFFSET_X, OFFSET_Y, CELL_WIDTH, CELL_HEIGHT } = GRID_CONFIG;
      const snapX = OFFSET_X + gridPos.col * CELL_WIDTH + CELL_WIDTH / 2;
      const snapY = OFFSET_Y + gridPos.row * CELL_HEIGHT + CELL_HEIGHT / 2;
      this.plantPreview.setPosition(snapX, snapY);

      // Update color based on validity
      const rect = this.plantPreview.list[0] as Phaser.GameObjects.Rectangle;
      if (this.selectedPlant === 'shovel') {
        rect.fillColor = 0xffffff;
      } else {
        rect.fillColor = this.canPlaceAt(gridPos.row, gridPos.col) ? 0x4ade80 : 0xef4444;
      }
    } else {
      // Free follow if out of bounds (using world coordinates)
      this.plantPreview.setPosition(pointer.worldX, pointer.worldY);
      const rect = this.plantPreview.list[0] as Phaser.GameObjects.Rectangle;
      rect.fillColor = this.selectedPlant === 'shovel' ? 0xffffff : 0xef4444;
    }
  }

  private canPlaceAt(row: number, col: number): boolean {
    const id = this.selectedPlant;
    if (!id || id === 'shovel') return true;
    const cfg = this.plantFactory.getPlantConfig(id);
    if (!cfg) return false;
    const terrain = this.gridSystem.getTerrainType(row, col);
    const hasLily = this.gridSystem.hasLilyPad(row, col);
    const rules = cfg.placement || ['grass'];
    let ok =
      rules.includes(terrain) ||
      (terrain === 'water' && hasLily && rules.includes('lilypad'));
    const existing = this.gridSystem.getPlant(row, col);
    if (existing && cfg.id !== 'lilypad') ok = false;
    if (cfg.id === 'lilypad' && hasLily) ok = false;
    return ok;
  }

  private onGridCellClick(row: number, col: number): void {
    if (!this.selectedPlant) return;
    if (this.selectedPlant === 'shovel') this.removePlant(row, col);
    else this.plantPlant(row, col);
  }

  private plantPlant(row: number, col: number): void {
    if (!this.selectedPlant || !this.levelData) return;
    const cfg = this.plantFactory.getPlantConfig(this.selectedPlant);
    if (!cfg) return;

    const terrain = this.gridSystem.getTerrainType(row, col);
    const hasLily = this.gridSystem.hasLilyPad(row, col);
    const rules = cfg.placement || ['grass'];

    let canPlace =
      rules.includes(terrain) ||
      (terrain === 'water' && hasLily && rules.includes('lilypad'));
    const existing = this.gridSystem.getPlant(row, col);
    if (existing && cfg.id !== 'lilypad') canPlace = false;
    if (cfg.id === 'lilypad' && hasLily) canPlace = false;

    if (!canPlace || !this.economySystem.spend(this.selectedPlantCost)) {
      this.audioManager?.playSfx(SoundEffect.ERROR);
      this.showNotification(
        terrain === 'water' && !hasLily ? '需要睡莲！' : '这里不能种植！',
        1000
      );
      return;
    }

    const plant = this.plantFactory.createPlant(this.selectedPlant, row, col);
    if (plant) {
      const key = `${row}-${col}`;
      this.plantLayer?.add(plant);
      if (cfg.id === 'lilypad') {
        this.platforms.set(key, plant);
        this.gridSystem.setPlatform(row, col, 'lilypad');
      } else {
        this.plants.set(key, plant);
        this.gridSystem.setPlant(row, col, this.selectedPlant);
      }
      this.audioManager?.playSfx(SoundEffect.PLANT);
    }
    this.selectedPlant = null;
    this.plantPreview?.destroy();
  }

  private removePlant(row: number, col: number): void {
    const key = `${row}-${col}`;
    const plant = this.plants.get(key);
    const platform = this.platforms.get(key);

    if (plant) {
      this.audioManager?.playSfx(SoundEffect.SHOVEL);
      this.gridSystem.removePlant(row, col);
      plant.die();
      this.plants.delete(key);
    } else if (platform) {
      this.audioManager?.playSfx(SoundEffect.SHOVEL);
      this.gridSystem.removePlatform(row, col);
      platform.die();
      this.platforms.delete(key);
    }
    this.selectedPlant = null;
    this.plantPreview?.destroy();
  }

  private findTargetForPlant(row: number, plant: Plant): void {
    let closest: Zombie | null = null;
    let minDist = Infinity;
    this.zombies.forEach((z) => {
      if (z.getRow() === row && z.x > plant.x) {
        const d = z.x - plant.x;
        if (d < minDist) {
          minDist = d;
          closest = z;
        }
      }
    });
    if (closest) {
      plant.setAttackTarget(closest as any);
    } else {
      plant.setAttackTarget(null);
    }
  }

  private spawnZombie(type: string, row: number): void {
    const zombie = this.zombieFactory.createZombie(type, row);
    if (zombie) {
      this.zombies.push(zombie);
      this.zombieLayer?.add(zombie);
    }
  }

  private fireProjectile(data: any): void {
    const proj = this.projectilePool.get(
      data.type === 'snow_pea' ? 'snow_pea' : 'pea'
    );
    proj.setRecycleHandler((i) => this.projectilePool.recycle(i as any));
    proj.setPosition(data.x, data.y).setProjectileData(data);
    this.projectileLayer?.add(proj);
    // 加入 group 后再设一次速度：group.add 可能重建/暂停 body
    const body = proj.body as Phaser.Physics.Arcade.Body | undefined;
    if (body) {
      body.enable = true;
      body.reset(data.x, data.y);
      proj.setVelocityX(data.speed ?? 400);
    }
    this.audioManager?.playSfx(SoundEffect.SHOOT);
  }

  private handleExplosion(data: any): void {
    if (data.type !== 'explosion') return;

    // 播放爆炸音效
    this.audioManager?.playSfx(SoundEffect.EXPLOSION);

    // 查找范围内的僵尸
    const explosionRadius = data.radius || 150;
    this.zombies.forEach((zombie) => {
      const distance = Phaser.Math.Distance.Between(
        data.x,
        data.y,
        zombie.x,
        zombie.y
      );
      if (distance <= explosionRadius) {
        zombie.takeDamage(data.damage || 1800, 'explosion');
      }
    });
  }

  /**
   * 暴露调试方法到全局，方便测试
   */
  private setupDebugCommands(): void {
    (window as any).spawnZombie = (type: string, row: number) =>
      this.spawnZombie(type, row);
    (window as any).addSun = (amount: number) =>
      this.economySystem.addSun(amount);
    (window as any).winLevel = () => this.gameOver(true);
    (window as any).spawnPlant = (type: string, row: number, col: number) => {
      const plant = this.plantFactory.createPlant(type, row, col);
      if (plant) {
        this.plants.set(`${row}-${col}`, plant);
        this.plantLayer?.add(plant);
        this.gridSystem.setPlant(row, col, type);
      }
    };
    Logger.log(
      '调试命令: spawnZombie(type, row), spawnPlant(type, row, col), addSun(amount), winLevel()'
    );
  }

  private showNotification(text: string, duration: number): void {
    const n = this.add.text(400, 100, text, {
      fontSize: '24px',
      color: '#ef4444',
      stroke: '#000',
      strokeThickness: 4,
    });
    this.tweens.add({
      targets: n,
      y: 80,
      alpha: 0,
      duration,
      onComplete: () => n.destroy(),
    });
  }

  private pauseGame(): void {
    this.isPaused = true;
    this.scene.launch('PauseScene');
    this.scene.pause();
  }

  resumeGame(): void {
    this.isPaused = false;
  }
  gameOver(win: boolean): void {
    this.isGameOver = true;
    (window as any).__kidQuestResult = win ? 'win' : 'lose';
    this.audioManager?.playBgm(
      win ? BackgroundMusic.VICTORY : BackgroundMusic.DEFEAT
    );
    this.transitionOut(500, () =>
      this.scene.start('GameOverScene', { isVictory: win })
    );
  }

  protected onShutdown(): void {
    this.quizLoop?.remove();
    this.quizLoop = null;
    this.rescueTimer?.remove();
    this.rescueTimer = null;
    this.gameEventListeners.forEach((l) =>
      this.game.events.off(l.event, l.handler)
    );
    this.gridSystem?.destroy();
    this.economySystem?.destroy();
    this.waveSystem?.destroy();
    this.combatSystem?.destroy();
    this.projectilePool?.destroy();
  }
}
