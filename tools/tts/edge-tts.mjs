/**
 * Edge 神经网络 TTS 生成器（零依赖）
 *
 * 为什么不用 SAPI：Windows 自带 Huihui/Kangkang 是拼接式老语音，给儿童听很机械。
 * Edge 的在线神经网络语音（Xiaoyi/Yunxia/Xiaoxiao）质量接近真人，且无需 API Key；
 * 音频在构建期生成成静态文件，运行时零网络、零模型开销。
 *
 * 用法：
 *   node tools/tts/edge-tts.mjs --text "你好呀" --voice zh-CN-XiaoyiNeural --out a.mp3
 *   node tools/tts/edge-tts.mjs --manifest tools/tts/manifest.csv --outdir games/pinyin-td/public/audio/tts-v2
 *
 * 选项：
 *   --rate -8%     语速（儿童向建议 -8% ~ -4%）
 *   --pitch +12Hz  音高
 *   --voice        音色（默认 zh-CN-XiaoyiNeural）
 *   --concurrency  并发数（默认 3，避免被限流）
 *   --force        覆盖已存在文件
 */
import { randomBytes } from 'node:crypto';
import { connect } from 'node:tls';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TRUSTED_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
// 微软会随 Edge 版本调整校验；需要时同步 https://github.com/rany2/edge-tts 的常量
const CHROMIUM_VERSION = '143.0.3650.96';
const HOST = 'speech.platform.bing.com';
const PATH =
  '/consumer/speech/synthesize/readaloud/edge/v1' +
  `?TrustedClientToken=${TRUSTED_TOKEN}`;

/**
 * Sec-MS-GEC v2 = "<CS64 校验>-<SHA-256>"，输入是 Edge 版权行 + 5 分钟取整的 FILETIME + token。
 * CS64 是 Edge 自定义的混淆校验，算法移植自 msedge-tts（MIT）与 rany2/edge-tts 的分析。
 */
const EDGE_COPYRIGHT = 'Copyright (C) Microsoft Corporation. All rights reserved.';
const SWAP_FIRST_WORD = { swappedWord: 0xef0569fb, swappedSum: 0x76f50f34, swappedProduct: 0xc3efea97 };
const SWAP_SECOND_WORD = { swappedWord: 0xc31713db, swappedSum: 0x1881ce3c, swappedProduct: 0x35bd1ec9 };
const MIX_FIRST_WORD = [0xcf98b111, 0x87085b9f, 0x12ceb96d, 0x257e1d83];
const MIX_SECOND_WORD = [0xa27416f5, 0xd38396ff, 0x7c932b89, 0xbfa49f69];

function toUpperHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function swapHalves(value) {
  return ((value << 16) | (value >>> 16)) >>> 0;
}

function swapTerm(word, key, m) {
  const sum = Math.imul(word, key) + Math.imul(swapHalves(word), m.swappedWord);
  const product = Math.imul(swapHalves(sum), m.swappedSum) >>> 0;
  return (Math.imul(swapHalves(product), m.swappedProduct) + product) >>> 0;
}

function swapAndMultiply(value, multipliers) {
  for (const m of multipliers) value = Math.imul(swapHalves(value), m) >>> 0;
  return value;
}

function cs64(message, digest) {
  const dv = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const firstKey = (dv.getUint32(0, true) | 1) >>> 0;
  const secondKey = (dv.getUint32(4, true) | 1) >>> 0;
  const padded = new Uint8Array(Math.ceil(message.length / 8) * 8);
  padded.set(message);
  const words = new DataView(padded.buffer);
  let swapSum = 0;
  let lastSwap = 0;
  let mix = 0;
  let mixSum = 0;
  for (let off = 0; off < padded.length; off += 8) {
    const first = words.getUint32(off, true);
    const second = words.getUint32(off + 4, true);
    const firstSwap = swapTerm(first, firstKey, SWAP_FIRST_WORD);
    lastSwap = swapTerm(second, secondKey, SWAP_SECOND_WORD);
    swapSum = (swapSum + firstSwap + lastSwap) >>> 0;
    mix = swapAndMultiply(Math.imul(mix + first, firstKey), MIX_FIRST_WORD);
    mixSum = (mixSum + mix) >>> 0;
    mix = swapAndMultiply(Math.imul(mix + second, secondKey), MIX_SECOND_WORD);
    mixSum = (mixSum + mix) >>> 0;
  }
  const out = new Uint8Array(8);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, lastSwap ^ mix, true);
  outView.setUint32(4, swapSum ^ mixSum, true);
  return out;
}

