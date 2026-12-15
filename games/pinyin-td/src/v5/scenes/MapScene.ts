import { Circle, Container, Graphics, Sprite } from 'pixi.js';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import { HandHint } from '../ui/HandHint';
import type { AppContext } from './AppContext';

export interface MapNodeDef {
  id: string;
  artKey: string;
  x: number;
  y: number;
  unlocked: boolean;
}

/** Exact coordinates aligned with the 6 circular sand clearings rendered on bg_map.webp */
export const MAP_NODES: readonly MapNodeDef[] = [
  { id: 'feed_gulu', artKey: 'lv_feed', x: 520, y: 690, unlocked: true },
  { id: 'train', artKey: 'lv_train', x: 690, y: 475, unlocked: false },
  { id: 'slide', artKey: 'lv_slide', x: 960, y: 445, unlocked: false },
  { id: 'hanzi', artKey: 'lv_hanzi', x: 1095, y: 655, unlocked: false },
  { id: 'count', artKey: 'lv_count', x: 1355, y: 675, unlocked: false },
  { id: 'shape', artKey: 'lv_shape', x: 1470, y: 465, unlocked: false },
];

interface DriftingCloud {
  sprite: Sprite;
  baseY: number;
  speed: number;
  phase: number;
}

/**
 * Zero-text Clay Island Home Map:
 * - Living clay island with drifting clouds & interactive tree/flower easter eggs
 * - Active level glows warmly with bouncing pedestal, earned stars & pointing hand
 * - Upcoming stops softly nestled inside fluffy clay clouds (zero harsh grey locks)
 * - Doudou waves and giggles when tapped
 */
export class MapScene implements V5Scene {
  readonly name = 'map';
  readonly root = new Container();

  private readonly clouds: DriftingCloud[] = [];
  private readonly fogClouds: { container: Container; baseX: number; baseY: number; phase: number }[] = [];
  private doudou!: Container;
  private activeNode!: Container;
  private activeHalo!: Graphics;
  private handHint!: HandHint;
  private elapsed = 0;

  constructor(private readonly ctx: AppContext) {}

