import type { ToneNumber } from '../learn/TonePath';

// 每帧 20ms / 16kHz，用归一化自相关找周期。噪声、静音不猜声调。
export function pitchHz(frame: Float32Array): number | null {
  let best = 0;
  let period = 0;
  for (let lag = 25; lag <= 178; lag++) {
    let xy = 0, energy = 0;
    for (let i = lag; i < frame.length; i++) {
      const x = frame[i]!, y = frame[i - lag]!;
      xy += x * y;
      energy += x * x + y * y;
    }
    const corr = 2 * xy / (energy + 1e-8);
    if (corr < best && best > 0.75) break;
    if (corr > best) {
      best = corr;
      period = lag;
    }
  }
  return best > 0.66 ? 16000 / period : null;
}

/** 只判断相对音高走向，不拿儿童的绝对音高和成人比较。 */
export function toneOf(hz: number[]): ToneNumber | null {
  if (hz.length < 5) return null;
  const median = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
  const center = median([...hz]);
  const pitch = hz.map(f => 12 * Math.log2(f / center)).filter(st => Math.abs(st) < 10);
  if (pitch.length < 5) return null;
  const n = Math.max(1, Math.floor(pitch.length / 4));
  const start = median(pitch.slice(0, n));
  const end = median(pitch.slice(-n));
  const low = Math.min(...pitch.slice(n, -n));
  if (start - low > 1.6 && end - low > 1.6) return 3;
  if (end - start > 1.7) return 2;
  if (start - end > 1.7) return 4;
  const sorted = [...pitch].sort((a, b) => a - b);
  const trim = Math.floor(sorted.length * 0.1);
  if (sorted[sorted.length - 1 - trim]! - sorted[trim]! <= 2.6) return 1;
  return null;
}

export function readingTone(frames: Float32Array[]): ToneNumber | null {
  // 40 ms 一包，拆成两个 20 ms 的窗口，避免短促的去声只剩一两个采样点。
  const hz = frames.flatMap(f => [pitchHz(f.subarray(0, 320)), pitchHz(f.subarray(320))])
    .filter((f): f is number => f !== null);
  return hz.length >= frames.length ? toneOf(hz) : null;
}

/** 句尾留 320ms 静音，最长保留 3 秒，数据只在本次跟读中使用。 */
export class ReadingBuffer {
  private frames: Float32Array[] = [];
  private quiet = 0;

  reset(): void {
    this.frames = [];
    this.quiet = 0;
  }

  push(frame: Float32Array): Float32Array[] | null {
    let sum = 0;
    for (const v of frame) sum += v * v;
    const voiced = Math.sqrt(sum / frame.length) >= 0.014;
    if (!voiced && !this.frames.length) return null;
    this.frames.push(frame);
    this.quiet = voiced ? 0 : this.quiet + 1;
    if (this.frames.length >= 75) {
      this.reset();
      return null;
    }
    if (this.quiet < 8) return null;
    const frames = this.frames.slice(0, -this.quiet);
    this.reset();
    return frames.length >= 4 ? frames : null;
  }
}
