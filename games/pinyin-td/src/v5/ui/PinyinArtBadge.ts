import { Texture } from 'pixi.js';
import { PHONEME_BY_ID } from '../content/pinyinCurriculum';
import type { ToneNumber } from '../learn/TonePath';

export interface MnemonicHintSpec {
  id: string;
  glyph: string;
  motif: string;
  accent: number;
}

export interface ToneBadgeSpec {
  tone: ToneNumber;
  points: Array<{ x: number; y: number }>;
}

const badgeTextureCache = new Map<string, Texture>();
const toneFlagCache = new Map<string, Texture>();
let tearTextureCache: Texture | null = null;

function colorHex(num: number): string {
  return `#${num.toString(16).padStart(6, '0')}`;
}

export function getMnemonicHintSpec(phonemeId: string): MnemonicHintSpec {
  const p = PHONEME_BY_ID[phonemeId];
  const motif = p?.motif ?? 'star';
  const glyph = p?.glyph ?? '?';
  let accent = 0xff9a3c;
  if (p?.category === 'initial') {
    if (motif.startsWith('curled_')) accent = 0xff6f61;
    else if (motif.startsWith('flat_')) accent = 0x3b9be8;
    else if (glyph === 'b' || glyph === 'd') accent = 0xff8a3d;
    else if (glyph === 'p' || glyph === 'q') accent = 0x56b96d;
    else accent = 0xe87a3d;
  } else if (p?.category === 'final') {
    accent = p.finalKind === 'nasal' ? 0x8b6be8 : p.finalKind === 'compound' ? 0x2fa89c : 0xff7096;
  } else {
    accent = 0xf5a623;
  }
  return { id: phonemeId, glyph, motif, accent };
}

export function getToneBadgeSpec(tone: ToneNumber): ToneBadgeSpec {
  switch (tone) {
    case 1:
      return { tone, points: [{ x: 24, y: 40 }, { x: 104, y: 40 }] };
    case 2:
      return { tone, points: [{ x: 26, y: 68 }, { x: 102, y: 24 }] };
    case 3:
      return { tone, points: [{ x: 24, y: 32 }, { x: 64, y: 74 }, { x: 104, y: 28 }] };
    case 4:
      return { tone, points: [{ x: 26, y: 24 }, { x: 102, y: 68 }] };
  }
}

