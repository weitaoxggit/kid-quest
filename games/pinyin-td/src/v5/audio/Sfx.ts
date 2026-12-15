export type SfxKind =
  | 'tap'
  | 'pop'
  | 'pickup'
  | 'chew'
  | 'burp'
  | 'boing'
  | 'sparkle'
  | 'win'
  | 'giggle';

/**
 * Zero-dependency WebAudio procedural sound effects + soft marimba background lullaby.
 * Warm, rounded, child-friendly envelopes (no harsh buzzers, zero network requests).
 */
export class SfxEngine {
  private ctx: AudioContext | null = null;
  private soundOn = true;
  private musicOn = true;
  private ducked = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  setSoundOn(on: boolean): void {
    this.soundOn = on;
  }

  setMusicOn(on: boolean): void {
    this.musicOn = on;
    if (!on) this.stopBgm();
    else this.startBgm();
  }

  setDucked(ducked: boolean): void {
    this.ducked = ducked;
  }

  unlock(): void {
    this.ensureCtx();
    if (this.musicOn) this.startBgm();
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    delay = 0
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.015, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  play(kind: SfxKind): void {
    if (!this.soundOn) return;
    switch (kind) {
      case 'tap':
        this.tone(520, 680, 0.07, 'sine', 0.14);
        break;
      case 'pop':
        this.tone(360, 760, 0.09, 'sine', 0.16);
        break;
      case 'pickup':
        this.tone(440, 660, 0.08, 'triangle', 0.13);
        break;
      case 'chew':
        this.tone(240, 150, 0.09, 'triangle', 0.18, 0);
        this.tone(280, 170, 0.09, 'triangle', 0.18, 0.13);
        this.tone(250, 160, 0.1, 'triangle', 0.18, 0.26);
        break;
      case 'burp':
        this.tone(210, 390, 0.14, 'sine', 0.15);
        this.tone(520, 680, 0.08, 'sine', 0.11, 0.1);
        break;
      case 'boing':
        // Gentle friendly spring bounce — never a harsh error buzz
        this.tone(310, 220, 0.11, 'sine', 0.13, 0);
        this.tone(240, 340, 0.12, 'sine', 0.11, 0.09);
        break;
      case 'sparkle':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.tone(f, f * 1.01, 0.18, 'sine', 0.12, i * 0.065);
        });
        break;
      case 'win':
        [523.25, 659.25, 783.99, 659.25, 1046.5].forEach((f, i) => {
          this.tone(f, f, i === 4 ? 0.42 : 0.16, 'triangle', 0.15, i * 0.11);
        });
        break;
      case 'giggle':
        [660, 820, 740, 960].forEach((f, i) => {
          this.tone(f, f * 1.06, 0.09, 'sine', 0.11, i * 0.07);
        });
        break;
    }
  }

  private startBgm(): void {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    // Soft C-major pentatonic music-box pattern
    const melody = [523.25, 0, 659.25, 587.33, 523.25, 0, 783.99, 659.25, 587.33, 0, 440, 523.25, 659.25, 0, 587.33, 0];
    this.bgmTimer = window.setInterval(() => {
      if (!this.musicOn || !this.ctx || this.ctx.state !== 'running') return;
      const f = melody[this.bgmStep % melody.length]!;
      this.bgmStep += 1;
      if (f > 0) {
        const vol = this.ducked ? 0.012 : 0.032;
        this.tone(f, f, 0.34, 'sine', vol);
      }
    }, 480);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  destroy(): void {
    this.stopBgm();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
