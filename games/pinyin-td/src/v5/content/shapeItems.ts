import type { AgeBand } from '../core/Save';
import type { VoiceCandidate } from '../input/GestureMath';

export type ShapeKind = 'circle' | 'square' | 'triangle' | 'star' | 'rect';
export type ShapePhase = 'build' | 'discriminate' | 'toybox';

export interface ShapeSlotDef {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
  darkColor: number;
  zOrder: number;
}

export interface ShapeCreationDef {
  id: 'house' | 'rocket' | 'castle' | 'boat' | 'robot' | 'train' | 'butterfly' | 'tree' | 'crown';
  label: string;
  voiceClip: string;
  aliveAnim: 'bounce' | 'lift' | 'rock';
  slots: ShapeSlotDef[];
}

export interface ShapeRoundPlan {
  phase: ShapePhase;
  creation: ShapeCreationDef;
  distractorKind?: ShapeKind;
}

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  circle: '圆形',
  square: '正方形',
  triangle: '三角形',
  star: '星星',
  rect: '长方形',
};

export const SHAPE_VOICE_CLIPS: Record<ShapeKind, string> = {
  circle: 'tts-v5/v5_shape_circle.mp3',
  square: 'tts-v5/v5_shape_square.mp3',
  triangle: 'tts-v5/v5_shape_triangle.mp3',
  star: 'tts-v5/v5_shape_star.mp3',
  rect: 'tts-v5/v5_shape_rect.mp3',
};

export const SHAPE_VOICE_CANDIDATES: VoiceCandidate[] = [
  { token: 'rect', aliases: ['长方形', '长条形', '长方'] },
  { token: 'square', aliases: ['正方形', '正方', '方块', '方形'] },
  { token: 'triangle', aliases: ['三角形', '三角'] },
  { token: 'circle', aliases: ['圆形', '圆圆', '圆圈', '圆'] },
  { token: 'star', aliases: ['五角星', '小星星', '星星', '星'] },
];

/** Pure matching predicate (TDD unit-tested): checks if dragged clay piece fits target slot kind. */
export function isShapeMatch(pieceKind: ShapeKind, slotKind: ShapeKind): boolean {
  return pieceKind === slotKind;
}

