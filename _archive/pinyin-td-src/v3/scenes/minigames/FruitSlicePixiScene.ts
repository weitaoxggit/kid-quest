import Matter from 'matter-js';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { segmentCircleIntersect } from '../../../quest/input/GesturePrimitives';
import { buildSessionItems } from '../../core/CurriculumEngine';
import { V3_AGE_PROFILES } from '../../core/SaveStore';
import { loadLocalIconTexture, PixiStage } from '../../engine/PixiStage';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

const STROKE = 0x4a342a;

interface FruitEntity {
  body: Matter.Body;
  view: Container;
  r: number;
  label: string;
  isTarget: boolean;
  color: number;
  sliced: boolean;
}

interface SlicedHalf {
  body: Matter.Body;
  view: Container;
  life: number;
}

interface JuiceDrop {
  gfx: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

/**
 * Dual-Blade Fruit Slice (`fruit_slice`) — PixiJS v8 + Matter.js Edition:
 * - Real parabolic rigid-body fruits with glossy highlight, leaf stem & 3D texture
 * - Slicing physically splits the fruit into TWO rotating Matter.js halves + juice splash
 * - Brief impact hit-stop + micro camera shake for arcade satisfaction
 */
export function mountFruitSlicePixi(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const profile = V3_AGE_PROFILES[api.save.ageBand];
  const shell = createSceneShell(host, api, items.length);

  const W = 960;
  const H = 480;
  const stage = new PixiStage({
    host: shell.body,
    width: W,
    height: H,
    className: 'v3-game-canvas',
    lowPower: api.save.qualityMode === 'tv',
  });
  const canvas = stage.canvas;

  const engine = Matter.Engine.create({ gravity: { x: 0, y: 0.42, scale: 0.001 } });
  const world = engine.world;

  const bgLayer = new Container();
  const gameLayer = new Container();
  const fxLayer = new Container();
  stage.root.addChild(bgLayer, gameLayer, fxLayer);

  let roundIdx = 0;
  let destroyed = false;
  let roundLocked = false;
  let fruits: FruitEntity[] = [];
  let halves: SlicedHalf[] = [];
  let droplets: JuiceDrop[] = [];
  let prevPtr: { x: number; y: number } | null = null;
  let ptrDown = false;
  const timers: number[] = [];

  const FRUIT_COLORS = [0xff5f5f, 0xffc83d, 0x58cc71, 0x4db8ff];
  const FRUIT_ARTS = ['apple', 'orange', 'watermelon', 'peach'];

  const buildBackdrop = () => {
    // Warm sunlit orchard dojo backdrop
    const bg = new Graphics();
    bg.rect(0, 0, W, H).fill(0xfff1d6);
    // Warm wooden dojo horizontal planks
    for (let y = 0; y < H; y += 68) {
      bg.rect(0, y, W, 64).fill(y % 136 === 0 ? 0xf6dfb8 : 0xefd3a4);
      bg.moveTo(0, y + 64).lineTo(W, y + 64).stroke({ color: 0xd9b37c, width: 3, alpha: 0.55 });
    }
    // Soft sunlight beams from top-left
    bg.moveTo(80, 0).lineTo(290, 0).lineTo(440, H).lineTo(180, H).closePath().fill({ color: 0xffffff, alpha: 0.18 });
    bg.moveTo(460, 0).lineTo(640, 0).lineTo(790, H).lineTo(560, H).closePath().fill({ color: 0xffffff, alpha: 0.14 });
    // Decorative bamboo frame border
    bg.roundRect(10, 10, W - 20, H - 20, 22).stroke({ color: 0x8f5d38, width: 10, alpha: 0.45 });
    bgLayer.addChild(bg);
  };

  const makeFruitView = (r: number, color: number, label: string, artId: string): Container => {
    const c = new Container();
    const g = new Graphics();
    // Soft shadow
    g.circle(4, 8, r).fill({ color: 0x4a342a, alpha: 0.16 });
    // Stem & leaf
    g.moveTo(0, -r + 4).lineTo(4, -r - 14).stroke({ color: STROKE, width: 5, cap: 'round' });
    g.ellipse(14, -r - 8, 12, 6).fill(0x6bcb77).stroke({ color: STROKE, width: 3.5 });
    // Juicy fruit body
    g.circle(0, 0, r).fill(color).stroke({ color: STROKE, width: 6 });
    // Inner cream rim + glossy highlight arc
    g.circle(0, 0, r - 9).stroke({ color: 0xffffff, width: 4, alpha: 0.35 });
    g.ellipse(-r * 0.34, -r * 0.34, r * 0.22, r * 0.12).fill({ color: 0xffffff, alpha: 0.65 });
    c.addChild(g);

    // Optional subtle 3D icon badge in top-right corner of fruit
    void loadLocalIconTexture(artId, import.meta.env?.BASE_URL ?? './').then((tex) => {
      if (!tex || destroyed || c.destroyed) return;
      const sp = new Sprite(tex);
      sp.anchor.set(0.5);
      sp.width = 40;
      sp.height = 40;
      sp.position.set(r * 0.56, -r * 0.56);
      c.addChild(sp);
    });

    const txt = new Text({
      text: label,
      style: {
        fontFamily: 'ZCOOL KuaiLe, PingFang SC, Microsoft YaHei, sans-serif',
        fontSize: label.length > 2 ? 36 : 50,
        fontWeight: 'bold',
        fill: 0x4a342a,
        stroke: { color: 0xfff9ec, width: 6 },
      },
    });
    txt.anchor.set(0.5);
    c.addChild(txt);
    return c;
  };

  const spawnFruitHalves = (f: FruitEntity, sliceAngle: number) => {
    const px = f.body.position.x;
    const py = f.body.position.y;
    for (const side of [-1, 1] as const) {
      const halfBody = Matter.Bodies.circle(px + side * 14, py, f.r * 0.55, {
        isSensor: true,
        frictionAir: 0.012,
      });
      Matter.Body.setVelocity(halfBody, {
        x: f.body.velocity.x * 0.4 + Math.cos(sliceAngle + side * 1.1) * 5.2,
        y: Math.min(-2.5, f.body.velocity.y * 0.5 - 2.6),
      });
      Matter.Body.setAngularVelocity(halfBody, side * (0.09 + Math.random() * 0.08));
      Matter.Composite.add(world, halfBody);

      const halfView = new Container();
      const g = new Graphics();
      const startA = side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5;
      const endA = side === -1 ? Math.PI * 1.5 : Math.PI * 0.5;
      g.moveTo(0, 0).arc(0, 0, f.r, startA, endA).closePath().fill(f.color).stroke({ color: STROKE, width: 5 });
      // Bright juicy inner flesh
      g.moveTo(0, 0).arc(0, 0, f.r - 10, startA, endA).closePath().fill(0xfff5db);
      halfView.addChild(g);
      halfView.position.set(px, py);
      halfView.rotation = sliceAngle;
      gameLayer.addChild(halfView);

      halves.push({ body: halfBody, view: halfView, life: 1.1 });
    }

    // Juice splatter droplets & splash ring
    const ring = new Graphics();
    ring.circle(0, 0, f.r * 0.7).stroke({ color: f.color, width: 8, alpha: 0.85 });
    ring.position.set(px, py);
    fxLayer.addChild(ring);
    droplets.push({ gfx: ring, x: px, y: py, vx: 0, vy: 0, life: 0, maxLife: 0.28 });

    for (let i = 0; i < 16; i += 1) {
      const ang = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.4;
      const spd = 140 + Math.random() * 260;
      const d = new Graphics();
      d.circle(0, 0, 5 + Math.random() * 7).fill(i % 3 === 0 ? 0xfff5db : f.color);
      d.position.set(px, py);
      fxLayer.addChild(d);
      droplets.push({
        gfx: d,
        x: px,
        y: py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
      });
    }
  };

  const clearFruits = () => {
    for (const f of fruits) {
      Matter.Composite.remove(world, f.body);
      f.view.destroy({ children: true });
    }
    fruits = [];
  };

  const spawnRound = () => {
    if (destroyed) return;
    clearFruits();
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    roundLocked = false;
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);
    api.audio.playSequence([
      { id: item.promptAudioId, text: item.promptText, pauseMs: 100 },
      { id: item.targetAudioId, text: item.targetValue, rate: profile.speechRate, pauseMs: 0 },
    ]);

    const count = Math.min(profile.optionCount, 3);
    const labels = [item.targetValue, ...(item.distractors ?? []).slice(0, count - 1)].sort(
      () => Math.random() - 0.5
    );
    const lanes = count === 2 ? [300, 660] : [210, 480, 750];

    fruits = labels.map((label, i) => {
      const r = 64;
      const color = FRUIT_COLORS[i % FRUIT_COLORS.length]!;
      const body = Matter.Bodies.circle(lanes[i]!, H + 30 + i * 24, r, {
        isSensor: true,
        frictionAir: 0.004,
      });
      Matter.Body.setVelocity(body, {
        x: (Math.random() - 0.5) * 1.4,
        y: -(10.2 + i * 0.45),
      });
      Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.035);
      Matter.Composite.add(world, body);

      const view = makeFruitView(r, color, label, FRUIT_ARTS[i % FRUIT_ARTS.length]!);
      view.position.set(body.position.x, body.position.y);
      gameLayer.addChild(view);

      return {
        body,
        view,
        r,
        label,
        isTarget: label === item.targetValue,
        color,
        sliced: false,
      };
    });
  };

  const testSlice = (x1: number, y1: number, x2: number, y2: number, slot: 0 | 1) => {
    if (destroyed || roundLocked) return;
    const rect = canvas.getBoundingClientRect();
    const toLocal = (sx: number, sy: number) => ({
      x: ((sx - rect.left) / Math.max(1, rect.width)) * W,
      y: ((sy - rect.top) / Math.max(1, rect.height)) * H,
    });
    const a = toLocal(x1, y1);
    const b = toLocal(x2, y2);
    api.fx.addTrail(x1, y1, x2, y2, slot);

    const sliceAngle = Math.atan2(b.y - a.y, b.x - a.x);
    for (const f of fruits) {
      if (f.sliced) continue;
      const fx = f.body.position.x;
      const fy = f.body.position.y;
      if (segmentCircleIntersect(a.x, a.y, b.x, b.y, fx, fy, f.r + 14)) {
        f.sliced = true;
        f.view.visible = false;
        spawnFruitHalves(f, sliceAngle);
        api.fx.playSfx('slice');

        if (f.isTarget) {
          roundLocked = true;
          stage.shake(11, 0.24);
          stage.hitStop(0.065);
          api.fx.burst(x2, y2, 26, 'star');
          api.fx.playSfx('correct');
          api.audio.playVoice('good', '切中啦！');
          roundIdx += 1;
          timers.push(
            window.setTimeout(() => {
              if (!destroyed) spawnRound();
            }, 820)
          );
          return;
        } else {
          stage.shake(5, 0.14);
          api.fx.playSfx('gentle');
          api.audio.playVoice('oops', '再找一找目标字母哦');
        }
      }
    }
  };

  const unsubSlice = api.hand.on('slice', ({ x1, y1, x2, y2, slot }) => {
    testSlice(x1, y1, x2, y2, slot);
  });

  const onDown = (e: PointerEvent) => {
    ptrDown = true;
    prevPtr = { x: e.clientX, y: e.clientY };
    testSlice(e.clientX - 6, e.clientY - 6, e.clientX + 6, e.clientY + 6, 0);
  };
  const onMove = (e: PointerEvent) => {
    if (!ptrDown || !prevPtr) return;
    testSlice(prevPtr.x, prevPtr.y, e.clientX, e.clientY, 0);
    prevPtr = { x: e.clientX, y: e.clientY };
  };
  const onUp = () => {
    ptrDown = false;
    prevPtr = null;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  void stage.whenReady().then((ok) => {
    if (!ok || destroyed) return;
    buildBackdrop();
    stage.onTick((dt) => {
      Matter.Engine.update(engine, Math.min(25, dt * 1000));

      for (const f of fruits) {
        if (f.sliced) continue;
        // Gentle bounce-back so toddlers never lose from fruits falling off-screen
        if (f.body.position.y > H + 68) {
          Matter.Body.setPosition(f.body, { x: f.body.position.x, y: H + 30 });
          Matter.Body.setVelocity(f.body, { x: (Math.random() - 0.5) * 1.4, y: -10.8 });
        }
        if (f.body.position.x < f.r + 18 || f.body.position.x > W - f.r - 18) {
          Matter.Body.setVelocity(f.body, { x: -f.body.velocity.x, y: f.body.velocity.y });
        }
        f.view.position.set(f.body.position.x, f.body.position.y);
        f.view.rotation = Math.sin(f.body.angle) * 0.25;
      }

      for (let i = halves.length - 1; i >= 0; i -= 1) {
        const h = halves[i]!;
        h.life -= dt;
        h.view.position.set(h.body.position.x, h.body.position.y);
        h.view.rotation = h.body.angle;
        h.view.alpha = Math.max(0, h.life);
        if (h.life <= 0) {
          Matter.Composite.remove(world, h.body);
          h.view.destroy({ children: true });
          halves.splice(i, 1);
        }
      }

      for (let i = droplets.length - 1; i >= 0; i -= 1) {
        const d = droplets[i]!;
        d.life += dt;
        if (d.life >= d.maxLife) {
          d.gfx.destroy();
          droplets.splice(i, 1);
          continue;
        }
        const p = d.life / d.maxLife;
        if (d.vx === 0 && d.vy === 0) {
          d.gfx.scale.set(1 + p * 1.4);
          d.gfx.alpha = 1 - p;
        } else {
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.vy += 480 * dt;
          d.gfx.position.set(d.x, d.y);
          d.gfx.alpha = 1 - p;
        }
      }
    });
  });

  spawnRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      unsubSlice();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      clearFruits();
      Matter.World.clear(world, false);
      Matter.Engine.clear(engine);
      stage.destroy();
      shell.wrap.remove();
    },
  };
}

