const WS_URL = 'ws://127.0.0.1:17801';

const HOMOPHONE_ALIASES: Record<string, string[]> = {
  a: ['啊', '阿', '呀', 'apple'],
  o: ['哦', '噢', '喔'],
  e: ['鹅', '饿', '额'],
  i: ['衣', '一', '医'],
  u: ['乌', '屋', '五'],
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
  '1': ['1', '一', 'one'],
  '2': ['2', '二', '两', 'two'],
  '3': ['3', '三', 'three'],
  '4': ['4', '四', 'four'],
  '5': ['5', '五', 'five'],
  cat: ['cat', '猫', '小猫'],
  dog: ['dog', '狗', '小狗'],
  sun: ['sun', '太阳'],
  bed: ['bed', '床'],
  apple: ['apple', '苹果'],
  banana: ['banana', '香蕉'],
  fish: ['fish', '鱼', '小鱼'],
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

/** Optional WebSocket bridge to the local Sherpa-ONNX ASR helper (127.0.0.1:17801). */
export class VoiceAsrBridge {
  private activeStop: (() => void) | null = null;

  async isAvailable(timeoutMs = 700): Promise<boolean> {
    if (typeof WebSocket === 'undefined') return false;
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
    timeoutMs = 5500
  ): Promise<{ index: number; transcript: string } | null> {
    this.stop();
    if (typeof WebSocket === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;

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
            for (let i = 0; i < input.length; i += 1) {
              const s = Math.max(-1, Math.min(1, input[i]));
              pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
            }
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

  stop(): void {
    this.activeStop?.();
    this.activeStop = null;
  }
}
