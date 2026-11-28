import fs from "node:fs";
import path from "node:path";
import sherpa_onnx from "sherpa-onnx-node";

const MODEL_DIR = path.resolve(
  "models/sherpa-onnx-kws-zipformer-wenetspeech-3.3M-2024-01-01",
);
const SAMPLES_DIR = path.resolve("samples");
const KEYWORDS_FILE = path.resolve("keywords.txt");

const MODEL_FILES = {
  encoder: "encoder-epoch-99-avg-1-chunk-16-left-64.onnx",
  decoder: "decoder-epoch-99-avg-1-chunk-16-left-64.onnx",
  joiner: "joiner-epoch-99-avg-1-chunk-16-left-64.onnx",
};

function modelPath(k) {
  const p = path.join(MODEL_DIR, MODEL_FILES[k]);
  if (!fs.existsSync(p)) throw new Error(`缺少模型文件: ${p}`);
  return p;
}

/** 解析 16-bit PCM WAV → Float32Array */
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
  const count = Math.floor(data.length / 2 / fmt.channels);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    samples[i] = data.readInt16LE(i * 2 * fmt.channels) / 32768;
  }
  return { samples, sampleRate: fmt.sampleRate };
}

// 0. 校验 keywords.txt 里的 token 在模型词表中都存在（ppinyin）
const tokenSet = new Set(
  fs
    .readFileSync(path.join(MODEL_DIR, "tokens.txt"), "utf8")
    .split("\n")
    .map((l) => l.split(" ")[0]),
);
const kwLines = fs
  .readFileSync(KEYWORDS_FILE, "utf8")
  .split("\n")
  .filter((l) => l.trim() && !l.startsWith("#"));
for (const line of kwLines) {
  const tokens = line.trim().split(/\s+/).filter((t) => !t.startsWith(":") && !t.startsWith("#") && !t.startsWith("@"));
  const missing = tokens.filter((t) => !tokenSet.has(t));
  if (missing.length) {
    console.error(`关键词 "${line}" 中 token 不在词表: ${missing.join(", ")}`);
    process.exit(1);
  }
}
console.log(`keywords.txt 校验通过（${kwLines.length} 个关键词）`);

const spotter = new sherpa_onnx.KeywordSpotter({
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
  maxActivePaths: 4,
  keywordsFile: KEYWORDS_FILE,
  keywordsScore: 2.0,
  keywordsThreshold: 0.25,
});

const files = fs
  .readdirSync(SAMPLES_DIR)
  .filter((f) => f.endsWith(".wav"))
  .sort();

const rows = [];
for (const file of files) {
  const expected = file.replace(/\.wav$/, "").split("_").pop();
  const wave = readWav16(path.join(SAMPLES_DIR, file));
  if (wave.sampleRate !== 16000) {
    throw new Error(`${file} 采样率 ${wave.sampleRate}，需 16000`);
  }
  const samples = new Float32Array(wave.samples.length + 8000); // 0.5s 静音尾
  samples.set(wave.samples, 0);

  const stream = spotter.createStream();
  let detectedAt = -1;
  let keyword = "";

  const t0 = performance.now();
  for (let i = 0; i < samples.length; i += 1600) {
    const chunk = samples.subarray(i, i + 1600);
    stream.acceptWaveform({ samples: chunk, sampleRate: 16000 });
    while (spotter.isReady(stream)) spotter.decode(stream);
    const r = spotter.getResult(stream);
    if (r && r.keyword) {
      keyword = r.keyword;
      detectedAt = i + chunk.length;
      break;
    }
  }
  const wallMs = Math.round(performance.now() - t0);
  const latencyMs = detectedAt > 0 ? Math.round((detectedAt / 16000) * 1000) : -1;

  rows.push({
    file,
    expected,
    keyword,
    ok: keyword.includes({ ba: "八", pa: "怕", ma: "妈" }[expected] ?? "?"),
    latencyMs,
    wallMs,
  });
  spotter.reset(stream);
}

console.table(rows);
const ok = rows.filter((r) => r.ok).length;
console.log(
  `KWS 准确率: ${ok}/${rows.length} = ${((ok / rows.length) * 100).toFixed(0)}%`,
);
