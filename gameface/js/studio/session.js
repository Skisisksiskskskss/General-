// One studio session per episode: voice, recording, speech listening, the host engine.
// It lives outside the page components so clicking around the site mid-show doesn't
// drop the call.
import { createEngine } from './engine.js';
import { createMesh, iceServersFrom } from '../voice/mesh.js';
import { meterFor, levelHub, audioCtx } from '../voice/levels.js';
import { startRecording } from '../voice/recorder.js';
import { createListener, speechSupported } from './listener.js';
import { createRing } from '../voice/ring.js';
import { sfxStream, playSfx } from '../stage/sfx.js';
import { emoteFor } from '../avatar/anim.js';
import { GAMES } from '../games/index.js';
import { emitter, uid as newId, throttle } from '../lib/util.js';
import { toast } from '../ui/kit.js';

const sessions = new Map();
export const getSession = epId => sessions.get(epId) || null;
export const activeSessions = () => [...sessions.values()];

export async function joinSession({ backend, ep, me, show, demo, opts = {} }) {
  if (sessions.has(ep.id)) { const s = sessions.get(ep.id); s.setMe(me); return s; }
  const ev = emitter();
  const live = backend.live(ep.id);
  if (live.ready) await live.ready;
  const sessionId = newId(10);
  const S = {
    id: sessionId, ep, me, demo: !!demo, live, engine: null, mesh: null, stream: null, meter: null,
    pub: live.getState ? live.getState() : null, card: null, peers: [], muted: false,
    micState: 'off', speech: 'off', recording: null, tracks: [], clips: {}, detections: [], extras: {},
    offset: 0, ring: null, sfxRec: null, mixRec: null, listenOnly: !!opts.listenOnly
  };
  const changed = throttle(() => ev.emit('change'), 50);
  const offs = [];
  const roleOf = uid => (uid === ep.hostUid ? 'host' : (ep.playerUids || []).includes(uid) ? 'player' : uid === ep.sitOutUid ? 'sitout' : 'guest');
  S.role = () => roleOf(S.me.uid);
  const runsEngine = () => demo || S.me.uid === ep.hostUid;

  // ----- microphone -----
  async function openMic() {
    if (opts.noMic || S.listenOnly) { S.micState = 'skipped'; return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: opts.micId ? { exact: opts.micId } : undefined, echoCancellation: !opts.headphones, noiseSuppression: true, autoGainControl: true, channelCount: 1 }
      });
      S.stream = stream;
      S.meter = meterFor(stream);
      levelHub.setSource(S.me.uid, () => (S.muted ? 0 : S.meter()));
      S.micState = 'on';
    } catch (e) {
      S.micState = 'blocked';
      if (!demo) toast('Microphone blocked: ' + (e.message || e.name), 'bad', 6000);
    }
  }
  await openMic();

  // ----- presence + voice -----
  if (!demo) {
    live.presence.join({ uid: S.me.uid, session: sessionId, role: roleOf(S.me.uid), viewer: !!S.listenOnly });
    if (typeof RTCPeerConnection === 'function') {
      S.mesh = createMesh({ live, me: S.me.uid, session: sessionId, stream: S.stream, iceServers: iceServersFrom(show), listenOnly: S.listenOnly });
      offs.push(S.mesh.on('state', () => { S.peers = S.mesh.peers(); changed(); }));
      if (live.attachMesh) offs.push(live.attachMesh(S.mesh, { hostUid: ep.hostUid, me: S.me.uid }));
      offs.push(S.mesh.on('clock', (uid, off) => { if (uid === ep.hostUid) S.offset = off; }));
      offs.push(S.mesh.on('stream', (uid, stream) => { if (S.ring) S.ring.add(uid, stream); }));
      offs.push(S.mesh.on('autoplay-blocked', () => { S.needsClick = true; changed(); }));
      offs.push(S.mesh.on('data', (uid, m) => {
        if (m.k === 'tr' && S.engine) S.engine.input({ type: 'transcript', from: uid, text: m.text, final: m.final, t: m.t });
        if (m.k === 'stroke' && S.onStroke) S.onStroke(uid, m);
      }));
    }
  } else {
    live.presence.join({ uid: S.me.uid, session: sessionId, role: 'demo' });
  }

  // ----- engine (host, or the demo tab) -----
  if (runsEngine()) {
    const priv = opts.priv || (await backend.getPrivate(ep.id)) || {};
    S.engine = createEngine({ backend, ep, priv, show, demo: demo ? (opts.autopilot ? 'auto' : 'demo') : null });
    S.pub = S.engine.state.pub;
    offs.push(S.engine.sub(st => {
      S.pub = st.pub;
      S.priv = st.priv;
      S.card = st.cards[S.me.uid] || null;
      onDetections(st.priv.detections || []);
      changed();
    }));
    S.priv = S.engine.state.priv;
    S.card = S.engine.state.cards[S.me.uid] || null;
    if (S.engine.restored) toast('Picked up where the show left off', 'info');
    if (!demo || S.stream) {
      try {
        S.ring = await createRing(45);
        if (S.stream) S.ring.add(S.me.uid, S.stream);
        for (const r of S.mesh ? S.mesh.streams() : []) S.ring.add(r.uid, r.stream);
      } catch (e) { console.warn('replay buffer unavailable', e); }
    }
  }

  // ----- following the live state (players, and the host's own card) -----
  offs.push(live.watchState(p => {
    if (!p || S.engine) return;
    const prevFx = S.pub?.fx;
    S.pub = p;
    if (prevFx !== p.fx) handleFx(p.fx || []);
    changed();
  }));
  offs.push(live.watchCard(S.me.uid, c => { if (!S.engine) { S.card = c; changed(); } }));

  // Toasts meant for me, emotes, sounds.
  const seenFx = new Set((S.pub?.fx || []).map(f => f.id));
  function handleFx(list) {
    for (const f of list) {
      if (seenFx.has(f.id)) continue;
      seenFx.add(f.id);
      if (Date.now() - (f.at || 0) > 8000) continue;
      if (f.sfx) playSfx(f.sfx);
      if (f.kind === 'toast' && (!f.to || f.to === S.me.uid)) toast(f.text, 'info');
      if (f.kind === 'emote' && f.uid !== S.me.uid) emoteFor(f.uid, f.name);
      if (f.kind === 'points') emoteFor(f.uid, f.n > 0 ? 'celebrate' : 'sad');
      if (f.kind === 'secret') emoteFor(f.uid, 'hype');
    }
  }
  if (S.engine) offs.push(S.engine.sub(st => handleFx(st.pub.fx || [])));

  // ----- sending inputs -----
  S.t = () => (S.pub?.startedAt ? Date.now() + (S.engine ? 0 : S.offset) - S.pub.startedAt : 0);
  S.send = (input) => {
    const msg = { ...input, from: S.me.uid, t: S.t() };
    if (S.engine) S.engine.input({ ...msg, id: newId(8) });
    else live.sendInput(msg);
  };
  S.game = (input) => S.send({ type: 'game', ...input });
  S.act = a => { if (S.engine) S.engine.act(a); };
  S.emote = name => { emoteFor(S.me.uid, name); S.send({ type: 'emote', name }); };
  S.buy = (item, target, balance, targetName) => S.send({ type: 'buy', item, target, balance, targetName });

  // ----- speech: listen to my own mic, tell the host -----
  const sendFinal = [];
  const flushFinals = throttle(() => {
    if (!sendFinal.length) return;
    const text = sendFinal.splice(0).join(' ');
    live.sendInput({ type: 'transcript', text, final: true, from: S.me.uid, t: S.t() });
  }, 2500);
  let lastInterim = 0;
  function onText(text, final) {
    if (S.muted || !S.pub || S.pub.phase !== 'live') return;
    if (demo && Date.now() < (S.botSpeakingUntil || 0)) return;   // that was probably a bot on your speakers
    const t = S.t();
    S.lastHeard = { text, final, at: Date.now() };
    if (S.engine) { S.engine.input({ type: 'transcript', from: S.me.uid, text, final, t }); changed(); return; }
    if (S.mesh && S.mesh.hasChannel(ep.hostUid)) {
      if (!final && Date.now() - lastInterim < 350) return;
      lastInterim = Date.now();
      S.mesh.sendTo(ep.hostUid, { k: 'tr', text, final, t });
    } else if (final) { sendFinal.push(text); flushFinals(); }
    changed();
  }
  S.listener = createListener({ onText, onState: st => { S.speech = st; changed(); } });
  S.canListen = speechSupported() && !!S.stream && (demo || roleOf(S.me.uid) !== 'guest');
  if (S.canListen && listenPref()) S.listener.start();
  // Each person can switch their own secret-word listening off (it sends audio to the browser's speech service).
  S.setListening = on => {
    try { localStorage.setItem('gf.listen', on ? '1' : '0'); } catch { /* private mode */ }
    if (on && S.canListen) S.listener.start(); else S.listener.stop();
    changed();
  };

  // ----- recording follows the host's REC switch -----
  async function syncRecording() {
    const on = !!S.pub?.rec?.on && S.pub.phase !== 'ended';
    if (on && !S.recording && S.stream && !demo) {
      const t0 = S.t();
      try {
        S.recording = await startRecording(S.stream, { epId: ep.id, uid: S.me.uid, name: S.me.name, t0 });
        S.recording.t0 = t0;
        S.send({ type: 'track', t0 });
        if (S.engine) {
          const sfx = sfxStream();
          if (sfx) { S.sfxRec = await startRecording(sfx, { epId: ep.id, uid: 'sfx', name: 'sfx', t0 }); S.sfxRec.t0 = t0; }
          if (S.ring && S.ring.mix) {
            const dest = audioCtx().createMediaStreamDestination();
            S.ring.mix.connect(dest);
            S.mixRec = await startRecording(dest.stream, { epId: ep.id, uid: 'mix', name: 'backup-mix', t0 });
            S.mixRec.t0 = t0;
          }
        }
        toast('Recording your mic locally', 'good');
      } catch (e) { toast('Recording failed to start: ' + (e.message || e), 'bad', 6000); }
      changed();
    }
    if ((!on || S.pub?.phase === 'ended') && S.recording && !S.stopping) await S.stopRecording();
  }
  // Single-flight: ending the show and pressing Save can both ask for a stop at the same moment.
  S.stopRecording = () => {
    if (!S.recording) return Promise.resolve();
    if (S.stopPromise) return S.stopPromise;
    S.stopping = true;
    S.stopPromise = (async () => {
      const take = S.recording, sfx = S.sfxRec, mix = S.mixRec;
      try {
        const out = [{ who: S.me.name, uid: S.me.uid, blob: await take.stop(), t0: take.t0 }];
        if (sfx) out.push({ who: 'SFX', uid: 'sfx', blob: await sfx.stop(), t0: sfx.t0 });
        if (mix) out.push({ who: 'Backup mix', uid: 'mix', blob: await mix.stop(), t0: mix.t0 });
        S.tracks = [...S.tracks, ...out];
      } finally {
        S.recording = null; S.sfxRec = null; S.mixRec = null; S.stopping = false; S.stopPromise = null;
        changed();
      }
    })();
    return S.stopPromise;
  };
  offs.push(ev.on('change', () => { syncRecording(); }));

  // ----- secret-word replay clips (host) -----
  const known = new Set();
  function onDetections(list) {
    for (const d of list) {
      if (known.has(d.id)) continue;
      known.add(d.id);
      if (d.status === 'host') { toast('You might have said the secret word!', 'bad', 6000); playSfx('buzz'); }
      else if (d.status === 'new') playSfx('secret');
      if (S.ring && S.pub?.startedAt && (!demo || d.uid === S.me.uid)) {
        const endWall = S.pub.startedAt + d.t + 2500;
        const wait = Math.max(0, endWall - Date.now()) + 200;
        setTimeout(async () => {
          try {
            const blob = await S.ring.clip((Date.now() - endWall) / 1000, 9);
            S.clips = { ...S.clips, [d.id]: URL.createObjectURL(blob) };
            changed();
          } catch (e) { console.warn('clip', e); }
        }, wait);
      }
    }
  }

  // ----- stage window on this computer: send voice levels and host-only extras -----
  let bc = null;
  try { bc = new BroadcastChannel('gf-stage-' + ep.id); } catch { /* not available */ }
  const levelI = setInterval(() => {
    if (!bc) return;
    bc.postMessage({ type: 'levels', v: levelHub.snapshot() });
  }, 33);
  let lastPub = null;
  const relayPub = throttle(() => { if (bc && S.pub && S.pub !== lastPub) { lastPub = S.pub; bc.postMessage({ type: 'pub', pub: S.pub }); } }, 60);
  offs.push(ev.on('change', relayPub));
  const extrasI = setInterval(() => {
    if (!S.engine || !bc) return;
    const g = GAMES[S.pub?.game?.type];
    const answer = S.pub?.tiebreak ? (S.engine.state.priv.tiebreak?.a || null) : g && g.answerFor ? g.answerFor(S.pub, S.engine.state.priv) : null;
    const extras = { answer };
    if (JSON.stringify(extras) !== JSON.stringify(S.extras)) { S.extras = extras; changed(); }
    bc.postMessage({ type: 'extras', extras });
  }, 500);

  // ----- controls -----
  S.setMuted = m => {
    S.muted = !!m;
    if (S.stream) for (const t of S.stream.getAudioTracks()) t.enabled = !m;
    changed();
  };
  S.setMe = m => {
    if (S.me && S.me.uid !== m.uid) levelHub.clear(S.me.uid);
    S.me = m;
    S.card = S.engine ? S.engine.state.cards[m.uid] || null : null;
    if (demo) live.presence.join({ uid: m.uid, session: sessionId, role: 'demo' });
    if (S.stream) levelHub.setSource(m.uid, () => (S.muted ? 0 : S.meter()));
    changed();
  };
  S.on = ev.on;
  S.resumeAudio = () => { audioCtx(); S.mesh && S.mesh.resumeAudio(); S.needsClick = false; changed(); };
  S.leave = async () => {
    if (S.recording) await S.stopRecording();
    sessions.delete(ep.id);
    clearInterval(levelI); clearInterval(extrasI);
    for (const off of offs) { try { off && off(); } catch { /* ignore */ } }
    S.listener && S.listener.stop();
    S.mesh && S.mesh.close();
    S.ring && S.ring.close();
    S.engine && S.engine.destroy();
    S.bots && S.bots.stop();
    if (S.stream) S.stream.getTracks().forEach(t => t.stop());
    levelHub.clear(S.me.uid);
    live.presence.leave();
    bc && bc.close();
    ev.emit('change');
  };
  sessions.set(ep.id, S);
  return S;
}

// Recover a session's tracks object for downloads with readable names.
export function listenPref() {
  try { return localStorage.getItem('gf.listen') !== '0'; } catch { return true; }
}

export function trackFileName(show, ep, tr) {
  const ext = (tr.blob && tr.blob.type || '').includes('ogg') ? 'ogg' : (tr.blob && tr.blob.type || '').includes('mp4') ? 'm4a' : 'webm';
  return `${(show?.name || 'gameface').replace(/[^a-z0-9]+/gi, '-')}-ep${ep.number}-${String(tr.who).replace(/[^a-z0-9]+/gi, '-')}-starts-at-${(tr.t0 / 1000).toFixed(2)}s.${ext}`;
}
