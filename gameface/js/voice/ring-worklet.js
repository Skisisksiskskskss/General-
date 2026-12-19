// Keeps the last N seconds of audio in memory so the host can replay any moment.
class RingProcessor extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    const secs = (opts.processorOptions && opts.processorOptions.seconds) || 45;
    this.size = Math.floor(sampleRate * secs);
    this.buf = new Float32Array(this.size);
    this.pos = 0;
    this.total = 0;
    this.port.onmessage = e => {
      const m = e.data;
      if (m.type !== 'clip') return;
      const want = Math.min(this.size, Math.floor(m.dur * sampleRate));
      const endBack = Math.floor(m.endAgo * sampleRate);
      const end = this.total - endBack;
      const start = Math.max(this.total - this.size, end - want);
      const n = Math.max(0, end - start);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = this.buf[(start + i) % this.size];
      this.port.postMessage({ type: 'clip', id: m.id, data: out, rate: sampleRate }, [out.buffer]);
    };
  }
  process(inputs) {
    const inp = inputs[0];
    if (inp && inp.length) {
      const ch0 = inp[0], ch1 = inp[1];
      for (let i = 0; i < ch0.length; i++) {
        this.buf[this.pos] = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
        this.pos = (this.pos + 1) % this.size;
      }
      this.total += ch0.length;
    }
    return true;
  }
}
registerProcessor('gf-ring', RingProcessor);
