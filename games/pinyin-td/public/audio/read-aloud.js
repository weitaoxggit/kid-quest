// 16 kHz mono, 40 ms per message. No microphone signal is sent to speakers.
class ReadAloud extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(640);
    this.offset = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel) {
      for (const sample of channel) {
        this.samples[this.offset++] = sample;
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