async function secMsGec() {
  const sec = Math.floor(Date.now() / 1000) + 11644473600;
  const rounded = sec - (sec % 300);
  const windowsTicks = rounded * 10_000_000;
  const message = new TextEncoder().encode(`${EDGE_COPYRIGHT}${windowsTicks}${TRUSTED_TOKEN}`);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', message));
  return `${toUpperHex(cs64(message, digest))}-${toUpperHex(digest)}`;
}

function wsKey() {
  return randomBytes(16).toString('base64');
}

/** 极简 WebSocket 客户端：只需要文本帧收发 + 二进制帧接收 */
class MiniWs {
  constructor(socket) {
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.frag = [];
    this.fragOpcode = 0;
    this.onmessage = null;
    this.onclose = null;
    this.closed = false;
    socket.on('data', (d) => this._feed(d));
    socket.on('close', () => {
      this.closed = true;
      this.onclose?.();
    });
    socket.on('error', (e) => {
      this.closed = true;
      this.onclose?.(e);
    });
  }

  _feed(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    for (;;) {
      const frame = this._parse();
      if (!frame) return;
      this._dispatch(frame);
    }
  }

  _parse() {
    const b = this.buf;
    if (b.length < 2) return null;
    const fin = (b[0] & 0x80) !== 0;
    const opcode = b[0] & 0x0f;
    const masked = (b[1] & 0x80) !== 0;
    let len = b[1] & 0x7f;
    let off = 2;
    if (len === 126) {
      if (b.length < off + 2) return null;
      len = b.readUInt16BE(off);
      off += 2;
    } else if (len === 127) {
      if (b.length < off + 8) return null;
      len = Number(b.readBigUInt64BE(off));
      off += 8;
    }
    let mask = null;
    if (masked) {
      if (b.length < off + 4) return null;
      mask = b.subarray(off, off + 4);
      off += 4;
    }
    if (b.length < off + len) return null;
    let payload = b.subarray(off, off + len);
    if (mask) {
      const copy = Buffer.from(payload);
      for (let i = 0; i < copy.length; i++) copy[i] ^= mask[i % 4];
      payload = copy;
    }
    this.buf = b.subarray(off + len);
    return { fin, opcode, payload };
  }

  _dispatch({ fin, opcode, payload }) {
    if (opcode === 0x9) return this._sendFrame(0xa, payload); // ping → pong
    if (opcode === 0xa) return; // pong
    if (opcode === 0x8) {
      this.closed = true;
      this.onclose?.();
      return;
    }
    if (opcode === 0x1 || opcode === 0x2) {
      this.frag = [payload];
      this.fragOpcode = opcode;
    } else if (opcode === 0x0) {
      this.frag.push(payload);
    }
    if (fin) {
      const data = Buffer.concat(this.frag);
      this.frag = [];
      this.onmessage?.({ binary: this.fragOpcode === 0x2, data });
    }
  }

  _sendFrame(opcode, payload) {
    if (this.closed) return;
    const mask = randomBytes(4);
    const p = Buffer.from(payload);
    let header;
    if (p.length < 126) {
      header = Buffer.alloc(2);
      header[1] = 0x80 | p.length;
    } else if (p.length < 65536) {
      header = Buffer.alloc(4);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(p.length, 2);
    } else {
      header = Buffer.alloc(10);
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(p.length), 2);
    }
    header[0] = 0x80 | opcode;
    for (let i = 0; i < p.length; i++) p[i] ^= mask[i % 4];
    this.socket.write(Buffer.concat([header, mask, p]));
  }

  sendText(text) {
    this._sendFrame(0x1, Buffer.from(text, 'utf8'));
  }

  close() {
    try {
      this._sendFrame(0x8, Buffer.alloc(0));
    } catch {
      /* ignore */
    }
    this.socket.end();
  }
}

