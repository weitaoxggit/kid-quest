/**
 * 60fps Canvas JuiceFX particle & trail engine + tactile procedural WebAudio SFX.
 * Keeps visual polish & audio feel crisp (<80ms) without external game engine bloat.
 */

export type ParticleKind = 'star' | 'confetti' | 'bubble' | 'spark';
export type JuiceSfx = 'tap' | 'pop' | 'correct' | 'gentle' | 'chew' | 'slice' | 'clap' | 'chest' | 'win';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
  color: string;
  kind: ParticleKind;
}

interface TrailSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
}

const PALETTE = ['#FF7A59', '#FFD23F', '#56CC7D', '#4AB3FF', '#B57BFF', '#FF8CC6'];

export class JuiceFX {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private particles: Particle[] = [];
  private trails: TrailSegment[] = [];
  private raf = 0;
  private lastT = 0;
  private audioCtx: AudioContext | null = null;
  private soundOn = true;
  private destroyed = false;

  attach(host: HTMLElement): void {
    this.detach();
    this.destroyed = false;
    const c = document.createElement('canvas');
    c.className = 'v3-fx-canvas';
    c.setAttribute('aria-hidden', 'true');
    host.appendChild(c);
    this.canvas = c;
    this.ctx = c.getContext('2d');
    this.resize();
    this.lastT = performance.now();
  }

  private ensureLoop(): void {
    if (this.destroyed || this.raf || !this.canvas) return;
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  resize(): void {
    if (!this.canvas) return;
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect?.width || window.innerWidth || 1280));
    const h = Math.max(1, Math.round(rect?.height || window.innerHeight || 720));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  setSoundOn(on: boolean): void {
    this.soundOn = on;
  }

  /** Burst colorful stars, bubbles, or confetti at screen/stage coordinates. */
  burst(x: number, y: number, count = 18, kind: ParticleKind = 'star'): void {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = kind === 'confetti' ? 240 + Math.random() * 340 : 140 + Math.random() * 240;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'bubble' ? 120 : 180),
        size: kind === 'confetti' ? 10 + Math.random() * 8 : 9 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        life: 0,
        maxLife: kind === 'confetti' ? 0.95 + Math.random() * 0.4 : 0.62 + Math.random() * 0.25,
        color: PALETTE[i % PALETTE.length]!,
        kind,
      });
    }
    this.ensureLoop();
  }

  /** Celebrate across top of viewport. */
  celebrate(): void {
    const w = this.canvas?.width || window.innerWidth || 1280;
    const h = this.canvas?.height || window.innerHeight || 720;
    this.burst(w * 0.3, h * 0.32, 24, 'confetti');
    this.burst(w * 0.7, h * 0.32, 24, 'confetti');
    this.burst(w * 0.5, h * 0.28, 22, 'star');
    this.playSfx('win');
  }

  /** Add glowing dual-blade slice trail segment. */
  addTrail(x1: number, y1: number, x2: number, y2: number, slot: 0 | 1 = 0): void {
    this.trails.push({
      x1,
      y1,
      x2,
      y2,
      color: slot === 0 ? '#FFD23F' : '#5BE7FF',
      life: 0.22,
    });
    this.ensureLoop();
  }

  /** Tactile WebAudio synthesized SFX with +/-8% pitch variance so kids never tire of it. */
  playSfx(name: JuiceSfx): void {
    if (!this.soundOn) return;
    try {
      if (!this.audioCtx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.audioCtx = new Ctor();
      }
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const jitter = 0.92 + Math.random() * 0.16;

      const tone = (
        freqStart: number,
        freqEnd: number,
        dur: number,
        type: OscillatorType,
        vol: number,
        delay = 0
      ) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart * jitter, now + delay);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd * jitter), now + delay + dur);
        gain.gain.setValueAtTime(0.001, now + delay);
        gain.gain.linearRampToValueAtTime(vol, now + delay + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.02);
      };

      switch (name) {
        case 'tap':
          tone(520, 740, 0.09, 'sine', 0.12);
          break;
        case 'pop':
          tone(360, 960, 0.12, 'triangle', 0.16);
          break;
        case 'correct':
          tone(523.25, 659.25, 0.13, 'triangle', 0.15, 0);
          tone(659.25, 783.99, 0.16, 'triangle', 0.16, 0.09);
          tone(783.99, 1046.5, 0.22, 'sine', 0.16, 0.18);
          break;
        case 'gentle':
          tone(310, 250, 0.16, 'sine', 0.09);
          break;
        case 'chew':
          tone(220, 340, 0.09, 'triangle', 0.13, 0);
          tone(260, 380, 0.09, 'triangle', 0.13, 0.12);
          break;
        case 'slice':
          tone(920, 260, 0.12, 'sawtooth', 0.07);
          break;
        case 'clap':
          tone(680, 440, 0.08, 'triangle', 0.18);
          tone(980, 520, 0.07, 'sine', 0.14, 0.02);
          break;
        case 'chest':
          tone(440, 554, 0.12, 'triangle', 0.15, 0);
          tone(554, 659, 0.12, 'triangle', 0.15, 0.09);
          tone(659, 880, 0.28, 'sine', 0.18, 0.18);
          break;
        case 'win':
          tone(523, 523, 0.12, 'triangle', 0.15, 0);
          tone(659, 659, 0.12, 'triangle', 0.15, 0.1);
          tone(784, 784, 0.12, 'triangle', 0.16, 0.2);
          tone(1046, 1174, 0.34, 'sine', 0.18, 0.3);
          break;
      }
    } catch {
      /* ignore audio errors */
    }
  }

  private tick = (now: number): void => {
    if (this.destroyed) {
      this.raf = 0;
      return;
    }
    this.raf = 0;
    const dt = Math.min(0.05, Math.max(0.004, (now - this.lastT) / 1000));
    this.lastT = now;

    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw slice trails
    for (let i = this.trails.length - 1; i >= 0; i -= 1) {
      const tr = this.trails[i]!;
      tr.life -= dt;
      if (tr.life <= 0) {
        this.trails.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, tr.life / 0.22);
      ctx.save();
      ctx.strokeStyle = tr.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 14 * alpha;
      ctx.lineCap = 'round';
      ctx.shadowColor = tr.color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 'bubble' ? -120 : 520) * dt;
      p.rot += p.vrot * dt;
      const alpha = 1 - p.life / p.maxLife;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#4A342A';
      ctx.lineWidth = 2;

      if (p.kind === 'star') {
        drawStar(ctx, p.size);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'confetti') {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
      } else if (p.kind === 'bubble') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fill();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (this.particles.length > 0 || this.trails.length > 0) {
      this.raf = requestAnimationFrame(this.tick);
    }
  };

  detach(): void {
    this.destroyed = true;
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.particles = [];
    this.trails = [];
    this.canvas?.remove();
    this.canvas = null;
    this.ctx = null;
  }

  destroy(): void {
    this.detach();
    try {
      void this.audioCtx?.close();
    } catch {
      /* ignore */
    }
    this.audioCtx = null;
  }
}

function drawStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.46;
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    const sx = Math.cos(a) * rad;
    const sy = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
}
