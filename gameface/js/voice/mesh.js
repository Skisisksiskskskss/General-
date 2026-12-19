// Voice chat: every pair of people in the studio gets a direct WebRTC connection
// (fine for 4–6 people). Signalling goes through the backend's live room.
// A data channel rides along for fast messages: transcripts to the host, emotes,
// drawing strokes, clock sync.
import { meterFor, levelHub, audioCtx } from './levels.js';
import { emitter, uid as newId } from '../lib/util.js';

export function iceServersFrom(show) {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const t = show?.turn;
  if (t && t.urls) {
    list.push({ urls: String(t.urls).split(/[\s,]+/).filter(Boolean), username: t.username || undefined, credential: t.credential || undefined });
  }
  return list;
}

export function createMesh({ live, me, session, stream, iceServers, listenOnly = false }) {
  const ev = emitter();
  const peers = new Map();        // remote session -> peer
  let closed = false;
  let others = [];

  function audioEl(stream, uid) {
    const a = document.createElement('audio');
    a.autoplay = true; a.playsInline = true; a.srcObject = stream; a.dataset.uid = uid;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.play().catch(() => ev.emit('autoplay-blocked'));
    return a;
  }

  function makePeer(remote) {
    const initiator = session < remote.session;
    const pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
    const p = { pc, uid: remote.uid, session: remote.session, initiator, dc: null, el: null, meter: null, state: 'new', queue: [], made: Date.now() };
    peers.set(remote.session, p);
    if (stream && !listenOnly) for (const tr of stream.getAudioTracks()) pc.addTrack(tr, stream);
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = e => { if (e.candidate) send(remote, { type: 'ice', cand: e.candidate.toJSON() }); };
    pc.ontrack = e => {
      const s = e.streams[0] || new MediaStream([e.track]);
      if (p.el) { p.el.srcObject = s; } else p.el = audioEl(s, remote.uid);
      p.meter && p.meter.disconnect && p.meter.disconnect();
      p.meter = meterFor(s);
      levelHub.setSource(remote.uid, p.meter);
      p.stream = s;
      ev.emit('stream', remote.uid, s);
    };
    pc.onconnectionstatechange = () => {
      p.state = pc.connectionState;
      ev.emit('state');
      if (pc.connectionState === 'failed') {
        drop(remote.session);
        setTimeout(() => reconcile(others), 1500);
      }
    };
    const wire = dc => {
      p.dc = dc;
      dc.onopen = () => { ev.emit('state'); for (const m of p.queue.splice(0)) dc.send(m); ev.emit('open', p.uid); };
      dc.onclose = () => ev.emit('state');
      dc.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } handleData(p, m); };
    };
    if (initiator) {
      wire(pc.createDataChannel('gf', { ordered: true }));
      pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => send(remote, { type: 'offer', sdp: pc.localDescription.toJSON() })).catch(err => console.warn('offer', err));
    } else pc.ondatachannel = e => wire(e.channel);
    return p;
  }

  function handleData(p, m) {
    if (m.k === 'ping') { sendTo(p, { k: 'pong', t: m.t, ht: Date.now() }); return; }
    if (m.k === 'pong') {
      const rtt = Date.now() - m.t;
      p.rtt = rtt;
      p.offset = m.ht + rtt / 2 - Date.now();     // their clock minus mine
      ev.emit('clock', p.uid, p.offset, rtt);
      return;
    }
    ev.emit('data', p.uid, m);
  }

  function sendTo(p, m) {
    const s = JSON.stringify(m);
    if (p.dc && p.dc.readyState === 'open') { try { p.dc.send(s); } catch { /* closing */ } }
    else if (p.queue.length < 50) p.queue.push(s);
  }

  function send(remote, msg) {
    live.signal({ ...msg, to: remote.session, toUid: remote.uid, from: session, fromUid: me, id: newId(8) });
  }

  function drop(sess) {
    const p = peers.get(sess);
    if (!p) return;
    peers.delete(sess);
    try { p.pc.close(); } catch { /* ignore */ }
    if (p.el) { p.el.srcObject = null; p.el.remove(); }
    p.meter && p.meter.disconnect && p.meter.disconnect();
    if (![...peers.values()].some(x => x.uid === p.uid)) levelHub.clear(p.uid);
    ev.emit('state');
  }

  function reconcile(list) {
    if (closed) return;
    others = list.filter(x => x.session !== session && x.uid !== me && !x.viewer);
    const want = new Set(others.map(x => x.session));
    for (const s of [...peers.keys()]) if (!want.has(s)) drop(s);
    for (const r of others) if (!peers.has(r.session) && session < r.session) makePeer(r);   // the other side waits for our offer
    ev.emit('state');
  }

  const offSig = live.onSignal(async msg => {
    if (closed || !msg || msg.to !== session) return;
    let p = peers.get(msg.from);
    try {
      if (msg.type === 'offer') {
        if (p && p.initiator) return;
        if (p) drop(msg.from);
        p = makePeer({ uid: msg.fromUid, session: msg.from });
        await p.pc.setRemoteDescription(msg.sdp);
        const ans = await p.pc.createAnswer();
        await p.pc.setLocalDescription(ans);
        send({ uid: msg.fromUid, session: msg.from }, { type: 'answer', sdp: p.pc.localDescription.toJSON() });
        for (const c of p.pending || []) await p.pc.addIceCandidate(c).catch(() => {});
        p.pending = [];
      } else if (msg.type === 'answer' && p && p.initiator) {
        await p.pc.setRemoteDescription(msg.sdp);
        for (const c of p.pending || []) await p.pc.addIceCandidate(c).catch(() => {});
        p.pending = [];
      } else if (msg.type === 'ice' && p) {
        if (p.pc.remoteDescription) await p.pc.addIceCandidate(msg.cand).catch(() => {});
        else (p.pending = p.pending || []).push(msg.cand);
      }
    } catch (e) { console.warn('signal', e); }
  });
  const offPres = live.presence.watch(list => reconcile(list));
  const pingI = setInterval(() => {
    for (const p of peers.values()) {
      sendTo(p, { k: 'ping', t: Date.now() });
      // An offer that never got answered (the other side wasn't listening yet): try again.
      if (p.initiator && !p.pc.remoteDescription && Date.now() - p.made > 12000) { drop(p.session); reconcile(others); }
    }
  }, 4000);

  return {
    on: ev.on,
    peers: () => [...peers.values()].map(p => ({ uid: p.uid, session: p.session, state: p.state, dc: p.dc?.readyState || 'none', rtt: p.rtt ?? null })),
    sendTo(uid, m) { let ok = false; for (const p of peers.values()) if (p.uid === uid && p.dc?.readyState === 'open') { sendTo(p, m); ok = true; } return ok; },
    broadcast(m) { for (const p of peers.values()) sendTo(p, m); },
    hasChannel(uid) { return [...peers.values()].some(p => p.uid === uid && p.dc?.readyState === 'open'); },
    offsetTo(uid) { const p = [...peers.values()].find(x => x.uid === uid && x.offset != null); return p ? p.offset : 0; },
    streams() { return [...peers.values()].filter(p => p.stream).map(p => ({ uid: p.uid, stream: p.stream })); },
    setVolume(uid, v) { for (const p of peers.values()) if (p.uid === uid && p.el) p.el.volume = v; },
    resumeAudio() { audioCtx(); for (const p of peers.values()) p.el && p.el.play().catch(() => {}); },
    close() {
      closed = true;
      offSig && offSig(); offPres && offPres(); clearInterval(pingI);
      for (const s of [...peers.keys()]) drop(s);
    }
  };
}