  enter(): void {
    this.ctx.setBleed(0x6bc0f2, 0xdaf3ff);
    this.ctx.hud.setMode('map');

    // 1. Pre-rendered high-craft 3D clay island backdrop
    const bg = new Sprite(getTex('bg_map'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Ambient slowly drifting 3D clay clouds in sky
    const cloudConfigs = [
      { x: 380, y: 145, scale: 0.42, speed: 11, alpha: 0.85 },
      { x: 1310, y: 115, scale: 0.34, speed: 8, alpha: 0.78 },
      { x: 960, y: 170, scale: 0.28, speed: 13, alpha: 0.68 },
    ];
    for (let i = 0; i < cloudConfigs.length; i++) {
      const cfg = cloudConfigs[i]!;
      const sp = new Sprite(getTex('prop_fog_cloud'));
      sp.anchor.set(0.5);
      sp.position.set(cfg.x, cfg.y);
      sp.scale.set(cfg.scale);
      sp.alpha = cfg.alpha;
      this.root.addChild(sp);
      this.clouds.push({ sprite: sp, baseY: cfg.y, speed: cfg.speed, phase: i * 2.1 });
    }

    // 3. Easter-egg interactive zones on background clay trees & flowers
    const eggSpots = [
      { x: 355, y: 380, r: 72 },
      { x: 515, y: 300, r: 85 },
      { x: 1625, y: 630, r: 80 },
      { x: 790, y: 765, r: 64 },
      { x: 1175, y: 475, r: 44 },
    ];
    for (const spot of eggSpots) {
      const hit = new Container();
      hit.position.set(spot.x, spot.y);
      hit.hitArea = new Circle(0, 0, spot.r);
      hit.eventMode = 'static';
      hit.cursor = 'pointer';
      hit.on('pointerdown', () => {
        this.ctx.sfx.unlock();
        this.ctx.sfx.play('pop');
        this.ctx.fx.burst(spot.x, spot.y, 10, 'star');
      });
      this.root.addChild(hit);
    }

    // 4. Six clay level pedestals along the sandy S-curve
    for (let i = 0; i < MAP_NODES.length; i++) {
      const def = MAP_NODES[i]!;
      if (def.unlocked) {
        this.mountUnlockedNode(def);
      } else {
        this.mountCloudVeiledNode(def, i);
      }
    }

    // 5. Doudou mascot waving beside Stop 1
    this.mountDoudou();

    // 6. Gentle pointing hand encouraging tap on Stop 1
    this.handHint = new HandHint();
    this.handHint.pointAt(MAP_NODES[0]!.x + 48, MAP_NODES[0]!.y + 16);
    this.root.addChild(this.handHint);

    // 7. Warm spoken welcome once on first entry
    if (!this.ctx.hasWelcomed) {
      this.ctx.hasWelcomed = true;
      void this.ctx.voice.play('tts-v5/v5_welcome.mp3', '嗨，我是豆豆！点发光的小岛，一起去玩吧！');
    }
  }

  private mountUnlockedNode(def: MapNodeDef): void {
    const holder = new Container();
    holder.position.set(def.x, def.y);

    // Warm golden glow ring pulsing under the active pedestal
    const halo = new Graphics();
    halo.ellipse(0, 22, 128, 76).fill({ color: 0xffe46b, alpha: 0.45 });
    halo.ellipse(0, 22, 108, 62).stroke({ color: 0xffffff, alpha: 0.85, width: 6 });
    holder.addChild(halo);
    this.activeHalo = halo;

    // Soft contact shadow
    const shadow = new Graphics();
    shadow.ellipse(0, 56, 98, 42).fill({ color: 0x8a5b2b, alpha: 0.28 });
    holder.addChild(shadow);

    // 3D Clay pedestal sprite
    const icon = new Sprite(getTex(def.artKey));
    icon.anchor.set(0.5, 0.56);
    const scale = 236 / Math.max(1, icon.texture.width, icon.texture.height);
    icon.scale.set(scale);
    holder.addChild(icon);

    // Visual earned star pips (0..3) nestled cleanly below the pedestal rim
    const stars = this.ctx.save.levelStars[def.id] ?? 0;
    if (stars > 0) {
      const starRow = new Container();
      starRow.position.set(0, 88);
      for (let s = 0; s < 3; s++) {
        const g = new Graphics();
        const filled = s < stars;
        const pts: number[] = [];
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? 18 : 8.5;
          const a = (k * Math.PI) / 5 - Math.PI / 2;
          pts.push(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.poly(pts)
          .fill({ color: filled ? 0xffd23f : 0xe5d6b8 })
          .stroke({ color: 0xffffff, width: 3 });
        g.position.set((s - 1) * 42, s === 1 ? 6 : 0);
        starRow.addChild(g);
      }
      holder.addChild(starRow);
    }

    // Generous toddler hit area (>= 220px diameter)
    holder.hitArea = new Circle(0, 0, 124);
    holder.eventMode = 'static';
    holder.cursor = 'pointer';

    holder.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      this.ctx.sfx.play('sparkle');
      this.handHint.hide();
      this.ctx.fx.burst(def.x, def.y - 10, 18, 'star');
      this.ctx.tweenMgr.cancelTarget(holder.scale);
      void this.ctx.tweenMgr
        .to(holder.scale, { x: 0.9, y: 0.9 }, { duration: 90, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(holder.scale, { x: 1.08, y: 1.08 }, { duration: 150, ease: Ease.outBack }))
        .then(() => {
          this.ctx.goFeedGulu();
        });
    });

    this.activeNode = holder;
    this.root.addChild(holder);
  }

  private mountCloudVeiledNode(def: MapNodeDef, idx: number): void {
    const holder = new Container();
    holder.position.set(def.x, def.y);

    // Subtle peeking clay pedestal nestled inside fluffy cloud mist
    const icon = new Sprite(getTex(def.artKey));
    icon.anchor.set(0.5, 0.56);
    const scale = 204 / Math.max(1, icon.texture.width, icon.texture.height);
    icon.scale.set(scale);
    icon.alpha = 0.86;
    icon.tint = 0xf4faff;
    holder.addChild(icon);

    // Soft fluffy 3D clay cloud puff veiling the base of the upcoming stop (friendly, no harsh lock!)
    const cloudWrap = new Container();
    const cloud = new Sprite(getTex('prop_fog_cloud'));
    cloud.anchor.set(0.5);
    cloud.scale.set(0.76, 0.68);
    cloud.position.set(0, 32);
    cloud.alpha = 0.94;
    cloudWrap.addChild(cloud);
    holder.addChild(cloudWrap);
    this.fogClouds.push({ container: cloudWrap, baseX: 0, baseY: 0, phase: idx * 1.4 });

    holder.hitArea = new Circle(0, 0, 108);
    holder.eventMode = 'static';
    holder.cursor = 'pointer';
    holder.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      this.ctx.sfx.play('pop');
      this.ctx.fx.burst(def.x, def.y, 8, 'bubble');
      this.ctx.tweenMgr.cancelTarget(cloudWrap.scale);
      void this.ctx.tweenMgr
        .to(cloudWrap.scale, { x: 1.15, y: 0.88 }, { duration: 110, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(cloudWrap.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack }));

      // Gently nudge attention back to Stop 1 with voice + bounce
      void this.ctx.voice.play(
        'tts-v5/v5_locked.mp3',
        '前面的云朵以后会打开哦，先玩发光的这一关吧！'
      );
      if (this.activeNode) {
        this.ctx.tweenMgr.cancelTarget(this.activeNode.scale);
        void this.ctx.tweenMgr
          .to(this.activeNode.scale, { x: 1.14, y: 1.14 }, { duration: 160, ease: Ease.outQuad })
          .then(() =>
            this.ctx.tweenMgr.to(this.activeNode.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack })
          );
      }
    });

