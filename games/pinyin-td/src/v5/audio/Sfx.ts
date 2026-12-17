export type SfxKind =
  | 'tap'
  | 'pop'
  | 'pickup'
  | 'chew'
  | 'burp'
  | 'boing'
  | 'sparkle'
  | 'win'
  | 'giggle'
  | 'clank'
  | 'snap'
  | 'puff'
  | 'page'
  | 'whistle'
  | 'brush';

/**
 * WebAudio 动作音效与本地分场景原声。
 * Warm, rounded, child-friendly envelopes (no harsh buzzers, zero network requests).
 */
export class SfxEngine {
  private ctx: AudioContext | null = null;
  private soundOn = true;
  private musicOn = true;
  private ducked = false;
  private scene = '';
  private track?: AudioBufferSourceNode;
  private musicGain?: GainNode;
  private musicRequest = 0;
  private loading = false;
  private paused = false;

  constructor(private readonly baseUrl = './') {}

  setScene(scene: string): void {
    if (scene === this.scene) return;
    this.stopBgm();
    this.scene = scene;
    this.startBgm();
  }

  pauseMusic(paused: boolean): void {
    this.paused = paused;
    this.updateVolume();
  }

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
    this.updateVolume();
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
      case 'clank':
        this.tone(180, 110, 0.08, 'triangle', 0.2, 0);
        this.tone(540, 720, 0.11, 'sine', 0.15, 0.05);
        break;
      case 'snap':
        this.tone(410, 210, 0.065, 'triangle', 0.15);
        this.tone(820, 620, 0.09, 'sine', 0.1, 0.05);
        break;
      case 'puff':
        for (let i = 0; i < 3; i++) this.tone(150 + 20 * i, 65, 0.12, 'triangle', 0.12, i * 0.19);
        break;
      case 'page':
        this.tone(370, 590, 0.11, 'triangle', 0.09);
        this.tone(590, 880, 0.13, 'sine', 0.08, 0.08);
        break;
      case 'whistle':
        // Cheerful wooden steam train toot-toot!
        this.tone(587.33, 596, 0.18, 'triangle', 0.13, 0);
        this.tone(739.99, 748, 0.18, 'sine', 0.09, 0);
        this.tone(587.33, 602, 0.28, 'triangle', 0.14, 0.22);
        this.tone(739.99, 754, 0.28, 'sine', 0.1, 0.22);
        break;
      case 'brush':
        this.tone(760 + Math.random() * 240, 1080, 0.06, 'sine', 0.08);
        break;
    }
  }

  /** Play a gentle pitched musical note mapped to normalized slide height (0=low .. 1=high). */
  playTonePitch(normHeight: number): void {
    if (!this.soundOn) return;
    const h = Math.max(0, Math.min(1, normHeight));
    const freq = 310 + h * 410;
    this.tone(freq, freq * 1.02, 0.09, 'sine', 0.11);
  }

  fruit(index: number): void {
    if (!this.soundOn) return;
    const f = [392, 440, 494, 523, 587, 659, 784, 880, 988, 1047][index - 1] ?? 523;
    this.tone(f * 0.65, f, 0.095, 'sine', 0.14);
    this.tone(f, f, 0.21, 'triangle', 0.085, 0.072);
  }

  private updateVolume(): void {
    if (!this.ctx || !this.musicGain) return;
    const vol = this.paused ? 0 : this.ducked ? 0.045 : 0.23;
    this.musicGain.gain.setTargetAtTime(vol, this.ctx.currentTime, this.ducked ? 0.035 : 0.15);
  }

  private async startBgm(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || this.loading || !this.musicOn || this.track || !this.scene || this.scene === 'parent' || this.scene === 'balloon') return;
    this.loading = true;
    const request = ++this.musicRequest;
    try {
      const res = await fetch(`${this.baseUrl}audio/music/${this.scene}.mp3`);
      if (!res.ok || request !== this.musicRequest) return;
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      if (request !== this.musicRequest) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(ctx.destination);
      this.musicGain = gain;
      this.track = source;
      this.updateVolume();
      source.start();
    } catch {
      // 音乐加载失败仍可继续听题、拖拽。
    } finally {
      if (request === this.musicRequest) this.loading = false;
    }
  }

  stopBgm(): void {
    this.musicRequest++;
    this.loading = false;
    if (this.track && this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(0, now, 0.035);
      this.track.stop(now + 0.18);
      this.track = undefined;
      this.musicGain = undefined;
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
