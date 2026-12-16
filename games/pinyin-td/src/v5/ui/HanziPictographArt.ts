import { Texture } from 'pixi.js';

const cache = new Map<string, Texture>();

/**
 * Draws gentle cream-gold pictograph line art behind the rice-paper stroke stencil
 * so 3-6 year olds visually connect the character strokes with real-world shapes!
 */
export function createPictographHintTexture(hintKind: string): Texture {
  const existing = cache.get(hintKind);
  if (existing) return existing;
  if (typeof document === 'undefined') return Texture.EMPTY;

  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return Texture.EMPTY;

  ctx.strokeStyle = 'rgba(235, 192, 118, 0.34)';
  ctx.fillStyle = 'rgba(255, 224, 140, 0.24)';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const cx = size / 2;
  const cy = size / 2;

  switch (hintKind) {
    case 'sun': {
      ctx.beginPath();
      ctx.arc(cx, cy, 128, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 155, cy + Math.sin(a) * 155);
        ctx.lineTo(cx + Math.cos(a) * 195, cy + Math.sin(a) * 195);
        ctx.stroke();
      }
      break;
    }
    case 'moon': {
      ctx.beginPath();
      ctx.arc(cx + 24, cy, 145, Math.PI * 0.68, Math.PI * 1.48);
      ctx.quadraticCurveTo(cx + 85, cy, cx + 10, cy + 122);
      ctx.stroke();
      break;
    }
    case 'mountain': {
      ctx.beginPath();
      ctx.moveTo(84, 370);
      ctx.lineTo(155, 225);
      ctx.lineTo(205, 305);
      ctx.lineTo(256, 125);
      ctx.lineTo(312, 305);
      ctx.lineTo(364, 220);
      ctx.lineTo(428, 370);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'water': {
      for (const yOff of [-75, 0, 75]) {
        ctx.beginPath();
        ctx.moveTo(105, cy + yOff);
        ctx.bezierCurveTo(180, cy + yOff - 48, 330, cy + yOff + 48, 408, cy + yOff);
        ctx.stroke();
      }
      break;
    }
    case 'fire': {
      ctx.beginPath();
      ctx.moveTo(cx, 95);
      ctx.quadraticCurveTo(375, 225, 340, 365);
      ctx.quadraticCurveTo(cx, 415, 172, 365);
      ctx.quadraticCurveTo(136, 225, cx, 95);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'tree': {
      ctx.beginPath();
      ctx.moveTo(cx, 125);
      ctx.lineTo(cx, 395);
      ctx.moveTo(150, 210);
      ctx.quadraticCurveTo(cx, 265, 362, 210);
      ctx.moveTo(cx, 285);
      ctx.lineTo(155, 375);
      ctx.moveTo(cx, 285);
      ctx.lineTo(357, 375);
      ctx.stroke();
      break;
    }
    case 'up': {
      ctx.beginPath();
      ctx.moveTo(cx, 365);
      ctx.lineTo(cx, 135);
      ctx.moveTo(185, 215);
      ctx.lineTo(cx, 135);
      ctx.lineTo(327, 215);
      ctx.stroke();
      break;
    }
    case 'down': {
      ctx.beginPath();
      ctx.moveTo(cx, 135);
      ctx.lineTo(cx, 365);
      ctx.moveTo(185, 285);
      ctx.lineTo(cx, 365);
      ctx.lineTo(327, 285);
      ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.arc(cx, cy, 140, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
  }

  const tex = Texture.from(c);
  cache.set(hintKind, tex);
  return tex;
}
