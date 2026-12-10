import { Container, Graphics } from 'pixi.js';
import type { IslandId } from '../core/SaveStore';
import { PixiStage } from '../engine/PixiStage';

interface ThemePalette {
  skyStops: [number, number, number];
  sunColor: number;
  farHill: number;
  midHill: number;
  nearHill: number;
  accent: number;
  particleColor: number;
}

const PALETTES: Record<IslandId, ThemePalette> = {
  forest: {
    skyStops: [0x9be2ff, 0xd4f4ff, 0xf6fce8],
    sunColor: 0xffe46b,
    farHill: 0x7bc68a,
    midHill: 0x62bb74,
    nearHill: 0x4ca65f,
    accent: 0xff8a65,
    particleColor: 0xfff3a3,
  },
  valley: {
    skyStops: [0xb9d8ff, 0xe7efff, 0xfff5ec],
    sunColor: 0xffd57e,
    farHill: 0x91a8d0,
    midHill: 0x73988f,
    nearHill: 0x5c8b6f,
    accent: 0xff9ec2,
    particleColor: 0xffc6dc,
  },
  orchard: {
    skyStops: [0x8fd6ff, 0xd8f5ff, 0xfff5d6],
    sunColor: 0xffda47,
    farHill: 0xa4d16c,
    midHill: 0x82c459,
    nearHill: 0x63ad44,
    accent: 0xff6b5b,
    particleColor: 0xfff8c7,
  },
  bay: {
    skyStops: [0x79ceff, 0xc7eeff, 0xfff4d4],
    sunColor: 0xffe066,
    farHill: 0x5ab7e6,
    midHill: 0x3b9ed6,
    nearHill: 0xf4d38d,
    accent: 0xff6b5b,
    particleColor: 0xffffff,
  },
  discovery: {
    skyStops: [0xa9a4ff, 0xd9d4ff, 0xffefd8],
    sunColor: 0xffe270,
    farHill: 0x8b84d6,
    midHill: 0x6ca89f,
    nearHill: 0x55a87a,
    accent: 0xff9f43,
    particleColor: 0xffe97f,
  },
};

interface Drifter {
  gfx: Container;
  x: number;
  y: number;
  speed: number;
  phase: number;
  amp: number;
}

const STROKE = 0x4a342a;

/**
 * Full-bleed 60fps PixiJS v8 Multi-Layer Parallax Storybook World Map Backdrop.
 *
 * Replaces flat 2-color CSS sky/ground with atmospheric depth, glowing sunbeams,
 * drifting volumetric clouds, island-specific animated landmarks (windmill, sailboat,
 * hot-air balloons, pagoda, pine forest), ambient fireflies/petals, and smooth pointer parallax.
 */
export class IslandBackdropPixi {
  private readonly stage: PixiStage;
  private readonly island: IslandId;
  private destroyed = false;

  private farLayer = new Container();
  private midLayer = new Container();
  private nearLayer = new Container();
  private fxLayer = new Container();

  private sunRays = new Graphics();
  private windmillBlades: Container | null = null;
  private sailboat: Container | null = null;
  private oceanWaveA: Graphics | null = null;
  private oceanWaveB: Graphics | null = null;
  private swayProps: Array<{ node: Container; phase: number; speed: number; amp: number }> = [];
  private clouds: Drifter[] = [];
  private particles: Array<{ gfx: Graphics; x: number; y: number; vx: number; vy: number; phase: number }> = [];

  private targetParallaxX = 0;
  private targetParallaxY = 0;
  private parallaxX = 0;
  private parallaxY = 0;

  constructor(host: HTMLElement, island: IslandId, lowPower = false) {
    this.island = island;
    const w = host.clientWidth || window.innerWidth || 1280;
    const h = host.clientHeight || window.innerHeight || 720;

    this.stage = new PixiStage({
      host,
      width: w,
      height: h,
      className: 'v3-map-pixi-canvas',
      lowPower,
    });
    this.stage.observeHostResize();

    void this.stage.whenReady().then((ok) => {
      if (!ok || this.destroyed) return;
      this.buildScene();
      this.stage.onTick((dt, elapsed) => this.update(dt, elapsed));
    });
  }

