import type { Container, FederatedPointerEvent } from 'pixi.js';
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
  let enabled = true;
  let dragging = false;
  let pointerId = -1;
  let startScreenX = 0;
  let startScreenY = 0;
  let grabOffsetX = 0;
  let grabOffsetY = 0;
  let prevX = opts.homeX;
  let movedDist = 0;
  let lastMagnetId: string | null = null;

  node.eventMode = 'static';
  node.cursor = 'grab';

  const toParentLocal = (e: FederatedPointerEvent): Point2D => {
    const parent = node.parent;
    if (!parent) return { x: e.global.x, y: e.global.y };
    const local = parent.toLocal(e.global);
    return { x: local.x, y: local.y };
  };

  const onDown = (e: FederatedPointerEvent) => {
    if (!enabled || (opts.isEnabled && !opts.isEnabled()) || dragging) return;
    dragging = true;
    pointerId = e.pointerId;
    movedDist = 0;
    startScreenX = e.global.x;
    startScreenY = e.global.y;
    const pos = toParentLocal(e);
    grabOffsetX = node.x - pos.x;
    grabOffsetY = node.y - pos.y;
    prevX = node.x;
    node.cursor = 'grabbing';

    // Bring lifted item to top of its parent container
    if (node.parent) {
      node.parent.setChildIndex(node, node.parent.children.length - 1);
    }
    opts.tweenMgr.cancelTarget(node);
    opts.tweenMgr.cancelTarget(node.scale);
    void opts.tweenMgr.to(node.scale, { x: 1.16, y: 1.16 }, { duration: 120, ease: Ease.outBack });
    opts.onLift?.();
  };

  const onMove = (e: FederatedPointerEvent) => {
    if (!dragging || e.pointerId !== pointerId) return;
    movedDist = Math.max(movedDist, Math.hypot(e.global.x - startScreenX, e.global.y - startScreenY));
    const pos = toParentLocal(e);
    const nx = pos.x + grabOffsetX;
    const ny = pos.y + grabOffsetY;
    const vx = nx - prevX;
    prevX = nx;
    node.x = nx;
    node.y = ny;
    node.rotation = Math.max(-0.22, Math.min(0.22, vx * 0.012));

    const magnet = nearestTarget({ x: nx, y: ny }, opts.getTargets(), opts.magnetRadius);
    if ((magnet?.id ?? null) !== lastMagnetId) {
      lastMagnetId = magnet?.id ?? null;
    }
    opts.onMove?.(nx, ny, magnet);
  };

  const finishDrag = (e: FederatedPointerEvent) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    pointerId = -1;
    node.cursor = 'grab';
    lastMagnetId = null;

    const magnet = nearestTarget({ x: node.x, y: node.y }, opts.getTargets(), opts.magnetRadius);
    if (!magnet && movedDist < 18 && opts.onTap) {
      void returnHome(160);
      opts.onTap();
      return;
    }
    opts.onDrop(magnet);
  };

  const returnHome = async (durationMs = 280): Promise<void> => {
    opts.tweenMgr.cancelTarget(node);
    opts.tweenMgr.cancelTarget(node.scale);
    await Promise.all([
      opts.tweenMgr.to(node, { x: opts.homeX, y: opts.homeY, rotation: 0 }, {
        duration: durationMs,
        ease: Ease.outBack,
      }),
      opts.tweenMgr.to(node.scale, { x: 1, y: 1 }, {
        duration: durationMs,
        ease: Ease.outBack,
      }),
    ]);
  };

  node.on('pointerdown', onDown);
  node.on('globalpointermove', onMove);
  node.on('pointerup', finishDrag);
  node.on('pointerupoutside', finishDrag);

  return {
    returnHome,
    setEnabled(v: boolean) {
      enabled = v;
      node.cursor = v ? 'grab' : 'default';
    },
    destroy() {
      dragging = false;
      node.off('pointerdown', onDown);
      node.off('globalpointermove', onMove);
      node.off('pointerup', finishDrag);
      node.off('pointerupoutside', finishDrag);
    },
  };
}