/**
 * Two-Hand Steering Cockpit (`steer_drive`) — PixiJS v8 Scenic Storybook Highway:
 * Replaces flat red rectangle car with a detailed storybook convertible, scrolling road stripes,
 * swaying roadside trees, clouds, and wooden archway sign gates.
 */
export function mountSteerDrivePixi(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  const W = 960;
  const H = 480;
  const stage = new PixiStage({
    host: shell.body,
    width: W,
    height: H,
    className: 'v3-game-canvas',
    lowPower: api.save.qualityMode === 'tv',
  });
  const canvas = stage.canvas;

  let roundIdx = 0;
  let destroyed = false;
  let carX = 480;
  let targetCarX = 480;
  let wheelAngle = 0;
  let scrollY = 0;

  interface GateNode {
    x: number;
    y: number;
    label: string;
    isTarget: boolean;
    view: Container;
  }
  let gates: GateNode[] = [];
  const bgLayer = new Container();
  const roadMarks = new Graphics();
  const treesLayer = new Container();
  const gatesLayer = new Container();
  const carContainer = new Container();
  stage.root.addChild(bgLayer, roadMarks, treesLayer, gatesLayer, carContainer);

  const roadsideTrees: Array<{ gfx: Graphics; side: -1 | 1; y: number }> = [];

  const buildScene = () => {
    // Lush green meadow + paved highway + golden curbs
    const bg = new Graphics();
    bg.rect(0, 0, W, H).fill(0x7fd672);
    // Road shadow & asphalt
    bg.rect(96, 0, W - 192, H).fill(0x5b6472);
    // Warm cream road shoulders
    bg.rect(96, 0, 14, H).fill(0xfff4d6);
    bg.rect(W - 110, 0, 14, H).fill(0xfff4d6);
    bgLayer.addChild(bg);

    // Roadside trees
    for (let i = 0; i < 6; i += 1) {
      for (const side of [-1, 1] as const) {
        const t = new Graphics();
        t.circle(0, 0, 26).fill(0x49b05c).stroke({ color: STROKE, width: 4 });
        t.circle(-8, -8, 10).fill({ color: 0x8be88e, alpha: 0.65 });
        const x = side === -1 ? 48 : W - 48;
        const y = i * 96;
        t.position.set(x, y);
        treesLayer.addChild(t);
        roadsideTrees.push({ gfx: t, side, y });
      }
    }

    // Detailed cartoon red convertible car
    const car = new Graphics();
    // Contact shadow
    car.roundRect(-52, -38, 104, 88, 24).fill({ color: 0x000000, alpha: 0.2 });
    // Tires
    car.roundRect(-56, -34, 16, 26, 6).fill(0x2f2521);
    car.roundRect(40, -34, 16, 26, 6).fill(0x2f2521);
    car.roundRect(-56, 14, 16, 26, 6).fill(0x2f2521);
    car.roundRect(40, 14, 16, 26, 6).fill(0x2f2521);
    // Car chassis
    car.roundRect(-48, -44, 96, 88, 24).fill(0xff6457).stroke({ color: STROKE, width: 5 });
    // Racing stripe
    car.rect(-8, -42, 16, 84).fill({ color: 0xfff7e6, alpha: 0.85 });
    // Windshield
    car.roundRect(-34, -22, 68, 26, 10).fill(0xb9edff).stroke({ color: STROKE, width: 4 });
    // Headlights
    car.circle(-30, -40, 8).fill(0xffe46b).stroke({ color: STROKE, width: 3 });
    car.circle(30, -40, 8).fill(0xffe46b).stroke({ color: STROKE, width: 3 });
    // Cozy driver cabin seat
    car.roundRect(-28, 10, 56, 20, 8).fill(0xc98a5b).stroke({ color: STROKE, width: 3 });
    carContainer.addChild(car);
    carContainer.position.set(carX, 392);
  };

  const makeGateView = (label: string, isTarget: boolean): Container => {
    const c = new Container();
    const g = new Graphics();
    // Wooden archway posts + bright signboard
    g.roundRect(-94, -36, 188, 74, 20)
      .fill(isTarget ? 0xffe97f : 0xfff7e6)
      .stroke({ color: STROKE, width: 5 });
    g.roundRect(-84, -28, 168, 14, 7).fill({ color: 0xffffff, alpha: 0.45 });
    c.addChild(g);

    const txt = new Text({
      text: label,
      style: {
        fontFamily: 'ZCOOL KuaiLe, PingFang SC, Microsoft YaHei, sans-serif',
        fontSize: label.length > 3 ? 30 : 38,
        fontWeight: 'bold',
        fill: 0x4a342a,
      },
    });
    txt.anchor.set(0.5);
    c.addChild(txt);
    return c;
  };

  const clearGates = () => {
    for (const g of gates) g.view.destroy({ children: true });
    gates = [];
  };

  const spawnRound = () => {
    if (destroyed) return;
    clearGates();
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);
    api.audio.playSequence([
      { id: item.promptAudioId, text: item.promptText, pauseMs: 100 },
      { id: item.targetAudioId, text: item.targetValue, pauseMs: 0 },
    ]);

    const labels = [item.targetValue, ...(item.distractors ?? []).slice(0, 2)].sort(() => Math.random() - 0.5);
    const xs = [210, 480, 750];
    gates = labels.map((label, i) => {
      const isTarget = label === item.targetValue;
      const view = makeGateView(label, isTarget);
      view.position.set(xs[i]!, -50);
      gatesLayer.addChild(view);
      return { x: xs[i]!, y: -50, label, isTarget, view };
    });
  };

  const unsubSteer = api.hand.on('steer', ({ normalizedX, angleRad }) => {
    targetCarX = 150 + normalizedX * (W - 300);
    wheelAngle = angleRad;
  });

  const onPointerMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    targetCarX = 150 + nx * (W - 300);
    wheelAngle = (nx - 0.5) * 1.1;
  };
  canvas.addEventListener('pointermove', onPointerMove);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') targetCarX = Math.max(160, targetCarX - 180);
    if (e.key === 'ArrowRight') targetCarX = Math.min(W - 160, targetCarX + 180);
  };
  window.addEventListener('keydown', onKeyDown);

  void stage.whenReady().then((ok) => {
    if (!ok || destroyed) return;
    buildScene();
    stage.onTick((dt, elapsed) => {
      carX += (targetCarX - carX) * Math.min(1, dt * 10);
      carContainer.position.set(carX, 392 + Math.sin(elapsed * 14) * 2);
      carContainer.rotation = wheelAngle * 0.22;

      scrollY = (scrollY + 210 * dt) % 64;
      roadMarks.clear();
      for (let y = -64 + scrollY; y < H + 64; y += 64) {
        roadMarks.roundRect(344, y, 8, 34, 4).fill(0xfff7e6);
        roadMarks.roundRect(608, y, 8, 34, 4).fill(0xfff7e6);
      }

      for (const t of roadsideTrees) {
        t.y += 180 * dt;
        if (t.y > H + 40) t.y = -40;
        t.gfx.y = t.y;
      }

      for (const g of gates) {
        g.y += 100 * dt;
        g.view.position.set(g.x, g.y);
        if (g.y >= 340 && g.y <= 415 && Math.abs(g.x - carX) < 110) {
          if (g.isTarget) {
            const rect = canvas.getBoundingClientRect();
            stage.shake(7, 0.18);
            api.fx.burst(
              rect.left + (carX / W) * rect.width,
              rect.top + 0.78 * rect.height,
              24,
              'star'
            );
            api.fx.playSfx('correct');
            api.audio.playVoice('good', '嘀嘀！开对啦！');
            roundIdx += 1;
            spawnRound();
            break;
          } else {
            api.fx.playSfx('gentle');
            g.y = -90;
          }
        }
        if (g.y > H + 50) g.y = -60;
      }
    });
  });

  spawnRound();

  return {
    destroy() {
      destroyed = true;
      unsubSteer();
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      clearGates();
      stage.destroy();
      shell.wrap.remove();
    },
  };
}
