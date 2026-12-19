// Host-side rolling recording of everyone (the mix the host hears) for secret-word replays.
import { audioCtx } from './levels.js';

export async function createRing(seconds = 45) {
  const ac = audioCtx();
  if (!ac || !ac.audioWorklet) throw new Error('AudioWorklet not available');
  await ac.audioWorklet.addModule(new URL('./ring-worklet.js', import.meta.url));
  const node = new AudioWorkletNode(ac, 'gf-ring', { numberOfInputs: 1, numberOfOutputs: 0, processorOptions: { seconds } });
  const mix = ac.createGain();
  mix.connect(node);
  const sources = new Map();
  const waits = new Map();
  let n = 0;
  node.port.onmessage = e => {
    const m = e.data;
    const w = waits.get(m.id);
    if (w) { waits.delete(m.id); w(m); }
  };
  return {
    mix,
    add(key, stream) {
      if (!stream || sources.has(key)) return;
      try { const s = ac.createMediaStreamSource(stream); s.connect(mix); sources.set(key, s); } catch (e) { console.warn('ring add', e); }
    },
    remove(key) { const s = sources.get(key); if (s) { try { s.disconnect(); } catch { /* ignore */ } sources.delete(key); } },
    // A WAV of `dur` seconds that ended `endAgo` seconds ago.
    clip(endAgo, dur) {
      const id = ++n;
      return new Promise(res => {
        waits.set(id, m => res(wav(m.data, m.rate)));
        node.port.postMessage({ type: 'clip', id, endAgo: Math.max(0, endAgo), dur });
      });
    },
    close() { for (const k of [...sources.keys()]) this.remove(k); try { mix.disconnect(); node.disconnect(); } catch { /* ignore */ } }
  };
}

// 16 kHz mono 16-bit WAV: small and plenty for checking who said what.
export function wav(data, rate, target = 16000) {
  const ratio = rate / target;
  const n = Math.floor(data.length / ratio);
  const pcm = new Int16Array(n);
  let peak = 0.0001;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  const gain = Math.min(8, 0.9 / peak);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio), b = Math.min(data.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += data[j];
    const v = Math.max(-1, Math.min(1, (s / Math.max(1, b - a)) * gain));
    pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  const buf = new ArrayBuffer(44 + pcm.byteLength);
  const dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + pcm.byteLength, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, target, true); dv.setUint32(28, target * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, 'data'); dv.setUint32(40, pcm.byteLength, true);
  new Int16Array(buf, 44).set(pcm);
  return new Blob([buf], { type: 'audio/wav' });
}
