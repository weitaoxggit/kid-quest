const WS_URL = 'ws://127.0.0.1:17801';

const HOMOPHONE_ALIASES: Record<string, string[]> = {
  a: ['啊', '阿', '呀', 'apple'],
  o: ['哦', '噢', '喔', '窝'],
  e: ['鹅', '饿', '额'],
  i: ['衣', '一', '医'],
  u: ['乌', '屋', '五'],
  ü: ['迂', '于', '鱼', '雨', 'yu', 'v'],
  bā: ['八', '巴', '吧', '爸', 'ba'],
  mā: ['妈', '吗', '马', 'ma'],
  pā: ['趴', '怕', '爬', 'pa'],
  bō: ['波', '播', '玻', 'bo'],
  fā: ['发', '法', 'fa'],
  dā: ['搭', '大', '打', 'da'],
  tā: ['他', '她', '它', 'ta'],
  nī: ['妮', '你', '泥', 'ni'],
  guā: ['瓜', '西瓜', '挂', 'gua'],
  huā: ['花', '画', 'hua'],
  清: ['清', '青', '晴', '清水'],
  明: ['明', '名', '鸣', '明亮'],
  李: ['李', '里', '理', '李子'],
  妈: ['妈', '妈妈'],
  林: ['林', '树林', '邻'],
  日: ['日', '太阳'],
  月: ['月', '月亮'],
  水: ['水', '睡'],
  山: ['山', '三'],
  火: ['火', '活'],
  木: ['木', '树', '目'],
  口: ['口', '嘴'],
  人: ['人', '仁'],
  大: ['大', '达'],
  小: ['小', '笑'],
  上: ['上', '尚'],
  下: ['下', '夏'],
  好: ['好', '号'],
  鲜: ['鲜', '先', '新鲜'],
  '1': ['1', '一', 'one'],
  '2': ['2', '二', '两', 'two'],
  '3': ['3', '三', 'three'],
  '4': ['4', '四', 'four'],
  '5': ['5', '五', 'five'],
  '6': ['6', '六', 'six'],
  '7': ['7', '七', 'seven'],
  '8': ['8', '八', 'eight'],
  '9': ['9', '九', 'nine'],
  '10': ['10', '十', 'ten'],
  cat: ['cat', '猫', '小猫'],
  dog: ['dog', '狗', '小狗'],
  sun: ['sun', '太阳'],
  bed: ['bed', '床'],
  apple: ['apple', '苹果'],
  banana: ['banana', '香蕉'],
  fish: ['fish', '鱼', '小鱼'],
  duck: ['duck', '鸭', '小鸭', '嘎嘎'],
  bear: ['bear', '熊', '小熊'],
  pig: ['pig', '猪', '小猪'],
  frog: ['frog', '青蛙', '呱呱'],
  rabbit: ['rabbit', '兔子', '小兔'],
  star: ['star', '星星'],
  red: ['red', '红', '红色'],
  blue: ['blue', '蓝', '蓝色'],
  green: ['green', '绿', '绿色'],
  egg: ['egg', '蛋', '鸡蛋'],
  A: ['a', '诶', 'apple'],
  B: ['b', '必', 'banana'],
  C: ['c', '西', 'cat'],
  D: ['d', '地', 'dog'],
  E: ['e', '衣', 'egg'],
  F: ['f', '爱', 'fish'],
  小猫: ['猫', '小猫', '喵'],
  小狗: ['狗', '小狗', '汪'],
  小鸭: ['鸭', '小鸭', '嘎'],
  青蛙: ['蛙', '青蛙', '呱'],
  小猪: ['猪', '小猪', '哼'],
  太阳: ['太阳', '日'],
  月亮: ['月亮', '月'],
  苹果: ['苹果', 'apple'],
  小鱼: ['小鱼', '鱼'],
};

function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[！!？?，,。.、\s]+/g, '')
    .trim();
}

/** Match an ASR transcript against candidate tokens with homophone and bilingual aliases. */
export function matchSpokenText(transcript: string, candidates: string[]): number {
  const clean = normalize(transcript);
  if (!clean) return -1;
  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    const cn = normalize(c);
    if (cn && (clean.includes(cn) || cn.includes(clean))) return i;
    const aliases = HOMOPHONE_ALIASES[c] ?? HOMOPHONE_ALIASES[cn] ?? [];
    for (const alias of aliases) {
      const an = normalize(alias);
      if (an && (clean.includes(an) || an.includes(clean))) return i;
    }
  }
  return -1;
}

type DesktopAsrWindow = Window & {
  kidDesktop?: {
    isDesktop?: boolean;
    isAsrReady?: () => Promise<boolean>;
  };
};

function getDesktopAsrProbe(): (() => Promise<boolean>) | null {
  if (typeof window === 'undefined') return null;
  const desktop = (window as DesktopAsrWindow).kidDesktop;
  if (!desktop?.isDesktop) return null;
  return typeof desktop.isAsrReady === 'function' ? () => desktop.isAsrReady!() : () => Promise.resolve(false);
}

