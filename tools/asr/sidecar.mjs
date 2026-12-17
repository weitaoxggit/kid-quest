/**
 * 本地语音识别进程（桌面游戏使用 --ipc 管道，独立调试模式仅监听 127.0.0.1）
 *
 * 模型：sherpa-onnx-streaming-zipformer-zh-14M（78MB，Apache-2.0）
 * 协议：
 *   客户端 → JSON {type:'reset'} / {type:'stop'}
 *   客户端 → binary：Int16 PCM，16kHz，单声道
 *   服务端 → {type:'partial'|'final', text}
 *
 * 用法：node tools/asr/sidecar.mjs [--selftest]
 * 环境变量：ASR_PORT（默认 17801）、ASR_MODEL_DIR
 */
import { createRequire } from 'node:module';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '../..');
// 开发版：依赖在 spikes/asr-bench；打包版：resources/asr/node_modules
const depRoot = [
  path.join(here, 'package.json'),
  path.join(project, 'spikes/asr-bench/package.json'),
].find((p) => fs.existsSync(p));
if (!depRoot) {
  console.error('找不到 sherpa-onnx-node 依赖目录');
  process.exit(1);
}
const benchRequire = createRequire(depRoot);
const sherpa = benchRequire('sherpa-onnx-node');
const { WebSocketServer } = benchRequire('ws');

const MODEL_NAME = 'sherpa-onnx-streaming-zipformer-zh-14M-2023-02-23';
const MODEL_DIR =
  process.env.ASR_MODEL_DIR ||
  [
    path.join(here, 'models', MODEL_NAME),
    path.join(project, 'spikes/asr-bench/models', MODEL_NAME),
  ].find((p) => fs.existsSync(path.join(p, 'tokens.txt'))) ||
  path.join(project, 'spikes/asr-bench/models', MODEL_NAME);
const PORT = Number(process.env.ASR_PORT || 17801);

// fp32 优先：实测 int8 对单音节（爸/怕）识别明显变差；体积换准确率值得
const FILES = {
  encoder: ['encoder-epoch-99-avg-1.onnx', 'encoder-epoch-99-avg-1.int8.onnx'],
  decoder: ['decoder-epoch-99-avg-1.onnx', 'decoder-epoch-99-avg-1.int8.onnx'],
  joiner: ['joiner-epoch-99-avg-1.onnx', 'joiner-epoch-99-avg-1.int8.onnx'],
};

function modelPath(key) {
  for (const name of FILES[key]) {
    const p = path.join(MODEL_DIR, name);
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`缺少模型文件: ${key} (${MODEL_DIR})`);
}

/** 16-bit PCM WAV → Float32（自测用） */
function readWav16(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`非法 WAV: ${file}`);
  }
  let pos = 12;
  let fmt = null;
  let data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = buf.subarray(pos + 8, pos + 8 + size);
    if (id === 'fmt ') {
      fmt = {
        audioFormat: body.readUInt16LE(0),
        channels: body.readUInt16LE(2),
        sampleRate: body.readUInt32LE(4),
        bitsPerSample: body.readUInt16LE(14),
      };
    } else if (id === 'data') {
      data = body;
    }
    pos += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`WAV 缺少 fmt/data: ${file}`);
  const count = Math.floor(data.length / 2 / fmt.channels);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) samples[i] = data.readInt16LE(i * 2 * fmt.channels) / 32768;
  return { samples, sampleRate: fmt.sampleRate };
}

const recognizer = new sherpa.OnlineRecognizer({
  featConfig: { sampleRate: 16000, featureDim: 80 },
  modelConfig: {
    transducer: {
      encoder: modelPath('encoder'),
      decoder: modelPath('decoder'),
      joiner: modelPath('joiner'),
    },
    tokens: path.join(MODEL_DIR, 'tokens.txt'),
    numThreads: 2,
    provider: 'cpu',
  },
  decodingMethod: 'greedy_search',
  enableEndpoint: false,
});

function decodeStream(stream, samples) {
  if (samples && samples.length) {
    stream.acceptWaveform({ samples, sampleRate: 16000 });
  }
  while (recognizer.isReady(stream)) recognizer.decode(stream);
  return recognizer.getResult(stream).text.replace(/\s/g, '');
}

function createStream() {
  return recognizer.createStream();
}

function runSelftest() {
  const samplesDir = path.join(project, 'spikes/asr-bench/samples');
  const files = fs.existsSync(samplesDir)
    ? fs.readdirSync(samplesDir).filter((f) => f.endsWith('.wav'))
    : [];
  if (!files.length) {
    console.error('没有自测 wav');
    process.exit(1);
  }
  for (const f of files) {
    const { samples, sampleRate } = readWav16(path.join(samplesDir, f));
    if (sampleRate !== 16000) {
      console.error(`${f}: 采样率 ${sampleRate}，跳过`);
      continue;
    }
    const stream = createStream();
    const text = decodeStream(stream, samples);
    console.log(`${f} -> "${text}"`);
  }
}

if (process.argv.includes('--selftest')) {
  runSelftest();
} else if (process.argv.includes('--ipc')) {
  process.on('message', ({ id, pcm }) => {
    const samples = new Float32Array(pcm.length + 6400);
    for (let i = 0; i < pcm.length; i++) samples[i] = pcm[i] / 32768;
    const text = decodeStream(createStream(), samples);
    process.send({ id, text });
  });
  process.on('disconnect', () => process.exit(0));
  process.send({ type: 'ready' });
} else {
  const httpServer = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, model: path.basename(MODEL_DIR) }));
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  const wss = new WebSocketServer({ server: httpServer });
  wss.on('connection', (ws) => {
    let stream = createStream();
    let last = '';
    ws.on('message', (data, isBinary) => {
      try {
        if (isBinary) {
          const pcm = new Int16Array(data.buffer, data.byteOffset, Math.floor(data.length / 2));
          const f32 = new Float32Array(pcm.length);
          for (let i = 0; i < pcm.length; i++) f32[i] = pcm[i] / 32768;
          const text = decodeStream(stream, f32);
          if (text !== last) {
            last = text;
            ws.send(JSON.stringify({ type: 'partial', text }));
          }
          return;
        }
        const msg = JSON.parse(data.toString());
        if (msg.type === 'reset') {
          stream = createStream();
          last = '';
          ws.send(JSON.stringify({ type: 'reset' }));
        } else if (msg.type === 'stop') {
          const text = decodeStream(stream, new Float32Array(4800));
          ws.send(JSON.stringify({ type: 'final', text }));
        }
      } catch (e) {
        ws.send(JSON.stringify({ type: 'error', message: String(e?.message ?? e) }));
      }
    });
    ws.on('error', () => {
      /* 客户端断开忽略 */
    });
  });

  httpServer.listen(PORT, '127.0.0.1', () => {
    console.log(`ASR_READY ${PORT}`);
  });
}
