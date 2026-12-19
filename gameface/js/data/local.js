// Demo backend: everything lives in this browser (localStorage when allowed, memory otherwise)
// and syncs between tabs with BroadcastChannel, so a stage window or a second "player" tab
// stays in step with the studio.
import { makeSeed, DEMO_CAST } from './seed.js';
import { withDefaults } from './rules.js';
import { uid as newId, clone, emitter, throttle } from '../lib/util.js';

const KEY = 'gf.demo.v1';

export function safeStorage(kind) {
  try {
    const s = window[kind];
    s.setItem('__gf', '1'); s.removeItem('__gf');
    return s;
  } catch { return null; }
}

function channel(name) {
  try { return new BroadcastChannel(name); } catch { return null; }
}

export function createLocalBackend() {
  const ls = safeStorage('localStorage');
  const ss = safeStorage('sessionStorage');
  const bus = emitter();
  const tabId = newId(6);
  let db = null;
  try { db = ls && JSON.parse(ls.getItem(KEY) || 'null'); } catch { db = null; }
  if (!db || db.v !== 1) { db = makeSeed(); save(false); }

  const bc = channel('gf-demo-db');
  if (bc) bc.onmessage = e => {
    if (e.data?.type === 'db' && e.data.from !== tabId) { db = e.data.db; bus.emit('data'); }
  };

  function save(notify = true) {
    try { ls && ls.setItem(KEY, JSON.stringify(db)); } catch { /* storage full or blocked */ }
    if (notify) {
      try { bc && bc.postMessage({ type: 'db', from: tabId, db }); } catch { /* closed */ }
      bus.emit('data');
    }
  }

  function snapshot() {
    return {
      show: withDefaults(db.show),
      members: Object.values(db.members),
      episodes: Object.values(db.episodes),
      ledger: Object.values(db.ledger).sort((a, b) => (a.at || 0) - (b.at || 0))
    };
  }

  // ----- demo "auth": you pick which cast member you are (per tab) -----
  const seatKey = 'gf.demo.seat';
  let seat = (ss && ss.getItem(seatKey)) || (ls && ls.getItem(seatKey)) || 'pip';
  if (!db.members[seat]) seat = Object.keys(db.members)[0];
  const authBus = emitter();
  const userFor = u => ({ uid: u, name: db.members[u]?.name || u, email: '', demo: true });

  const liveCache = new Map();

  const api = {
    kind: 'local',
    demo: true,
    tabId,
    auth: {
      current: () => userFor(seat),
      onChange(cb) { cb(userFor(seat)); return authBus.on('change', cb); },
      async signIn() { return userFor(seat); },
      async signOut() { /* demo: nothing to do */ },
      setSeat(u) {
        if (!db.members[u]) return;
        seat = u;
        try { ss && ss.setItem(seatKey, u); ls && ls.setItem(seatKey, u); } catch { /* ignore */ }
        authBus.emit('change', userFor(u));
      }
    },
    watchAll(cb) {
      cb(snapshot());
      return bus.on('data', () => cb(snapshot()));
    },
    async saveShow(patch) { db.show = { ...db.show, ...clone(patch) }; save(); },
    async saveMember(uid, patch) {
      db.members[uid] = { ...(db.members[uid] || { uid, status: 'member', role: 'member', joinedAt: Date.now() }), ...clone(patch), uid };
      save();
    },
    async removeMember(uid) { delete db.members[uid]; save(); },
    async createEpisode(data) {
      const id = 'ep' + newId(8);
      db.episodes[id] = { scores: {}, timeline: [], purchases: [], ...clone(data), id, createdAt: Date.now() };
      save();
      return id;
    },
    async saveEpisode(id, patch) {
      if (!db.episodes[id]) return;
      db.episodes[id] = { ...db.episodes[id], ...clone(patch), id };
      save();
    },
    async deleteEpisode(id) { delete db.episodes[id]; delete db.priv[id]; save(); },
    async addLedger(rows) {
      for (const r of [].concat(rows)) {
        const id = 'l' + newId(8);
        db.ledger[id] = { at: Date.now(), by: seat, ...clone(r), id };
      }
      save();
    },
    async removeLedger(id) { delete db.ledger[id]; save(); },
    async getPrivate(epId) { return clone(db.priv[epId] || null); },
    async savePrivate(epId, data) { db.priv[epId] = { ...(db.priv[epId] || {}), ...clone(data) }; save(false); },
    async exportAll() { return clone(db); },
    async importAll(data) { if (data && data.members && data.episodes) { db = { ...clone(data), v: 1 }; save(); } },
    async resetDemo() {
      db = makeSeed();
      for (const k of Object.keys(ls || {})) if (k.startsWith('gf.live.')) { try { ls.removeItem(k); } catch { /* ignore */ } }
      save();
    },
    live(epId) {
      if (!liveCache.has(epId)) liveCache.set(epId, localLive(epId, ls, tabId));
      return liveCache.get(epId);
    }
  };
  return api;
}

