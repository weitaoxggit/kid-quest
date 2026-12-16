import type { VoiceCandidate } from '../input/GestureMath';

export type ShapeKind = 'circle' | 'square' | 'triangle' | 'star' | 'rect';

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
  id: 'house' | 'rocket' | 'castle' | 'boat' | 'robot';
  label: string;
  voiceClip: string;
  aliveAnim: 'bounce' | 'lift' | 'rock';
  slots: ShapeSlotDef[];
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

/** 5 iconic 4-piece 3D clay creations centered inside bg_shapes blueprint mat (x=540..1380, y=212..682). */
export const SHAPE_CREATIONS: ShapeCreationDef[] = [
  {
    id: 'house',
    label: '小房子',
    voiceClip: 'tts-v5/v5_shape_house.mp3',
    aliveAnim: 'bounce',
    slots: [
      {
        id: 'wall',
        kind: 'square',
        x: 930,
        y: 522,
        w: 196,
        h: 184,
        color: 0xffe08a,
        darkColor: 0xdba948,
        zOrder: 1,
      },
      {
        id: 'roof',
        kind: 'triangle',
        x: 930,
        y: 364,
        w: 254,
        h: 142,
        color: 0xff7b7b,
        darkColor: 0xd64d52,
        zOrder: 2,
      },
      {
        id: 'door',
        kind: 'rect',
        x: 930,
        y: 558,
        w: 72,
        h: 112,
        color: 0xc98a54,
        darkColor: 0x965b2b,
        zOrder: 3,
      },
      {
        id: 'sun',
        kind: 'circle',
        x: 1185,
        y: 315,
        w: 112,
        h: 112,
        color: 0xffd23f,
        darkColor: 0xdda218,
        zOrder: 2,
      },
    ],
  },
  {
    id: 'rocket',
    label: '小火箭',
    voiceClip: 'tts-v5/v5_shape_rocket.mp3',
    aliveAnim: 'lift',
    slots: [
      {
        id: 'body',
        kind: 'rect',
        x: 950,
        y: 492,
        w: 142,
        h: 214,
        color: 0x6ec3ff,
        darkColor: 0x3b95d9,
        zOrder: 1,
      },
      {
        id: 'nose',
        kind: 'triangle',
        x: 950,
        y: 326,
        w: 162,
        h: 130,
        color: 0xff7474,
        darkColor: 0xd4464b,
        zOrder: 2,
      },
      {
        id: 'window',
        kind: 'circle',
        x: 950,
        y: 470,
        w: 88,
        h: 88,
        color: 0x72e5b4,
        darkColor: 0x3db582,
        zOrder: 3,
      },
      {
        id: 'spark',
        kind: 'star',
        x: 1185,
        y: 328,
        w: 114,
        h: 114,
        color: 0xffd23f,
        darkColor: 0xd99f16,
        zOrder: 2,
      },
    ],
  },
  {
    id: 'castle',
    label: '太阳城堡',
    voiceClip: 'tts-v5/v5_shape_castle.mp3',
    aliveAnim: 'bounce',
    slots: [
      {
        id: 'keep',
        kind: 'square',
        x: 960,
        y: 528,
        w: 230,
        h: 184,
        color: 0xffbd82,
        darkColor: 0xd6894b,
        zOrder: 1,
      },
      {
        id: 'towerL',
        kind: 'triangle',
        x: 848,
        y: 376,
        w: 152,
        h: 132,
        color: 0xb78cff,
        darkColor: 0x8659d9,
        zOrder: 2,
      },
      {
        id: 'towerR',
        kind: 'triangle',
        x: 1072,
        y: 376,
        w: 152,
        h: 132,
        color: 0x6ce5b1,
        darkColor: 0x3cb380,
        zOrder: 2,
      },
      {
        id: 'crest',
        kind: 'star',
        x: 960,
        y: 312,
        w: 108,
        h: 108,
        color: 0xffd23f,
        darkColor: 0xd89f18,
        zOrder: 3,
      },
    ],
  },
  {
    id: 'boat',
    label: '小帆船',
    voiceClip: 'tts-v5/v5_shape_boat.mp3',
    aliveAnim: 'rock',
    slots: [
      {
        id: 'hull',
        kind: 'rect',
        x: 950,
        y: 562,
        w: 300,
        h: 98,
        color: 0xf4a261,
        darkColor: 0xc47333,
        zOrder: 1,
      },
      {
        id: 'sail',
        kind: 'triangle',
        x: 944,
        y: 422,
        w: 204,
        h: 184,
        color: 0x6ec3ff,
        darkColor: 0x3d94d6,
        zOrder: 2,
      },
      {
        id: 'porthole',
        kind: 'square',
        x: 950,
        y: 562,
        w: 68,
        h: 68,
        color: 0xff7b7b,
        darkColor: 0xd44d52,
        zOrder: 3,
      },
      {
        id: 'sun',
        kind: 'circle',
        x: 1200,
        y: 312,
        w: 112,
        h: 112,
        color: 0xffd23f,
        darkColor: 0xd9a016,
        zOrder: 2,
      },
    ],
  },
  {
    id: 'robot',
    label: '小机器人',
    voiceClip: 'tts-v5/v5_shape_robot.mp3',
    aliveAnim: 'bounce',
    slots: [
      {
        id: 'head',
        kind: 'square',
        x: 960,
        y: 334,
        w: 138,
        h: 126,
        color: 0x72e5b4,
        darkColor: 0x3eb381,
        zOrder: 2,
      },
      {
        id: 'torso',
        kind: 'rect',
        x: 960,
        y: 492,
        w: 184,
        h: 168,
        color: 0x6ec3ff,
        darkColor: 0x3c95d6,
        zOrder: 1,
      },
      {
        id: 'badge',
        kind: 'star',
        x: 960,
        y: 492,
        w: 94,
        h: 94,
        color: 0xffd23f,
        darkColor: 0xd9a016,
        zOrder: 3,
      },
      {
        id: 'wheel',
        kind: 'circle',
        x: 960,
        y: 616,
        w: 84,
        h: 84,
        color: 0xff7b7b,
        darkColor: 0xd44d52,
        zOrder: 2,
      },
    ],
  },
];
