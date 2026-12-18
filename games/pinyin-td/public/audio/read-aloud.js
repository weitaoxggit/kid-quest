// 16 kHz mono, 40 ms per message. No microphone signal is sent to speakers.
class ReadAloud extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(640);
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.offset = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel) {
      for (const sample of channel) {
        // 浏览器的原生音频上下文通常是 44.1 或 48 kHz。按实际采样率输出 16 kHz。
        this.sum += sample;
        this.count++;
        this.phase += 16000;
        if (this.phase < sampleRate) continue;
        this.phase -= sampleRate;
        this.samples[this.offset++] = this.sum / this.count;
        this.sum = 0;
        this.count = 0;
        if (this.offset === this.samples.length) {
          this.port.postMessage(this.samples);
          this.offset = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('read-aloud', ReadAloud);
