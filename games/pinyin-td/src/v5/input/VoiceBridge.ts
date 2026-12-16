import { matchSpokenText, type VoiceCandidate } from './GestureMath';
import type { BridgeStatus } from './HandBridge';

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<{ isFinal?: boolean; 0?: { transcript?: string } }> }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

interface VoiceBridgeCallbacks {
  onStatusChange: (status: BridgeStatus) => void;
  getCandidates: () => VoiceCandidate[];
  onVoiceMatch: (token: string, transcript: string) => void;
  onVoiceCheer: () => void;
}

/**
 * Dual-layer preschool voice interaction bridge:
 * - Layer A (100% offline): WebAudio AnalyserNode real-time mic amplitude -> dancing rainbow soundwave
 *   + cheerful praise burst when the child reads aloud enthusiastically!
 * - Layer B (optional): Browser SpeechRecognition (`zh-CN`) for zero-latency hands-free voice answers
 *   (e.g. saying "苹果", "三个", "三角形"). Silently skipped if unavailable — zero WebSockets, zero errors!
 */
export class VoiceBridge {
  private status: BridgeStatus = 'off';
  private startToken = 0;
  private rafId = 0;
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private buf: Uint8Array<ArrayBuffer> | null = null;
  private rec: SpeechRecLike | null = null;
  private restartTimer: number | null = null;

  private level = 0;
  private loudAccumMs = 0;
  private lastTickMs = 0;
  private cheerCooldownUntil = 0;
  private matchCooldownUntil = 0;
  private syntheticHoldUntil = 0;

  constructor(private readonly cb: VoiceBridgeCallbacks) {}

  getStatus(): BridgeStatus {
    return this.status;
  }

  getLevel(): number {
    return this.level;
  }

  private setStatus(next: BridgeStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.cb.onStatusChange(next);
  }

  async start(): Promise<boolean> {
    if (this.status === 'active' || this.status === 'loading') return true;
    const token = ++this.startToken;
    this.setStatus('loading');

    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        this.setStatus('unavailable');
        return false;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (token !== this.startToken) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.stream = stream;

      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) {
        this.cleanupResources();
        this.setStatus('unavailable');
        return false;
      }

      const audioCtx = new AudioCtor();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      this.audioCtx = audioCtx;
      this.analyser = analyser;
      this.buf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.lastTickMs = performance.now();
      this.setStatus('active');
      this.startOptionalSpeechRec();
      this.rafId = requestAnimationFrame(this.tick);
      return true;
    } catch {
      // Strictly silent degradation — zero console errors!
      this.cleanupResources();
      this.setStatus('unavailable');
      return false;
    }
  }

  stop(): void {
    this.startToken += 1;
    this.syntheticHoldUntil = 0;
    this.cleanupResources();
    this.level = 0;
    this.loudAccumMs = 0;
    this.setStatus('off');
  }

  private cleanupResources(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.rec) {
      try {
        this.rec.onend = null;
        this.rec.onresult = null;
        this.rec.onerror = null;
        this.rec.stop();
      } catch {
        // ignore
      }
      this.rec = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.buf = null;
    try {
      this.stream?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    this.stream = null;
  }

  private startOptionalSpeechRec(): void {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) return;

    try {
      const rec = new RecCtor();
      rec.lang = 'zh-CN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.onresult = (ev) => {
        if (this.status !== 'active') return;
        const now = performance.now();
        if (now < this.matchCooldownUntil) return;
        const idx = ev.results.length - 1;
        const item = ev.results[idx];
        const transcript = item?.[0]?.transcript?.trim() ?? '';
        if (!transcript) return;
        this.handleTranscript(transcript, now);
      };
      rec.onerror = () => {
        // Silent — browser ASR can fail offline; Layer A energy meter continues seamlessly!
      };
      rec.onend = () => {
        if (this.status !== 'active') return;
        this.restartTimer = window.setTimeout(() => {
          if (this.status !== 'active' || !this.rec) return;
          try {
            this.rec.start();
          } catch {
            // ignore
          }
        }, 700);
      };
      rec.start();
      this.rec = rec;
    } catch {
      // ignore
    }
  }

  private handleTranscript(transcript: string, nowMs: number): boolean {
    const candidates = this.cb.getCandidates();
    const matched = matchSpokenText(transcript, candidates);
    if (!matched) return false;
    this.matchCooldownUntil = nowMs + 900;
    this.cheerCooldownUntil = nowMs + 2500;
    this.cb.onVoiceMatch(matched, transcript);
    return true;
  }

  private tick = (nowMs: number): void => {
    if (this.status !== 'active') return;
    this.rafId = requestAnimationFrame(this.tick);

    const dt = Math.min(80, Math.max(8, nowMs - this.lastTickMs));
    this.lastTickMs = nowMs;

    if (nowMs < this.syntheticHoldUntil) return;
    if (!this.analyser || !this.buf) return;

    this.analyser.getByteTimeDomainData(this.buf);
    let sumSq = 0;
    for (let i = 0; i < this.buf.length; i++) {
      const centered = (this.buf[i]! - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / this.buf.length);
    const norm = Math.min(1, Math.max(0, (rms - 0.025) / 0.19));
    this.level = this.level * 0.65 + norm * 0.35;

    if (this.level > 0.34) {
      this.loudAccumMs += dt;
      if (this.loudAccumMs >= 220 && nowMs >= this.cheerCooldownUntil) {
        this.loudAccumMs = 0;
        this.cheerCooldownUntil = nowMs + 3400;
        this.cb.onVoiceCheer();
      }
    } else {
      this.loudAccumMs = Math.max(0, this.loudAccumMs - dt * 1.4);
    }
  };

  /**
   * Deterministic E2E injection point to verify voice wave UI & spoken-word command handling!
   */
  injectSyntheticVoice(level: number, transcript?: string): boolean {
    const now = performance.now();
    this.syntheticHoldUntil = now + 2200;
    if (this.status !== 'active') {
      this.setStatus('active');
    }
    this.level = Math.max(0, Math.min(1, level));
    if (transcript) {
      return this.handleTranscript(transcript, now);
    }
    if (this.level > 0.5 && now >= this.cheerCooldownUntil) {
      this.cheerCooldownUntil = now + 1500;
      this.cb.onVoiceCheer();
    }
    return false;
  }
}
