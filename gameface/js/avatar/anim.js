// One animation loop for every avatar on screen: idle motion, blinking,
// looking around, a mouth that follows the person's real voice level, and emotes.
import { avatarSVG } from './render.js';
import { normalizeAvatar } from './schema.js';
import { html, useRef, useLayoutEffect, useEffect } from '../lib/html.js';
import { emitter, clamp, lerp } from '../lib/util.js';
import { levelHub } from '../voice/levels.js';

const live = new Set();
let raf = 0;
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const avatarBus = emitter();          // avatarBus.emit('emote', uid, name)
export const EMOTES = [
  ['celebrate', 'Celebrate'], ['laugh', 'Laugh'], ['shock', 'Gasp'], ['wave', 'Wave'],
  ['think', 'Hmm'], ['sad', 'Aww'], ['hype', 'Hype']
];
const DUR = { celebrate: 1500, laugh: 1700, shock: 1000, wave: 1600, think: 2200, sad: 2000, hype: 1400 };

function loop() {
  raf = 0;
  const now = performance.now();
  const t = now / 1000;
  for (const inst of live) {
    if (!inst.el.isConnected) { if (++inst.gone > 120) live.delete(inst); continue; }
    inst.gone = 0;
    frame(inst, now, t);
  }
  if (live.size) raf = requestAnimationFrame(loop);
}
function kick() { if (!raf && live.size) raf = requestAnimationFrame(loop); }

function setT(el, key, v, inst) {
  if (!el) return;
  if (inst.cache[key] !== v) { inst.cache[key] = v; el.setAttribute('transform', v); }
}

