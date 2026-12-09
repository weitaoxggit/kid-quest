/** 形状沙滩：6 种沙砖与对应凹槽 */
import { C, STROKE, svg } from './palette';

export type ShapeId = 'circle' | 'square' | 'triangle' | 'half' | 'star' | 'diamond';

export interface ShapeDef {
  id: ShapeId;
  name: string;
  art: string;
  hole: string;
}

const SAND = '#e8c79f';
const SAND_D = '#d4ab78';
const HOLE = '#b98a5e';
const s = `stroke="${C.cocoa}" stroke-width="${STROKE}" stroke-linejoin="round"`;

function body(inner: string, tone: 'block' | 'hole'): string {
  const fill = tone === 'hole' ? HOLE : SAND;
  const dots =
    tone === 'block'
      ? `<circle cx="58" cy="54" r="4" fill="${SAND_D}"/><circle cx="104" cy="72" r="3" fill="${SAND_D}"/><circle cx="72" cy="112" r="3.5" fill="${SAND_D}"/>`
      : '';
  return svg('0 0 160 160', `<g fill="${fill}" ${s}>${inner}</g>${dots}`, `shape-art shape-tone-${tone}`);
}

const SHAPES: Record<ShapeId, { name: string; inner: string }> = {
  circle: { name: '圆形', inner: '<circle cx="80" cy="80" r="58"/>' },
  square: { name: '方形', inner: '<rect x="24" y="24" width="112" height="112" rx="14"/>' },
  triangle: { name: '三角', inner: '<path d="M80 20L142 132H18z"/>' },
  half: { name: '半圆', inner: '<path d="M18 104a62 62 0 0 1 124 0z"/>' },
  star: {
    name: '星星',
    inner: '<path d="M80 14l18 40 44 5-32 30 9 44-39-22-39 22 9-44-32-30 44-5z"/>',
  },
  diamond: { name: '菱形', inner: '<path d="M80 14L146 80L80 146L14 80z"/>' },
};

export const SHAPE_LIST: ShapeDef[] = (Object.keys(SHAPES) as ShapeId[]).map((id) => ({
  id,
  name: SHAPES[id].name,
  art: body(SHAPES[id].inner, 'block'),
  hole: body(SHAPES[id].inner, 'hole'),
}));

export function shapeById(id: ShapeId): ShapeDef {
  return SHAPE_LIST.find((x) => x.id === id)!;
}

/** 沙堡本体：920×620，顶部城垛、两侧塔楼、底部大门 */
export function castleArt(): string {
  const dots = Array.from({ length: 26 }, (_, i) => {
    const x = 90 + ((i * 137) % 740);
    const y = 270 + ((i * 89) % 300);
    return `<circle cx="${x}" cy="${y}" r="${3 + (i % 3)}" fill="#c99a6a" opacity=".55"/>`;
  }).join('');
  return svg(
    '0 0 920 620',
    `<g ${s}>
      <path d="M60 240h800v300c0 20-16 36-36 36H96c-20 0-36-16-36-36z" fill="#d9b184"/>
      <path d="M96 200h120v70H96zM296 200h120v70H296zM496 200h120v70H496zM696 200h120v70H696z" fill="#d9b184"/>
      <path d="M30 260h90v80H30zM800 260h90v80h-90z" fill="#cfa274"/>
      <path d="M10 280l65-52 65 52v64H10zM780 280l65-52 65 52v64h-130z" fill="#e0b98f"/>
      <path d="M392 596v-100a68 68 0 0 1 136 0v100z" fill="#b98a5e"/>
      <path d="M430 560c0-16 12-28 30-28s30 12 30 28" fill="none" stroke-width="6"/>
      <path d="M414 470v126M506 470v126M392 510h136" fill="none" stroke="#a97a50" stroke-width="6"/>
      <path d="M150 520c28-8 52-8 78 0M692 520c26-8 50-8 78 0" fill="none" stroke="#c99a6a" stroke-width="6" stroke-linecap="round"/>
    </g>
    ${dots}
    <g fill="none" stroke="${C.cocoa}" stroke-width="6" stroke-linejoin="round">
      <path d="M76 300c24 10 48 10 72 0M772 300c24 10 48 10 72 0"/>
      <path d="M330 560l26-26 26 26-26 26z" fill="#f2b441"/>
      <path d="M590 540c-10-16 6-30 22-20 6-14 26-10 26 6 12 0 16 16 4 22z" fill="#ffd9c0"/>
    </g>
    <g>
      <path d="M84 206V120M836 206V120" stroke="${C.cocoa}" stroke-width="7" stroke-linecap="round"/>
      <path class="flag-cloth f1" d="M84 124l52 16-52 16z" fill="${C.tomato}" ${s} stroke-width="6"/>
      <path class="flag-cloth f2" d="M836 124l-52 16 52 16z" fill="${C.mustard}" ${s} stroke-width="6"/>
    </g>`,
    'castle-art'
  );
}
