import fs from "node:fs";
import path from "node:path";
import sherpa_onnx from "sherpa-onnx-node";

const MODEL_DIR = path.resolve(
  "models/sherpa-onnx-streaming-zipformer-zh-14M-2023-02-23",
);
const SAMPLES_DIR = path.resolve("samples");

const MODEL_FILES = {
  encoder: "encoder-epoch-99-avg-1.onnx",
  decoder: "decoder-epoch-99-avg-1.onnx",
  joiner: "joiner-epoch-99-avg-1.onnx",
};

function modelPath(k) {
  const p = path.join(MODEL_DIR, MODEL_FILES[k]);
  if (!fs.existsSync(p)) throw new Error(`缺少模型文件: ${p}`);
  return p;
}

/** 解析 16-bit PCM WAV → Float32Array（只支持单声道/多声道交织） */
function readWav16(file) {
  const buf = fs.readFileSync(file);
  if (
    buf.toString("ascii", 0, 4) !== "RIFF" ||
    buf.toString("ascii", 8, 12) !== "WAVE"
  ) {
    throw new Error(`非法 WAV: ${file}`);
  }
  let pos = 12;
  let fmt = null;
  let data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = buf.subarray(pos + 8, pos + 8 + size);
    if (id === "fmt ") {
      fmt = {
        audioFormat: body.readUInt16LE(0),
        channels: body.readUInt16LE(2),
        sampleRate: body.readUInt32LE(4),
        bitsPerSample: body.readUInt16LE(14),
      };
    } else if (id === "data") {
      data = body;
    }
    pos += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`WAV 缺少 fmt/data: ${file}`);
  if (fmt.audioFormat !== 1 || fmt.bitsPerSample !== 16) {
    throw new Error(`仅支持 16-bit PCM: ${file}`);
  }
  const count = Math.floor(data.length / 2 / fmt.channels);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    samples[i] = data.readInt16LE(i * 2 * fmt.channels) / 32768;
  }
  return { samples, sampleRate: fmt.sampleRate, channels: fmt.channels };
}

// 候选词 → 可接受的中文同音字（单音节场景）
const CANDIDATES = {
  ba: ["八", "爸", "巴", "吧", "拔"],
  pa: ["怕", "爬", "趴", "啪"],
  ma: ["妈", "马", "麻", "骂", "码"],
};

function match(text) {
  for (const [key, chars] of Object.entries(CANDIDATES)) {
    if (chars.some((c) => text.includes(c))) return key;
  }
  return null;
}

const recognizer = new sherpa_onnx.OnlineRecognizer({
  featConfig: { sampleRate: 16000, featureDim: 80 },
  modelConfig: {
    transducer: {
      encoder: modelPath("encoder"),
      decoder: modelPath("decoder"),
      joiner: modelPath("joiner"),
    },
    tokens: path.join(MODEL_DIR, "tokens.txt"),
    numThreads: 2,
    provider: "cpu",
  },
  decodingMethod: "greedy_search",
});

const files = fs
  .readdirSync(SAMPLES_DIR)
  .filter((f) => f.endsWith(".wav"))
  .sort();

if (files.length === 0) {
  console.error("samples/ 下没有 wav 文件，请先按 samples/README.md 准备样本");
  process.exit(1);
}

const rows = [];
for (const file of files) {
  const expected = file.replace(/\.wav$/, "").split("_").pop();
  const wave = readWav16(path.join(SAMPLES_DIR, file));
  if (wave.sampleRate !== 16000) {
    throw new Error(`${file} 采样率 ${wave.sampleRate}，需 16000（用 ffmpeg 转换）`);
  }

  const stream = recognizer.createStream();
  stream.acceptWaveform({ samples: wave.samples, sampleRate: 16000 });
  stream.acceptWaveform({ samples: new Float32Array(8000), sampleRate: 16000 }); // 0.5s 静音尾
  stream.inputFinished();

  const t0 = performance.now();
  while (recognizer.isReady(stream)) recognizer.decode(stream);
  const text = recognizer.getResult(stream).text.replaceAll(" ", "");
  const latency = Math.round(performance.now() - t0);

  const got = match(text);
  rows.push({
    file,
    expected,
    text,
    got,
    ok: got === expected,
    latencyMs: latency,
  });
}

console.table(rows);
const ok = rows.filter((r) => r.ok).length;
console.log(
  `准确率: ${ok}/${rows.length} = ${((ok / rows.length) * 100).toFixed(0)}%`,
);