/** 9 iconic 4-piece 3D clay creations centered inside bg_shapes blueprint mat. */
export const SHAPE_CREATIONS: ShapeCreationDef[] = [
  {
    id: 'house',
    label: '小房子',
    voiceClip: 'tts-v5/v5_shape_house.mp3',
    aliveAnim: 'bounce',
    slots: [
      { id: 'wall', kind: 'square', x: 930, y: 522, w: 196, h: 184, color: 0xffe08a, darkColor: 0xdba948, zOrder: 1 },
      { id: 'roof', kind: 'triangle', x: 930, y: 364, w: 254, h: 142, color: 0xff7b7b, darkColor: 0xd64d52, zOrder: 2 },
      { id: 'door', kind: 'rect', x: 930, y: 558, w: 72, h: 112, color: 0xc98a54, darkColor: 0x965b2b, zOrder: 3 },
      { id: 'sun', kind: 'circle', x: 1185, y: 315, w: 112, h: 112, color: 0xffd23f, darkColor: 0xdda218, zOrder: 2 },
    ],
  },
  {
    id: 'rocket',
    label: '小火箭',
    voiceClip: 'tts-v5/v5_shape_rocket.mp3',
    aliveAnim: 'lift',
    slots: [
      { id: 'body', kind: 'rect', x: 950, y: 492, w: 142, h: 214, color: 0x6ec3ff, darkColor: 0x3b95d9, zOrder: 1 },
      { id: 'nose', kind: 'triangle', x: 950, y: 326, w: 162, h: 130, color: 0xff7474, darkColor: 0xd4464b, zOrder: 2 },
      { id: 'window', kind: 'circle', x: 950, y: 470, w: 88, h: 88, color: 0x72e5b4, darkColor: 0x3db582, zOrder: 3 },
      { id: 'spark', kind: 'star', x: 1185, y: 328, w: 114, h: 114, color: 0xffd23f, darkColor: 0xd99f16, zOrder: 2 },
    ],
  },
  {
    id: 'castle',
    label: '太阳城堡',
    voiceClip: 'tts-v5/v5_shape_castle.mp3',
    aliveAnim: 'bounce',
    slots: [
      { id: 'keep', kind: 'square', x: 960, y: 528, w: 230, h: 184, color: 0xffbd82, darkColor: 0xd6894b, zOrder: 1 },
      { id: 'towerL', kind: 'triangle', x: 848, y: 376, w: 152, h: 132, color: 0xb78cff, darkColor: 0x8659d9, zOrder: 2 },
      { id: 'towerR', kind: 'triangle', x: 1072, y: 376, w: 152, h: 132, color: 0x6ce5b1, darkColor: 0x3cb380, zOrder: 2 },
      { id: 'crest', kind: 'star', x: 960, y: 312, w: 108, h: 108, color: 0xffd23f, darkColor: 0xd89f18, zOrder: 3 },
    ],
  },
  {
    id: 'boat',
    label: '小帆船',
    voiceClip: 'tts-v5/v5_shape_boat.mp3',
    aliveAnim: 'rock',
    slots: [
      { id: 'hull', kind: 'rect', x: 950, y: 562, w: 300, h: 98, color: 0xf4a261, darkColor: 0xc47333, zOrder: 1 },
      { id: 'sail', kind: 'triangle', x: 944, y: 422, w: 204, h: 184, color: 0x6ec3ff, darkColor: 0x3d94d6, zOrder: 2 },
      { id: 'porthole', kind: 'square', x: 950, y: 562, w: 68, h: 68, color: 0xff7b7b, darkColor: 0xd44d52, zOrder: 3 },
      { id: 'sun', kind: 'circle', x: 1200, y: 312, w: 112, h: 112, color: 0xffd23f, darkColor: 0xd9a016, zOrder: 2 },
    ],
  },
  {
    id: 'robot',
    label: '小机器人',
    voiceClip: 'tts-v5/v5_shape_robot.mp3',
    aliveAnim: 'bounce',
    slots: [
      { id: 'head', kind: 'square', x: 960, y: 334, w: 138, h: 126, color: 0x72e5b4, darkColor: 0x3eb381, zOrder: 2 },
      { id: 'torso', kind: 'rect', x: 960, y: 492, w: 184, h: 168, color: 0x6ec3ff, darkColor: 0x3c95d6, zOrder: 1 },
      { id: 'badge', kind: 'star', x: 960, y: 492, w: 94, h: 94, color: 0xffd23f, darkColor: 0xd9a016, zOrder: 3 },
      { id: 'dial', kind: 'circle', x: 960, y: 334, w: 72, h: 72, color: 0xff85a1, darkColor: 0xd45271, zOrder: 3 },
    ],
  },
  {
    id: 'train',
    label: '小火车',
    voiceClip: 'tts-v5/v5_shape_train.mp3',
    aliveAnim: 'rock',
    slots: [
      { id: 'boiler', kind: 'rect', x: 940, y: 490, w: 250, h: 118, color: 0xff7b7b, darkColor: 0xd64d52, zOrder: 1 },
      { id: 'cab', kind: 'square', x: 830, y: 375, w: 116, h: 116, color: 0xffd23f, darkColor: 0xd9a016, zOrder: 2 },
      { id: 'funnel', kind: 'triangle', x: 1020, y: 382, w: 88, h: 102, color: 0x6ec3ff, darkColor: 0x3d94d6, zOrder: 2 },
      { id: 'wheel', kind: 'circle', x: 940, y: 586, w: 104, h: 104, color: 0x72e5b4, darkColor: 0x3eb381, zOrder: 3 },
    ],
  },
  {
    id: 'butterfly',
    label: '小蝴蝶',
    voiceClip: 'tts-v5/v5_shape_butterfly.mp3',
    aliveAnim: 'bounce',
    slots: [
      { id: 'wingL', kind: 'circle', x: 848, y: 446, w: 164, h: 164, color: 0xb78cff, darkColor: 0x8659d9, zOrder: 1 },
      { id: 'wingR', kind: 'circle', x: 1072, y: 446, w: 164, h: 164, color: 0xff8fab, darkColor: 0xd45d7b, zOrder: 1 },
      { id: 'body', kind: 'rect', x: 960, y: 468, w: 68, h: 210, color: 0xffd23f, darkColor: 0xd9a016, zOrder: 2 },
      { id: 'crest', kind: 'star', x: 960, y: 326, w: 94, h: 94, color: 0x72e5b4, darkColor: 0x3eb381, zOrder: 3 },
    ],
  },
  {
    id: 'tree',
    label: '许愿树',
    voiceClip: 'tts-v5/v5_shape_tree.mp3',
    aliveAnim: 'bounce',
    slots: [
      { id: 'trunk', kind: 'rect', x: 960, y: 562, w: 86, h: 146, color: 0xc98a54, darkColor: 0x965b2b, zOrder: 1 },
      { id: 'boughLow', kind: 'triangle', x: 960, y: 454, w: 266, h: 158, color: 0x62cc54, darkColor: 0x3f9b33, zOrder: 2 },
      { id: 'boughTop', kind: 'triangle', x: 960, y: 356, w: 196, h: 136, color: 0x8be27d, darkColor: 0x5ab84b, zOrder: 3 },
      { id: 'topper', kind: 'star', x: 960, y: 262, w: 96, h: 96, color: 0xffd23f, darkColor: 0xd9a016, zOrder: 4 },
    ],
  },
  {
    id: 'crown',
    label: '魔法皇冠',
    voiceClip: 'tts-v5/v5_shape_crown.mp3',
    aliveAnim: 'lift',
    slots: [
      { id: 'band', kind: 'rect', x: 960, y: 534, w: 284, h: 98, color: 0xffd23f, darkColor: 0xd9a016, zOrder: 1 },
      { id: 'peakL', kind: 'triangle', x: 855, y: 418, w: 120, h: 140, color: 0xff9a3c, darkColor: 0xc96e1c, zOrder: 2 },
      { id: 'peakR', kind: 'triangle', x: 1065, y: 418, w: 120, h: 140, color: 0xff9a3c, darkColor: 0xc96e1c, zOrder: 2 },
      { id: 'gem', kind: 'star', x: 960, y: 446, w: 112, h: 112, color: 0xff6e9a, darkColor: 0xc73b69, zOrder: 3 },
    ],
  },
];

