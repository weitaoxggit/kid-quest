import { Circle, Graphics, type Container, type FederatedPointerEvent } from 'pixi.js';
import { Ease, type TweenManager } from '../core/Tween';

export interface Point2D {
  x: number;
  y: number;
}

export interface DropTarget {
  id: string;
  x: number;
  y: number;
}

export type DragInteractionPhase = 'idle' | 'hover' | 'grab';

const hoveringDraggables = new Set<symbol>();
const activeDraggables = new Set<symbol>();
const physicsSteppers = new Set<(dtMs: number) => void>();
let sceneInteractionPhase: DragInteractionPhase = 'idle';

/** Step 60fps spring-damper & brush-wobble physics for all active draggable items. */
export function stepDragPhysics(dtMs: number): void {
  const clamped = Math.max(0, Math.min(dtMs, 50));
  if (clamped <= 0) return;
  for (const fn of physicsSteppers) {
    fn(clamped);
  }
}

/** Allows non-DragController scenes (ToneSlide, HanziMagic, Map) to surface hover/grab cues to MultimodalOverlay. */
export function setSceneInteractionPhase(phase: DragInteractionPhase): void {
  sceneInteractionPhase = phase;
}

/** Reports unified hover/grab state across all interactive scenes for live gesture guidance. */
export function getDragInteractionPhase(): DragInteractionPhase {
  if (activeDraggables.size > 0 || sceneInteractionPhase === 'grab') return 'grab';
  if (hoveringDraggables.size > 0 || sceneInteractionPhase === 'hover') return 'hover';
  return 'idle';
}

