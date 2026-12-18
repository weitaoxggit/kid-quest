import { Circle, Container, Graphics, Sprite } from 'pixi.js';
import { getTex } from '../core/Assets';
import { DESIGN_H, DESIGN_W } from '../core/Layout';
import type { V5Scene } from '../core/SceneManager';
import { Ease } from '../core/Tween';
import { setSceneInteractionPhase } from '../ui/DragController';
import { mountPinyinVoicePicker } from '../ui/PinyinVoicePicker';
import { HandHint } from '../ui/HandHint';
import type { AppContext } from './AppContext';

export interface MapNodeDef {
  id: string;
  artKey: string;
  x: number;
  y: number;
  unlocked: boolean;
}

/** Coordinates aligned precisely along the winding cream-sand S-curve of studio bg_map.webp */
export const MAP_NODES: readonly MapNodeDef[] = [
  { id: 'feed_gulu', artKey: 'lv_feed', x: 535, y: 682, unlocked: true },
  { id: 'train', artKey: 'lv_train', x: 678, y: 468, unlocked: true },
  { id: 'slide', artKey: 'lv_slide', x: 968, y: 486, unlocked: true },
  { id: 'hanzi', artKey: 'lv_hanzi', x: 1132, y: 652, unlocked: true },
  { id: 'count', artKey: 'lv_count', x: 1418, y: 642, unlocked: true },
  { id: 'shape', artKey: 'lv_shape', x: 1388, y: 408, unlocked: true },
];

interface DriftingCloud {
  sprite: Sprite;
  baseY: number;
  speed: number;
  phase: number;
}

/**
 * Zero-text Studio 3D Clay Island Home Map:
 * - Studio clay diorama island with drifting matching clay clouds & interactive flora easter eggs
 * - Active level glows warmly with bouncing pedestal, curved star arc & smart pointing hand
 * - Upcoming stops softly nestled inside varied puffy clay clouds (zero harsh grey locks)
 * - Doudou waves calmly and switches to cheering jump pose when tapped!
 */
export class MapScene implements V5Scene {
  readonly name = 'map';
  readonly root = new Container();

  private readonly clouds: DriftingCloud[] = [];
  private readonly fogClouds: { container: Container; baseX: number; baseY: number; phase: number }[] = [];
  private removeVoicePicker?: () => void;
  private balloon!: Sprite;
  private doudouSprite!: Sprite;
  private activeNode: Container | null = null;
  private activeNodeDef: MapNodeDef | null = null;
  private activeHalo: Graphics | null = null;
  private handHint!: HandHint;
  private elapsed = 0;

  constructor(private readonly ctx: AppContext) {}

