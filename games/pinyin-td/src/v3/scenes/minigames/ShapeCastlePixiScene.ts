import Matter from 'matter-js';
import { Container, Graphics } from 'pixi.js';
import { buildSessionItems } from '../../core/CurriculumEngine';
import { PixiStage } from '../../engine/PixiStage';
import { renderShapeSvg } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

const STROKE = 0x4a342a;

type ShapeKind = 'circle' | 'square' | 'triangle' | 'star' | 'heart' | 'diamond';

const SHAPE_HEX: Record<ShapeKind, number> = {
  circle: 0xff7a59,
  square: 0x4ab3ff,
  triangle: 0x56cc7d,
  star: 0xffd23f,
  heart: 0xff7ea8,
  diamond: 0xa87bff,
};

const SHAPE_CSS: Record<ShapeKind, string> = {
  circle: '#FF7A59',
  square: '#4AB3FF',
  triangle: '#56CC7D',
  star: '#FFD23F',
  heart: '#FF7EA8',
  diamond: '#A87BFF',
};

function drawPixiShape(g: Graphics, shape: ShapeKind, size: number, fill: number, hollow = false): void {
  const fillOpt = hollow ? { color: 0x4a342a, alpha: 0.14 } : fill;
  const strokeOpt = { color: STROKE, width: hollow ? 3.5 : 4.5, join: 'round' as const };
  switch (shape) {
    case 'circle':
      g.circle(0, 0, size).fill(fillOpt).stroke(strokeOpt);
      break;
    case 'square':
      g.roundRect(-size, -size, size * 2, size * 2, 10).fill(fillOpt).stroke(strokeOpt);
      break;
    case 'triangle':
      g.moveTo(0, -size)
        .lineTo(size * 1.05, size * 0.9)
        .lineTo(-size * 1.05, size * 0.9)
        .closePath()
        .fill(fillOpt)
        .stroke(strokeOpt);
      break;
    case 'star':
      g.star(0, 0, 5, size * 1.06, size * 0.48).fill(fillOpt).stroke(strokeOpt);
      break;
    case 'heart':
      g.moveTo(0, size * 0.95)
        .bezierCurveTo(-size * 1.15, size * 0.25, -size * 1.1, -size * 0.9, 0, -size * 0.32)
        .bezierCurveTo(size * 1.1, -size * 0.9, size * 1.15, size * 0.25, 0, size * 0.95)
        .closePath()
        .fill(fillOpt)
        .stroke(strokeOpt);
      break;
    case 'diamond':
      g.moveTo(0, -size * 1.05)
        .lineTo(size * 0.95, 0)
        .lineTo(0, size * 1.05)
        .lineTo(-size * 0.95, 0)
        .closePath()
        .fill(fillOpt)
        .stroke(strokeOpt);
      break;
  }
}

/**
 * Shape Sandcastle (`shape_castle`) — PixiJS v8 + Matter.js Real Drag-and-Snap Edition:
 * - Sunlit golden sandcastle rendered in PixiJS with animated waves & fluttering pennants
 * - Physical shape bricks drop onto the sandy beach tray with Matter.js gravity & bounce
 * - Kids can directly DRAG any shape brick and magnetically snap it into its matching castle window,
 *   while accessible one-tap slot buttons remain synced for toddlers & gesture dwell!
 */
