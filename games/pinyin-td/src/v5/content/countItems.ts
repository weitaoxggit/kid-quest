import type { AgeBand } from '../core/Save';
import type { VoiceCandidate } from '../input/GestureMath';

export interface OrchardFruitDef {
  id: string;
  tex: string;
  label: string;
  tint: number;
}

export const ORCHARD_FRUITS: OrchardFruitDef[] = [
  { id: 'apple', tex: 'food_apple', label: '苹果', tint: 0xff5a5f },
  { id: 'orange', tex: 'food_orange', label: '橘子', tint: 0xff9f43 },
  { id: 'peach', tex: 'food_peach', label: '桃子', tint: 0xff8fab },
  { id: 'strawberry', tex: 'food_strawberry', label: '草莓', tint: 0xff4d6d },
  { id: 'pear', tex: 'food_pear', label: '梨子', tint: 0xb5d94b },
];

/** 12 generously spaced canopy coordinates on `bg_orchard.webp` (tree canopy x=560..1360, y=220..540). */
export const CANOPY_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 960, y: 245 },
  { x: 785, y: 278 },
  { x: 1135, y: 278 },
  { x: 645, y: 365 },
  { x: 860, y: 360 },
  { x: 1060, y: 360 },
  { x: 1275, y: 365 },
  { x: 740, y: 455 },
  { x: 960, y: 445 },
  { x: 1180, y: 455 },
  { x: 615, y: 485 },
  { x: 1305, y: 485 },
];

export const NUMBER_VOICE_CANDIDATES: VoiceCandidate[] = [
  { token: '10', aliases: ['十', '10', '十个'] },
  { token: '1', aliases: ['一', '1', '一个', '幺'] },
  { token: '2', aliases: ['二', '2', '两', '两个', '二个'] },
  { token: '3', aliases: ['三', '3', '三个'] },
  { token: '4', aliases: ['四', '4', '四个'] },
  { token: '5', aliases: ['五', '5', '五个'] },
  { token: '6', aliases: ['六', '6', '六个'] },
  { token: '7', aliases: ['七', '7', '七个'] },
  { token: '8', aliases: ['八', '8', '八个'] },
  { token: '9', aliases: ['九', '9', '九个'] },
];

/** Build 5 varied target counts tailored to the child's AgeBand. */
export function buildCountRounds(ageBand: AgeBand): Array<{ target: number; fruit: OrchardFruitDef }> {
  const pools: Record<AgeBand, number[]> = {
    '3-4': [1, 2, 3, 4, 5],
    '4-5': [2, 3, 4, 5, 6, 7],
    '5-6': [3, 4, 5, 6, 7, 8, 9, 10],
  };
  const pool = [...pools[ageBand]];
  // Keep round 1 friendly (3 for 4-5, 2 for 3-4, 4 for 5-6), shuffle the rest
  const starter = ageBand === '3-4' ? 2 : ageBand === '4-5' ? 3 : 4;
  const rest = pool.filter((n) => n !== starter);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  const targets = [starter, ...rest.slice(0, 4)];
  return targets.map((target, idx) => ({
    target,
    fruit: ORCHARD_FRUITS[idx % ORCHARD_FRUITS.length]!,
  }));
}
