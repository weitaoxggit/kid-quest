/**
 * Synthetic 21-point hand landmark generator for deterministic Vitest & Playwright testing.
 * Inspired by abouchedidxcode/open-source-hands (MIT) `src/kit/synthetic.ts`.
 */

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
}

export interface SyntheticHandSpec {
  /** Palm center in mirrored screen space (0..1) */
  x: number;
  y: number;
  /** Palm scale (distance wrist->middle MCP), default 0.14 */
  scale?: number;
  /** Number of extended fingers 0..5 (0 = fist, 5 = open palm) */
  fingers?: 0 | 1 | 2 | 3 | 4 | 5;
  /** Thumb + index pinch */
  pinch?: boolean;
  /** Palm pitch (-1..1, tilts fingers up/down in depth/y) */
  pitch?: number;
  /** Palm roll (-1..1, tilts wrist->pinky vs index) */
  roll?: number;
  handedness?: 'Left' | 'Right';
}

export function buildSyntheticLandmarks(spec: SyntheticHandSpec): Landmark3D[] {
  const cx = spec.x;
  const cy = spec.y;
  const s = spec.scale ?? 0.14;
  const fingers = spec.fingers ?? 5;
  const roll = spec.roll ?? 0;
  const pitch = spec.pitch ?? 0;

  const pts: Landmark3D[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));

  // Wrist (0) slightly below palm center
  pts[0] = { x: cx - roll * s * 0.25, y: cy + s * 0.95, z: pitch * 0.04 };

  // MCP knuckles (5, 9, 13, 17) tilted by roll
  const knuckleX = [-0.42, -0.1, 0.2, 0.48];
  const knuckleIds = [5, 9, 13, 17];
  for (let i = 0; i < 4; i += 1) {
    const kx = cx + knuckleX[i]! * s;
    const ky = cy + roll * knuckleX[i]! * s * 0.7;
    pts[knuckleIds[i]!] = { x: kx, y: ky, z: -pitch * 0.03 };
  }

  // Finger extension map: [index, middle, ring, pinky]
  const extended = [
    fingers >= 1,
    fingers >= 2,
    fingers >= 3,
    fingers >= 4,
  ];
  const thumbOut = fingers >= 5 && !spec.pinch;

  // Thumb (1, 2, 3, 4)
  pts[1] = { x: cx - s * 0.45, y: cy + s * 0.6, z: 0 };
  pts[2] = { x: cx - s * 0.62, y: cy + s * 0.35, z: 0 };
  pts[3] = { x: cx - s * (thumbOut ? 0.85 : 0.48), y: cy + s * (thumbOut ? 0.15 : 0.28), z: 0 };
  pts[4] = {
    x: cx - s * (thumbOut ? 1.08 : 0.32),
    y: cy + s * (thumbOut ? 0.02 : 0.24),
    z: 0,
  };

  // Four fingers (PIP, DIP, TIP)
  for (let i = 0; i < 4; i += 1) {
    const mcp = pts[knuckleIds[i]!]!;
    const isExt = extended[i]!;
    const pip = knuckleIds[i]! + 1;
    const dip = knuckleIds[i]! + 2;
    const tip = knuckleIds[i]! + 3;
    if (isExt) {
      pts[pip] = { x: mcp.x, y: mcp.y - s * 0.45, z: -pitch * 0.06 };
      pts[dip] = { x: mcp.x, y: mcp.y - s * 0.78, z: -pitch * 0.08 };
      pts[tip] = { x: mcp.x, y: mcp.y - s * 1.08, z: -pitch * 0.1 };
    } else {
      // Curled tightly into palm
      pts[pip] = { x: mcp.x, y: mcp.y + s * 0.12, z: 0.03 };
      pts[dip] = { x: mcp.x, y: mcp.y + s * 0.32, z: 0.05 };
      pts[tip] = { x: mcp.x, y: mcp.y + s * 0.44, z: 0.06 };
    }
  }

  if (spec.pinch) {
    const px = cx - s * 0.35;
    const py = cy - s * 0.32;
    pts[4] = { x: px, y: py, z: 0 };
    pts[8] = { x: px + s * 0.08, y: py, z: 0 };
  }

  return pts;
}
