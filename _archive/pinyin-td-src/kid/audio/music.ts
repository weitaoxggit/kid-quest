/**
 * 音乐层：程序化生成的温柔五声音阶循环（无版权、零文件）。
 * 66 BPM，C–Am–F–G，卡林巴音色；人声时自动 duck。
 */
const BPM = 66;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const LOOP = BAR * 4;

const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let timer = 0;
let nextAt = 0;
let running = false;
let ducked = false;
let muted = false;

// [拍偏移, MIDI, 时值(拍), 力度]
const MELODY: Array<[number, number, number, number]> = [
  [0, 72, 1, 0.9], [1, 76, 0.5, 0.7], [1.5, 79, 1.5, 0.85],
  [4, 81, 1, 0.9], [5, 79, 0.5, 0.7], [5.5, 76, 1.5, 0.8],
  [8, 77, 1, 0.85], [9, 81, 0.5, 0.7], [9.5, 84, 1.5, 0.8],
  [12, 83, 1, 0.85], [13, 79, 0.5, 0.7], [13.5, 74, 1.5, 0.75],
];
const BASS: Array<[number, number]> = [
  [0, 48], [2, 55], [4, 45], [6, 52], [8, 41], [10, 48], [12, 43], [14, 50],
];

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    bus = ctx.createGain();
    bus.gain.value = muted ? 0 : 0.055;
    bus.connect(ctx.destination);
  }
  return ctx;
}

function kalimba(c: AudioContext, out: GainNode, freq: number, at: number, dur: number, vel: number): void {
  const g = c.createGain();
  const o1 = c.createOscillator();
  const o2 = c.createOscillator();
  o1.type = 'sine';
  o2.type = 'sine';
  o1.frequency.value = freq;
  o2.frequency.value = freq * 2.01;
  const g2 = c.createGain();
  g2.gain.value = 0.28;
  o1.connect(g);
  o2.connect(g2).connect(g);
  g.connect(out);
  const peak = 0.24 * vel;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o1.start(at);
  o2.start(at);
  o1.stop(at + dur + 0.02);
  o2.stop(at + dur + 0.02);
}

function pad(c: AudioContext, out: GainNode, freq: number, at: number, dur: number): void {
  const g = c.createGain();
  const o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.value = freq;
  o.connect(g).connect(out);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(0.035, at + 0.35);
  g.gain.linearRampToValueAtTime(0.0001, at + dur);
  o.start(at);
  o.stop(at + dur + 0.02);
}

function scheduleLoop(start: number): void {
  const c = ctx;
  const out = bus;
  if (!c || !out) return;
  for (const [b, n, len, vel] of MELODY) {
    kalimba(c, out, midi(n), start + b * BEAT, Math.max(0.5, len * BEAT * 1.4), vel);
  }
  for (const [b, n] of BASS) {
    pad(c, out, midi(n), start + b * BEAT, BEAT * 1.7);
  }
}

function tick(): void {
  const c = ctx;
  if (!c || !running) return;
  if (nextAt < c.currentTime + 0.25) {
    scheduleLoop(nextAt);
    nextAt += LOOP;
  }
}

export function startMusic(): void {
  const c = ac();
  if (!c || running) return;
  if (c.state === 'suspended') void c.resume();
  running = true;
  nextAt = c.currentTime + 0.12;
  tick();
  timer = window.setInterval(tick, 120);
}

export function stopMusic(): void {
  running = false;
  window.clearInterval(timer);
  timer = 0;
}

export function duck(on: boolean): void {
  if (ducked === on || !bus || !ctx) return;
  ducked = on;
  const target = muted ? 0 : on ? 0.016 : 0.055;
  bus.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
}

export function setMusicMuted(on: boolean): void {
  muted = on;
  if (bus && ctx) bus.gain.setTargetAtTime(on ? 0 : ducked ? 0.016 : 0.055, ctx.currentTime, 0.05);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMusic();
    else if (bus) startMusic();
  });
}
