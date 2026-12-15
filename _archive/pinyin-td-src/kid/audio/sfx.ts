/**
 * 音效层：全部 WebAudio 合成，零文件、零版权风险。
 * 设计原则：每个动作都有声音；短、软、有层次；失败不用刺耳蜂鸣。
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
  }
  return ctx;
}

export function unlockAudio(): void {
  const c = ac();
  if (c && c.state === 'suspended') void c.resume();
}

export function setSfxMuted(on: boolean): void {
  muted = on;
  if (master && ctx) master.gain.setTargetAtTime(on ? 0 : 0.9, ctx.currentTime, 0.02);
}

export function sfxMuted(): boolean {
  return muted;
}

function jitter(base: number, ratio = 0.06): number {
  return base * (1 + (Math.random() * 2 - 1) * ratio);
}

interface ToneOpts {
  from: number;
  to?: number;
  dur?: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  attack?: number;
}

function tone(o: ToneOpts): void {
  const c = ac();
  if (!c || !master) return;
  const t0 = c.currentTime + (o.delay ?? 0);
  const dur = o.dur ?? 0.12;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(jitter(o.from), t0);
  if (o.to != null) osc.frequency.exponentialRampToValueAtTime(Math.max(30, jitter(o.to, 0.02)), t0 + dur);
  const peak = o.gain ?? 0.16;
  const atk = o.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

interface NoiseOpts {
  dur?: number;
  gain?: number;
  delay?: number;
  type?: BiquadFilterType;
  from?: number;
  to?: number;
  q?: number;
}

function noise(o: NoiseOpts = {}): void {
  const c = ac();
  if (!c || !master) return;
  const t0 = c.currentTime + (o.delay ?? 0);
  const dur = o.dur ?? 0.12;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = o.type ?? 'bandpass';
  filter.frequency.setValueAtTime(o.from ?? 1200, t0);
  if (o.to != null) filter.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t0 + dur);
  filter.Q.value = o.q ?? 0.9;
  const g = c.createGain();
  const peak = o.gain ?? 0.1;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

/** 按下：厚实的木头/布丁感 */
export function press(): void {
  tone({ from: 340, to: 290, dur: 0.07, type: 'triangle', gain: 0.11 });
  noise({ dur: 0.03, gain: 0.04, type: 'highpass', from: 1800 });
}

/** 选中/弹出：清脆的"啵" */
export function pop(): void {
  tone({ from: 460, to: 900, dur: 0.11, type: 'sine', gain: 0.2 });
  noise({ dur: 0.02, gain: 0.05, type: 'highpass', from: 2400 });
}

/** 物品飞行 */
export function whoosh(): void {
  noise({ dur: 0.26, gain: 0.09, type: 'bandpass', from: 380, to: 2200, q: 1.2 });
}

/** 落地/入水 */
export function plop(): void {
  tone({ from: 240, to: 90, dur: 0.18, type: 'sine', gain: 0.24 });
  noise({ dur: 0.08, gain: 0.08, type: 'lowpass', from: 900 });
}

/** 咀嚼：两下 */
export function munch(): void {
  noise({ dur: 0.07, gain: 0.13, type: 'lowpass', from: 800 });
  noise({ dur: 0.07, gain: 0.11, type: 'lowpass', from: 620, delay: 0.13 });
}

/** 闪光/贴纸 */
export function sparkle(): void {
  tune([880, 1318, 1760], 0.07, 0.1);
}

/** 弹回 */
export function boing(): void {
  tone({ from: 170, to: 420, dur: 0.12, type: 'triangle', gain: 0.16 });
  tone({ from: 420, to: 260, dur: 0.16, type: 'triangle', gain: 0.12, delay: 0.11 });
}

/** 温柔的不同意：两个低音，不刺耳 */
export function nope(): void {
  tone({ from: 330, to: 300, dur: 0.12, type: 'sine', gain: 0.12 });
  tone({ from: 262, to: 240, dur: 0.16, type: 'sine', gain: 0.1, delay: 0.11 });
}

/** 水花 */
export function splash(): void {
  noise({ dur: 0.3, gain: 0.12, type: 'lowpass', from: 1600, to: 400 });
  tone({ from: 620, to: 180, dur: 0.22, type: 'sine', gain: 0.08 });
}

/** 贴纸撕下/贴上 */
export function tape(): void {
  noise({ dur: 0.05, gain: 0.08, type: 'highpass', from: 1600 });
  tone({ from: 520, to: 300, dur: 0.09, type: 'square', gain: 0.05 });
}

/** 答题/回合成功的上行三音 */
export function yay(): void {
  tune([523, 659, 784, 1046], 0.08, 0.12);
  sparkleDelay();
}

function sparkleDelay(): void {
  window.setTimeout(() => sparkle(), 180);
}

function tune(freqs: number[], step: number, gain: number): void {
  freqs.forEach((f, i) => tone({ from: f, dur: step * 1.6, gain, delay: i * step, type: 'sine' }));
}

/** 页面转场 */
export function page(): void {
  noise({ dur: 0.32, gain: 0.07, type: 'bandpass', from: 2400, to: 300, q: 0.7 });
}

/** 困了/打哈欠 */
export function yawn(): void {
  tone({ from: 300, to: 180, dur: 0.5, type: 'sine', gain: 0.08 });
}
