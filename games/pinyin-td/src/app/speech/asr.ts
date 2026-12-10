/**
 * 本地语音答题客户端（桌面 sidecar）。
 *
 * 孩子在答题时说/读出答案，识别结果与选项读音匹配后自动选中。
 * - 连不上 sidecar（TV / 纯浏览器 / 未打包）时静默返回 null，游戏照常用点按；
 * - 只监听 6 秒，避免一直占着麦克风；
 * - 同音字宽容匹配，孩子的发音不清也能命中。
 */
const WS_URL = 'ws://127.0.0.1:17801';

let socket: WebSocket | null = null;
let connecting: Promise<WebSocket | null> | null = null;

async function isDesktopSidecarReady(): Promise<boolean> {
  if (typeof window === 'undefined') return true;
  const desktop = (window as Window & { kidDesktop?: { isDesktop?: boolean; isAsrReady?: () => Promise<boolean> } })
    .kidDesktop;
  if (!desktop?.isDesktop) return true;
  if (typeof desktop.isAsrReady !== 'function') return false;
  try {
    return Boolean(await desktop.isAsrReady());
  } catch {
    return false;
  }
}

async function ensureSocket(timeoutMs = 900): Promise<WebSocket | null> {
  if (socket && socket.readyState === WebSocket.OPEN) return socket;
  if (!(await isDesktopSidecarReady())) return null;
  if (connecting) return connecting;
  connecting = new Promise<WebSocket | null>((resolve) => {
    let done = false;
    const finish = (v: WebSocket | null) => {
      if (done) return;
      done = true;
      resolve(v);
    };
    let sock: WebSocket;
    try {
      sock = new WebSocket(WS_URL);
    } catch {
      finish(null);
      return;
    }
    const timer = setTimeout(() => {
      try {
        sock.close();
      } catch {
        /* ignore */
      }
      finish(null);
    }, timeoutMs);
    sock.onopen = () => {
      clearTimeout(timer);
      socket = sock;
      finish(sock);
    };
    sock.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    sock.onclose = () => {
      clearTimeout(timer);
      if (socket === sock) socket = null;
      finish(null);
    };
  }).finally(() => {
    connecting = null;
  });
  return connecting;
}

export async function asrAvailable(): Promise<boolean> {
  return !!(await ensureSocket());
}

/** 选项 label → 孩子可能读出的同音字 */
const HINTS: Record<string, string[]> = {
  b: ['玻', '波', '拨', '播', '逼', '比', '必', '币', '毕', '闭', '笔', '鼻'],
  p: ['坡', '泼', '破', '婆', '屁', '皮', '批', '匹', '披', '扑'],
  m: ['摸', '妈', '麻', '马', '木', '目', '米', '迷', '猫', '么'],
  f: ['佛', '否', '夫', '福', '服', '飞', '风'],
  d: ['得', '的', '地', '大', '打', '弟', '低', '滴'],
  t: ['特', '他', '她', '它', '踢', '题', '天'],
  n: ['呢', '你', '那', '拿', '奶', '泥', '鸟'],
  l: ['勒', '了', '来', '老', '拉', '里', '力'],
  g: ['哥', '个', '高', '狗', '果', '公'],
  k: ['科', '可', '课', '口', '哭', '苦'],
  h: ['喝', '和', '好', '花', '红', '虎'],
  a: ['啊', '阿', '呀'],
  o: ['哦', '喔', '噢', '我'],
  e: ['鹅', '饿', '额', '恶'],
  i: ['衣', '一', '医', '以', '已'],
  u: ['乌', '屋', '五', '无', '雾'],
  v: ['迂', '鱼', '雨', '玉', '于'],
  ba: ['爸', '八', '巴', '吧', '拔', '把'],
  pa: ['怕', '爬', '趴', '啪'],
  ma: ['妈', '马', '麻', '骂', '码'],
  bo: ['波', '播', '拨', '伯', '博'],
  po: ['坡', '破', '婆', '泼', '迫'],
  mi: ['米', '迷', '密', '蜜'],
  ni: ['你', '尼', '泥', '逆'],
  da: ['大', '达', '打', '答'],
  ta: ['他', '她', '它', '塔', '踏'],
  na: ['拿', '哪', '那', '纳'],
  la: ['拉', '啦', '辣', '蜡'],
  gu: ['姑', '古', '鼓', '谷', '故'],
  ku: ['哭', '苦', '裤', '库'],
  hu: ['呼', '虎', '湖', '户', '护'],
  苹果: ['苹果'],
  香蕉: ['香蕉'],
  小猫: ['小猫', '猫'],
  小狗: ['小狗', '狗'],
  大象: ['大象', '象'],
  兔子: ['兔子', '兔'],
  小鱼: ['小鱼', '鱼'],
  葡萄: ['葡萄'],
  1: ['一', '衣'],
  2: ['二', '爱'],
  3: ['三', '山'],
  4: ['四', '是'],
  5: ['五', '无'],
  6: ['六', '溜'],
  7: ['七', '起'],
  8: ['八', '爸'],
  9: ['九', '酒'],
  10: ['十', '是'],
};

