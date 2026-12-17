import { pinyinSource, preferredVoice } from './PinyinVoice';
import lines from './lines.json';
import type { SfxEngine } from './Sfx';

export interface VoiceClip {
  /** Relative path under public/audio/, e.g. 'tts-v5/v5_want_apple.mp3' */
  path: string;
  /** Spoken Chinese fallback if audio file cannot play */
  fallback: string;
  rate?: number;
  pauseMs?: number;
}

/**
 * Offline voice player:
 * - Plays pre-generated static MP3 files with clean interruption (no overlapping voices)
 * - Automatically ducks BGM while speaking
 * - Falls back silently to SpeechSynthesis or resolves cleanly if autoplay is blocked
 */
export class VoicePlayer {
  private soundOn = true;
  private token = 0;
  private finishCurrent?: () => void;
  private pending: VoiceClip[] = [];
  private running?: Promise<void>;
  private readonly previous = new Map<string, number>();
  private blocked?: VoiceClip;

  constructor(
    private readonly baseUrl: string,
    private readonly sfx?: SfxEngine
  ) {}

  setSoundOn(on: boolean): void {
    this.soundOn = on;
    if (!on) this.stop();
  }

  get isPlaying(): boolean {
    return this.running !== undefined;
  }

  // 同一动作连续发生时，至少换一句。教学读音仍使用原始音库。
  line(event: keyof typeof lines): VoiceClip {
    const choices = lines[event].text;
    const last = this.previous.get(event);
    const n = choices.length;
    const index = last === undefined || n === 1 ? Math.floor(Math.random() * n)
      : (last + 1 + Math.floor(Math.random() * (n - 1))) % n;
    this.previous.set(event, index);
    return { path: `v52/${event}_${index}.mp3`, fallback: choices[index]! };
  }

  say(event: keyof typeof lines): Promise<void> {
    return this.playSequence([this.line(event)]);
  }

  unlock(): void {
    if (this.blocked) void this.playSequence([this.blocked]);
  }

  stop(): void {
    this.token++;
    this.pending = [];
    this.blocked = undefined;
    this.running = undefined;
    this.finishCurrent?.();
    this.sfx?.setDucked(false);
  }

  private resolveUrl(rel: string): string {
    const b = this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`;
    const key = /^phonics\/py_([a-z]+[1-4])\.mp3$/.exec(rel)?.[1];
    if (key) {
      const selected = pinyinSource(preferredVoice(), key);
      if (selected) return b + selected;
    }
    return `${b}audio/${rel.replace(/^\/+/, '')}`;
  }

  play(relPath: string, fallbackText = '', rate = 1): Promise<void> {
    return this.playSequence([{ path: relPath, fallback: fallbackText, rate }]);
  }

  playSequence(clips: VoiceClip[]): Promise<void> {
    this.stop();
    return this.append(clips);
  }

  // 连续报数、答对后的短评共用队列，切场景时一并取消。
  append(clips: VoiceClip[]): Promise<void> {
    if (!this.soundOn || !clips.length) return Promise.resolve();
    this.pending.push(...clips);
    if (!this.running) {
      this.sfx?.setDucked(true);
      this.running = this.drain(this.token);
    }
    return this.running;
  }

  private async drain(token: number): Promise<void> {
    try {
      while (this.pending.length && token === this.token) {
        const clip = this.pending.shift()!;
        await this.playOne(clip, token);
        if (token === this.token && clip.pauseMs) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, clip.pauseMs));
        }
      }
    } finally {
      if (token === this.token) {
        this.running = undefined;
        this.sfx?.setDucked(false);
      }
    }
  }

  private async playOne(clip: VoiceClip, token: number): Promise<void> {
    if (typeof Audio === 'undefined') return;
    const el = new Audio(this.resolveUrl(clip.path));
    el.playbackRate = Math.max(0.7, Math.min(1.25, clip.rate ?? 1));
    const failed = await new Promise<boolean>((resolve) => {
      const done = (error = false) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(guard);
        el.onended = el.onerror = el.onloadedmetadata = null;
        this.finishCurrent = undefined;
        if (!el.ended) el.pause();
        resolve(error);
      };
      let settled = false;
      let guard = window.setTimeout(() => done(true), 10000);
      this.finishCurrent = () => done();
      el.onended = () => done();
      el.onerror = () => done(true);
      el.onloadedmetadata = () => {
        if (!Number.isFinite(el.duration)) return;
        window.clearTimeout(guard);
        guard = window.setTimeout(() => done(true), el.duration * 1000 / el.playbackRate + 4000);
      };
      el.play()?.catch((error) => {
        if (settled) return;
        if (error.name === 'NotAllowedError') {
          this.blocked = clip;
          done();
        } else done(true);
      });
    });
    if (failed && clip.fallback && token === this.token) {
      await this.speakFallback(clip.fallback, clip.rate ?? 1, token);
    }
  }

  private speakFallback(text: string, rate: number, myToken: number): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        const voice = window.speechSynthesis.getVoices().find((v) => v.localService && /^zh[-_]CN/i.test(v.lang));
        if (!voice) return resolve();
        u.voice = voice;
        u.lang = 'zh-CN';
        u.rate = rate;
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guard);
          this.finishCurrent = undefined;
          resolve();
        };
        const cancel = () => {
          finish();
          window.speechSynthesis.cancel();
        };
        this.finishCurrent = cancel;
        const guard = window.setTimeout(cancel, 10000);
        u.onend = finish;
        u.onerror = finish;
        if (myToken !== this.token) {
          finish();
          return;
        }
        window.speechSynthesis.speak(u);
      } catch {
        this.finishCurrent?.();
        resolve();
      }
    });
  }
}