// A live room for one episode, shared across this browser's tabs.
function localLive(epId, ls, tabId) {
  const bc = channel('gf-live-' + epId);
  const ev = emitter();
  const key = 'gf.live.' + epId;
  let state = null, cards = {};
  try { const saved = ls && JSON.parse(ls.getItem(key) || 'null'); if (saved) { state = saved.state; cards = saved.cards || {}; } } catch { /* ignore */ }
  const persist = throttle(() => { try { ls && ls.setItem(key, JSON.stringify({ state, cards })); } catch { /* ignore */ } }, 800);
  const post = m => { try { bc && bc.postMessage({ ...m, from: tabId }); } catch { /* closed */ } };
  const presence = new Map();

  if (bc) bc.onmessage = e => {
    const m = e.data;
    if (!m || m.from === tabId) return;
    switch (m.type) {
      case 'state': state = m.state; ev.emit('state', state); break;
      case 'cards': cards = m.cards; ev.emit('cards', cards); break;
      case 'input': ev.emit('input', m.input); break;
      case 'bcast': ev.emit('bcast', m.msg); break;
      case 'signal': ev.emit('signal', m.msg); break;
      case 'hello': presence.set(m.who.session, { ...m.who, at: Date.now() }); ev.emit('presence'); if (!m.reply) post({ type: 'hello', who: me, reply: true }); break;
      case 'bye': presence.delete(m.session); ev.emit('presence'); break;
      case 'ask': if (state) post({ type: 'state', state }); if (Object.keys(cards).length) post({ type: 'cards', cards }); break;
    }
  };
  let me = null, beat = null;
  post({ type: 'ask' });

  return {
    kind: 'local',
    getState: () => state,
    watchState(cb) { if (state) cb(state); return ev.on('state', cb); },
    setState(next) { state = next; post({ type: 'state', state }); ev.emit('state', state); persist(); },
    watchCard(uid, cb) {
      cb(cards[uid] || null);
      return ev.on('cards', c => cb(c[uid] || null));
    },
    setCards(next) { cards = next; post({ type: 'cards', cards }); ev.emit('cards', cards); persist(); },
    sendInput(input) {
      const msg = { ...input, id: input.id || newId(10), at: Date.now() };
      post({ type: 'input', input: msg });
      ev.emit('input', msg);           // same-tab host (demo bots and seat switching)
    },
    onInput(cb) { return ev.on('input', cb); },
    broadcast(msg) { post({ type: 'bcast', msg }); },
    onBroadcast(cb) { return ev.on('bcast', cb); },
    signal(msg) { post({ type: 'signal', msg }); },
    onSignal(cb) { return ev.on('signal', cb); },
    presence: {
      join(who) {
        me = { ...who, session: who.session || newId(8) };
        presence.set(me.session, { ...me, at: Date.now() });
        post({ type: 'hello', who: me });
        clearInterval(beat);
        beat = setInterval(() => post({ type: 'hello', who: me, reply: true }), 5000);
        ev.emit('presence');
        return me.session;
      },
      leave() { if (me) { post({ type: 'bye', session: me.session }); presence.delete(me.session); } clearInterval(beat); me = null; ev.emit('presence'); },
      list() {
        const now = Date.now();
        for (const [k, v] of presence) if (now - v.at > 16000 && (!me || k !== me.session)) presence.delete(k);
        return [...presence.values()];
      },
      watch(cb) { cb(this.list()); return ev.on('presence', () => cb(this.list())); }
    },
    clear() { state = null; cards = {}; try { ls && ls.removeItem(key); } catch { /* ignore */ } post({ type: 'state', state: null }); ev.emit('state', null); },
    close() { /* kept open for the page's lifetime */ }
  };
}

export { DEMO_CAST, localLive };