/** 在识别文本里找第一个命中的选项 */
export function matchOption(text: string, options: string[]): number | null {
  if (!text) return null;
  const t = text.replace(/[\s，。！？、,.!?~～]/g, '');
  if (!t) return null;
  for (let i = 0; i < options.length; i++) {
    const label = (options[i] ?? '').trim();
    if (!label) continue;
    if (t.includes(label)) return i;
    const hints = HINTS[label] ?? [];
    if (hints.some((h) => t.includes(h))) return i;
  }
  return null;
}

function toInt16(input: Float32Array, inRate: number): ArrayBuffer {
  const ratio = inRate / 16000;
  const outLen = Math.floor(input.length / ratio);
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = pos - i0;
    const v = input[i0] * (1 - frac) + input[i1] * frac;
    out[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  return out.buffer;
}

export interface ListenResult {
  text: string;
  index: number | null;
}

/**
 * 听一次：返回识别文本与匹配到的选项下标。
 * 连不上引擎/没麦克风时返回 null。
 */
export async function listenOnce(options: string[], timeoutMs = 6000): Promise<ListenResult | null> {
  const ws = await ensureSocket();
  if (!ws) return null;

  let media: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let proc: ScriptProcessorNode | null = null;
  let finalText = '';
  let matched: number | null = null;

  try {
    media = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    const src = ctx.createMediaStreamSource(media);
    const rate = ctx.sampleRate;
    proc = ctx.createScriptProcessor(2048, 1, 1);
    proc.onaudioprocess = (e) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const f32 = e.inputBuffer.getChannelData(0);
      try {
        ws.send(toInt16(f32, rate));
      } catch {
        /* ignore */
      }
    };
    const mute = ctx.createGain();
    mute.gain.value = 0;
    src.connect(proc);
    proc.connect(mute);
    mute.connect(ctx.destination);

    ws.send(JSON.stringify({ type: 'reset' }));
    try {
      window.dispatchEvent(new CustomEvent('kidquest:listening', { detail: { on: true } }));
    } catch {
      /* ignore */
    }

    const result = await new Promise<ListenResult>((resolve) => {
      const finish = () => resolve({ text: finalText, index: matched });
      const timer = window.setTimeout(finish, timeoutMs);
      ws.onmessage = (ev: MessageEvent) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { type?: string; text?: string };
          if (msg.type !== 'partial' && msg.type !== 'final') return;
          const text = String(msg.text ?? '');
          if (text.length >= finalText.length) finalText = text;
          if (matched == null) matched = matchOption(finalText, options);
          if (matched != null) {
            window.clearTimeout(timer);
            finish();
          }
        } catch {
          /* ignore */
        }
      };
    });
    try {
      ws.send(JSON.stringify({ type: 'stop' }));
    } catch {
      /* ignore */
    }
    return result;
  } catch {
    return null;
  } finally {
    try {
      window.dispatchEvent(new CustomEvent('kidquest:listening', { detail: { on: false } }));
    } catch {
      /* ignore */
    }
    if (ws) ws.onmessage = null;
    try {
      proc?.disconnect();
    } catch {
      /* ignore */
    }
    try {
      void ctx?.close();
    } catch {
      /* ignore */
    }
    media?.getTracks().forEach((t) => t.stop());
  }
}
