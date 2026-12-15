/**
 * DOM 层语音：神经网络预生成语音（tts-v2/mp3）→ 旧 SAPI 语音（tts/wav）→ 系统语音合成。
 *
 * 设计要点（针对 4-6 岁）：
 * - 串行队列：一句话说完再说下一句，不再互相打断、断头；
 * - 优先级：答对/答错/引导可以打断当前话，背景提示可丢；
 * - 去重：同一句 1.5 秒内不重复，避免手势悬停时刷屏；
 * - 三级降级：任何一条音频缺失都不会变成"哑巴游戏"。
 */
import { loadSave } from '@/games/kit/save';
import { LINE_ROLE, LINE_TEXT, type VoiceRole } from './lines';
import { profileOf } from '@/games/kit/levels';
import { BLEND_PARTS, type BlendPart } from './speech/blends';

const V2 = `${import.meta.env.BASE_URL}audio/tts-v2/`;
const V1 = `${import.meta.env.BASE_URL}audio/tts/`;

interface QueuedLine {
  id: string;
  priority: number;
}

interface CachedAudio {
  audio: HTMLAudioElement;
  /** v2 mp3 是否已确认不可用 */
  brokenV2: boolean;
  /** 是否已经绑定过一次事件 */
  bound: boolean;
}

const cache = new Map<string, CachedAudio>();
const queue: QueuedLine[] = [];
let current: QueuedLine | null = null;
let generation = 0;
let unlocked = false;
let lastId = '';
let lastAt = 0;
let muted = false;
let speaking = false;

/** 通知 BGM 做 ducking：说话时把背景音乐压下去 */
function setSpeaking(on: boolean): void {
  if (speaking === on) return;
  speaking = on;
  try {
    window.dispatchEvent(new CustomEvent('kidquest:voice', { detail: { speaking: on } }));
  } catch {
    /* ignore */
  }
}

const MAX_QUEUE = 4;

function baseEnabled(): boolean {
  return !muted && loadSave().settings.voiceOn;
}

export function voiceEnabled(): boolean {
  return loadSave().settings.voiceOn;
}

export function setVoiceMuted(on: boolean): void {
  muted = on;
  if (on) stopVoice();
}

/** 首次用户交互时调用，解锁浏览器音频播放 */
export function unlockVoice(): void {
  if (unlocked) return;
  unlocked = true;
  try {
    // 1 帧静音，专治 WebView/移动端"必须用户手势后才能出声"
    const a = new Audio(
      'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='
    );
    a.volume = 0;
    void a.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

export function stopVoice(): void {
  generation++;
  queue.length = 0;
  setSpeaking(false);
  if (current) {
    const c = cache.get(current.id);
    if (c) {
      try {
        c.audio.pause();
        c.audio.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
    current = null;
  }
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
}

function getCached(id: string): CachedAudio {
  let entry = cache.get(id);
  if (!entry) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = 0.95;
    audio.src = `${V2}${id}.mp3`;
    entry = { audio, brokenV2: false, bound: false };
    cache.set(id, entry);
  }
  return entry;
}

function bind(id: string, entry: CachedAudio): void {
  if (entry.bound) return;
  entry.bound = true;
  entry.audio.addEventListener('ended', () => {
    if (current?.id === id) finishCurrent();
  });
  entry.audio.addEventListener('error', () => {
    // v2 缺失或解码失败 → 尝试 wav；wav 也失败 → 系统语音
    if (!entry.brokenV2) {
      entry.brokenV2 = true;
      try {
        entry.audio.src = `${V1}${id}.wav`;
        entry.audio.load();
        if (current?.id === id) void entry.audio.play().catch(() => fallbackSay(id));
      } catch {
        fallbackSay(id);
      }
      return;
    }
    if (current?.id === id) fallbackSay(id);
  });
}

function finishCurrent(): void {
  current = null;
  if (queue.length === 0) setSpeaking(false);
  pump();
}

function fallbackSay(id: string): void {
  const text = LINE_TEXT[id];
  if (!text) {
    finishCurrent();
    return;
  }
  const role: VoiceRole = LINE_ROLE[id] ?? 'narrator';
  say(text, role, () => finishCurrent());
}

function pump(): void {
  if (current || queue.length === 0) return;
  if (!baseEnabled()) {
    queue.length = 0;
    return;
  }
  const line = queue.shift()!;
  const gen = generation;
  const entry = getCached(line.id);
  bind(line.id, entry);
  current = line;
  setSpeaking(true);

  if (entry.brokenV2) {
    fallbackSay(line.id);
    return;
  }

  try {
    entry.audio.playbackRate = profileOf(loadSave().settings.level).voiceRate;
    entry.audio.volume = 0.95;
    entry.audio.currentTime = 0;
  } catch {
    /* 元数据未就绪时可能抛错 */
  }
  const p = entry.audio.play();
  if (p) {
    p.catch(() => {
      if (gen === generation && current?.id === line.id) {
        // 可能是自动播放限制或文件缺失；error 事件会继续处理
        window.setTimeout(() => {
          if (gen === generation && current?.id === line.id && entry.audio.error) {
            fallbackSay(line.id);
          }
        }, 260);
      }
    });
  }
}

/**
 * 播放一句预生成语音。
 * @param id manifest 中的 id
 * @param opts.priority 2=可打断当前（反馈/引导），1=普通，0=可丢弃
 * @param opts.interrupt 立即清空队列并停掉当前语音
 */
export function speak(id: string, opts: { priority?: number; interrupt?: boolean } = {}): void {
  if (!baseEnabled()) return;
  if (!LINE_TEXT[id] && !cache.has(id)) return;

  const now = performance.now();
  const priority = opts.priority ?? 1;
  if (id === lastId && now - lastAt < 1500 && priority < 2) return;
  lastId = id;
  lastAt = now;

  if (opts.interrupt) stopVoice();

  if (priority >= 2) {
    // 高优先级：清掉排队中的低优先级，插到最前
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i]!.priority < priority) queue.splice(i, 1);
    }
    queue.unshift({ id, priority });
    if (current && current.priority < priority) {
      const c = cache.get(current.id);
      if (c) {
        try {
          c.audio.pause();
        } catch {
          /* ignore */
        }
      }
      current = null;
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* ignore */
      }
    }
  } else {
    if (queue.length >= MAX_QUEUE) {
      // 队列满了：丢掉最不重要的
      const idx = queue.findIndex((q) => q.priority <= priority);
      if (idx >= 0) queue.splice(idx, 1);
      else return;
    }
    queue.push({ id, priority });
  }
  pump();
}

