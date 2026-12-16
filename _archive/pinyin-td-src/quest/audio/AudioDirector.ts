import { AUDIO_MANIFEST } from './audio-manifest';

export type SfxName = 'tap' | 'merge' | 'pop' | 'slice' | 'sparkle' | 'chew' | 'bounce' | 'win';

export interface AudioClip {
  id: string;
  text?: string;
  pauseMs?: number;
  rate?: number;
}

/** Resolve verified existing audio file path without speculative 404 probes. */
export function resolveAudioPaths(baseUrl: string, id: string): string[] {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const mapped = AUDIO_MANIFEST[id];
  return mapped ? [`${base}${mapped}`] : [];
}

/** Three-channel audio coordinator (BGM, synthesized SFX, and pre-recorded/TTS voice with ducking). */
export class AudioDirector {
  private ctx: AudioContext | null = null;
  private soundOn = true;
  private musicOn = true;
  private bgmTimer: number | null = null;
  private bgmGain: GainNode | null = null;
  private currentVoice: HTMLAudioElement | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private activeVoiceId: string | null = null;
  private seqTimer: number | null = null;
  private seqToken = 0;
  private clipWatchdog: number | null = null;
  private onClipComplete: (() => void) | null = null;
  private listeners = new Set<(kind: 'start' | 'end', id: string) => void>();

  constructor(private readonly baseUrl = import.meta.env?.BASE_URL ?? './') {}

  onVoiceEvent(fn: (kind: 'start' | 'end', id: string) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  isSpeaking(): boolean {
    return this.activeVoiceId !== null || this.currentVoice !== null || this.currentUtterance !== null;
  }

  private emitVoice(kind: 'start' | 'end', id: string): void {
    this.listeners.forEach((fn) => fn(kind, id));
  }

  private ensureCtx(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = win.AudioContext ?? win.webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.06;
      this.bgmGain.connect(this.ctx.destination);
      return this.ctx;
    } catch {
      return null;
    }
  }

  unlock(): void {
    this.ensureCtx();
  }

  setSoundOn(on: boolean): void {
    this.soundOn = on;
    if (!on) {
      this.stopVoice();
      this.stopBgm();
    }
  }

  setMusicOn(on: boolean): void {
    this.musicOn = on;
    if (!on) this.stopBgm();
    else if (this.soundOn) this.startBgm();
  }

  private setDuck(ducked: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    try {
      this.bgmGain.gain.setTargetAtTime(ducked ? 0.018 : 0.06, ctx.currentTime, 0.08);
    } catch {
      /* ignore */
    }
  }