function frame(inst, now, t) {
  const a = inst.cfg, q = inst.q, ph = inst.phase;
  if (!q.root) return;
  // Voice level -> mouth.
  let raw = 0;
  if (inst.levelFn) raw = inst.levelFn();
  else if (inst.uid) raw = levelHub.get(inst.uid);
  raw = clamp(raw || 0, 0, 1);
  inst.sl = raw > inst.sl ? lerp(inst.sl, raw, 0.6) : lerp(inst.sl, raw, 0.2);
  const talk = clamp((inst.sl - 0.045) * 1.9, 0, 1);
  let open = talk ? talk * (0.6 + 0.4 * Math.abs(Math.sin(t * 16 + ph))) : 0;

  let rootY = 0, rootRot = 0, sx = 1, sy = 1, headY = 0, headRot = 0, armL = 0, armR = 0;
  let eyeScale = 1, blink = 1, joy = false, oh = false;
  const still = reduced || inst.still;

  if (!still) {
    switch (a.idle) {
      case 'bob': headY += Math.sin(t * 2.2 + ph) * 2.2; sy += Math.sin(t * 2.2 + ph) * 0.012; break;
      case 'sway': headRot += Math.sin(t * 1.5 + ph) * 3; rootRot += Math.sin(t * 1.5 + ph) * 1.6; break;
      case 'bounce': { const b = Math.abs(Math.sin(t * 2.8 + ph)); rootY -= b * 5; sy += (0.5 - b) * 0.05; sx -= (0.5 - b) * 0.03; break; }
      case 'float': rootY += Math.sin(t * 1.7 + ph) * 5 - 5; break;
    }
    if (open > 0) {
      if (a.talk === 'wobble') headRot += Math.sin(t * 13 + ph) * 4.5 * talk;
      else if (a.talk === 'pop') { rootY -= open * 6; sy += open * 0.045; sx -= open * 0.03; }
      else headY -= open * 3;
    }
  } else if (open > 0) headY -= open * 1.5;

  // Blink and glance around.
  if (now >= inst.blinkAt) { inst.blinkStart = now; inst.blinkAt = now + 2000 + Math.random() * 4200; }
  const bt = (now - inst.blinkStart) / 150;
  if (bt >= 0 && bt < 1) blink = 1 - Math.sin(bt * Math.PI) * 0.93;
  if (now >= inst.lookAt) {
    inst.lookTo = Math.random() < 0.45 ? [0, 0] : [(Math.random() * 2 - 1) * 3.2, (Math.random() * 2 - 1) * 2];
    inst.lookAt = now + 1200 + Math.random() * 3200;
  }
  inst.look[0] = lerp(inst.look[0], inst.lookTo[0], 0.12);
  inst.look[1] = lerp(inst.look[1], inst.lookTo[1], 0.12);
  let lookX = inst.look[0], lookY = inst.look[1];

  // Emotes override the idle pose.
  const e = inst.emote;
  if (e) {
    const p = (now - e.start) / e.dur;
    if (p >= 1) inst.emote = null;
    else {
      const env = Math.sin(Math.min(1, p * 4) * Math.PI / 2) * (p > 0.8 ? (1 - p) / 0.2 : 1);
      const jump = (h, n) => still ? 0 : -Math.abs(Math.sin(p * Math.PI * n)) * h * (1 - p * 0.3);
      switch (e.name) {
        case 'celebrate':
          rootY += jump(34, 3); armL = 150 * env; armR = -150 * env; joy = true; open = Math.max(open, 0.75 * env); break;
        case 'hype':
          rootY += jump(16, 6); armL = (110 + Math.sin(t * 22) * 30) * env; armR = -(110 + Math.cos(t * 22) * 30) * env; joy = true; break;
        case 'laugh':
          if (!still) headRot += Math.sin(t * 38) * 6 * env;
          sy += Math.sin(t * 30) * 0.03 * env; joy = true; open = Math.max(open, (0.45 + 0.5 * Math.abs(Math.sin(t * 19))) * env); break;
        case 'shock':
          rootY += p < 0.3 && !still ? -Math.sin(p / 0.3 * Math.PI) * 20 : 0; eyeScale = 1 + 0.3 * env; oh = env > 0.2;
          armL = 60 * env; armR = -60 * env; break;
        case 'wave':
          armR = (-140 + Math.sin(t * 13) * 24) * env; joy = p > 0.15 && p < 0.85; break;
        case 'think':
          lookX = 3 * env; lookY = -3 * env; headRot += 7 * env; armR = -95 * env; break;
        case 'sad':
          headY += 6 * env; headRot -= 6 * env; lookY = 3 * env; sy -= 0.04 * env; sx += 0.03 * env; break;
      }
    }
  }

  const hb = inst.hb;
  setT(q.root, 'r', inst.face ? `translate(0 ${(rootY * 0.25).toFixed(2)})` : `translate(0 ${rootY.toFixed(2)}) rotate(${rootRot.toFixed(2)} 100 228)`, inst);
  setT(q.body, 'b', `translate(100 228) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-100 -228)`, inst);
  setT(q.head, 'h', `translate(0 ${headY.toFixed(2)}) rotate(${headRot.toFixed(2)} 100 ${hb})`, inst);
  if (q.eyes) setT(q.eyes, 'e', `translate(100 ${inst.ey}) scale(${eyeScale.toFixed(3)} ${(eyeScale * blink).toFixed(3)}) translate(-100 -${inst.ey})`, inst);
  if (q.pupils) setT(q.pupils, 'p', `translate(${lookX.toFixed(2)} ${lookY.toFixed(2)})`, inst);
  if (q.armL) setT(q.armL, 'al', `rotate(${armL.toFixed(1)})`, inst);
  if (q.armR) setT(q.armR, 'ar', `rotate(${armR.toFixed(1)})`, inst);
  if (q.shadow) setT(q.shadow, 's', `translate(100 236) scale(${(1 + rootY / 110).toFixed(3)} 1) translate(-100 -236)`, inst);
  if (q.joy) {
    const showJoy = joy ? '' : 'none';
    if (inst.cache.j !== showJoy) { inst.cache.j = showJoy; q.joy.style.display = showJoy; q.eyes.style.display = joy ? 'none' : ''; }
  }
  const talkOn = open > 0.08 || oh;
  const td = talkOn ? '' : 'none';
  if (inst.cache.t !== td) { inst.cache.t = td; q.talk.style.display = td; q.mouth.style.display = talkOn ? 'none' : ''; }
  if (talkOn) {
    const ry = oh ? 9 : 2.5 + open * 13, rx = oh ? 8 : 12.5 + open * 3.5;
    q.talkM.setAttribute('ry', ry.toFixed(1)); q.talkM.setAttribute('rx', rx.toFixed(1));
    q.talkT.setAttribute('cy', (inst.my + 3 + ry * 0.48).toFixed(1));
    q.talkT.setAttribute('ry', Math.max(0.8, ry * 0.42).toFixed(1));
    q.talkT.setAttribute('rx', (rx * 0.58).toFixed(1));
  }
}