/** Optional WebSocket bridge to the local Sherpa-ONNX ASR helper (127.0.0.1:17801). */
export class VoiceAsrBridge {
  private activeStop: (() => void) | null = null;

  async isAvailable(timeoutMs = 700): Promise<boolean> {
    if (typeof WebSocket === 'undefined') return false;
    const probe = getDesktopAsrProbe();
    if (probe) {
      try {
        if (!(await probe())) return false;
      } catch {
        return false;
      }
    }
    return new Promise((resolve) => {
      let done = false;
      let timer = 0;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(ok);
      };
      try {
        const sock = new WebSocket(WS_URL);
        timer = window.setTimeout(() => {
          try {
            sock.close();
          } catch {
            /* ignore */
          }
          finish(false);
        }, timeoutMs);
        sock.onopen = () => {
          try {
            sock.close();
          } catch {
            /* ignore */
          }
          finish(true);
        };
        sock.onerror = () => {
          finish(false);
        };
        sock.onclose = () => {
          finish(false);
        };
      } catch {
        finish(false);
      }
    });
  }

  async listenForCandidates(
    candidates: string[],
    timeoutMs = 5500,
    opts?: { onLevel?: (rms01: number) => void }
  ): Promise<{ index: number; transcript: string } | null> {
    this.stop();
    if (typeof WebSocket === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
    const probe = getDesktopAsrProbe();
    if (probe) {
      try {
        if (!(await probe())) return null;
      } catch {
        return null;
      }
    }

    return new Promise((resolve) => {
      let done = false;
      let stream: MediaStream | null = null;
      let ctx: AudioContext | null = null;
      let proc: ScriptProcessorNode | null = null;
      let sock: WebSocket | null = null;
      let timer = 0;

      const cleanup = (result: { index: number; transcript: string } | null) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.activeStop = null;
        try {
          if (proc) {
            proc.onaudioprocess = null;
            proc.disconnect();
          }
        } catch {
          /* ignore */
        }
        try {
          stream?.getTracks().forEach((t) => t.stop());
        } catch {
          /* ignore */
        }
        try {
          void ctx?.close();
        } catch {
          /* ignore */
        }
        try {
          sock?.close();
        } catch {
          /* ignore */
        }
        opts?.onLevel?.(0);
        resolve(result);
      };

      this.activeStop = () => cleanup(null);
      timer = window.setTimeout(() => cleanup(null), timeoutMs);

      try {
        sock = new WebSocket(WS_URL);
      } catch {
        cleanup(null);
        return;
      }

      sock.onerror = () => cleanup(null);
      sock.onclose = () => cleanup(null);
      sock.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { text?: string };
          const text = msg.text ?? '';
          const idx = matchSpokenText(text, candidates);
          if (idx >= 0) cleanup({ index: idx, transcript: text });
        } catch {
          /* ignore */
        }
      };

      sock.onopen = async () => {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          if (done) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          ctx = new AudioContext({ sampleRate: 16000 });
          const src = ctx.createMediaStreamSource(stream);
          proc = ctx.createScriptProcessor(2048, 1, 1);
          proc.onaudioprocess = (e) => {
            if (!sock || sock.readyState !== WebSocket.OPEN) return;
            const input = e.inputBuffer.getChannelData(0);
            const pcm = new Int16Array(input.length);
            let sumSq = 0;
            for (let i = 0; i < input.length; i += 1) {
              const sample = input[i] ?? 0;
              sumSq += sample * sample;
              const s = Math.max(-1, Math.min(1, sample));
              pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
            }
            const rms = Math.sqrt(sumSq / Math.max(1, input.length));
            opts?.onLevel?.(Math.min(1, rms * 6));
            sock.send(pcm.buffer);
          };
          src.connect(proc);
          proc.connect(ctx.destination);
        } catch {
          cleanup(null);
        }
      };
    });
  }

  /** Optional lightweight mic volume wave watcher when sidecar ASR is unavailable (AnalyserNode, zero deprecation warnings). */
  async startMicMonitor(onLevel: (rms01: number) => void): Promise<() => void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
      return () => {};
    }
    let stopped = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let pollTimer = 0;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      if (pollTimer) {
        window.clearInterval(pollTimer);
        pollTimer = 0;
      }
      try {
        analyser?.disconnect();
      } catch {
        /* ignore */
      }
      try {
        stream?.getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
      try {
        void ctx?.close();
      } catch {
        /* ignore */
      }
      onLevel(0);
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop());
        return stop;
      }
      ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      pollTimer = window.setInterval(() => {
        if (stopped || !analyser) return;
        analyser.getFloatTimeDomainData(samples);
        let sumSq = 0;
        for (let i = 0; i < samples.length; i += 1) {
          const s = samples[i] ?? 0;
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / Math.max(1, samples.length));
        onLevel(Math.min(1, rms * 7));
      }, 50);
    } catch {
      stop();
    }
    return stop;
  }

  stop(): void {
    this.activeStop?.();
    this.activeStop = null;
  }
}