    this.root.addChild(holder);
  }

  private mountDoudou(): void {
    const holder = new Container();
    holder.position.set(322, 665);

    const shadow = new Graphics();
    shadow.ellipse(0, 8, 66, 22).fill({ color: 0x458534, alpha: 0.28 });
    holder.addChild(shadow);

    const sp = new Sprite(getTex('doudou_clay'));
    sp.anchor.set(0.5, 0.94);
    sp.scale.set(0.62);
    holder.addChild(sp);

    holder.hitArea = new Circle(0, -100, 115);
    holder.eventMode = 'static';
    holder.cursor = 'pointer';

    let jumping = false;
    holder.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (jumping) return;
      jumping = true;
      this.ctx.sfx.play('giggle');
      this.ctx.fx.burst(holder.x, holder.y - 165, 14, 'star');
      void this.ctx.voice.play('tts-v5/v5_doudou_giggle.mp3', '嘻嘻，我在这里呀！');
      void this.ctx.tweenMgr
        .to(sp, { y: -42 }, { duration: 180, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(sp, { y: 0 }, { duration: 260, ease: Ease.outBack }))
        .finally(() => {
          jumping = false;
        });
    });

    this.doudou = sp;
    this.root.addChild(holder);
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const t = this.elapsed / 1000;

    // Gentle cloud drift
    for (const c of this.clouds) {
      c.sprite.x += (c.speed * dtMs) / 1000;
      if (c.sprite.x > DESIGN_W + 180) c.sprite.x = -180;
      c.sprite.y = c.baseY + Math.sin(t * 0.9 + c.phase) * 8;
    }

    // Gentle floating mist on upcoming stops
    for (const f of this.fogClouds) {
      f.container.x = f.baseX + Math.sin(t * 1.1 + f.phase) * 7;
      f.container.y = f.baseY + Math.cos(t * 0.85 + f.phase) * 4;
    }

    // Doudou calm breathing (2.4s cycle, ±2.5%)
    if (this.doudou) {
      const b = Math.sin(t * ((Math.PI * 2) / 2.4));
      this.doudou.scale.set(0.62 * (1 - b * 0.018), 0.62 * (1 + b * 0.024));
    }

    // Active stop inviting pulse
    if (this.activeNode && this.activeHalo) {
      const pulse = Math.sin(t * 3.1);
      this.activeNode.y = MAP_NODES[0]!.y + pulse * 5;
      this.activeHalo.scale.set(1 + pulse * 0.06);
      this.activeHalo.alpha = 0.72 + pulse * 0.24;
    }

    this.handHint.update(dtMs);
  }

  exit(): void {
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
