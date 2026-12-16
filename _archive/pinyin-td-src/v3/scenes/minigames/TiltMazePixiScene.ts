import Matter from 'matter-js';
import { Container, Graphics, Text } from 'pixi.js';
import { buildSessionItems } from '../../core/CurriculumEngine';
import { PixiStage } from '../../engine/PixiStage';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

const STROKE = 0x4a342a;

interface PocketItem {
  x: number;
  y: number;
  label: string;
  isTarget: boolean;
  color: number;
  view: Container;
  aura: Graphics;
}

/**
 * Palm-Tilt Rolling Maze (`tilt_maze`) — PixiJS v8 + Matter.js Edition:
 * - Handcrafted bevelled wooden tabletop labyrinth with real Matter.js walls & restitution bounces
 * - Palm pitch/roll, pointer pull, or arrow keys directly tilt `engine.gravity`
 * - Glossy 3D marble with drop shadow, specular highlight, luminous motion trail & vortex pockets
 */
export function mountTiltMazePixi(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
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

  const engine = Matter.Engine.create({ gravity: { x: 0, y: 0, scale: 0.001 } });
  const world = engine.world;

  // Outer wooden frame walls + interior labyrinth baffles
  const wallOpts = { isStatic: true, restitution: 0.65, friction: 0.05 };
  const wallSpecs = [
    { x: W / 2, y: 12, w: W, h: 24 },
    { x: W / 2, y: H - 12, w: W, h: 24 },
    { x: 12, y: H / 2, w: 24, h: H },
    { x: W - 12, y: H / 2, w: 24, h: H },
    { x: 325, y: 240, w: 32, h: 180 },
    { x: 635, y: 240, w: 32, h: 180 },
  ];
  const wallBodies = wallSpecs.map((ws) =>
    Matter.Bodies.rectangle(ws.x, ws.y, ws.w, ws.h, { ...wallOpts, chamfer: { radius: 8 } })
  );

  // Rolling glass marble
  const ballBody = Matter.Bodies.circle(480, 240, 26, {
    restitution: 0.62,
    friction: 0.02,
    frictionAir: 0.028,
    density: 0.004,
  });
  Matter.Composite.add(world, [...wallBodies, ballBody]);

  // Tactile knock feedback on wall collisions
  let lastBounceAt = 0;
  Matter.Events.on(engine, 'collisionStart', () => {
    const now = performance.now();
    if (now - lastBounceAt > 160) {
      const spd = Math.hypot(ballBody.velocity.x, ballBody.velocity.y);
      if (spd > 3.2) {
        lastBounceAt = now;
        stage.shake(3.5, 0.1);
        api.fx.playSfx('tap');
      }
    }
  });

  const boardLayer = new Container();
  const pocketsLayer = new Container();
  const trailGfx = new Graphics();
  const ballView = new Container();
  stage.root.addChild(boardLayer, pocketsLayer, trailGfx, ballView);

  let roundIdx = 0;
  let destroyed = false;
  let tiltInput = { gx: 0, gy: 0 };
  const keys = new Set<string>();
  let pockets: PocketItem[] = [];
  const trailPoints: Array<{ x: number; y: number }> = [];

  const buildBoard = () => {
    const g = new Graphics();
    // Warm honey wooden board floor with subtle grain stripes
    g.rect(0, 0, W, H).fill(0xf6e3be);
    for (let y = 24; y < H - 24; y += 38) {
      g.rect(20, y, W - 40, 16).fill({ color: 0xebd1a0, alpha: 0.45 });
    }
    // Outer wooden border rails
    g.roundRect(6, 6, W - 12, H - 12, 18).stroke({ color: 0xb9773a, width: 22 });
    g.roundRect(14, 14, W - 28, H - 28, 12).stroke({ color: STROKE, width: 4, alpha: 0.55 });

    // Interior bevelled wooden maze baffles
    for (const ws of wallSpecs.slice(4)) {
      g.roundRect(ws.x - ws.w / 2 + 4, ws.y - ws.h / 2 + 6, ws.w, ws.h, 12).fill({ color: 0x4a342a, alpha: 0.2 });
      g.roundRect(ws.x - ws.w / 2, ws.y - ws.h / 2, ws.w, ws.h, 12)
        .fill(0xd6924b)
        .stroke({ color: STROKE, width: 4.5 });
      g.roundRect(ws.x - ws.w / 2 + 6, ws.y - ws.h / 2 + 8, 6, ws.h - 16, 3).fill({ color: 0xffe4b8, alpha: 0.5 });
    }
    boardLayer.addChild(g);

    // Glossy 3D red marble
    const shadow = new Graphics();
    shadow.ellipse(4, 9, 25, 18).fill({ color: 0x4a342a, alpha: 0.24 });
    const sphere = new Graphics();
    sphere.circle(0, 0, 26).fill(0xff5e52).stroke({ color: STROKE, width: 4.5 });
    sphere.circle(-4, -4, 18).fill({ color: 0xff8a7a, alpha: 0.55 });
    sphere.circle(-9, -9, 7).fill(0xfff8eb);
    ballView.addChild(shadow, sphere);
    ballView.position.set(480, 240);
  };

  const clearPockets = () => {
    for (const p of pockets) p.view.destroy({ children: true });
    pockets = [];
  };

  const setupRound = () => {
    if (destroyed) return;
    clearPockets();
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);
    api.audio.playSequence([
      { id: item.promptAudioId, text: item.promptText, pauseMs: 80 },
      { id: item.targetAudioId, text: item.targetValue, pauseMs: 0 },
    ]);

    Matter.Body.setPosition(ballBody, { x: 480, y: 240 });
    Matter.Body.setVelocity(ballBody, { x: 0, y: 0 });
    trailPoints.length = 0;

    const corners = [
      { x: 155, y: 120, color: 0xffd23f },
      { x: 805, y: 120, color: 0x72ceff },
      { x: 805, y: 360, color: 0xff9ca8 },
    ].sort(() => Math.random() - 0.5);

    const others = item.distractorArts ?? ['moon', 'cloud'];
    const specs = [
      { ...corners[0]!, label: item.targetValue, isTarget: true },
      { ...corners[1]!, label: others[0] ?? '?', isTarget: false },
      { ...corners[2]!, label: others[1] ?? '?', isTarget: false },
    ];

    pockets = specs.map((sp) => {
      const view = new Container();
      const aura = new Graphics();
      if (sp.isTarget) {
        aura.circle(0, 0, 56).fill({ color: 0xffd23f, alpha: 0.28 });
      }
      const hole = new Graphics();
      hole.circle(0, 0, 46).fill(sp.isTarget ? 0xfff099 : 0xe5d4b7).stroke({ color: STROKE, width: 5 });
      hole.circle(0, 0, 36).stroke({ color: sp.isTarget ? 0xffa62b : 0xb8a384, width: 3, alpha: 0.65 });

      const txt = new Text({
        text: sp.isTarget ? `⭐${sp.label}` : sp.label,
        style: {
          fontFamily: 'ZCOOL KuaiLe, PingFang SC, sans-serif',
          fontSize: 24,
          fontWeight: 'bold',
          fill: 0x4a342a,
        },
      });
      txt.anchor.set(0.5);
      view.addChild(aura, hole, txt);
      view.position.set(sp.x, sp.y);
      pocketsLayer.addChild(view);

      return { ...sp, view, aura };
    });
  };

  const unsubTilt = api.hand.on('tilt', ({ pitch, roll }) => {
    tiltInput = { gx: roll * 2.1, gy: pitch * 2.1 };
  });

  const onPointerMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const px = ((e.clientX - r.left) / Math.max(1, r.width)) * W;
    const py = ((e.clientY - r.top) / Math.max(1, r.height)) * H;
    tiltInput = {
      gx: Math.max(-2.2, Math.min(2.2, (px - ballBody.position.x) * 0.0085)),
      gy: Math.max(-2.2, Math.min(2.2, (py - ballBody.position.y) * 0.0085)),
    };
  };
  canvas.addEventListener('pointermove', onPointerMove);

  const onKeyDown = (e: KeyboardEvent) => keys.add(e.key);
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  void stage.whenReady().then((ok) => {
    if (!ok || destroyed) return;
    buildBoard();
    stage.onTick((dt, elapsed) => {
      let gx = tiltInput.gx;
      let gy = tiltInput.gy;
      if (keys.has('ArrowLeft')) gx = -2.2;
      if (keys.has('ArrowRight')) gx = 2.2;
      if (keys.has('ArrowUp')) gy = -2.2;
      if (keys.has('ArrowDown')) gy = 2.2;

      engine.gravity.x = gx;
      engine.gravity.y = gy;
      Matter.Engine.update(engine, Math.min(24, dt * 1000));

      const bx = ballBody.position.x;
      const by = ballBody.position.y;
      ballView.position.set(bx, by);

      // Luminous rolling trail
      trailPoints.push({ x: bx, y: by });
      if (trailPoints.length > 16) trailPoints.shift();
      trailGfx.clear();
      for (let i = 1; i < trailPoints.length; i += 1) {
        const prev = trailPoints[i - 1]!;
        const curr = trailPoints[i]!;
        const frac = i / trailPoints.length;
        trailGfx
          .moveTo(prev.x, prev.y)
          .lineTo(curr.x, curr.y)
          .stroke({ color: 0xffb347, width: frac * 14, alpha: frac * 0.42, cap: 'round' });
      }

      // Pulse target aura & check pocket capture
      for (const p of pockets) {
        if (p.isTarget) {
          p.aura.scale.set(1 + Math.sin(elapsed * 5) * 0.08);
        }
        const dist = Math.hypot(bx - p.x, by - p.y);
        if (dist < 52) {
          if (p.isTarget) {
            const rect = canvas.getBoundingClientRect();
            stage.shake(8, 0.2);
            api.fx.burst(
              rect.left + (p.x / W) * rect.width,
              rect.top + (p.y / H) * rect.height,
              26,
              'star'
            );
            api.fx.playSfx('chest');
            api.audio.playVoice('good', '滚进宝箱啦！');
            roundIdx += 1;
            setupRound();
            break;
          } else {
            // Soft elastic bump away from wrong pocket
            const dx = (bx - p.x) / Math.max(1, dist);
            const dy = (by - p.y) / Math.max(1, dist);
            Matter.Body.setVelocity(ballBody, { x: dx * 7, y: dy * 7 });
            api.fx.playSfx('gentle');
          }
        }
      }
    });
  });

  setupRound();

  return {
    destroy() {
      destroyed = true;
      unsubTilt();
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      clearPockets();
      Matter.World.clear(world, false);
      Matter.Engine.clear(engine);
      stage.destroy();
      shell.wrap.remove();
    },
  };
}