function drawMotifArt(ctx: CanvasRenderingContext2D, spec: MnemonicHintSpec): void {
  const cx = 64;
  const cy = 64;
  const accent = colorHex(spec.accent);

  // Soft cream clay medallion base
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fillStyle = '#fff9ec';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (spec.motif) {
    case 'radio_right_bottom': {
      // b: vertical stem left + glowing right-bottom semicircle!
      ctx.strokeStyle = '#c9b393';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(46, 28);
      ctx.lineTo(46, 94);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(54, 73, 21, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      // Antenna dot
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(46, 26, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'hoof_left_bottom': {
      // d: vertical stem right + glowing left-bottom semicircle!
      ctx.strokeStyle = '#c9b393';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(82, 28);
      ctx.lineTo(82, 94);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(74, 73, 21, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
      break;
    }
    case 'bowl_right_top': {
      // p: vertical stem left + glowing right-top semicircle!
      ctx.strokeStyle = '#c9b393';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(46, 36);
      ctx.lineTo(46, 100);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(54, 53, 21, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      break;
    }
    case 'balloon_left_top': {
      // q: vertical stem right + glowing left-top balloon circle!
      ctx.strokeStyle = '#c9b393';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(82, 36);
      ctx.lineTo(82, 100);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(62, 53, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(55, 45, 6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'twin_gates': {
      // m: two cozy arch doorways
      ctx.strokeStyle = accent;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(30, 86);
      ctx.lineTo(30, 56);
      ctx.arc(47, 56, 17, Math.PI, 0);
      ctx.lineTo(64, 86);
      ctx.moveTo(64, 56);
      ctx.arc(81, 56, 17, Math.PI, 0);
      ctx.lineTo(98, 86);
      ctx.stroke();
      break;
    }
    case 'single_gate': {
      // n: single cozy arch
      ctx.strokeStyle = accent;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(40, 88);
      ctx.lineTo(40, 56);
      ctx.arc(64, 56, 24, Math.PI, 0);
      ctx.lineTo(88, 88);
      ctx.stroke();
      break;
    }
    case 'cane_up': {
      // f: curved cane top
      ctx.strokeStyle = accent;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(68, 46, 18, Math.PI, 0);
      ctx.moveTo(50, 46);
      ctx.lineTo(50, 94);
      ctx.moveTo(38, 66);
      ctx.lineTo(68, 66);
      ctx.stroke();
      break;
    }
    case 'umbrella_down': {
      // t: umbrella handle at bottom
      ctx.strokeStyle = accent;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(56, 30);
      ctx.lineTo(56, 78);
      ctx.arc(70, 78, 14, Math.PI, 0, true);
      ctx.moveTo(40, 54);
      ctx.lineTo(74, 54);
      ctx.stroke();
      break;
    }
    case 'fish_whistle': {
      // ü: cute fish head + 2 glowing bubbles above!
      ctx.fillStyle = '#4fb3ff';
      ctx.beginPath();
      ctx.ellipse(62, 74, 24, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(84, 74);
      ctx.lineTo(99, 60);
      ctx.lineTo(99, 88);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(50, 36, 8, 0, Math.PI * 2);
      ctx.arc(74, 36, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'mouth_open':
    case 'rooster': {
      // Wide open smiling mouth or round 'o'
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(64, 66, spec.motif === 'rooster' ? 24 : 28, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff9ec';
      ctx.beginPath();
      ctx.ellipse(64, 66, 12, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'goose': {
      // Flat smiling ellipse
      ctx.strokeStyle = accent;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(64, 66, 28, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    default: {
      if (spec.motif.startsWith('curled_')) {
        // Vivid retroflex curled-tongue wave pointing up!
        ctx.strokeStyle = accent;
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(32, 80);
        ctx.quadraticCurveTo(66, 82, 80, 42);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(82, 40, 11, 0, Math.PI * 2);
        ctx.fill();
      } else if (spec.motif.startsWith('flat_')) {
        // Flat sibilant horizontal tongue bar
        ctx.strokeStyle = accent;
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(30, 68);
        ctx.lineTo(96, 68);
        ctx.stroke();
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.arc(92, 50, 8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Expressive phonetic sparkle/curve icon
        ctx.strokeStyle = accent;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(64, 64, 24, 0.2, Math.PI * 1.65);
        ctx.stroke();
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.arc(86, 46, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }
}

export function createMnemonicBadgeTexture(phonemeId: string): Texture {
  const cached = badgeTextureCache.get(phonemeId);
  if (cached) return cached;
  if (typeof document === 'undefined') return Texture.EMPTY;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return Texture.EMPTY;
  drawMotifArt(ctx, getMnemonicHintSpec(phonemeId));
  const tex = Texture.from(c);
  badgeTextureCache.set(phonemeId, tex);
  return tex;
}

export function createToneFlagTexture(tone: ToneNumber, color: number): Texture {
  const key = `${tone}_${color}`;
  const cached = toneFlagCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return Texture.EMPTY;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return Texture.EMPTY;

  // Rounded cream pennant with thick colored rim
  ctx.fillStyle = '#fff8ea';
  ctx.strokeStyle = colorHex(color);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(8, 8, 112, 80, 24);
  ctx.fill();
  ctx.stroke();

  const spec = getToneBadgeSpec(tone);
  ctx.strokeStyle = colorHex(color);
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(spec.points[0]!.x, spec.points[0]!.y);
  for (let i = 1; i < spec.points.length; i++) {
    ctx.lineTo(spec.points[i]!.x, spec.points[i]!.y);
  }
  ctx.stroke();

  // Bright dot at finish tip showing slide direction
  const tip = spec.points[spec.points.length - 1]!;
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = Texture.from(c);
  toneFlagCache.set(key, tex);
  return tex;
}

export function createCryingUTearsTexture(): Texture {
  if (tearTextureCache) return tearTextureCache;
  if (typeof document === 'undefined') return Texture.EMPTY;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (!ctx) return Texture.EMPTY;
  for (const cx of [28, 68]) {
    ctx.fillStyle = '#4db5ff';
    ctx.beginPath();
    ctx.moveTo(cx, 6);
    ctx.quadraticCurveTo(cx + 14, 24, cx, 38);
    ctx.quadraticCurveTo(cx - 14, 24, cx, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 3, 24, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  tearTextureCache = Texture.from(c);
  return tearTextureCache;
}
