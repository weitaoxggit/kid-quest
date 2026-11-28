import fs from "node:fs";
import path from "node:path";
import sherpa_onnx from "sherpa-onnx-node";

const MODEL_DIR = path.resolve("models/sherpa-onnx-kws-zipformer-wenetspeech-3.3M-2024-01-01");
const f = (n) => path.join(MODEL_DIR, n);

console.log("step0: import ok", typeof sherpa_onnx.KeywordSpotter);

let spotter;
try {
  spotter = new sherpa_onnx.KeywordSpotter({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      transducer: {
        encoder: f("encoder-epoch-99-avg-1-chunk-16-left-64.onnx"),
        decoder: f("decoder-epoch-99-avg-1-chunk-16-left-64.onnx"),
        joiner: f("joiner-epoch-99-avg-1-chunk-16-left-64.onnx"),
      },
      tokens: f("tokens.txt"),
      numThreads: 1,
      provider: "cpu",
      debug: 1,
    },
    maxActivePaths: 4,
    keywordsFile: process.argv[2] ? path.resolve(process.argv[2]) : f("keywords.txt"),
    keywordsScore: 1.0,
    keywordsThreshold: 0.25,
  });
  console.log("step1: spotter created");
} catch (e) {
  console.error("create failed:", e);
  process.exit(1);
}

const stream = spotter.createStream();
console.log("step2: stream created");

const wav = sherpa_onnx.readWave(f("test_wavs/0.wav"));
console.log("step3: wav loaded", wav.sampleRate, wav.samples.length);

const samples = wav.samples;
for (let i = 0; i < samples.length; i += 1600) {
  const chunk = samples.subarray(i, i + 1600);
  stream.acceptWaveform({ samples: chunk, sampleRate: wav.sampleRate });
  while (spotter.isReady(stream)) spotter.decode(stream);
  const r = spotter.getResult(stream);
  if (i % 32000 === 0) console.log("progress", i, JSON.stringify(r));
  if (r && r.keyword) {
    console.log("DETECTED:", JSON.stringify(r));
    break;
  }
}
console.log("done");