  playSfx(name: SfxName): void {
    if (!this.soundOn) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (name === 'win') {
      const notes = [523, 659, 784, 1046];
      notes.forEach((f, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        o.connect(g);
        g.connect(ctx.destination);
        const t = now + idx * 0.09;
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        o.start(t);
        o.stop(t + 0.25);
      });
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const jitter = 0.96 + Math.random() * 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);

    switch (name) {
      case 'tap':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(760 * jitter, now + 0.06);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.09);
        break;
      case 'merge':
      case 'sparkle':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523 * jitter, now);
        osc.frequency.setValueAtTime(659 * jitter, now + 0.07);
        osc.frequency.setValueAtTime(784 * jitter, now + 0.14);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.29);
        break;
      case 'slice':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(920 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(280 * jitter, now + 0.11);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      case 'pop':
      case 'chew':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(640 * jitter, now + 0.07);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      case 'bounce':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.14);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
    }
  }

  stopVoice(): void {
    this.seqToken += 1;
    if (this.seqTimer !== null) {
      window.clearTimeout(this.seqTimer);
      this.seqTimer = null;
    }
    if (this.clipWatchdog !== null) {
      window.clearTimeout(this.clipWatchdog);
      this.clipWatchdog = null;
    }
    this.onClipComplete = null;
    const prevId = this.activeVoiceId;
    this.activeVoiceId = null;
    if (this.currentVoice) {
      const a = this.currentVoice;
      this.currentVoice = null;
      try {
        a.pause();
        a.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    this.currentUtterance = null;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
    this.setDuck(false);
    if (prevId) this.emitVoice('end', prevId);
  }

  playVoice(id: string, fallbackText?: string, rate = 1): void {
    if (!this.soundOn) return;
    this.stopVoice();
    const candidates = resolveAudioPaths(this.baseUrl, id);
    this.tryPlayChain(candidates, 0, id, fallbackText, false, rate);
  }

  playTarget(audioId: string, spokenText: string, rate = 1): void {
    this.playVoice(audioId, spokenText, rate);
  }

  /** Play a sequence of voice clips cleanly without cutting off previous clips; invokes onDone when complete. */
  playSequence(clips: AudioClip[], onDone?: () => void): () => void {
    this.stopVoice();
    const token = ++this.seqToken;
    let cancelled = false;
    const cancel = () => {
      if (cancelled) return;
      cancelled = true;
      if (this.seqToken === token) {
        this.stopVoice();
      }
    };

    if (!this.soundOn || clips.length === 0) {
      this.seqTimer = window.setTimeout(() => {
        this.seqTimer = null;
        if (!cancelled && token === this.seqToken) onDone?.();
      }, 0);
      return cancel;
    }

    const runStep = (idx: number) => {
      if (cancelled || token !== this.seqToken || !this.soundOn) return;
      if (idx >= clips.length) {
        onDone?.();
        return;
      }
      const clip = clips[idx]!;
      const advance = () => {
        if (cancelled || token !== this.seqToken) return;
        const pause = Math.max(0, clip.pauseMs ?? 120);
        if (pause === 0) {
          runStep(idx + 1);
        } else {
          this.seqTimer = window.setTimeout(() => {
            this.seqTimer = null;
            runStep(idx + 1);
          }, pause);
        }
      };

      const candidates = resolveAudioPaths(this.baseUrl, clip.id);
      this.onClipComplete = advance;
      if (this.clipWatchdog !== null) window.clearTimeout(this.clipWatchdog);
      this.clipWatchdog = window.setTimeout(() => {
        if (token === this.seqToken && this.onClipComplete === advance) {
          this.onClipComplete = null;
          this.activeVoiceId = null;
          this.setDuck(false);
          advance();
        }
      }, 6500);
      this.tryPlayChain(candidates, 0, clip.id, clip.text, false, clip.rate ?? 1, advance, token);
    };

    runStep(0);
    return cancel;
  }

  private completeCurrentClip(doneCb?: () => void, seqToken?: number): void {
    if (this.clipWatchdog !== null) {
      window.clearTimeout(this.clipWatchdog);
      this.clipWatchdog = null;
    }
    if (seqToken !== undefined && seqToken !== this.seqToken) return;
    const cb = doneCb ?? this.onClipComplete;
    this.onClipComplete = null;
    cb?.();
  }

  private tryPlayChain(
    paths: string[],
    idx: number,
    id: string,
    fallbackText: string | undefined,
    started: boolean,
    rate = 1,
    onComplete?: () => void,
    seqToken?: number
  ): void {
    if (!this.soundOn || (seqToken !== undefined && seqToken !== this.seqToken)) return;
    if (idx >= paths.length || typeof Audio === 'undefined') {
      if (fallbackText) {
        this.speakFallback(fallbackText, id, started, rate, onComplete, seqToken);
      } else {
        if (started) {
          this.activeVoiceId = null;
          this.setDuck(false);
          this.emitVoice('end', id);
        }
        this.completeCurrentClip(onComplete, seqToken);
      }
      return;
    }

    const audio = new Audio(paths[idx]);
    audio.playbackRate = Math.max(0.65, Math.min(1.45, rate));
    this.currentVoice = audio;
    this.activeVoiceId = id;
    let hasStarted = started;
    if (!hasStarted) {
      hasStarted = true;
      this.setDuck(true);
      this.emitVoice('start', id);
    }

    const onFail = () => {
      if (this.currentVoice !== audio) return;
      this.currentVoice = null;
      this.tryPlayChain(paths, idx + 1, id, fallbackText, hasStarted, rate, onComplete, seqToken);
    };
    audio.addEventListener('error', onFail, { once: true });
    audio.addEventListener(
      'ended',
      () => {
        if (this.currentVoice !== audio) return;
        this.currentVoice = null;
        this.activeVoiceId = null;
        this.setDuck(false);
        this.emitVoice('end', id);
        this.completeCurrentClip(onComplete, seqToken);
      },
      { once: true }
    );
    try {
      const playPromise = audio.play() as Promise<void> | undefined;
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch(onFail);
      }
    } catch {
      onFail();
    }
  }

  private speakFallback(
    text: string,
    id: string,
    alreadyStarted = false,
    rate = 1,
    onComplete?: () => void,
    seqToken?: number
  ): void {
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
        if (alreadyStarted) {
          this.activeVoiceId = null;
          this.setDuck(false);
          this.emitVoice('end', id);
        }
        this.completeCurrentClip(onComplete, seqToken);
        return;
      }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = /^[a-zA-Z0-9\s]+$/.test(text) ? 'en-US' : 'zh-CN';
      u.rate = Math.max(0.68, Math.min(1.3, 0.92 * rate));
      u.pitch = 1.15;
      this.currentUtterance = u;
      this.activeVoiceId = id;
      if (!alreadyStarted) {
        this.setDuck(true);
        this.emitVoice('start', id);
      }
      const finish = () => {
        if (this.currentUtterance !== u || this.activeVoiceId !== id) return;
        this.currentUtterance = null;
        this.activeVoiceId = null;
        this.setDuck(false);
        this.emitVoice('end', id);
        this.completeCurrentClip(onComplete, seqToken);
      };
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
    } catch {
      this.activeVoiceId = null;
      this.setDuck(false);
      if (alreadyStarted) this.emitVoice('end', id);
      this.completeCurrentClip(onComplete, seqToken);
    }
  }

  startBgm(): void {
    if (!this.soundOn || !this.musicOn || this.bgmTimer !== null) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.bgmGain) return;
    if (this.activeVoiceId !== null) this.setDuck(true);
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3];
    let step = 0;
    this.bgmTimer = window.setInterval(() => {
      if (!this.soundOn || !this.musicOn || !this.ctx || !this.bgmGain) return;
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = scale[(step * 2 + (step % 3)) % scale.length];
      o.connect(g);
      g.connect(this.bgmGain);
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      o.start(now);
      o.stop(now + 0.45);
      step += 1;
    }, 620);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  destroy(): void {
    this.stopVoice();
    this.stopBgm();
    this.listeners.clear();
    this.bgmGain = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