const ALL_KINDS: ShapeKind[] = ['circle', 'square', 'triangle', 'star', 'rect'];

/**
 * Build 5-round 3-phase ShapeCastle session:
 * - Rounds 1-2 ('build'): Pure blueprint assembly (house first for consistent visual baseline)
 * - Rounds 3-4 ('discriminate'): Adds 1 extra distractor shape block into tray
 * - Round 5 ('toybox'): Assembly unlocks interactive tap-to-animate toy finale!
 */
export function buildShapeSessionPlan(
  ageBand: AgeBand,
  rng: () => number = Math.random
): ShapeRoundPlan[] {
  const house = SHAPE_CREATIONS[0]!;
  const rest = [...SHAPE_CREATIONS.slice(1)];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  const chosen = [house, ...rest.slice(0, 4)];

  const pickDistractor = (creation: ShapeCreationDef): ShapeKind => {
    const used = new Set(creation.slots.map((s) => s.kind));
    return ALL_KINDS.find((k) => !used.has(k)) ?? 'circle';
  };

  return chosen.map((creation, idx) => {
    if (idx <= 1) return { phase: 'build', creation };
    if (idx <= 3) {
      return {
        phase: 'discriminate',
        creation,
        distractorKind: ageBand === '3-4' ? undefined : pickDistractor(creation),
      };
    }
    return { phase: 'toybox', creation };
  });
}
