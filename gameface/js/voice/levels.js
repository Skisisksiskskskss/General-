// Voice levels (0..1) per person. Avatars read these every frame.
// Sources: the local mic, remote WebRTC streams, demo bots, or the studio window
// relaying levels to the stage window.
const values = new Map();
const sources = new Map();

export const levelHub = {
  get(uid) {
    const fn = sources.get(uid);
    if (fn) { try { return fn(); } catch { return 0; } }
    return values.get(uid) || 0;
  },
  set(uid, v) { values.set(uid, v); },
  setSource(uid, fn) { if (fn) sources.set(uid, fn); else sources.delete(uid); },
  clear(uid) { values.delete(uid); sources.delete(uid); },
  snapshot() {
    const out = {};
    for (const k of new Set([...values.keys(), ...sources.keys()])) out[k] = +this.get(k).toFixed(3);
    return out;
  }
};

let ctx = null;
export function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// Reads a MediaStream's loudness. Returns a function giving 0..1.
export function meterFor(stream) {
  const ac = audioCtx();
  if (!ac || !stream || !stream.getAudioTracks().length) return () => 0;
  const src = ac.createMediaStreamSource(stream);
  const an = ac.createAnalyser();
  an.fftSize = 1024;
  an.smoothingTimeConstant = 0.3;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  let lastT = 0, lastV = 0, floor = 0.006;
  const fn = () => {
    const now = performance.now();
    if (now - lastT < 15) return lastV;
    lastT = now;
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    // Track the noise floor slowly so room hum doesn't make mouths flap.
    floor = rms < floor ? floor * 0.95 + rms * 0.05 : floor * 0.9995 + rms * 0.0005;
    const v = Math.max(0, rms - floor * 1.6);
    lastV = Math.min(1, Math.pow(v * 9, 0.75));
    return lastV;
  };
  fn.disconnect = () => { try { src.disconnect(); an.disconnect(); } catch { /* already gone */ } };
  return fn;
}
