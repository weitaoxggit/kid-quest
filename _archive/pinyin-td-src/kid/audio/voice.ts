/**
 * 人声层：预生成语音，单通道，绝不阻塞视觉。
 * 一条新语音会立即打断上一条（孩子的反馈比"说完"重要）。
 */
import { LINES } from '../voice-lines';

const BASE = `${import.meta.env.BASE_URL}audio/tts-v3/`;

interface Entry {
  audio: HTMLAudioElement;
  broken: boolean;
}

const cache = new Map<string, Entry>();
let current: HTMLAudioElement | null = null;
let muted = false;
let enabled = true;

function get(id: string): Entry {
  let e = cache.get(id);
  if (!e) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = 1;
    audio.src = `${BASE}${id}.mp3`;
    e = { audio, broken: false };
    cache.set(id, e);
    audio.addEventListener('error', () => {
      e!.broken = true;
    });
  }
  return e;
}

function emit(kind: 'start' | 'end', id: string): void {
  try {
    window.dispatchEvent(new CustomEvent(`kidquest:voice-${kind}`, { detail: { id } }));
  } catch {
    /* ignore */
  }
}

export function unlockVoice(): void {
  // 一次静音播放，解锁 WebView/移动端音频
  try {
    const a = new Audio(
      'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='
    );
    a.volume = 0;
    void a.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

export function setVoiceOn(on: boolean): void {
  enabled = on;
  if (!on) stopVoice();
}

export function setVoiceMuted(on: boolean): void {
  muted = on;
  if (on) stopVoice();
}

export function voiceOn(): boolean {
  return enabled && !muted;
}

export function stopVoice(): void {
  if (!current) return;
  const a = current;
  current = null;
  try {
    a.pause();
    a.currentTime = 0;
  } catch {
    /* ignore */
  }
  emit('end', a.dataset.line ?? '');
}

/** 播放一条预生成语音；缺失时退回系统语音。 */
export function playVoice(id: string): void {
  if (!voiceOn()) return;
  const text = LINES[id];
  if (!text) return;

  stopVoice();
  const e = get(id);
  const a = e.audio;
  a.dataset.line = id;

  const fallback = (): void => {
    if (!voiceOn()) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 0.98;
      u.pitch = 1.15;
      current = null;
      emit('start', id);
      u.onend = () => emit('end', id);
      u.onerror = () => emit('end', id);
      synth.cancel();
      synth.speak(u);
    } catch {
      emit('end', id);
    }
  };

  if (e.broken) {
    fallback();
    return;
  }

  current = a;
  try {
    a.currentTime = 0;
  } catch {
    /* ignore */
  }
  a.onended = () => {
    if (current === a) current = null;
    emit('end', id);
  };
  a.onerror = () => {
    if (current === a) current = null;
    emit('end', id);
    fallback();
  };

  const p = a.play();
  emit('start', id);
  if (p) {
    void p.catch(() => {
      // 自动播放限制或文件缺失：交给 error 事件
      if (a.error) fallback();
    });
  }
}

/** 预取，进入房间前调用 */
export function preloadVoice(ids: string[]): void {
  for (const id of ids) {
    if (!LINES[id]) continue;
    const e = get(id);
    if (e.broken) continue;
    try {
      e.audio.load();
    } catch {
      /* ignore */
    }
  }
}