/** Pure geometry check: returns nearest drop target within `radius` (inclusive), or null. */
export function nearestTarget(
  point: Point2D,
  targets: readonly DropTarget[],
  radius: number
): DropTarget | null {
  let best: DropTarget | null = null;
  let bestDist = Infinity;
  for (const t of targets) {
    const d = Math.hypot(point.x - t.x, point.y - t.y);
    if (d <= radius && d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

export interface DraggableOptions {
  homeX: number;
  homeY: number;
  magnetRadius: number;
  getTargets: () => readonly DropTarget[];
  tweenMgr: TweenManager;
  isEnabled?: () => boolean;
  auraRadius?: number;
  onHoverChange?: (hovering: boolean) => void;
  onLift?: () => void;
  onMove?: (x: number, y: number, magnet: DropTarget | null) => void;
  onTap?: () => void;
  onDrop: (target: DropTarget | null) => void;
}

export interface DraggableHandle {
  returnHome(durationMs?: number): Promise<void>;
  setEnabled(enabled: boolean): void;
  destroy(): void;
}

/**
 * Tactile single-finger / mouse drag controller for 3–6 yr olds:
 * - Immediate lift scale + subtle motion tilt
 * - Magnetic proximity detection toward target (e.g. Gulu's mouth)
 * - Distinguishes tap from drag so gentle taps still reward curiosity
 */
export function makeDraggable(node: Container, opts: DraggableOptions): DraggableHandle {
  const dragToken = Symbol('drag');
  let enabled = true;
  let dragging = false;
  let returning = false;
  let hovering = false;
  let pointerId = -1;
  let startScreenX = 0;
  let startScreenY = 0;
  let grabOffsetX = 0;
  let grabOffsetY = 0;
  let lastBrushX = opts.homeX;
  let targetX = opts.homeX;
  let targetY = opts.homeY;
  let velX = 0;
  let velY = 0;
  let angVel = 0;
  let movedDist = 0;
  let lastMagnetId: string | null = null;
  let returnResolve: (() => void) | null = null;
  let returnElapsedMs = 0;
  let returnMaxMs = 340;
  let landedBounce = false;

  const hitR = node.hitArea instanceof Circle ? node.hitArea.radius : 108;
  const auraR = opts.auraRadius ?? Math.max(82, Math.min(126, hitR * 0.96));

  const hoverAura = new Graphics();
  hoverAura
    .circle(0, 0, auraR)
    .fill({ color: 0xfff5b8, alpha: 0.24 })
    .stroke({ color: 0xffffff, width: 6, alpha: 0.92 });
  hoverAura.eventMode = 'none';
  hoverAura.visible = false;

  const grabAura = new Graphics();
  grabAura.eventMode = 'none';
  grabAura.visible = false;
  const drawGrabAura = (magnetized: boolean) => {
    grabAura.clear();
    grabAura
      .circle(0, 0, auraR + 14)
      .fill({ color: magnetized ? 0x9cf08e : 0xffe066, alpha: 0.34 })
      .stroke({ color: magnetized ? 0x56d86f : 0xffb703, width: 8, alpha: 0.95 });
    grabAura
      .circle(0, 0, auraR + 2)
      .stroke({ color: 0xffffff, width: 4, alpha: 0.85 });
  };
  drawGrabAura(false);

  node.addChildAt(grabAura, 0);
  node.addChildAt(hoverAura, 0);

  node.eventMode = 'static';
  node.cursor = 'grab';

  const canInteract = () => enabled && (!opts.isEnabled || opts.isEnabled());

  const toParentLocal = (e: FederatedPointerEvent): Point2D => {
    const parent = node.parent;
    if (!parent) return { x: e.global.x, y: e.global.y };
    const local = parent.toLocal(e.global);
    return { x: local.x, y: local.y };
  };

  const resolveReturn = () => {
    if (returnResolve) {
      const r = returnResolve;
      returnResolve = null;
      r();
    }
  };

  const clampVal = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

  const stepPhysics = (dtMs: number) => {
    if (node.destroyed) return;
    const dt = dtMs / 1000;

    if (dragging) {
      // Responsive spring-damper follow toward hand/magnet target with real pendulum tilt
      const k = 540;
      const d = 34;
      const ax = (targetX - node.x) * k - velX * d;
      const ay = (targetY - node.y) * k - velY * d;
      velX += ax * dt;
      velY += ay * dt;
      node.x += velX * dt;
      node.y += velY * dt;

      const targetRot = clampVal(velX * 0.00024, -0.26, 0.26);
      const rotAccel = (targetRot - node.rotation) * 260 - angVel * 20;
      angVel += rotAccel * dt;
      node.rotation = clampVal(node.rotation + angVel * dt, -0.32, 0.32);
      grabAura.scale.set(1 + Math.sin(performance.now() * 0.012) * 0.045);
      return;
    }

    if (returning) {
      returnElapsedMs += dtMs;
      const k = 260;
      const d = 20;
      const ax = (opts.homeX - node.x) * k - velX * d;
      const ay = (opts.homeY - node.y) * k - velY * d;
      velX += ax * dt;
      velY += ay * dt;
      node.x += velX * dt;
      node.y += velY * dt;

      const rotAccel = -node.rotation * 220 - angVel * 16;
      angVel += rotAccel * dt;
      node.rotation = clampVal(node.rotation + angVel * dt, -0.34, 0.34);

      const dist = Math.hypot(opts.homeX - node.x, opts.homeY - node.y);
      const spd = Math.hypot(velX, velY);
      if (!landedBounce && dist < 24 && returnElapsedMs > 90) {
        landedBounce = true;
        opts.tweenMgr.cancelTarget(node.scale);
        void opts.tweenMgr
          .to(node.scale, { x: 1.12, y: 0.88 }, { duration: 75, ease: Ease.outQuad })
          .then(() => opts.tweenMgr.to(node.scale, { x: 1, y: 1 }, { duration: 150, ease: Ease.outBack }));
      }
      if ((dist < 2.5 && spd < 22) || returnElapsedMs >= returnMaxMs) {
        returning = false;
        node.x = opts.homeX;
        node.y = opts.homeY;
        node.rotation = 0;
        velX = 0;
        velY = 0;
        angVel = 0;
        if (!landedBounce) node.scale.set(1);
        resolveReturn();
      }
      return;
    }

    // Idle/hover brush-impulse wobble & spring recovery
    const hasOffset =
      Math.abs(node.x - opts.homeX) > 0.4 ||
      Math.abs(node.y - opts.homeY) > 0.4 ||
      Math.abs(node.rotation) > 0.004 ||
      Math.abs(velX) > 2 ||
      Math.abs(velY) > 2 ||
      Math.abs(angVel) > 0.02;

    if (hasOffset && canInteract()) {
      const k = 280;
      const d = 16;
      velX += ((opts.homeX - node.x) * k - velX * d) * dt;
      velY += ((opts.homeY - node.y) * k - velY * d) * dt;
      node.x += velX * dt;
      node.y += velY * dt;

      angVel += (-node.rotation * 210 - angVel * 12) * dt;
      node.rotation = clampVal(node.rotation + angVel * dt, -0.3, 0.3);
    }
  };
  physicsSteppers.add(stepPhysics);

  const onOver = (e: FederatedPointerEvent) => {
    if (!canInteract() || dragging) return;
    hovering = true;
    hoveringDraggables.add(dragToken);
    hoverAura.visible = true;
    const pos = toParentLocal(e);
    lastBrushX = pos.x;
    // Gentle physical brush nudge when hand enters object!
    const nudgeDir = pos.x < node.x ? 1 : -1;
    velX += nudgeDir * 65;
    angVel += nudgeDir * 1.4;
    opts.tweenMgr.cancelTarget(node.scale);
    void opts.tweenMgr.to(node.scale, { x: 1.09, y: 1.09 }, { duration: 110, ease: Ease.outBack });
    opts.onHoverChange?.(true);
  };

  const onOut = () => {
    hovering = false;
    const wasHovering = hoveringDraggables.delete(dragToken);
    hoverAura.visible = false;
    if (wasHovering) opts.onHoverChange?.(false);
    if (!dragging && !returning && canInteract()) {
      opts.tweenMgr.cancelTarget(node.scale);
      void opts.tweenMgr.to(node.scale, { x: 1, y: 1 }, { duration: 130, ease: Ease.outQuad });
    }
  };

  const onDown = (e: FederatedPointerEvent) => {
    if (!canInteract() || dragging) return;
    returning = false;
    resolveReturn();
    dragging = true;
    hovering = false;
    pointerId = e.pointerId;
    movedDist = 0;
    startScreenX = e.global.x;
    startScreenY = e.global.y;
    const pos = toParentLocal(e);
    // Pull grabbed item smoothly toward hand center so grabs feel snugly captured
    grabOffsetX = (node.x - pos.x) * 0.52;
    grabOffsetY = (node.y - pos.y) * 0.52;
    targetX = pos.x + grabOffsetX;
    targetY = pos.y + grabOffsetY;
    node.x = targetX;
    node.y = targetY;
    velX = 0;
    velY = 0;
    angVel = 0;
    node.cursor = 'grabbing';

    hoveringDraggables.delete(dragToken);
    activeDraggables.add(dragToken);
    hoverAura.visible = false;
    drawGrabAura(false);
    grabAura.visible = true;

    // Bring lifted item to top of its parent container
    if (node.parent) {
      node.parent.setChildIndex(node, node.parent.children.length - 1);
    }
    opts.tweenMgr.cancelTarget(node);
    opts.tweenMgr.cancelTarget(node.scale);
    // Tactile squeeze-pop when gripping the clay toy!
    node.scale.set(1.28, 1.12);
    void opts.tweenMgr.to(node.scale, { x: 1.2, y: 1.2 }, { duration: 150, ease: Ease.outBack });
    opts.onLift?.();
  };

  const onMove = (e: FederatedPointerEvent) => {
    if (hovering && !dragging && canInteract()) {
      const pos = toParentLocal(e);
      const dx = clampVal(pos.x - lastBrushX, -42, 42);
      lastBrushX = pos.x;
      if (Math.abs(dx) > 2) {
        velX += dx * 2.2;
        angVel += clampVal(dx * 0.08, -3.5, 3.5);
      }
      return;
    }
    if (!dragging || e.pointerId !== pointerId) return;
    movedDist = Math.max(movedDist, Math.hypot(e.global.x - startScreenX, e.global.y - startScreenY));
    const pos = toParentLocal(e);
    // Smoothly nestle item into hand grip center during drag
    grabOffsetX *= 0.72;
    grabOffsetY = grabOffsetY * 0.72 + 10 * 0.28;
    const hx = pos.x + grabOffsetX;
    const hy = pos.y + grabOffsetY;

    const magnet = nearestTarget({ x: hx, y: hy }, opts.getTargets(), opts.magnetRadius);
    if ((magnet?.id ?? null) !== lastMagnetId) {
      lastMagnetId = magnet?.id ?? null;
      drawGrabAura(Boolean(magnet));
    }
    // Magnetic tug toward drop target when inside magnet radius
    targetX = magnet ? hx + (magnet.x - hx) * 0.18 : hx;
    targetY = magnet ? hy + (magnet.y - hy) * 0.18 : hy;

    opts.onMove?.(hx, hy, magnet);
  };

  const finishDrag = (e: FederatedPointerEvent) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    pointerId = -1;
    node.cursor = 'grab';
    lastMagnetId = null;
    activeDraggables.delete(dragToken);
    grabAura.visible = false;
    hoverAura.visible = false;

    const magnet =
      nearestTarget({ x: targetX, y: targetY }, opts.getTargets(), opts.magnetRadius) ??
      nearestTarget({ x: node.x, y: node.y }, opts.getTargets(), opts.magnetRadius);
    if (!magnet && movedDist < 18 && opts.onTap) {
      void returnHome(180);
      opts.onTap();
      return;
    }
    opts.onDrop(magnet);
  };

  const returnHome = (durationMs = 300): Promise<void> => {
    opts.tweenMgr.cancelTarget(node);
    opts.tweenMgr.cancelTarget(node.scale);
    resolveReturn();
    returning = true;
    landedBounce = false;
    returnElapsedMs = 0;
    returnMaxMs = Math.max(220, durationMs + 140);
    // Inject gentle release gravity dip + momentum for real physical fall-back feel
    velX = clampVal(velX * 0.42, -460, 460);
    velY = clampVal(velY * 0.35 + 190, -240, 480);
    void opts.tweenMgr.to(node.scale, { x: 1, y: 1 }, { duration: Math.min(200, durationMs), ease: Ease.outQuad });
    return new Promise<void>((resolve) => {
      returnResolve = resolve;
    });
  };

  node.on('pointerover', onOver);
  node.on('pointerout', onOut);
  node.on('pointerdown', onDown);
  node.on('globalpointermove', onMove);
  node.on('pointerup', finishDrag);
  node.on('pointerupoutside', finishDrag);

  return {
    returnHome,
    setEnabled(v: boolean) {
      enabled = v;
      if (!v) {
        hovering = false;
        hoveringDraggables.delete(dragToken);
        hoverAura.visible = false;
      }
      node.cursor = v ? 'grab' : 'default';
    },
    destroy() {
      dragging = false;
      returning = false;
      hovering = false;
      resolveReturn();
      physicsSteppers.delete(stepPhysics);
      hoveringDraggables.delete(dragToken);
      activeDraggables.delete(dragToken);
      grabAura.visible = false;
      hoverAura.visible = false;
      node.off('pointerover', onOver);
      node.off('pointerout', onOut);
      node.off('pointerdown', onDown);
      node.off('globalpointermove', onMove);
      node.off('pointerup', finishDrag);
      node.off('pointerupoutside', finishDrag);
    },
  };
}
