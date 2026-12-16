import type { AgeBand } from '../core/Save';
import type { VoiceCandidate } from '../input/GestureMath';

export interface OrchardFruitDef {
  id: string;
  tex: string;
  label: string;
  tint: number;
}

export type CountPhase = 'pick' | 'fill' | 'share';

export interface CountRoundPlan {
  phase: CountPhase;
  target: number;
  already: number;
  fruit: OrchardFruitDef;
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

/** Legacy helper preserved for backwards compatibility. */
export function buildCountRounds(ageBand: AgeBand): Array<{ target: number; fruit: OrchardFruitDef }> {
  return buildCountSessionPlan(ageBand).map(({ target, fruit }) => ({ target, fruit }));
}

/**
 * Build 5-round 3-phase CountOrchard session:
 * - Rounds 1-2 ('pick'): Classic canopy picking with 10-frame subitizing dots
 * - Rounds 3-4 ('fill'): Count-on addition (basket starts with `already` fruits; pick missing remainder)
 * - Round 5 ('share'): Fair-share decomposition (split even count equally between Doudou & Gulu)
 */
export function buildCountSessionPlan(
  ageBand: AgeBand,
  rng: () => number = Math.random
): CountRoundPlan[] {
  const pickPool =
    ageBand === '3-4' ? [2, 3, 4] : ageBand === '4-5' ? [3, 4, 5, 6] : [4, 5, 6, 7, 8];
  const shuffle = <T>(list: readonly T[]): T[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  const picks = shuffle(pickPool);
  const p0 = ageBand === '3-4' ? 2 : ageBand === '4-5' ? 3 : 4;
  const p1 = picks.find((n) => n !== p0) ?? pickPool[0]!;

  const fillTargets = ageBand === '3-4' ? [4, 5] : ageBand === '4-5' ? [5, 7] : [7, 9];
  const fillAlready = ageBand === '3-4' ? [2, 2] : ageBand === '4-5' ? [2, 3] : [3, 4];

  const shareTarget = ageBand === '3-4' ? 4 : ageBand === '5-6' ? 8 : 6;
  const fruits = shuffle(ORCHARD_FRUITS);

  return [
    { phase: 'pick', target: p0, already: 0, fruit: fruits[0]! },
    { phase: 'pick', target: p1, already: 0, fruit: fruits[1]! },
    { phase: 'fill', target: fillTargets[0]!, already: fillAlready[0]!, fruit: fruits[2]! },
    { phase: 'fill', target: fillTargets[1]!, already: fillAlready[1]!, fruit: fruits[3]! },
    { phase: 'share', target: shareTarget, already: 0, fruit: fruits[4]! },
  ];
}