  public setParallax(nx: number, ny: number): void {
    this.targetParallaxX = Math.max(-1, Math.min(1, nx));
    this.targetParallaxY = Math.max(-1, Math.min(1, ny));
  }

  private buildScene(): void {
    const pal = PALETTES[this.island];
    const w = this.stage.width;
    const h = this.stage.height;

    // Layer 0: Multi-band atmospheric sky
    const sky = new Graphics();
    const bands = 18;
    for (let i = 0; i < bands; i += 1) {
      const t = i / (bands - 1);
      const color = t < 0.5
        ? lerpColor(pal.skyStops[0], pal.skyStops[1], t * 2)
        : lerpColor(pal.skyStops[1], pal.skyStops[2], (t - 0.5) * 2);
      sky.rect(0, (i * h) / bands, w + 4, h / bands + 4).fill(color);
    }
    this.stage.root.addChild(sky);

    // Radiant Sun + Rotating Sunbeams
    const sunX = w * 0.84;
    const sunY = h * 0.2;
    this.sunRays = new Graphics();
    for (let i = 0; i < 12; i += 1) {
      const a = (i * Math.PI * 2) / 12;
      this.sunRays
        .moveTo(0, 0)
        .lineTo(Math.cos(a - 0.08) * 190, Math.sin(a - 0.08) * 190)
        .lineTo(Math.cos(a + 0.08) * 190, Math.sin(a + 0.08) * 190)
        .closePath()
        .fill({ color: pal.sunColor, alpha: 0.14 });
    }
    this.sunRays.position.set(sunX, sunY);
    this.farLayer.addChild(this.sunRays);

    const sunCore = new Graphics();
    sunCore.circle(sunX, sunY, 54).fill({ color: pal.sunColor, alpha: 0.35 });
    sunCore.circle(sunX, sunY, 38).fill(pal.sunColor).stroke({ color: 0xfff8dc, width: 4 });
    this.farLayer.addChild(sunCore);

    // Volumetric multi-puff clouds
    for (let i = 0; i < 6; i += 1) {
      const c = this.makeCloud(0.75 + (i % 3) * 0.28);
      const cx = ((i * 0.21 + 0.05) % 1.15) * w;
      const cy = h * (0.1 + (i % 3) * 0.085);
      c.position.set(cx, cy);
      this.farLayer.addChild(c);
      this.clouds.push({
        gfx: c,
        x: cx,
        y: cy,
        speed: 12 + (i % 4) * 5,
        phase: i * 1.1,
        amp: 4 + (i % 2) * 3,
      });
    }

    // Far storybook mountain/hill silhouette
    const farHills = new Graphics();
    farHills
      .moveTo(-60, h)
      .lineTo(-60, h * 0.62)
      .quadraticCurveTo(w * 0.18, h * 0.44, w * 0.4, h * 0.6)
      .quadraticCurveTo(w * 0.65, h * 0.42, w * 0.88, h * 0.58)
      .quadraticCurveTo(w * 1.02, h * 0.5, w + 80, h * 0.62)
      .lineTo(w + 80, h)
      .closePath()
      .fill({ color: pal.farHill, alpha: 0.72 });
    this.farLayer.addChild(farHills);

    // Mid-ground terrain or ocean
    if (this.island === 'bay') {
      const sea = new Graphics();
      sea.rect(-60, h * 0.56, w + 120, h * 0.5).fill(pal.midHill);
      this.midLayer.addChild(sea);

      this.oceanWaveA = this.makeWaveStrip(w + 200, 0x87dcff, 0.45);
      this.oceanWaveA.position.set(-80, h * 0.62);
      this.oceanWaveB = this.makeWaveStrip(w + 200, 0xffffff, 0.35);
      this.oceanWaveB.position.set(-100, h * 0.7);
      this.midLayer.addChild(this.oceanWaveA, this.oceanWaveB);

      // Bobbing storybook sailboat
      this.sailboat = this.makeSailboat();
      this.sailboat.position.set(w * 0.78, h * 0.62);
      this.midLayer.addChild(this.sailboat);

      // Lighthouse on distant cape
      const lh = this.makeLighthouse();
      lh.position.set(w * 0.14, h * 0.57);
      this.midLayer.addChild(lh);

      // Warm sandy beach foreground
      const beach = new Graphics();
      beach
        .moveTo(-60, h)
        .lineTo(-60, h * 0.76)
        .quadraticCurveTo(w * 0.3, h * 0.68, w * 0.62, h * 0.76)
        .quadraticCurveTo(w * 0.86, h * 0.81, w + 80, h * 0.73)
        .lineTo(w + 80, h)
        .closePath()
        .fill(pal.nearHill)
        .stroke({ color: STROKE, width: 3, alpha: 0.18 });
      this.nearLayer.addChild(beach);
    } else {
      const midHills = new Graphics();
      midHills
        .moveTo(-60, h)
        .lineTo(-60, h * 0.66)
        .quadraticCurveTo(w * 0.25, h * 0.54, w * 0.52, h * 0.65)
        .quadraticCurveTo(w * 0.78, h * 0.72, w + 80, h * 0.58)
        .lineTo(w + 80, h)
        .closePath()
        .fill(pal.midHill);
      this.midLayer.addChild(midHills);

      const nearHills = new Graphics();
      nearHills
        .moveTo(-60, h)
        .lineTo(-60, h * 0.75)
        .quadraticCurveTo(w * 0.28, h * 0.69, w * 0.56, h * 0.77)
        .quadraticCurveTo(w * 0.84, h * 0.83, w + 80, h * 0.72)
        .lineTo(w + 80, h)
        .closePath()
        .fill(pal.nearHill);
      this.nearLayer.addChild(nearHills);

      this.addIslandLandmarks(w, h);
    }

    // Ambient floating fireflies / cherry petals / sparkles
    const particleCount = 18;
    for (let i = 0; i < particleCount; i += 1) {
      const p = new Graphics();
      const r = 3 + (i % 4) * 1.4;
      if (this.island === 'valley') {
        p.ellipse(0, 0, r * 1.4, r * 0.8).fill({ color: pal.particleColor, alpha: 0.8 });
      } else {
        p.circle(0, 0, r).fill({ color: pal.particleColor, alpha: 0.72 });
      }
      const px = Math.random() * w;
      const py = Math.random() * h * 0.85;
      p.position.set(px, py);
      this.fxLayer.addChild(p);
      this.particles.push({
        gfx: p,
        x: px,
        y: py,
        vx: (this.island === 'valley' ? 18 : 8) + Math.random() * 14,
        vy: this.island === 'valley' ? 12 + Math.random() * 14 : -6 - Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.stage.root.addChild(this.farLayer, this.midLayer, this.nearLayer, this.fxLayer);
  }

  private addIslandLandmarks(w: number, h: number): void {
    if (this.island === 'forest') {
      const xs = [0.08, 0.16, 0.84, 0.92, 0.5];
      xs.forEach((xr, i) => {
        const tree = this.makeStorybookTree(i % 2 === 0 ? 0x3b945e : 0x56b868, 0.8 + (i % 3) * 0.18);
        tree.position.set(w * xr, h * (i % 2 === 0 ? 0.67 : 0.72));
        this.midLayer.addChild(tree);
        this.swayProps.push({ node: tree, phase: i * 1.3, speed: 1.6, amp: 0.04 });
      });
    } else if (this.island === 'orchard') {
      // Spinning storybook windmill
      const mill = new Container();
      mill.position.set(w * 0.86, h * 0.62);
      const tower = new Graphics();
      tower
        .moveTo(-22, 42)
        .lineTo(-14, -26)
        .lineTo(14, -26)
        .lineTo(22, 42)
        .closePath()
        .fill(0xfff4dc)
        .stroke({ color: STROKE, width: 3.5 });
      tower
        .moveTo(-20, -24)
        .lineTo(0, -48)
        .lineTo(20, -24)
        .closePath()
        .fill(0xff6b5b)
        .stroke({ color: STROKE, width: 3.5, join: 'round' });
      mill.addChild(tower);

      const blades = new Container();
      blades.position.set(0, -22);
      const bG = new Graphics();
      for (let i = 0; i < 4; i += 1) {
        const ang = (i * Math.PI) / 2;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        bG.moveTo(0, 0).lineTo(dx * 48, dy * 48).stroke({ color: STROKE, width: 4 });
        bG.circle(dx * 34, dy * 34, 9).fill(0xffd23f).stroke({ color: STROKE, width: 2.5 });
      }
      bG.circle(0, 0, 7).fill(0xff6b5b).stroke({ color: STROKE, width: 3 });
      blades.addChild(bG);
      mill.addChild(blades);
      this.windmillBlades = blades;
      this.midLayer.addChild(mill);

      // Apple trees
      for (const xr of [0.1, 0.19, 0.74]) {
        const tree = this.makeStorybookTree(0x5bbf5a, 0.9, true);
        tree.position.set(w * xr, h * 0.68);
        this.midLayer.addChild(tree);
        this.swayProps.push({ node: tree, phase: xr * 10, speed: 1.5, amp: 0.035 });
      }
    } else if (this.island === 'valley') {
      // Distant pastel pagoda silhouette
      const pagoda = new Graphics();
      pagoda.rect(-24, -18, 48, 36).fill(0xfff2dc).stroke({ color: STROKE, width: 3 });
      pagoda.moveTo(-36, -16).lineTo(0, -34).lineTo(36, -16).closePath().fill(0xd95f59).stroke({ color: STROKE, width: 3 });
      pagoda.moveTo(-28, -32).lineTo(0, -48).lineTo(28, -32).closePath().fill(0xd95f59).stroke({ color: STROKE, width: 3 });
      pagoda.position.set(w * 0.84, h * 0.6);
      this.midLayer.addChild(pagoda);

      for (const xr of [0.1, 0.22, 0.72]) {
        const blossom = this.makeStorybookTree(0xffa7c4, 0.88);
        blossom.position.set(w * xr, h * 0.7);
        this.midLayer.addChild(blossom);
        this.swayProps.push({ node: blossom, phase: xr * 9, speed: 1.7, amp: 0.045 });
      }
    } else if (this.island === 'discovery') {
      // Floating colorful hot-air balloons
      const balloonSpecs = [
        { x: 0.14, y: 0.34, color: 0xff6b5b, scale: 0.9 },
        { x: 0.74, y: 0.28, color: 0xffd23f, scale: 0.72 },
      ];
      balloonSpecs.forEach((b, i) => {
        const node = new Container();
        const g = new Graphics();
        g.circle(0, -18, 24).fill(b.color).stroke({ color: STROKE, width: 3.5 });
        g.ellipse(0, -18, 10, 23).fill({ color: 0xffffff, alpha: 0.35 });
        g.roundRect(-8, 14, 16, 12, 3).fill(0xc98a5b).stroke({ color: STROKE, width: 2.5 });
        g.moveTo(-8, 4).lineTo(-6, 14).moveTo(8, 4).lineTo(6, 14).stroke({ color: STROKE, width: 2 });
        node.addChild(g);
        node.position.set(w * b.x, h * b.y);
        node.scale.set(b.scale);
        this.farLayer.addChild(node);
        this.swayProps.push({ node, phase: i * 2.1, speed: 1.2, amp: 0.06 });
      });
    }
  }

  private makeCloud(scale: number): Container {
    const c = new Container();
    const g = new Graphics();
    g.circle(-28, 6, 20).fill({ color: 0xffffff, alpha: 0.92 });
    g.circle(0, -4, 28).fill({ color: 0xffffff, alpha: 0.94 });
    g.circle(30, 6, 21).fill({ color: 0xffffff, alpha: 0.92 });
    g.roundRect(-42, 4, 86, 22, 11).fill({ color: 0xffffff, alpha: 0.92 });
    c.addChild(g);
    c.scale.set(scale);
    return c;
  }

  private makeStorybookTree(leafColor: number, scale: number, withApples = false): Container {
    const t = new Container();
    const g = new Graphics();
    g.roundRect(-8, -10, 16, 46, 6).fill(0x9b6642).stroke({ color: STROKE, width: 3.5 });
    g.circle(-18, -18, 22).fill(leafColor).stroke({ color: STROKE, width: 3.5 });
    g.circle(18, -18, 22).fill(leafColor).stroke({ color: STROKE, width: 3.5 });
    g.circle(0, -34, 26).fill(leafColor).stroke({ color: STROKE, width: 3.5 });
    if (withApples) {
      g.circle(-14, -22, 5).fill(0xff5a5f);
      g.circle(14, -18, 5).fill(0xff5a5f);
      g.circle(2, -38, 5).fill(0xff5a5f);
    }
    t.addChild(g);
    t.scale.set(scale);
    return t;
  }

  private makeWaveStrip(width: number, color: number, alpha: number): Graphics {
    const g = new Graphics();
    const step = 76;
    g.moveTo(0, 20);
    for (let x = 0; x <= width; x += step) {
      g.quadraticCurveTo(x + step * 0.25, 0, x + step * 0.5, 10);
      g.quadraticCurveTo(x + step * 0.75, 20, x + step, 10);
    }
    g.stroke({ color, width: 5, alpha, cap: 'round' });
    return g;
  }

  private makeSailboat(): Container {
    const b = new Container();
    const g = new Graphics();
    g.moveTo(-26, 0).lineTo(26, 0).lineTo(18, 14).lineTo(-18, 14).closePath()
      .fill(0xd96b43).stroke({ color: STROKE, width: 3 });
    g.moveTo(0, 0).lineTo(0, -38).stroke({ color: STROKE, width: 3.5 });
    g.moveTo(2, -36).lineTo(24, -6).lineTo(2, -6).closePath()
      .fill(0xfff7e6).stroke({ color: STROKE, width: 3, join: 'round' });
    g.moveTo(-2, -30).lineTo(-18, -8).lineTo(-2, -8).closePath()
      .fill(0xffd23f).stroke({ color: STROKE, width: 3, join: 'round' });
    b.addChild(g);
    return b;
  }

  private makeLighthouse(): Container {
    const c = new Container();
    const g = new Graphics();
    g.moveTo(-14, 24).lineTo(-9, -32).lineTo(9, -32).lineTo(14, 24).closePath()
      .fill(0xfff7e6).stroke({ color: STROKE, width: 3 });
    g.rect(-11, -12, 22, 12).fill(0xff6b5b);
    g.roundRect(-10, -44, 20, 14, 4).fill(0xffd93d).stroke({ color: STROKE, width: 3 });
    g.moveTo(-14, -44).lineTo(0, -58).lineTo(14, -44).closePath()
      .fill(0xff6b5b).stroke({ color: STROKE, width: 3 });
    c.addChild(g);
    return c;
  }

  private update(dt: number, elapsed: number): void {
    const w = this.stage.width;
    const h = this.stage.height;

    // Smooth parallax camera sway
    const ease = Math.min(1, dt * 4);
    this.parallaxX += (this.targetParallaxX - this.parallaxX) * ease;
    this.parallaxY += (this.targetParallaxY - this.parallaxY) * ease;

    this.farLayer.x = -this.parallaxX * 10;
    this.farLayer.y = -this.parallaxY * 5;
    this.midLayer.x = -this.parallaxX * 20;
    this.midLayer.y = -this.parallaxY * 9;
    this.nearLayer.x = -this.parallaxX * 30;
    this.nearLayer.y = -this.parallaxY * 12;

    this.sunRays.rotation = elapsed * 0.08;

    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > w + 120) c.x = -120;
      c.gfx.x = c.x;
      c.gfx.y = c.y + Math.sin(elapsed * 0.7 + c.phase) * c.amp;
    }

    if (this.windmillBlades) {
      this.windmillBlades.rotation += dt * 0.75;
    }
    if (this.sailboat) {
      this.sailboat.rotation = Math.sin(elapsed * 1.9) * 0.08;
      this.sailboat.y = h * 0.62 + Math.sin(elapsed * 2.4) * 5;
    }
    if (this.oceanWaveA) {
      this.oceanWaveA.x = -80 + Math.sin(elapsed * 1.2) * 24;
    }
    if (this.oceanWaveB) {
      this.oceanWaveB.x = -100 - Math.sin(elapsed * 0.9) * 28;
    }

    for (const sp of this.swayProps) {
      sp.node.rotation = Math.sin(elapsed * sp.speed + sp.phase) * sp.amp;
    }

    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt + Math.sin(elapsed * 2 + p.phase) * 8 * dt;
      if (p.x > w + 20) p.x = -20;
      if (p.y < -20) p.y = h * 0.85;
      if (p.y > h + 20) p.y = -15;
      p.gfx.position.set(p.x, p.y);
      p.gfx.alpha = 0.45 + 0.4 * Math.sin(elapsed * 2.5 + p.phase);
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.stage.destroy();
  }
}

function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}