  enter(): void {
    this.ctx.setBackdropEdge('bg_map', 0x70c4f4, 0xd4f2ff);
    this.ctx.hud.setMode('map');
    this.removeVoicePicker = mountPinyinVoicePicker(this.ctx.voice, this.ctx.goBalloon);

    // 1. Studio 3D clay floating island diorama backdrop
    const bg = new Sprite(getTex('bg_map'));
    bg.width = DESIGN_W;
    bg.height = DESIGN_H;
    this.root.addChild(bg);

    // 2. Subtle high-sky drifting clay clouds (keeps background clean & alive)
    const cloudConfigs = [
      { x: 260, y: 125, scale: 0.34, speed: 9, alpha: 0.78 },
      { x: 1140, y: 112, scale: 0.28, speed: 7, alpha: 0.7 },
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

    // 3. Easter-egg interactive zones aligned with studio clay trees & flowers (+ occasional Pinyin surprise bubbles!)
    const surpriseVoices = [
      { path: 'tts-v5/v5_py_word_ma3.mp3', fallback: 'mǎ，哒哒跑的小马！' },
      { path: 'tts-v5/v5_py_word_hua1.mp3', fallback: 'huā，香香的漂亮小花朵！' },
      { path: 'tts-v5/v5_py_word_gua1.mp3', fallback: 'guā，又甜又脆的大西瓜！' },
      { path: 'tts-v5/v5_hz_ri.mp3', fallback: '日！圆圆的太阳公公出来啦！' },
    ];
    let eggHits = 0;
    const eggSpots = [
      { x: 355, y: 345, r: 68 },
      { x: 515, y: 270, r: 85 },
      { x: 1670, y: 525, r: 82 },
      { x: 755, y: 760, r: 64 },
      { x: 1175, y: 495, r: 46 },
      { x: 850, y: 675, r: 46 },
    ];
    for (const spot of eggSpots) {
      const hit = new Container();
      hit.position.set(spot.x, spot.y);
      hit.hitArea = new Circle(0, 0, spot.r);
      hit.eventMode = 'static';
      hit.cursor = 'pointer';
      hit.on('pointerover', () => {
        this.ctx.fx.burst(spot.x, spot.y, 4, 'star');
      });
      hit.on('pointerdown', () => {
        this.ctx.sfx.unlock();
        this.ctx.sfx.play('pop');
        this.ctx.fx.burst(spot.x, spot.y, 12, 'star');
        eggHits += 1;
        if (eggHits % 2 === 0) {
          const line = surpriseVoices[(eggHits / 2) % surpriseVoices.length]!;
          void this.ctx.voice.play(line.path, line.fallback);
        }
      });
      this.root.addChild(hit);
    }

    // Pick recommended spotlight stop: first unlocked stop not yet 3-starred (or null once all 4 earned!)
    const spotlight =
      MAP_NODES.find((n) => n.unlocked && (this.ctx.save.levelStars[n.id] ?? 0) === 0) ?? null;

    // 4. Six studio clay level pedestals sorted back-to-front (by y) so foreground stops never get overlapped!
    const depthSorted = MAP_NODES.map((def, i) => ({ def, i })).sort((a, b) => a.def.y - b.def.y);
    for (const { def, i } of depthSorted) {
      if (def.unlocked) {
        this.mountUnlockedNode(def, spotlight?.id === def.id);
      } else {
        this.mountCloudVeiledNode(def, i);
      }
    }

    // 额外的自由跟读，不改变六岛的集星和解锁条件。
    const balloon = new Sprite(getTex('lv_balloon'));
    this.balloon = balloon;
    balloon.anchor.set(0.5);
    balloon.position.set(960, 167);
    balloon.scale.set(265 / balloon.texture.height);
    balloon.eventMode = 'static';
    balloon.cursor = 'pointer';
    balloon.on('pointertap', () => this.ctx.goBalloon());
    this.root.addChild(balloon);

    // 5. Studio 3D clay Doudou & Gulu mascots flanking the island
    const totalStars = MAP_NODES.reduce((sum, n) => sum + (this.ctx.save.levelStars[n.id] ?? 0), 0);
    const allCleared = totalStars >= MAP_NODES.length * 3;
    this.mountDoudou(allCleared);
    this.mountMapGulu();

    // 6. Smart pointing hand guides to the next unplayed stop (hides once all unlocked stops have stars!)
    this.handHint = new HandHint();
    if (spotlight) {
      this.handHint.pointAt(spotlight.x + 62, spotlight.y + 28);
    }
    this.root.addChild(this.handHint);

    // 7. Warm spoken welcome once on first entry, or grand all-clear fanfare when all 18 stars are earned!
    if (allCleared && !this.ctx.hasWelcomed) {
      this.ctx.hasWelcomed = true;
      this.ctx.fx.burst(DESIGN_W / 2, 340, 34, 'confetti');
      void this.ctx.voice.play(
        'tts-v5/v5_all_clear.mp3',
        '哇，六个小岛全部点亮啦！你是黏土岛的超级大明星！'
      );
    } else if (!this.ctx.hasWelcomed) {
      this.ctx.hasWelcomed = true;
      void this.ctx.voice.say('welcome');
    }
  }

  private mountUnlockedNode(def: MapNodeDef, isSpotlight: boolean): void {
    const holder = new Container();
    holder.position.set(def.x, def.y);

    // Warm golden glow ring pulsing under the recommended next stop
    if (isSpotlight) {
      const halo = new Graphics();
      halo.ellipse(0, 26, 134, 78).fill({ color: 0xffe46b, alpha: 0.42 });
      halo.ellipse(0, 26, 114, 64).stroke({ color: 0xffffff, alpha: 0.85, width: 6 });
      holder.addChild(halo);
      this.activeHalo = halo;
      this.activeNode = holder;
      this.activeNodeDef = def;
    }

    // Soft contact shadow on sand road
    const shadow = new Graphics();
    shadow.ellipse(0, 56, 98, 40).fill({ color: 0x8a5b2b, alpha: 0.26 });
    holder.addChild(shadow);

    // Studio 3D Clay pedestal sprite
    const icon = new Sprite(getTex(def.artKey));
    icon.anchor.set(0.5, 0.56);
    const scale = 216 / Math.max(1, icon.texture.width, icon.texture.height);
    icon.scale.set(scale);
    holder.addChild(icon);

    // Earned star smile-arc tucked cleanly under pedestal rim
    const stars = this.ctx.save.levelStars[def.id] ?? 0;
    if (stars > 0) {
      const starRow = new Container();
      starRow.position.set(0, 86);
      for (let s = 0; s < 3; s++) {
        const filled = s < stars;
        const g = new Graphics();
        const pts: number[] = [];
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? 19 : 9;
          const a = (k * Math.PI) / 5 - Math.PI / 2;
          pts.push(Math.cos(a) * r, Math.sin(a) * r);
        }
        const shPts = pts.map((v, idx) => (idx % 2 === 1 ? v + 4 : v));
        g.poly(shPts).fill({ color: 0x6b441e, alpha: 0.25 });
        g.poly(pts)
          .fill({ color: filled ? 0xffd23f : 0xe5d6b8 })
          .stroke({ color: 0xffffff, width: 3.5 });
        g.position.set((s - 1) * 44, s === 1 ? 7 : 0);
        starRow.addChild(g);
      }
      holder.addChild(starRow);
    }

    // Hover highlight ring when hand/pointer aims at pedestal
    const hoverRing = new Graphics();
    hoverRing.ellipse(0, 34, 126, 70).stroke({ color: 0xffffff, width: 7, alpha: 0.92 });
    hoverRing.visible = false;
    holder.addChild(hoverRing);

    // Generous toddler hit area (>= 230px diameter)
    holder.hitArea = new Circle(0, 0, 118);
    holder.eventMode = 'static';
    holder.cursor = 'pointer';

    const launchScene = () => {
      setSceneInteractionPhase('idle');
      if (def.id === 'feed_gulu') this.ctx.goFeedGulu();
      else if (def.id === 'train') this.ctx.goTrain();
      else if (def.id === 'slide') this.ctx.goSlide();
      else if (def.id === 'hanzi') this.ctx.goHanzi();
      else if (def.id === 'count') this.ctx.goCount();
      else if (def.id === 'shape') this.ctx.goShape();
    };

    holder.on('pointerover', () => {
      hoverRing.visible = true;
      setSceneInteractionPhase('hover');
      this.ctx.tweenMgr.cancelTarget(holder.scale);
      this.ctx.tweenMgr.cancelTarget(holder);
      void this.ctx.tweenMgr.to(holder.scale, { x: 1.11, y: 1.11 }, { duration: 120, ease: Ease.outBack });
      void this.ctx.tweenMgr
        .to(holder, { rotation: 0.05 }, { duration: 90, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(holder, { rotation: 0 }, { duration: 150, ease: Ease.outBack }));
    });

    holder.on('pointerout', () => {
      hoverRing.visible = false;
      setSceneInteractionPhase('idle');
      this.ctx.tweenMgr.cancelTarget(holder.scale);
      void this.ctx.tweenMgr.to(holder.scale, { x: 1, y: 1 }, { duration: 130, ease: Ease.outQuad });
    });

    holder.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      this.ctx.sfx.play('sparkle');
      this.handHint.hide();
      hoverRing.visible = false;
      setSceneInteractionPhase('idle');
      this.ctx.fx.burst(def.x, def.y - 10, 20, 'star');
      this.ctx.tweenMgr.cancelTarget(holder.scale);
      void this.ctx.tweenMgr
        .to(holder.scale, { x: 0.88, y: 0.88 }, { duration: 90, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(holder.scale, { x: 1.08, y: 1.08 }, { duration: 150, ease: Ease.outBack }))
        .then(launchScene);
    });

    this.root.addChild(holder);
  }

