import { Texture } from 'pixi.js';
import { getTex } from '../core/Assets';
import type { HandPoseKind } from '../input/GestureMath';

export interface ClayHandTextureSet {
  open: Texture;
  point: Texture;
  fist: Texture;
  pinch: Texture;
}

let cachedSet: ClayHandTextureSet | null = null;

function paintClayGloveBase(ctx: CanvasRenderingContext2D): CanvasGradient {
  const grad = ctx.createRadialGradient(82, 74, 14, 96, 108, 92);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.58, '#edf4fc');
  grad.addColorStop(1, '#bfd2e6');
  return grad;
}

function drawCuff(ctx: CanvasRenderingContext2D, cx: number, y: number, w: number): void {
  ctx.save();
  const cuffGrad = ctx.createLinearGradient(cx - w / 2, y - 12, cx - w / 2, y + 18);
  cuffGrad.addColorStop(0, '#f4f8fd');
  cuffGrad.addColorStop(1, '#b6cadf');
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y - 10, w, 24, 12);
  ctx.fillStyle = cuffGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(130, 158, 188, 0.55)';
  ctx.stroke();
  ctx.restore();
}

function drawKnuckleLines(ctx: CanvasRenderingContext2D, cx: number, cy: number, spread = 16): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(138, 166, 196, 0.65)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * spread - 2, cy - 10);
    ctx.lineTo(cx + i * spread + 2, cy + 12);
    ctx.stroke();
  }
  ctx.restore();
}

function makeCapsuleFinger(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  fill: CanvasGradient
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineWidth = width + 4;
  ctx.strokeStyle = 'rgba(125, 152, 182, 0.48)';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineWidth = width;
  ctx.strokeStyle = fill;
  ctx.stroke();
  ctx.restore();
}

function createOpenPalmTexture(): Texture {
  if (typeof document === 'undefined') return Texture.EMPTY;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (!ctx) return Texture.EMPTY;
  const fill = paintClayGloveBase(ctx);

  // 5 welcoming clay fingers spread out
  makeCapsuleFinger(ctx, 56, 114, 30, 82, 23, fill); // thumb
  makeCapsuleFinger(ctx, 72, 92, 58, 34, 22, fill);  // index
  makeCapsuleFinger(ctx, 96, 86, 95, 24, 23, fill);  // middle
  makeCapsuleFinger(ctx, 118, 92, 128, 36, 22, fill); // ring
  makeCapsuleFinger(ctx, 134, 106, 154, 58, 20, fill); // pinky

  // Plump palm body
  ctx.beginPath();
  ctx.roundRect(60, 84, 78, 66, 34);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(130, 158, 188, 0.5)';
  ctx.stroke();

  drawKnuckleLines(ctx, 99, 118, 17);
  drawCuff(ctx, 99, 154, 68);
  return Texture.from(c);
}

function createFistTexture(): Texture {
  if (typeof document === 'undefined') return Texture.EMPTY;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (!ctx) return Texture.EMPTY;
  const fill = paintClayGloveBase(ctx);

  // Rounded closed fist body
  ctx.beginPath();
  ctx.roundRect(54, 64, 88, 82, 36);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(122, 150, 180, 0.58)';
  ctx.stroke();

  // Four curled finger bumps across top edge of fist
  for (let i = 0; i < 4; i++) {
    const fx = 66 + i * 21;
    ctx.beginPath();
    ctx.roundRect(fx - 10, 58, 22, 34, 11);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(122, 150, 180, 0.58)';
    ctx.stroke();
  }

  // Wrapped thumb hugging across the front of the curled fingers
  makeCapsuleFinger(ctx, 52, 108, 92, 92, 24, fill);
  drawKnuckleLines(ctx, 98, 122, 15);
  drawCuff(ctx, 98, 152, 68);
  return Texture.from(c);
}

function createPinchTexture(): Texture {
  if (typeof document === 'undefined') return Texture.EMPTY;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (!ctx) return Texture.EMPTY;
  const fill = paintClayGloveBase(ctx);

  // Palm + softly raised outer fingers
  makeCapsuleFinger(ctx, 116, 94, 134, 48, 19, fill);
  makeCapsuleFinger(ctx, 132, 108, 152, 68, 18, fill);

  ctx.beginPath();
  ctx.roundRect(62, 86, 76, 64, 32);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(128, 155, 184, 0.52)';
  ctx.stroke();

  // Thumb & index meeting right at a crisp pinch tip!
  makeCapsuleFinger(ctx, 64, 114, 62, 66, 22, fill);
  makeCapsuleFinger(ctx, 84, 92, 64, 64, 21, fill);

  // Warm pinch contact glow dot
  ctx.beginPath();
  ctx.arc(62, 64, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();

  drawKnuckleLines(ctx, 102, 120, 14);
  drawCuff(ctx, 100, 154, 66);
  return Texture.from(c);
}

/** Returns cached 3D-clay styled textures for open, point, fist, and pinch hand states. */
export function getClayHandTextures(): ClayHandTextureSet {
  if (!cachedSet) {
    cachedSet = {
      open: createOpenPalmTexture(),
      point: getTex('prop_hand_clay'),
      fist: createFistTexture(),
      pinch: createPinchTexture(),
    };
  }
  return cachedSet;
}

/** Maps HandPoseKind to the matching texture and fingertip/palm anchor. */
export function handPoseVisual(pose: HandPoseKind): {
  texture: Texture;
  anchorX: number;
  anchorY: number;
  baseDim: number;
} {
  const set = getClayHandTextures();
  if (pose === 'fist') {
    return { texture: set.fist, anchorX: 0.5, anchorY: 0.48, baseDim: 112 };
  }
  if (pose === 'pinch') {
    return { texture: set.pinch, anchorX: 0.34, anchorY: 0.34, baseDim: 116 };
  }
  if (pose === 'open') {
    return { texture: set.open, anchorX: 0.5, anchorY: 0.45, baseDim: 118 };
  }
  return { texture: set.point, anchorX: 0.28, anchorY: 0.14, baseDim: 116 };
}
