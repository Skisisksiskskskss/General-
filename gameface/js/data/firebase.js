// The real backend: Google sign-in and Firestore. The free Spark plan is plenty for five
// people. Data: show/main (settings), members/{uid}, episodes/{id}, ledger/{id},
// priv/{episodeId} (host-only: secret word, game content, crash backup) and
// live/{episodeId} (studio room: state backup, cards, inputs, voice signalling, presence).
//
// During a show the live traffic goes over the WebRTC data channels between the five
// browsers. Firestore only carries the voice-chat handshake, presence, and a state backup
// every few seconds, which keeps an episode far inside the free quota.
import { initializeApp } from '../../vendor/firebase/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, onAuthStateChanged, connectAuthEmulator,
  signInWithCredential
} from '../../vendor/firebase/firebase-auth.js';
import {
  initializeFirestore, connectFirestoreEmulator, doc, collection, getDoc, setDoc, deleteDoc, addDoc, onSnapshot,
  query, where, orderBy, writeBatch
} from '../../vendor/firebase/firebase-firestore.js';
import { DEFAULT_SHOW, withDefaults } from './rules.js';
import { seededAvatar } from '../avatar/schema.js';
import { emitter, throttle, uid as newId, hashStr, clone } from '../lib/util.js';

const patchOpts = patch => ({ mergeFields: Object.keys(patch) });
const strip = o => JSON.parse(JSON.stringify(o, (k, v) => (v === undefined ? null : v)));