function build(inst) {
  inst.el.innerHTML = avatarSVG(inst.cfg, { title: inst.title, face: inst.face });
  const svg = inst.el.querySelector('svg');
  const $ = s => svg.querySelector(s);
  inst.q = {
    root: $('.av-root'), body: $('.av-body'), head: $('.av-head'), eyes: $('.av-eyes'), pupils: $('.av-pupils'),
    joy: $('.av-joy'), mouth: $('.av-mouth'), talk: $('.av-talk'), talkM: $('.av-talk-m'), talkT: $('.av-talk-t'),
    armL: $('.av-arm-l'), armR: $('.av-arm-r'), shadow: $('.av-shadow')
  };
  inst.hb = +svg.dataset.hb;
  inst.ey = +(inst.q.eyes?.dataset.ey || 86);
  inst.my = +(inst.q.mouth?.dataset.my || 122);
  inst.cache = {};
}

export function mountAvatar(el, cfg, opts = {}) {
  const inst = {
    el, cfg: normalizeAvatar(cfg), uid: opts.uid || null, levelFn: opts.level || null, title: opts.title || '',
    still: !!opts.still, face: !!opts.face, phase: Math.random() * 10, sl: 0, gone: 0,
    blinkAt: performance.now() + 500 + Math.random() * 3000, blinkStart: -1e9,
    lookAt: 0, look: [0, 0], lookTo: [0, 0], emote: null
  };
  build(inst);
  live.add(inst);
  const off = avatarBus.on('emote', (who, name) => { if (who && who === inst.uid) handle.emote(name); });
  const handle = {
    update(next) { inst.cfg = normalizeAvatar(next); build(inst); },
    setUid(u) { inst.uid = u; },
    setLevel(fn) { inst.levelFn = fn || null; },
    setStill(v) { inst.still = !!v; },
    emote(name) { if (DUR[name]) inst.emote = { name, start: performance.now(), dur: DUR[name] }; kick(); },
    destroy() { off(); live.delete(inst); }
  };
  kick();
  return handle;
}

// Preact wrapper. Pass uid so the avatar talks whenever that person talks,
// and reacts to emotes sent to them anywhere in the app.
export function Avatar({ cfg, uid, size = 120, level, still, title, class: cls = '', emote, emoteKey, face }) {
  const ref = useRef(null), h = useRef(null);
  const key = JSON.stringify(cfg || {});
  useLayoutEffect(() => {
    h.current = mountAvatar(ref.current, cfg, { uid, level, still, title, face });
    return () => h.current && h.current.destroy();
  }, []);
  useEffect(() => { h.current && h.current.update(cfg); }, [key]);
  useEffect(() => { h.current && h.current.setUid(uid); }, [uid]);
  useEffect(() => { h.current && h.current.setLevel(level); }, [level]);
  useEffect(() => { h.current && h.current.setStill(still); }, [still]);
  useEffect(() => { if (emote && h.current) h.current.emote(emote); }, [emote, emoteKey]);
  const w = typeof size === 'number' ? size + 'px' : size;
  return html`<div ref=${ref} class=${'avatar ' + cls} style=${`width:${w};aspect-ratio:${face ? '1' : '200/256'}`} aria-label=${title || 'avatar'}></div>`;
}

export function emoteFor(uid, name) { avatarBus.emit('emote', uid, name); }
