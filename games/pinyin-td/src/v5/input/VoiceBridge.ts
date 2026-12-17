import { matchSpokenText, type VoiceCandidate } from './GestureMath';
import type { BridgeStatus } from './HandBridge';

import type { KidDesktopBridge } from '../core/AppExit';
import type { ToneNumber } from '../learn/TonePath';
import { ReadingBuffer, readingTone } from './Reading';

interface VoiceBridgeCallbacks {
  onStatusChange: (status: BridgeStatus) => void;
  getCandidates: () => VoiceCandidate[];
  onVoiceMatch: (token: string, transcript: string) => void;
  canListen: () => boolean;
  getToneTarget: () => ToneNumber | undefined;
  onTone: (tone: ToneNumber) => void;
}

/** 音量只用于声波。跟读使用本地音高轨迹或桌面端离线识别结果。 */
export class VoiceBridge {
  private status: BridgeStatus = 'off';
  private startToken = 0;
  private rafId = 0;
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private buf: Uint8Array<ArrayBuffer> | null = null;
  private readonly reading = new ReadingBuffer();
  private worklet?: AudioWorkletNode;
  private level = 0;
  private processing = false;
  private listenAfter = 0;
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

      const audioCtx = new AudioCtor({ sampleRate: 16000 });
      this.audioCtx = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      if (token !== this.startToken) return false;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      this.analyser = analyser;
      this.buf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      if (audioCtx.audioWorklet && audioCtx.sampleRate === 16000) {
        try {
          await audioCtx.audioWorklet.addModule(`${import.meta.env.BASE_URL}audio/read-aloud.js`);
          if (token !== this.startToken) return false;
          const node = new AudioWorkletNode(audioCtx, 'read-aloud');
          node.port.onmessage = ({ data }) => this.onFrame(data);
          source.connect(node).connect(audioCtx.destination);
          this.worklet = node;
        } catch {
          // 旧设备保留声波显示，不对音量做评价。
        }
      }
      if (token !== this.startToken) return false;
      this.setStatus('active');
      this.rafId = requestAnimationFrame(this.tick);
      return true;
    } catch {
      if (token !== this.startToken) return false;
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
    this.setStatus('off');
  }

  private cleanupResources(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.reading.reset();
    if (this.worklet) {
      this.worklet.port.close();
      this.worklet.disconnect();
      this.worklet = undefined;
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

  private onFrame(frame: Float32Array): void {
    if (this.status !== 'active' || this.processing || !this.cb.canListen()) {
      this.reading.reset();
      this.listenAfter = performance.now() + 220;
      return;
    }
    if (performance.now() < this.listenAfter) return;
    const utterance = this.reading.push(frame);
    if (utterance) void this.evaluateReading(utterance);
  }

  private async evaluateReading(frames: Float32Array[]): Promise<void> {
    const target = this.cb.getToneTarget();
    if (target && frames.length <= 30) {
      const spoken = readingTone(frames);
      if (spoken) this.cb.onTone(spoken);
      return;
    }
    const desktop = (window as Window & { kidDesktop?: KidDesktopBridge }).kidDesktop;
    const candidates = this.cb.getCandidates();
    if (!desktop?.recognize || !candidates.length) return;
    const token = this.startToken;
    this.processing = true;
    try {
      const pcm = new Int16Array(frames.length * 640);
      frames.forEach((frame, i) => {
        for (let j = 0; j < frame.length; j++) {
          pcm[i * 640 + j] = Math.max(-1, Math.min(1, frame[j]!)) * 32767;
        }
      });
      const text = await desktop.recognize(pcm);
      if (!text || token !== this.startToken || !this.cb.canListen()) return;
      if (JSON.stringify(candidates) !== JSON.stringify(this.cb.getCandidates())) return;
      this.handleTranscript(text, performance.now());
    } catch {
      // 识别进程不可用时，仍可点按、拖动和跟读声调。
    } finally {
      this.processing = false;
    }
  }

  private handleTranscript(transcript: string, nowMs: number): boolean {
    if (nowMs < this.matchCooldownUntil) return false;
    const candidates = this.cb.getCandidates();
    const matched = matchSpokenText(transcript, candidates);
    if (!matched) return false;
    this.matchCooldownUntil = nowMs + 900;
    this.cb.onVoiceMatch(matched, transcript);
    return true;
  }

  private tick = (nowMs: number): void => {
    if (this.status !== 'active') return;
    this.rafId = requestAnimationFrame(this.tick);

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
    return false;
  }
}