  private mountCloudVeiledNode(def: MapNodeDef, idx: number): void {
    const holder = new Container();
    holder.position.set(def.x, def.y);

    // Subtle peeking studio clay toy nestled inside a fluffy cloud bed
    const icon = new Sprite(getTex(def.artKey));
    icon.anchor.set(0.5, 0.56);
    const scale = 192 / Math.max(1, icon.texture.width, icon.texture.height);
    icon.scale.set(scale);
    icon.alpha = 0.88;
    icon.tint = 0xf4faff;
    holder.addChild(icon);

    // Fluffy studio 3D clay cloud cradling the pedestal base neatly (compact so neighbors breathe freely!)
    const cloudWrap = new Container();
    const flip = idx % 2 === 0 ? 1 : -1;
    const baseCloudScale = 0.51 + (idx % 3) * 0.025;
    const cloud = new Sprite(getTex('prop_fog_cloud'));
    cloud.anchor.set(0.5);
    cloud.scale.set(baseCloudScale * flip, baseCloudScale * 0.88);
    cloud.position.set(0, 38);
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
      this.ctx.fx.burst(def.x, def.y, 10, 'bubble');
      this.ctx.tweenMgr.cancelTarget(cloudWrap.scale);
      void this.ctx.tweenMgr
        .to(cloudWrap.scale, { x: 1.15, y: 0.88 }, { duration: 110, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(cloudWrap.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack }));

      void this.ctx.voice.play(
        'tts-v5/v5_locked.mp3',
        '前面的云朵以后会打开哦，先玩发光的这一关吧！'
      );
      const spotlightNode = this.activeNode;
      if (spotlightNode) {
        this.ctx.tweenMgr.cancelTarget(spotlightNode.scale);
        void this.ctx.tweenMgr
          .to(spotlightNode.scale, { x: 1.14, y: 1.14 }, { duration: 160, ease: Ease.outQuad })
          .then(() =>
            this.ctx.tweenMgr.to(spotlightNode.scale, { x: 1, y: 1 }, { duration: 240, ease: Ease.outBack })
          );
      }
    });

    this.root.addChild(holder);
  }

  private mountDoudou(allCleared = false): void {
    const holder = new Container();
    holder.position.set(324, 650);

    const shadow = new Graphics();
    shadow.ellipse(0, 6, 70, 22).fill({ color: 0x458534, alpha: 0.3 });
    holder.addChild(shadow);

    const sp = new Sprite(getTex(allCleared ? 'doudou_cheer' : 'doudou_clay'));
    sp.anchor.set(0.5, 0.94);
    const idleScale = 275 / Math.max(1, sp.texture.height);
    sp.scale.set(idleScale);
    holder.addChild(sp);

    // Gleaming golden island-master crown above Doudou once all 6 stops have 3 stars!
    if (allCleared) {
      const crown = new Graphics();
      crown
        .poly([-34, 0, -40, -34, -14, -14, 0, -42, 14, -14, 40, -34, 34, 0])
        .fill({ color: 0xffd23f })
        .stroke({ color: 0xffffff, width: 4 });
      crown.circle(0, -44, 7).fill({ color: 0xff6b8b });
      crown.circle(-40, -36, 6).fill({ color: 0x6ec3ff });
      crown.circle(40, -36, 6).fill({ color: 0x6ce5b1 });
      crown.position.set(0, -278);
      holder.addChild(crown);
    }

    holder.hitArea = new Circle(0, -110, 120);
    holder.eventMode = 'static';
    holder.cursor = 'pointer';

    let jumping = false;
    holder.on('pointerover', () => {
      setSceneInteractionPhase('hover');
      if (jumping) return;
      this.ctx.tweenMgr.cancelTarget(holder.scale);
      void this.ctx.tweenMgr.to(holder.scale, { x: 1.07, y: 1.07 }, { duration: 120, ease: Ease.outBack });
    });
    holder.on('pointerout', () => {
      setSceneInteractionPhase('idle');
      if (jumping) return;
      this.ctx.tweenMgr.cancelTarget(holder.scale);
      void this.ctx.tweenMgr.to(holder.scale, { x: 1, y: 1 }, { duration: 130, ease: Ease.outQuad });
    });
    holder.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (jumping) return;
      jumping = true;
      this.ctx.sfx.play('giggle');
      this.ctx.fx.burst(holder.x, holder.y - 185, 16, 'star');
      // Switch to studio 3D clay cheering jump pose while hopping!
      sp.texture = getTex('doudou_cheer');
      void this.ctx.voice.say('fox');
      void this.ctx.tweenMgr
        .to(sp, { y: -48 }, { duration: 190, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(sp, { y: 0 }, { duration: 280, ease: Ease.outBack }))
        .then(() => this.ctx.tweenMgr.wait(320))
        .finally(() => {
          if (!sp.destroyed) sp.texture = getTex('doudou_clay');
          jumping = false;
        });
    });

    this.doudouSprite = sp;
    this.root.addChild(holder);
  }

  private mountMapGulu(): void {
    const holder = new Container();
    holder.position.set(1620, 815);

    const shadow = new Graphics();
    shadow.ellipse(0, 18, 72, 22).fill({ color: 0x458534, alpha: 0.28 });
    holder.addChild(shadow);

    const sp = new Sprite(getTex('gulu_idle'));
    sp.anchor.set(0.5, 0.92);
    sp.scale.set(220 / Math.max(1, sp.texture.height));
    holder.addChild(sp);

    holder.hitArea = new Circle(0, -90, 105);
    holder.eventMode = 'static';
    holder.cursor = 'pointer';
    let cheering = false;
    holder.on('pointerdown', () => {
      this.ctx.sfx.unlock();
      if (cheering) return;
      cheering = true;
      this.ctx.sfx.play('burp');
      this.ctx.fx.burst(holder.x, holder.y - 120, 14, 'bubble');
      sp.texture = getTex('gulu_happy');
      void this.ctx.voice.say('hungry');
      void this.ctx.tweenMgr
        .to(sp, { y: -32 }, { duration: 160, ease: Ease.outQuad })
        .then(() => this.ctx.tweenMgr.to(sp, { y: 0 }, { duration: 240, ease: Ease.outBack }))
        .then(() => this.ctx.tweenMgr.wait(280))
        .finally(() => {
          if (!sp.destroyed) sp.texture = getTex('gulu_idle');
          cheering = false;
        });
    });
    this.root.addChild(holder);
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const t = this.elapsed / 1000;

    this.balloon.y = 167 + Math.sin(t * 1.65) * 9;
    for (const c of this.clouds) {
      c.sprite.x += (c.speed * dtMs) / 1000;
      if (c.sprite.x > DESIGN_W + 180) c.sprite.x = -180;
      c.sprite.y = c.baseY + Math.sin(t * 0.9 + c.phase) * 8;
    }

    for (const f of this.fogClouds) {
      f.container.x = f.baseX + Math.sin(t * 1.1 + f.phase) * 6;
      f.container.y = f.baseY + Math.cos(t * 0.85 + f.phase) * 3.5;
    }

    // Doudou calm breathing (2.4s cycle)
    if (this.doudouSprite) {
      const base = 275 / Math.max(1, this.doudouSprite.texture.height);
      const b = Math.sin(t * ((Math.PI * 2) / 2.4));
      this.doudouSprite.scale.set(base * (1 - b * 0.018), base * (1 + b * 0.024));
    }

    // Active spotlight stop inviting pulse
    if (this.activeNode && this.activeNodeDef && this.activeHalo) {
      const pulse = Math.sin(t * 3.1);
      this.activeNode.y = this.activeNodeDef.y + pulse * 4.5;
      this.activeHalo.scale.set(1 + pulse * 0.06);
      this.activeHalo.alpha = 0.72 + pulse * 0.24;
    }

    this.handHint.update(dtMs);
  }

  exit(): void {
    this.removeVoicePicker?.();
    setSceneInteractionPhase('idle');
    this.ctx.tweenMgr.cancelAll();
    this.ctx.voice.stop();
  }
}
