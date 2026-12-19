// Sound effects, synthesized live with Web Audio (no audio files to host or license).
// The host can also capture them as a separate "SFX" track for the edit.
import { audioCtx } from '../voice/levels.js';
import { safeStorage } from '../data/local.js';

let bus = null, recDest = null;
const ls = safeStorage('localStorage');
let enabled = (() => { try { return (ls && ls.getItem('gf.sfx')) !== 'off'; } catch { return true; } })();

export const sfxEnabled = () => enabled;
export function setSfxEnabled(v) { enabled = !!v; try { ls && ls.setItem('gf.sfx', v ? 'on' : 'off'); } catch { /* ignore */ } }

function out() {
  const ac = audioCtx();
  if (!ac) return null;
  if (!bus) {
    bus = ac.createGain();
    bus.gain.value = 0.5;
    bus.connect(ac.destination);
  }
  return ac;
}

// A MediaStream of every effect played from now on (for recording an SFX track).
export function sfxStream() {
  const ac = out();
  if (!ac) return null;
  if (!recDest) { recDest = ac.createMediaStreamDestination(); bus.connect(recDest); }
  return recDest.stream;
}

function tone(ac, { f = 440, f2, type = 'sine', t = 0, dur = 0.2, vol = 0.5, attack = 0.005 }) {
  const o = ac.createOscillator(), g = ac.createGain();
  const s = ac.currentTime + t;
  o.type = type;
  o.frequency.setValueAtTime(f, s);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + dur);
  g.gain.setValueAtTime(0.0001, s);
  g.gain.exponentialRampToValueAtTime(vol, s + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  o.connect(g); g.connect(bus);
  o.start(s); o.stop(s + dur + 0.05);
}

let noiseBuf = null;
function noise(ac, { t = 0, dur = 0.3, vol = 0.3, from = 800, to = 4000, q = 1, type = 'bandpass' }) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  const s = ac.currentTime + t;
  src.buffer = noiseBuf; src.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, s); f.frequency.exponentialRampToValueAtTime(to, s + dur);
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
  src.connect(f); f.connect(g); g.connect(bus);
  src.start(s); src.stop(s + dur + 0.05);
}

const SOUNDS = {
  ding(ac) { tone(ac, { f: 1318, type: 'triangle', dur: 0.5, vol: 0.5 }); tone(ac, { f: 1976, type: 'sine', t: 0.07, dur: 0.6, vol: 0.35 }); },
  buzz(ac) { tone(ac, { f: 150, type: 'sawtooth', dur: 0.45, vol: 0.32 }); tone(ac, { f: 156, type: 'square', dur: 0.45, vol: 0.18 }); },
  buzzer(ac) { tone(ac, { f: 880, type: 'square', dur: 0.12, vol: 0.25 }); tone(ac, { f: 660, type: 'square', t: 0.12, dur: 0.28, vol: 0.25 }); },
  pop(ac) { tone(ac, { f: 600, f2: 1300, type: 'sine', dur: 0.12, vol: 0.4 }); },
  tick(ac) { for (let i = 0; i < 3; i++) tone(ac, { f: 1800, type: 'square', t: i * 0.12, dur: 0.04, vol: 0.15 }); },
  whoosh(ac) { noise(ac, { dur: 0.5, vol: 0.35, from: 300, to: 5000, q: 0.8 }); },
  slot(ac) { for (let i = 0; i < 12; i++) tone(ac, { f: 900 + (i % 3) * 200, type: 'square', t: i * 0.07 + i * i * 0.002, dur: 0.035, vol: 0.12 }); tone(ac, { f: 1568, type: 'triangle', t: 1.05, dur: 0.35, vol: 0.4 }); },
  coin(ac) { tone(ac, { f: 988, type: 'square', dur: 0.08, vol: 0.2 }); tone(ac, { f: 1319, type: 'square', t: 0.08, dur: 0.3, vol: 0.2 }); },
  shield(ac) { tone(ac, { f: 520, f2: 260, type: 'triangle', dur: 0.5, vol: 0.4 }); noise(ac, { dur: 0.3, vol: 0.2, from: 3000, to: 1200, q: 6 }); },
  win(ac) { [523, 659, 784, 1047].forEach((f, i) => tone(ac, { f, type: 'triangle', t: i * 0.09, dur: 0.4, vol: 0.38 })); },
  fanfare(ac) {
    const n = [[523, 0, 0.16], [523, 0.16, 0.12], [523, 0.28, 0.12], [698, 0.42, 0.5], [784, 0.95, 0.2], [880, 1.15, 0.6]];
    for (const [f, t, d] of n) { tone(ac, { f, type: 'sawtooth', t, dur: d, vol: 0.18 }); tone(ac, { f: f / 2, type: 'triangle', t, dur: d, vol: 0.2 }); }
  },
  sad(ac) { [392, 370, 349, 294].forEach((f, i) => tone(ac, { f, f2: i === 3 ? 262 : undefined, type: 'sawtooth', t: i * 0.32, dur: i === 3 ? 0.9 : 0.3, vol: 0.18 })); },
  secret(ac) {
    [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(ac, { f, type: 'sine', t: i * 0.07, dur: 0.7, vol: 0.3 }));
    tone(ac, { f: 131, type: 'triangle', dur: 0.8, vol: 0.4 }); noise(ac, { t: 0.05, dur: 0.9, vol: 0.12, from: 6000, to: 9000, q: 2 });
  },
  drumroll(ac) { for (let i = 0; i < 26; i++) noise(ac, { t: i * 0.045, dur: 0.05, vol: 0.18 + i * 0.006, from: 200, to: 180, q: 0.7, type: 'lowpass' }); tone(ac, { f: 110, type: 'sine', t: 1.2, dur: 0.4, vol: 0.5 }); noise(ac, { t: 1.2, dur: 0.6, vol: 0.25, from: 6000, to: 3000, q: 0.5, type: 'highpass' }); },
  applause(ac) { for (let i = 0; i < 40; i++) noise(ac, { t: Math.random() * 1.6, dur: 0.06, vol: 0.12, from: 1500 + Math.random() * 2500, to: 1200, q: 1.5 }); }
};
export const SFX_NAMES = Object.keys(SOUNDS);

export function playSfx(name, force) {
  if (!enabled && !force) return;
  const ac = out();
  const fn = SOUNDS[name];
  if (!ac || !fn) return;
  try { fn(ac); } catch (e) { console.warn('sfx', e); }
}