async function openSocket() {
  const key = wsKey();
  const sec = await secMsGec();
  const muid = randomBytes(16).toString('hex').toUpperCase();
  const url =
    `${PATH}&Sec-MS-GEC=${sec}&Sec-MS-GEC-Version=2-${CHROMIUM_VERSION}` +
    `&ConnectionId=${randomBytes(16).toString('hex')}`;

  const socket = await new Promise((resolve, reject) => {
    const s = connect({ host: HOST, port: 443, servername: HOST }, () => resolve(s));
    s.once('error', reject);
    s.setTimeout(20000, () => reject(new Error('TLS 连接超时')));
  });
  socket.setTimeout(0);

  const req = [
    `GET ${url} HTTP/1.1`,
    `Host: ${HOST}`,
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Key: ${key}`,
    'Sec-WebSocket-Version: 13',
    'Pragma: no-cache',
    'Cache-Control: no-cache',
    'Origin: chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
    `Cookie: muid=${muid};`,
    'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
    'Accept-Language: en-US,en;q=0.9',
    '',
    '',
  ].join('\r\n');
  socket.write(req);

  // 读到 \r\n\r\n，剩下的字节可能已经是帧
  const head = await new Promise((resolve, reject) => {
    let acc = Buffer.alloc(0);
    const onData = (d) => {
      acc = Buffer.concat([acc, d]);
      const end = acc.indexOf('\r\n\r\n');
      if (end === -1) {
        if (acc.length > 32768) reject(new Error('握手响应过大'));
        return;
      }
      socket.off('data', onData);
      resolve({ text: acc.subarray(0, end).toString('latin1'), rest: acc.subarray(end + 4) });
    };
    socket.on('data', onData);
    socket.once('error', reject);
    socket.setTimeout(20000, () => reject(new Error('握手超时')));
  });
  socket.setTimeout(0);

  if (!/^HTTP\/1\.1 101/.test(head.text)) {
    const body = head.text.split('\r\n').slice(0, 6).join(' | ');
    throw new Error(`握手失败：${body}`);
  }
  const ws = new MiniWs(socket);
  if (head.rest.length) ws._feed(head.rest);
  return ws;
}

function escapeXml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 合成一条文本，返回 mp3 Buffer */
export async function synthesize(text, opts = {}) {
  const voice = opts.voice ?? 'zh-CN-XiaoyiNeural';
  const rate = opts.rate ?? '-6%';
  const pitch = opts.pitch ?? '+10Hz';
  const style = opts.style;
  const degree = opts.styleDegree ?? '1.6';
  const ws = await openSocket();

  return new Promise((resolve, reject) => {
    const chunks = [];
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('合成超时（20 秒）'));
    }, 20000);

    ws.onmessage = ({ binary, data }) => {
      if (binary) {
        // 二进制帧：2 字节 header 长度 + header + 音频
        if (data.length < 2) return;
        const hlen = data.readUInt16BE(0);
        const audio = data.subarray(2 + hlen);
        if (audio.length) chunks.push(Buffer.from(audio));
        return;
      }
      const msg = data.toString('utf8');
      if (msg.includes('Path:turn.end')) {
        clearTimeout(timer);
        ws.close();
        const out = Buffer.concat(chunks);
        if (!out.length) reject(new Error('服务端未返回音频'));
        else resolve(out);
      }
    };
    ws.onclose = () => {
      clearTimeout(timer);
      if (chunks.length) resolve(Buffer.concat(chunks));
      else reject(new Error('连接提前关闭'));
    };

    const ts = new Date().toUTCString();
    const cfg =
      `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\n` +
      `Path:speech.config\r\n\r\n` +
      JSON.stringify({
        context: {
          synthesis: {
            audio: {
              metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'false' },
              outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
            },
          },
        },
      });
    ws.sendText(cfg);

    const body = escapeXml(text);
    const inner = `<prosody pitch='${pitch}' rate='${rate}'>${body}</prosody>`;
    const styled = inner;
    const ssml =
      `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' ` +
      `xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='zh-CN'>` +
      `<voice name='${voice}'>${styled}</voice></speak>`;
    const req =
      `X-RequestId:${randomBytes(16).toString('hex')}\r\n` +
      `Content-Type:application/ssml+xml\r\nX-Timestamp:${ts}\r\nPath:ssml\r\n\r\n${ssml}`;
    ws.sendText(req);
  });
}