export async function createFirebaseBackend(env) {
  const app = initializeApp(env.config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true, experimentalAutoDetectLongPolling: true });
  if (env.emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  const authBus = emitter(), statusBus = emitter(), dataBus = emitter();
  let user = null, member = null, status = 'loading', statusInfo = null;
  let offMember = null, offData = [];
  const loaded = new Set();
  const data = { show: withDefaults(null), members: [], episodes: [], ledger: [] };

  function setStatus(s, info = null) {
    status = s; statusInfo = info;
    statusBus.emit('status', s, info);
  }
  const snapshot = () => ({ show: data.show, members: data.members, episodes: data.episodes, ledger: data.ledger });
  const emitData = throttle(() => dataBus.emit('data', snapshot()), 50);
  const fail = what => e => { console.error(what, e); if (status === 'loading') setStatus('error', `${what}: ${e.message || e}`); };

  function startData() {
    if (offData.length) return;
    const ready = key => {
      loaded.add(key);
      // Hand the full data over before saying "ready", so no page renders a half-loaded show.
      if (loaded.size === 4 && member?.status === 'member' && status !== 'ready') { dataBus.emit('data', snapshot()); setStatus('ready'); }
      else emitData();
    };
    offData.push(onSnapshot(doc(db, 'show', 'main'), s => { data.show = withDefaults(s.data() || null); ready('show'); }, fail('Loading settings')));
    offData.push(onSnapshot(collection(db, 'members'), q => { data.members = q.docs.map(d => ({ ...d.data(), uid: d.id })); ready('members'); }, fail('Loading members')));
    offData.push(onSnapshot(collection(db, 'episodes'), q => { data.episodes = q.docs.map(d => ({ ...d.data(), id: d.id })); ready('episodes'); }, fail('Loading episodes')));
    offData.push(onSnapshot(query(collection(db, 'ledger'), orderBy('at')), q => { data.ledger = q.docs.map(d => ({ ...d.data(), id: d.id })); ready('ledger'); }, fail('Loading wallets')));
  }
  function stopData() { for (const f of offData) f(); offData = []; loaded.clear(); }

  // First person in becomes the admin; everyone after that waits for the admin's OK.
  async function ensureMember(u) {
    const ref = doc(db, 'members', u.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    const adminRef = doc(db, 'show', 'admin');
    const adminSnap = await getDoc(adminRef);
    let first = adminSnap.exists() && adminSnap.data().uid === u.uid;
    if (!adminSnap.exists()) {
      try { await setDoc(adminRef, { uid: u.uid, at: Date.now() }); first = true; } catch { first = false; }
    }
    const base = {
      uid: u.uid, name: (u.displayName || 'New member').split(' ')[0].slice(0, 20), email: u.email || '', tagline: '',
      avatar: seededAvatar(hashStr(u.uid)), joinedAt: Date.now()
    };
    await setDoc(ref, first ? { ...base, status: 'member', role: 'admin' } : { ...base, status: 'pending', role: 'member' });
    if (first) await setDoc(doc(db, 'show', 'main'), { ...clone(DEFAULT_SHOW), rotation: [u.uid], createdAt: Date.now() }, { merge: true });
  }

  onAuthStateChanged(auth, async u => {
    if (offMember) { offMember(); offMember = null; }
    stopData();
    member = null;
    user = u ? { uid: u.uid, name: u.displayName || 'New member', email: u.email || '' } : null;
    authBus.emit('change', user);
    if (!u) return setStatus('signin');
    setStatus('loading');
    try { await ensureMember(u); } catch (e) { console.error(e); return setStatus('error', 'Could not set up your membership: ' + (e.message || e)); }
    offMember = onSnapshot(doc(db, 'members', u.uid), s => {
      member = s.exists() ? s.data() : null;
      if (member?.status === 'member') { startData(); if (loaded.size === 4 && status !== 'ready') { dataBus.emit('data', snapshot()); setStatus('ready'); } }
      else { stopData(); setStatus(member?.status === 'blocked' ? 'blocked' : 'pending', member); }
    }, fail('Reading your membership'));
  });

  const lives = new Map();

  const api = {
    kind: 'firebase',
    demo: false,
    projectId: env.config.projectId,
    config: env.config,
    auth: {
      current: () => user,
      onChange(cb) { cb(user); return authBus.on('change', cb); },
      async signIn() {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        try { return (await signInWithPopup(auth, provider)).user; }
        catch (e) {
          const code = e.code || '';
          if (/popup-blocked|operation-not-supported/.test(code)) return signInWithRedirect(auth, provider);
          if (/popup-closed-by-user|cancelled-popup-request/.test(code)) return null;
          throw e;
        }
      },
      // Emulator/testing only: sign in with a fake Google account.
      async signInTest(sub, name, email) {
        const cred = GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true, name }));
        return (await signInWithCredential(auth, cred)).user;
      },
      async signOut() { await signOut(auth); }
    },
    onStatus(cb) { cb(status, statusInfo); return statusBus.on('status', cb); },
    watchAll(cb) { cb(snapshot()); return dataBus.on('data', cb); },

    async saveShow(patch) { await setDoc(doc(db, 'show', 'main'), strip(patch), patchOpts(patch)); },
    async saveMember(uid, patch) {
      const ref = doc(db, 'members', uid);
      const exists = data.members.some(m => m.uid === uid);
      await setDoc(ref, strip(exists ? patch : { uid, status: 'member', role: 'member', joinedAt: Date.now(), ...patch }), exists ? patchOpts(patch) : {});
    },
    async removeMember(uid) { await deleteDoc(doc(db, 'members', uid)); },
    async createEpisode(d) {
      const ref = await addDoc(collection(db, 'episodes'), strip({ scores: {}, timeline: [], purchases: [], ...d, createdAt: Date.now() }));
      return ref.id;
    },
    async saveEpisode(id, patch) { await setDoc(doc(db, 'episodes', id), strip(patch), patchOpts(patch)); },
    async deleteEpisode(id) {
      await deleteDoc(doc(db, 'episodes', id));
      try { await deleteDoc(doc(db, 'priv', id)); } catch { /* only the host can */ }
    },
    async addLedger(rows) {
      const b = writeBatch(db);
      for (const r of [].concat(rows)) b.set(doc(collection(db, 'ledger')), strip({ at: Date.now(), by: user?.uid || null, ...r }));
      await b.commit();
    },
    async removeLedger(id) { await deleteDoc(doc(db, 'ledger', id)); },
    async getPrivate(epId) {
      try { const s = await getDoc(doc(db, 'priv', epId)); return s.exists() ? s.data() : null; }
      catch (e) { if (e.code !== 'permission-denied') console.warn('private doc', e); return null; }
    },
    async savePrivate(epId, d) { await setDoc(doc(db, 'priv', epId), strip(d), patchOpts(d)); },
    async exportAll() {
      return {
        v: 1, exportedAt: Date.now(), show: data.show,
        members: Object.fromEntries(data.members.map(m => [m.uid, m])),
        episodes: Object.fromEntries(data.episodes.map(e => [e.id, e])),
        ledger: Object.fromEntries(data.ledger.map(l => [l.id, l])), priv: {}
      };
    },
    async importAll(dump) {
      if (!dump || !dump.members || !dump.episodes) throw new Error('That file is not a Gameface export');
      const writes = [];
      if (dump.show) writes.push([doc(db, 'show', 'main'), dump.show]);
      for (const [id, e] of Object.entries(dump.episodes)) writes.push([doc(db, 'episodes', id), e]);
      for (const [id, l] of Object.entries(dump.ledger || {})) writes.push([doc(db, 'ledger', id), l]);
      for (const [uid, m] of Object.entries(dump.members)) if (data.members.some(x => x.uid === uid)) writes.push([doc(db, 'members', uid), { name: m.name, tagline: m.tagline || '', avatar: m.avatar }]);
      for (let i = 0; i < writes.length; i += 400) {
        const b = writeBatch(db);
        for (const [ref, val] of writes.slice(i, i + 400)) b.set(ref, strip(val), { merge: true });
        await b.commit();
      }
    },
    live(epId) {
      if (!lives.has(epId)) lives.set(epId, firebaseLive(db, epId, () => user));
      return lives.get(epId);
    }
  };
  return api;
}