export function mountShapeCastlePixi(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  const shapes: ShapeKind[] = items.map((i) => (i.shape ?? 'circle') as ShapeKind);
  const filledSet = new Set<number>();
  const bricksOrder: ShapeKind[] = [...shapes].sort(() => Math.random() - 0.5);
  let filled = 0;
  let destroyed = false;
  const timers: number[] = [];

  shell.setPrompt('把下面形状沙砖拖进城堡对应的窗户！');
  shell.setProgress(0, shapes.length);

  const W = 920;
  const H = 430;
  shell.body.innerHTML = `
    <div class="v3-castle-stage" style="position:relative;width:min(920px,94vw);height:min(430px,62vh)">
      <div class="v3-castle-pixi-host" style="position:absolute;inset:0"></div>
      <div class="v3-castle-slots-a11y" style="position:absolute;left:0;right:0;top:16%;display:flex;justify-content:center;gap:28px;pointer-events:none">
        ${shapes
          .map(
            (sh, i) => `<button type="button" class="v3-castle-slot-btn" data-slot="${i}" aria-label="${sh}"
              style="width:110px;height:110px;opacity:0.01;pointer-events:auto;cursor:pointer">${renderShapeSvg(sh, SHAPE_CSS[sh], true)}</button>`
          )
          .join('')}
      </div>
    </div>
  `;

  const pixiHost = shell.body.querySelector<HTMLElement>('.v3-castle-pixi-host')!;
  const stage = new PixiStage({
    host: pixiHost,
    width: W,
    height: H,
    className: 'v3-castle-canvas',
    lowPower: api.save.qualityMode === 'tv',
  });
  stage.canvas.style.width = '100%';
  stage.canvas.style.height = '100%';

  const engine = Matter.Engine.create({ gravity: { x: 0, y: 1.0, scale: 0.001 } });
  const floor = Matter.Bodies.rectangle(W / 2, H - 14, W, 28, { isStatic: true, friction: 0.6 });
  const leftWall = Matter.Bodies.rectangle(10, H / 2, 20, H, { isStatic: true });
  const rightWall = Matter.Bodies.rectangle(W - 10, H / 2, 20, H, { isStatic: true });
  Matter.Composite.add(engine.world, [floor, leftWall, rightWall]);

  interface SlotNode {
    idx: number;
    shape: ShapeKind;
    x: number;
    y: number;
    gfx: Graphics;
    halo: Graphics;
  }

  interface BrickNode {
    idx: number;
    shape: ShapeKind;
    body: Matter.Body;
    view: Container;
    placed: boolean;
  }

  const bgLayer = new Container();
  const slotsLayer = new Container();
  const bricksLayer = new Container();
  stage.root.addChild(bgLayer, slotsLayer, bricksLayer);

  const slotNodes: SlotNode[] = [];
  const brickNodes: BrickNode[] = [];
  let dragged: BrickNode | null = null;
  let dragTarget = { x: W / 2, y: H / 2 };
  const pennants: Graphics[] = [];

  const snapBrickToSlot = (brick: BrickNode, slot: SlotNode) => {
    if (brick.placed || filledSet.has(slot.idx) || destroyed) return;
    brick.placed = true;
    filledSet.add(slot.idx);
    filled += 1;
    shell.setProgress(filled, shapes.length);

    Matter.Body.setStatic(brick.body, true);
    Matter.Body.setPosition(brick.body, { x: slot.x, y: slot.y });
    Matter.Body.setAngle(brick.body, 0);
    brick.view.position.set(slot.x, slot.y);
    brick.view.rotation = 0;
    brick.view.scale.set(1.06);

    slot.halo.clear();
    const rect = stage.canvas.getBoundingClientRect();
    stage.shake(6, 0.16);
    api.fx.burst(
      rect.left + (slot.x / W) * rect.width,
      rect.top + (slot.y / H) * rect.height,
      20,
      'star'
    );
    api.fx.playSfx('correct');
    api.audio.playVoice('beach_place', '放对啦！');

    if (filled >= shapes.length) {
      timers.push(
        window.setTimeout(() => {
          if (!destroyed) api.onComplete(3);
        }, 800)
      );
    }
  };

  const buildScene = () => {
    // Sunny sky + sparkling ocean strip + golden sandy beach
    const bg = new Graphics();
    bg.roundRect(0, 0, W, H, 28).fill(0xc9f0ff).stroke({ color: STROKE, width: 5 });
    bg.rect(0, H * 0.42, W, H * 0.22).fill(0x5ec2f2);
    bg.roundRect(0, H * 0.58, W, H * 0.42, 24).fill(0xf7dc9e);

    // Storybook Sandcastle facade
    const castleX = 95;
    const castleW = W - 190;
    bg.roundRect(castleX, 78, castleW, 188, 22).fill(0xf4c977).stroke({ color: STROKE, width: 5 });
    // Battlements across top
    for (let x = castleX + 18; x < castleX + castleW - 40; x += 68) {
      bg.roundRect(x, 54, 42, 32, 8).fill(0xf4c977).stroke({ color: STROKE, width: 4.5 });
    }
    // Left & Right castle towers
    for (const tx of [castleX - 18, castleX + castleW - 32]) {
      bg.roundRect(tx, 58, 52, 208, 12).fill(0xeeb960).stroke({ color: STROKE, width: 5 });
      // Flagpole
      bg.moveTo(tx + 26, 58).lineTo(tx + 26, 18).stroke({ color: STROKE, width: 4 });
      const flag = new Graphics();
      flag.moveTo(0, 0).lineTo(34, 10).lineTo(0, 20).closePath().fill(0xff6b5b).stroke({ color: STROKE, width: 3 });
      flag.position.set(tx + 26, 18);
      bgLayer.addChild(flag);
      pennants.push(flag);
    }
    bgLayer.addChildAt(bg, 0);

    // Castle window cutouts
    const spacing = Math.min(165, (castleW - 80) / Math.max(1, shapes.length));
    const startX = W / 2 - ((shapes.length - 1) * spacing) / 2;
    shapes.forEach((sh, i) => {
      const sx = startX + i * spacing;
      const sy = 166;
      const halo = new Graphics();
      const gfx = new Graphics();
      drawPixiShape(gfx, sh, 40, SHAPE_HEX[sh], true);
      gfx.position.set(sx, sy);
      halo.position.set(sx, sy);
      slotsLayer.addChild(halo, gfx);
      slotNodes.push({ idx: i, shape: sh, x: sx, y: sy, gfx, halo });
    });

    // Physical draggable shape bricks on the beach
    const bSpacing = Math.min(155, (W - 220) / Math.max(1, bricksOrder.length));
    const bStartX = W / 2 - ((bricksOrder.length - 1) * bSpacing) / 2;
    bricksOrder.forEach((sh, i) => {
      const bx = bStartX + i * bSpacing;
      const by = H - 82;
      const body = Matter.Bodies.circle(bx, by - 40, 38, {
        restitution: 0.45,
        friction: 0.5,
        frictionAir: 0.04,
      });
      Matter.Composite.add(engine.world, body);

      const view = new Container();
      const shadow = new Graphics();
      shadow.ellipse(4, 10, 38, 12).fill({ color: 0x4a342a, alpha: 0.18 });
      const g = new Graphics();
      drawPixiShape(g, sh, 38, SHAPE_HEX[sh], false);
      view.addChild(shadow, g);
      view.position.set(bx, by);
      bricksLayer.addChild(view);

      brickNodes.push({ idx: i, shape: sh, body, view, placed: false });
    });
  };

  // Pointer drag-and-drop physics on the PixiJS canvas
  const toLocal = (e: PointerEvent) => {
    const r = stage.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * W,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * H,
    };
  };

  const onDown = (e: PointerEvent) => {
    const pt = toLocal(e);
    let best: BrickNode | null = null;
    let bestD = 66;
    for (const b of brickNodes) {
      if (b.placed) continue;
      const d = Math.hypot(b.body.position.x - pt.x, b.body.position.y - pt.y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    if (best) {
      dragged = best;
      dragTarget = pt;
      best.view.scale.set(1.14);
      api.fx.playSfx('tap');
    }
  };

  const onMove = (e: PointerEvent) => {
    if (!dragged) return;
    dragTarget = toLocal(e);
  };

  const onUp = () => {
    if (!dragged) return;
    const b = dragged;
    dragged = null;
    b.view.scale.set(1);

    // Check magnetic snap to matching unfilled slot
    let matchedSlot: SlotNode | null = null;
    for (const s of slotNodes) {
      if (filledSet.has(s.idx)) continue;
      const dist = Math.hypot(b.body.position.x - s.x, b.body.position.y - s.y);
      if (dist < 82) {
        if (s.shape === b.shape) {
          matchedSlot = s;
          break;
        } else {
          // Gentle bounce back for wrong window
          Matter.Body.setVelocity(b.body, { x: (Math.random() - 0.5) * 4, y: 4 });
          api.fx.playSfx('gentle');
          api.audio.playVoice('beach_wrong', '换一个窗户试试吧');
          return;
        }
      }
    }

    if (matchedSlot) {
      snapBrickToSlot(b, matchedSlot);
    }
  };

  stage.canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  // Accessible one-tap fallback on slot buttons (for toddlers / gesture dwell / unit tests)
  shell.body.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sIdx = Number(btn.dataset.slot);
      const slot = slotNodes[sIdx];
      if (!slot || filledSet.has(sIdx)) return;
      const matchingBrick = brickNodes.find((b) => !b.placed && b.shape === slot.shape);
      if (matchingBrick) {
        snapBrickToSlot(matchingBrick, slot);
      }
    });
  });

  void stage.whenReady().then((ok) => {
    if (!ok || destroyed) return;
    buildScene();
    stage.onTick((dt, elapsed) => {
      if (dragged) {
        const dx = dragTarget.x - dragged.body.position.x;
        const dy = dragTarget.y - dragged.body.position.y;
        Matter.Body.setVelocity(dragged.body, { x: dx * 0.34, y: dy * 0.34 });
        Matter.Body.setAngularVelocity(dragged.body, 0);
        Matter.Body.setAngle(dragged.body, dragged.body.angle * 0.8);
      }

      Matter.Engine.update(engine, Math.min(24, dt * 1000));

      for (const b of brickNodes) {
        if (b.placed) continue;
        b.view.position.set(b.body.position.x, b.body.position.y);
        b.view.rotation = b.body.angle;
      }

      // Animate castle pennants & glowing hint halo on matching slot while dragging
      pennants.forEach((f, i) => {
        f.scale.x = 0.88 + Math.sin(elapsed * 5 + i) * 0.14;
      });
      for (const s of slotNodes) {
        s.halo.clear();
        if (dragged && !filledSet.has(s.idx) && s.shape === dragged.shape) {
          const pulse = 0.22 + 0.16 * Math.sin(elapsed * 7);
          s.halo.circle(0, 0, 52).fill({ color: 0xffd23f, alpha: pulse });
        }
      }
    });
  });

  api.audio.playVoice('beach_intro', '把形状放进沙堡里吧！');

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      stage.canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      Matter.World.clear(engine.world, false);
      Matter.Engine.clear(engine);
      stage.destroy();
      shell.wrap.remove();
    },
  };
}
