import { describe, it, expect } from 'vitest';
import { toneStroke, strokeStep, onStart, type Dot } from './handwriting';

function trace(target: Dot[], input: Dot[]) {
  let done = 0;
  if (!onStart(input[0], target[0])) return false;
  for (const point of input) {
    const next = strokeStep(target, done, point);
    if (next === null) return false;
    done = next;
  }
  return done >= 0.91;
}

describe('触屏手写四声', () => {
  for (const portrait of [false, true]) {
    it((portrait ? '竖屏' : '横屏') + '允许轻微抖动，区分四种笔形', () => {
      const tones = [1,2,3,4].map(n => toneStroke(n, portrait));
      for (const [i, points] of tones.entries()) {
        const ink = Array.from({length: 21}, (_, k) => {
          const t = k / 20, j = points.length === 3 && t > 0.5 ? 1 : 0;
          return {
            x: points[0].x + (points[points.length-1].x - points[0].x) * t,
            y: points[j].y + (points[j+1].y - points[j].y) * (t * (points.length-1) - j) + Math.sin(k) * 12,
          };
        });
        for (const [j, target] of tones.entries()) expect(trace(target, ink)).toBe(i === j);
        expect(trace(points, ink.slice(0, 12))).toBe(false);
        expect(trace(points, [ink[0],ink[20]])).toBe(false);
        expect(trace(points, ink.reverse())).toBe(false);
      }
    });
  }
});