/* ---------------- CLI ---------------- */

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function runCli() {
  const args = parseArgs(process.argv.slice(2));
  const voice = args.voice ?? 'zh-CN-XiaoyiNeural';
  const rate = args.rate ?? '-6%';
  const pitch = args.pitch ?? '+10Hz';

  if (args.text) {
    const out = args.out ?? 'tts-out.mp3';
    const buf = await synthesize(String(args.text), {
      voice,
      rate,
      pitch,
      style: args.style ? String(args.style) : undefined,
      styleDegree: args.degree ? String(args.degree) : undefined,
    });
    await writeFile(out, buf);
    console.log(`✓ ${out} (${(buf.length / 1024).toFixed(1)} KB) voice=${voice}`);
    return;
  }

  if (args.manifest) {
    const manifestPath = path.resolve(String(args.manifest));
    const outdir = path.resolve(String(args.outdir ?? path.join(path.dirname(manifestPath), 'out')));
    await mkdir(outdir, { recursive: true });
    const csv = await readFile(manifestPath, 'utf8');
    const rows = parseCsv(csv);
    const concurrency = Math.max(1, Number(args.concurrency ?? 3));
    const force = !!args.force;
    let done = 0;
    let skipped = 0;
    const failures = [];

    const queue = [...rows];
    async function worker() {
      for (;;) {
        const row = queue.shift();
        if (!row) return;
        const file = path.join(outdir, `${row.id}.mp3`);
        if (!force && (await exists(file))) {
          skipped++;
          continue;
        }
        try {
          const buf = await synthesize(row.text, {
            voice: row.voice || voice,
            rate: row.rate || rate,
            pitch: row.pitch || pitch,
            style: row.style || undefined,
            styleDegree: row.degree || undefined,
          });
          await writeFile(file, buf);
          done++;
          console.log(`✓ ${row.id} (${(buf.length / 1024).toFixed(1)} KB)`);
        } catch (e) {
          failures.push(`${row.id}: ${e.message}`);
          console.error(`✗ ${row.id}: ${e.message}`);
          await new Promise((r) => setTimeout(r, 800));
        }
        // 轻微节流，避免触发限流
        await new Promise((r) => setTimeout(r, 120));
      }
    }
    await Promise.all(Array.from({ length: concurrency }, worker));
    console.log(`\n完成 ${done} 条，跳过 ${skipped} 条，失败 ${failures.length} 条 -> ${outdir}`);
    if (failures.length) {
      console.error(failures.join('\n'));
      process.exitCode = 1;
    }
    return;
  }

  console.log(`用法:
  node tools/tts/edge-tts.mjs --text "你好" --out hello.mp3
  node tools/tts/edge-tts.mjs --manifest manifest.csv --outdir out`);
}

/** 极简 CSV 解析（支持带引号字段，manifest 首行为表头） */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\ufeff/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else if (c !== '\r') field += c;
  }
  if (field || row.length) {
    row.push(field);
    if (row.some((x) => x.trim() !== '')) rows.push(row);
  }
  if (!rows.length) return [];
  const header = rows.shift().map((h) => h.trim());
  return rows.map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((e) => {
    console.error('✗', e.message);
    process.exit(1);
  });
}
