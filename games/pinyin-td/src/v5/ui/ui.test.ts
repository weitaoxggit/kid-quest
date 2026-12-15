import { describe, expect, it } from 'vitest';
import { nearestTarget, type DropTarget } from './DragController';

describe('v5/ui/DragController geometry', () => {
  const targets: DropTarget[] = [
    { id: 'mouth', x: 960, y: 420 },
    { id: 'bowl', x: 400, y: 420 },
  ];

  it('returns null when outside magnet radius', () => {
    expect(nearestTarget({ x: 960, y: 700 }, targets, 220)).toBeNull();
  });

  it('returns closest target inside magnet radius', () => {
    const hit = nearestTarget({ x: 990, y: 550 }, targets, 220);
    expect(hit?.id).toBe('mouth');

    const hit2 = nearestTarget({ x: 440, y: 450 }, targets, 220);
    expect(hit2?.id).toBe('bowl');
  });

  it('handles exact boundary distance inclusively', () => {
    const hit = nearestTarget({ x: 960, y: 640 }, targets, 220);
    expect(hit?.id).toBe('mouth');
  });
});
