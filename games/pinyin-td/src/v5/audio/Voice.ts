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
  private currentEl: HTMLAudioElement | null = null;
  private token = 0;

  constructor(
    private readonly baseUrl: string,
    private readonly sfx?: SfxEngine
  ) {}

  setSoundOn(on: boolean): void {
    this.soundOn = on;
    if (!on) this.stop();
  }

  get isPlaying(): boolean {
    return this.currentEl !== null;
  }

  stop(): void {
    this.token += 1;
    if (this.currentEl) {
      try {
        this.currentEl.pause();
        this.currentEl.src = '';
      } catch {
        // ignore
      }
      this.currentEl = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    this.sfx?.setDucked(false);
  }

  private resolveUrl(rel: string): string {
    const b = this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`;
    return `${b}audio/${rel.replace(/^\/+/, '')}`;
  }

  play(relPath: string, fallbackText = '', rate = 1): Promise<void> {
    return this.playSequence([{ path: relPath, fallback: fallbackText, rate }]);
  }

  async playSequence(clips: VoiceClip[]): Promise<void> {
    if (!this.soundOn || !clips.length) return;
    this.stop();
    const myToken = this.token;
    this.sfx?.setDucked(true);
    try {
      for (const clip of clips) {
        if (myToken !== this.token) return;
        await this.playOne(clip, myToken);
        if (myToken !== this.token) return;
        if (clip.pauseMs && clip.pauseMs > 0) {
          await new Promise<void>((r) => window.setTimeout(r, clip.pauseMs));
        }
      }
    } finally {
      if (myToken === this.token) {
        this.sfx?.setDucked(false);
      }
    }
  }

  private playOne(clip: VoiceClip, myToken: number): Promise<void> {
    if (typeof Audio === 'undefined') return Promise.resolve();
    return new Promise<void>((resolve) => {
      const el = new Audio(this.resolveUrl(clip.path));
      this.currentEl = el;
      el.playbackRate = Math.max(0.7, Math.min(1.25, clip.rate ?? 1));
      let settled = false;
      const done = (tryFallback: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(guard);
        if (this.currentEl === el) this.currentEl = null;
        if (tryFallback && myToken === this.token && clip.fallback) {
          this.speakFallback(clip.fallback, clip.rate ?? 1, myToken).finally(resolve);
        } else {
          resolve();
        }
      };
      const guard = window.setTimeout(() => done(false), 6000);
      el.onended = () => done(false);
      el.onerror = () => done(true);
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => done(false));
      }
    });
  }

  private speakFallback(text: string, rate: number, myToken: number): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-CN';
        u.rate = rate;
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guard);
          resolve();
        };
        const guard = window.setTimeout(finish, 4000);
        u.onend = finish;
        u.onerror = finish;
        if (myToken !== this.token) {
          finish();
          return;
        }
        window.speechSynthesis.speak(u);
      } catch {
        resolve();
      }
    });
  }
}