// ---------- the studio room ----------
function firebaseLive(db, epId, getUser) {
  const ev = emitter();
  const roomRef = doc(db, 'live', epId);
  const openedAt = Date.now();
  let state = null, mesh = null, hostUid = null;
  let cardSeq = 0, mySeq = 0;
  const cardJson = {};
  const offs = [];

  // Newer state wins: same run → higher version; a different run (fresh show) always wins.
  function accept(st) {
    if (!st) return false;
    if (state && st.run && st.run === state.run && (st.v || 0) <= (state.v || 0)) return false;
    state = st;
    return true;
  }

  let resolveReady;
  const ready = new Promise(r => { resolveReady = r; });
  setTimeout(() => resolveReady(), 4000);
  offs.push(onSnapshot(roomRef, s => {
    const d = s.data();
    if (d?.state && accept(d.state)) ev.emit('state', state);
    resolveReady();
  }, e => { console.warn('room', e); resolveReady(); }));

  const writeState = throttle(() => {
    if (!state) return;
    setDoc(roomRef, { state: strip(state), at: Date.now() }).catch(e => console.warn('room write', e.code || e));
  }, 3000);

  // Presence: one small doc per open studio tab, refreshed every 25 seconds.
  const pres = new Map();
  let meP = null, beatI = null, presOff = null;
  function watchPresence() {
    if (presOff) return;
    presOff = onSnapshot(collection(db, 'live', epId, 'presence'), q => {
      pres.clear();
      for (const d of q.docs) pres.set(d.id, d.data());
      if (meP) pres.set(meP.session, { ...meP, at: Date.now() });
      ev.emit('presence');
    }, e => console.warn('presence', e));
    offs.push(() => presOff && presOff());
  }
  const leaveOnHide = () => api.presence.leave();

  const api = {
    kind: 'firebase',
    ready,
    getState: () => state,
    watchState(cb) { if (state) cb(state); return ev.on('state', cb); },
    setState(next) {
      state = next;
      ev.emit('state', state);
      if (mesh) mesh.broadcast({ k: 'state', state: next });
      writeState();
    },
    watchCard(uid, cb) {
      let seq = 0;
      const off1 = onSnapshot(doc(db, 'live', epId, 'cards', uid), s => {
        const d = s.data();
        if (!d) return cb(null);
        if ((d.seq || 0) < seq) return;
        seq = d.seq || 0; cardSeq = Math.max(cardSeq, seq);
        cb(d.card ?? null);
      }, () => {});
      const off2 = ev.on('card', (c, sq) => { if (sq >= seq) { seq = sq; cb(c); } });
      return () => { off1(); off2(); };
    },
    setCards(next) {
      mySeq = Math.max(mySeq + 1, Date.now());
      for (const uid of new Set([...Object.keys(cardJson), ...Object.keys(next || {})])) {
        const c = next?.[uid] || null;
        const j = JSON.stringify(c);
        if (cardJson[uid] === j) continue;
        cardJson[uid] = j;
        if (mesh) mesh.sendTo(uid, { k: 'card', card: c, seq: mySeq });
        setDoc(doc(db, 'live', epId, 'cards', uid), { card: strip(c), seq: mySeq, at: Date.now() }).catch(e => console.warn('card write', e.code || e));
      }
    },
    sendInput(input) {
      const msg = strip({ ...input, id: input.id || newId(10), at: Date.now() });
      if (mesh && hostUid && mesh.hasChannel(hostUid)) mesh.sendTo(hostUid, { k: 'input', input: msg });
      else addDoc(collection(db, 'live', epId, 'inputs'), msg).catch(e => console.warn('input', e.code || e));
    },
    onInput(cb) {                                    // the host's engine
      const seen = new Set();
      const deliver = m => { if (!m || !m.id || seen.has(m.id)) return; seen.add(m.id); cb(m); };
      const off1 = ev.on('input', deliver);
      const q = query(collection(db, 'live', epId, 'inputs'), where('at', '>', openedAt - 60000));
      const off2 = onSnapshot(q, snap => {
        for (const ch of snap.docChanges()) if (ch.type === 'added') { deliver(ch.doc.data()); deleteDoc(ch.doc.ref).catch(() => {}); }
      }, e => console.warn('inputs', e.code || e));
      return () => { off1(); off2(); };
    },
    broadcast(msg) { if (mesh) mesh.broadcast({ k: 'bc', msg }); },
    onBroadcast(cb) { return ev.on('bc', cb); },
    signal(msg) {
      addDoc(collection(db, 'live', epId, 'signals'), strip({ ...msg, fromUid: getUser()?.uid || msg.fromUid, at: Date.now() }))
        .catch(e => console.warn('signal', e.code || e));
    },
    onSignal(cb) {
      const q = query(collection(db, 'live', epId, 'signals'), where('at', '>', Date.now() - 15000));
      return onSnapshot(q, snap => { for (const ch of snap.docChanges()) if (ch.type === 'added') cb(ch.doc.data()); }, e => console.warn('signals', e.code || e));
    },
    // The studio hands us its voice mesh so state, cards and inputs can skip the database.
    attachMesh(m, opts) {
      mesh = m; hostUid = opts.hostUid;
      const me = opts.me;
      const offData = m.on('data', (uid, msg) => {
        if (msg.k === 'state' && uid === hostUid) { if (accept(msg.state)) ev.emit('state', state); }
        else if (msg.k === 'card' && uid === hostUid) ev.emit('card', msg.card ?? null, msg.seq || 0);
        else if (msg.k === 'input' && me === hostUid) ev.emit('input', { ...msg.input, from: uid });
        else if (msg.k === 'bc') ev.emit('bc', msg.msg);
      });
      // When a player's channel opens, the host sends them the show as it is right now.
      const offOpen = m.on('open', uid => {
        if (me !== hostUid || !state) return;
        m.sendTo(uid, { k: 'state', state });
        if (cardJson[uid]) m.sendTo(uid, { k: 'card', card: JSON.parse(cardJson[uid]), seq: mySeq });
      });
      return () => { offData(); offOpen(); mesh = null; };
    },
    presence: {
      join(who) {
        meP = { ...who, session: who.session || newId(8) };
        const ref = doc(db, 'live', epId, 'presence', meP.session);
        const beat = () => setDoc(ref, strip({ ...meP, at: Date.now() })).catch(e => console.warn('presence write', e.code || e));
        beat();
        clearInterval(beatI);
        beatI = setInterval(beat, 25000);
        window.addEventListener('pagehide', leaveOnHide);
        watchPresence();
        return meP.session;
      },
      leave() {
        if (meP) deleteDoc(doc(db, 'live', epId, 'presence', meP.session)).catch(() => {});
        clearInterval(beatI);
        window.removeEventListener('pagehide', leaveOnHide);
        meP = null;
      },
      list() {
        const now = Date.now();
        return [...pres.values()].filter(p => now - (p.at || 0) < 70000 || (meP && p.session === meP.session));
      },
      watch(cb) { watchPresence(); cb(api.presence.list()); return ev.on('presence', () => cb(api.presence.list())); }
    },
    clear() { state = null; deleteDoc(roomRef).catch(() => {}); },
    close() { for (const f of offs) f(); offs.length = 0; }
  };
  return api;
}