/** 动态短句：系统语音合成（预生成缺失时的兜底） */
export function say(text: string, role: VoiceRole = 'narrator', onEnd?: () => void): void {
  if (!baseEnabled()) {
    onEnd?.();
    return;
  }
  try {
    const synth = window.speechSynthesis;
    if (!synth) {
      onEnd?.();
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    // 玩伴音更高更慢，旁白更稳
    u.rate = role === 'buddy' ? 0.88 : 0.92;
    u.pitch = role === 'buddy' ? 1.28 : 1.05;
    const voices = synth.getVoices();
    const zh = voices.find((v) => /zh[-_]CN|Chinese|Huihui|Xiaoxiao|Yaoyao|Kangkang/i.test(v.lang + v.name));
    if (zh) u.voice = zh;
    if (onEnd) {
      u.onend = () => onEnd();
      u.onerror = () => onEnd();
    }
    synth.speak(u);
  } catch {
    onEnd?.();
  }
}


/**
 * 依次播放多段音频（拼读用）：声母短促、韵母拉长、音节清楚。
 * 不受普通队列影响，作为一次原子播放。
 */
export function speakSequence(parts: BlendPart[]): void {
  if (!baseEnabled() || !parts.length) return;
  generation++;
  queue.length = 0;
  if (current) {
    const c = cache.get(current.id);
    if (c) {
      try {
        c.audio.pause();
      } catch {
        /* ignore */
      }
    }
    current = null;
  }
  const gen = generation;
  let i = 0;
  const step = () => {
    if (gen !== generation) return;
    if (i >= parts.length) {
      setSpeaking(false);
      return;
    }
    const p = parts[i++]!;
    const entry = getCached(p.id);
    bind(p.id, entry);
    try {
      entry.audio.playbackRate = p.rate ?? 1;
      entry.audio.volume = p.volume ?? 0.95;
      entry.audio.currentTime = 0;
    } catch {
      /* ignore */
    }
    setSpeaking(true);
    const onEnd = () => {
      entry.audio.removeEventListener('ended', onEnd);
      entry.audio.removeEventListener('error', onEnd);
      if (gen !== generation) return;
      window.setTimeout(step, p.gapMs ?? 260);
    };
    entry.audio.addEventListener('ended', onEnd);
    entry.audio.addEventListener('error', onEnd);
    const res = entry.audio.play();
    if (res) void res.catch(() => onEnd());
  };
  step();
}

/** 读题：拼读题走分段，单字母/数字读两遍，其它正常 */
export function playQuestionVoice(id: string): void {
  if (BLEND_PARTS[id]) {
    speakSequence(BLEND_PARTS[id]);
    return;
  }
  if (/^(py_|num_)/.test(id)) {
    speakSequence([
      { id, rate: 0.92, gapMs: 560 },
      { id, rate: 0.92 },
    ]);
    return;
  }
  speak(id, { priority: 2 });
}

/** 预取若干条语音，进入游戏前调用可减少第一句延迟 */
export function preloadVoice(ids: string[]): void {
  for (const id of ids) {
    const entry = getCached(id);
    if (entry.brokenV2) continue;
    try {
      entry.audio.load();
    } catch {
      /* ignore */
    }
  }
}

/** 语音就绪探测（供家长页显示） */
export function hasSystemVoice(): boolean {
  try {
    return typeof window.speechSynthesis !== 'undefined';
  } catch {
    return false;
  }
}

export function voiceBackend(): 'neural' | 'system' {
  // 音频是否真的可用无法同步判断；有预生成文件即认为神经网络可用
  return 'neural';
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopVoice();
  });
}
