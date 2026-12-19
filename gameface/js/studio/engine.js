// The live show engine. Runs in the host's browser (or the demo tab) and is the single
// source of truth: players send inputs, the engine updates state and publishes it.
import { GAMES } from '../games/index.js';
import { clone, uid as newId, seeded, throttle } from '../lib/util.js';
import { stems, findSecret, withDefaults, shopItem, itemsFor, payoutsFor, winnersOf } from '../data/rules.js';

export const FX_KEEP = 14;

export function blankPub(ep) {
  return {
    v: 0, run: newId(6), epId: ep.id, hostUid: ep.hostUid, players: ep.playerUids || [], sitOut: ep.sitOutUid || null,
    phase: 'lobby', startedAt: null, endedAt: null,
    scores: Object.fromEntries((ep.playerUids || []).map(u => [u, 0])),
    game: { type: ep.game?.type || 'freestyle', stage: 'idle' },
    secret: { state: 'hidden' },
    fx: [], banner: null, buffs: { double: {}, shield: {} }, buys: {}, pending: [],
    timer: null, card: null, picker: null, rec: { on: false, at: null }, title: ep.title || '', number: ep.number,
    special: ep.special || null
  };
}

export function createEngine({ backend, ep, priv, show: showIn, onState, demo }) {
  const show = withDefaults(showIn);
  const live = backend.live(ep.id);
  const game = GAMES[ep.game?.type] || GAMES.freestyle;
  const rng = seeded((Date.now() ^ (ep.number || 1) * 7919) >>> 0);
  const content = { words: priv?.words || [], questions: priv?.questions || [], prompts: priv?.prompts || [], topics: priv?.topics || [], rundown: priv?.rundown || '' };
  const secretWord = (priv?.secretWord || '').trim();
  const forms = stems(secretWord);

  let state = null;
  const saved = live.getState && live.getState();
  const restored = priv?.liveBackup && saved && saved.epId === ep.id && saved.phase !== 'ended';
  if (restored) {
    state = { pub: saved, priv: priv.liveBackup.priv, cards: priv.liveBackup.cards || {} };
  } else {
    const g = game.init({ config: ep.game?.config || {}, content, players: ep.playerUids || [], host: ep.hostUid, rng, show });
    state = { pub: { ...blankPub(ep), game: { type: game.id, ...g.pub } }, priv: { game: g.priv || {}, timeline: [], detections: [] }, cards: g.cards || {} };
  }

  const listeners = new Set();
  const ctx = {
    config: ep.game?.config || {}, content, rng, show, ep, demo, remote: backend.kind !== 'local',
    t: () => (state.pub.startedAt ? Date.now() - state.pub.startedAt : 0),
    players: () => state.pub.players,
    award: (st, uid, n, text, kind = 'point') => award(st, uid, n, text, kind),
    log: (st, e) => log(st, e),
    fx: (st, f) => fx(st, f),
    banner: (st, text, kind = 'info', ms = 3500) => { st.pub.banner = { id: newId(6), text, kind, until: Date.now() + ms }; return st; }
  };

  const persistPriv = throttle(() => {
    backend.savePrivate(ep.id, { liveBackup: { priv: state.priv, cards: state.cards } }).catch(() => {});
  }, 2500);
  let lastCards = '';
  const publish = throttle(() => {
    live.setState(state.pub);
    const c = JSON.stringify(state.cards);
    if (c !== lastCards) { lastCards = c; live.setCards(clone(state.cards)); }
    persistPriv();
  }, backend.kind === 'local' ? 40 : 180);

  function commit(next) {
    if (!next) return;
    next.pub.v = (state.pub.v || 0) + 1;
    state = next;
    publish();
    for (const f of listeners) f(state);
    onState && onState(state);
  }

  function log(st, e) {
    const ev = { t: st.pub.startedAt ? Date.now() - st.pub.startedAt : 0, ...e };
    st.priv.timeline.push(ev);
    return st;
  }
  function fx(st, f) {
    st.pub.fx = [...(st.pub.fx || []), { id: newId(8), at: Date.now(), ...f }].slice(-FX_KEEP);
    return st;
  }
  function award(st, uid, n, text, kind = 'point') {
    if (!uid || !n) return st;
    let pts = n;
    if (n > 0 && st.pub.buffs?.double?.[uid]) {
      pts = n * 2;
      delete st.pub.buffs.double[uid];
      fx(st, { kind: 'banner', text: 'DOUBLE UP!' });
    }
    st.pub.scores[uid] = (st.pub.scores[uid] || 0) + pts;
    log(st, { kind: pts < 0 ? 'minus' : kind, uid, n: pts, text });
    fx(st, { kind: 'points', uid, n: pts, sfx: pts > 0 ? 'ding' : 'buzz' });
    return st;
  }

  function hostAction(a) {
    let st = clone(state);
    switch (a.type) {
      case 'start':
        if (st.pub.phase !== 'lobby') return;
        st.pub.phase = 'live';
        st.pub.startedAt = Date.now();
        log(st, { kind: 'start', text: 'Episode started' });
        fx(st, { kind: 'banner', text: `EPISODE ${ep.number}`, sfx: 'fanfare' });
        break;
      case 'end':
        if (st.pub.phase !== 'live') return;
        endEpisode(st);
        break;
      case 'tiebreak': if (!tiebreak(st, a)) return; break;
      case 'award': award(st, a.uid, a.n, a.text || (a.n > 0 ? 'Point from the host' : 'Point taken by the host'), a.n > 0 ? 'point' : 'minus'); break;
      case 'setScore': st.pub.scores[a.uid] = a.value; log(st, { kind: 'note', uid: a.uid, text: `Score set to ${a.value}` }); break;
      case 'fx': fx(st, a.fx); break;
      case 'marker': log(st, { kind: 'note', text: a.text || 'Marker' }); fx(st, { kind: 'toast', text: 'Marker added' }); break;
      case 'banner': ctx.banner(st, a.text, a.kind || 'info', a.ms || 4000); break;
      case 'timer': st.pub.timer = a.seconds ? { endsAt: Date.now() + a.seconds * 1000, total: a.seconds, label: a.label || '' } : null; break;
      case 'card': st.pub.card = a.text ? { id: newId(6), text: a.text, color: a.color || 'sun' } : null; break;
      case 'picker': st.pub.picker = { id: newId(6), kind: a.kind, options: a.options, result: a.result, at: Date.now() }; fx(st, { kind: 'none', sfx: 'drumroll' }); break;
      case 'showStandings': st.pub.overlay = a.on ? 'scores' : null; break;
      case 'howto':
        if (a.on) {
          const cfg = { ...(game.defaults || {}), ...(ep.game?.config || {}) };
          const cur = show?.currency || 'Tokens';
          st.pub.howto = {
            at: Date.now(), title: game.name, lines: (game.howTo ? game.howTo(cfg) : []).slice(0, 6),
            extra: [`Say the host’s secret word first: +${show?.secretBonus ?? 1}.`, `Spend ${cur} on power-ups mid-game (up to ${show?.purchaseCap ?? 2} each).`]
          };
          st.pub.overlay = 'howto';
          fx(st, { kind: 'none', sfx: 'whoosh' });
        } else if (st.pub.overlay === 'howto') st.pub.overlay = null;
        break;
      case 'rec': st.pub.rec = { on: !!a.on, at: a.on ? Date.now() : st.pub.rec?.at }; if (a.on) log(st, { kind: 'rec', text: 'Recording started' }); break;
      case 'secretConfirm': {
        if (st.pub.secret.state !== 'hidden') return;
        const d = st.priv.detections.find(x => x.id === a.id) || { uid: a.uid, t: a.t ?? ctx.t(), text: a.text || '' };
        if (!d.uid) return;
        st.pub.secret = { state: 'found', by: d.uid, t: d.t, word: secretWord, quote: d.text || '' };
        st.priv.detections = st.priv.detections.map(x => x.id === a.id ? { ...x, status: 'confirmed' } : x);
        st.pub.scores[d.uid] = (st.pub.scores[d.uid] || 0) + show.secretBonus;
        st.priv.timeline.push({ t: d.t, kind: 'secret', uid: d.uid, n: show.secretBonus, text: `Said the secret word “${secretWord}”` });
        st.priv.timeline.sort((x, y) => x.t - y.t);
        fx(st, { kind: 'secret', uid: d.uid, word: secretWord, sfx: 'secret' });
        fx(st, { kind: 'points', uid: d.uid, n: show.secretBonus });
        break;
      }
      case 'secretReject':
        st.priv.detections = st.priv.detections.map(x => x.id === a.id ? { ...x, status: 'rejected' } : x);
        break;
      case 'secretBurn':
        if (st.pub.secret.state !== 'hidden') return;
        st.pub.secret = { state: 'burned', t: a.t ?? ctx.t(), word: secretWord };
        log(st, { kind: 'burn', uid: ep.hostUid, text: `Host said “${secretWord}” — word burned` });
        fx(st, { kind: 'burn', word: secretWord, sfx: 'sad' });
        break;
      case 'buyDecide': {
        const req = st.pub.pending.find(p => p.id === a.id);
        if (!req) return;
        st.pub.pending = st.pub.pending.filter(p => p.id !== a.id);
        if (a.ok) st = applyItem(st, req);
        else fx(st, { kind: 'toast', to: req.uid, text: 'The host said no to your ' + req.name });
        break;
      }
      case 'game': {
        if (st.pub.tiebreak) return;           // paused during sudden death
        const next = game.host(st, a, ctx);
        if (!next) return;
        st = next;
        if (st.pub.overlay === 'howto') st.pub.overlay = null;   // play has started: the rules make way
        break;
      }
      default: return;
    }
    commit(st);
  }

  function endEpisode(st) {
    st.pub.phase = 'ended';
    st.pub.endedAt = Date.now();
    st.pub.timer = null;
    if (st.pub.tiebreak && st.pub.tiebreak.stage !== 'done') st.pub.tiebreak = null;
    if (st.pub.secret.state === 'hidden' && secretWord) st.pub.secret = { state: 'revealed', word: secretWord };
    log(st, { kind: 'end', text: 'Episode ended' });
    fx(st, { kind: 'confetti', sfx: 'fanfare' });
    fx(st, { kind: 'winners', uids: winnersOf({ playerUids: st.pub.players, scores: st.pub.scores }) });
    return st;
  }

  // Sudden death: the players tied for first buzz in on one question at a time; the first
  // right answer gets +1 and ends the episode. The answer stays in priv (host and stage only).
  function tiebreak(st, a) {
    const tb = st.pub.tiebreak;
    switch (a.op) {
      case 'start': {
        if (st.pub.phase !== 'live' || tb) return false;
        const uids = winnersOf({ playerUids: st.pub.players, scores: st.pub.scores });
        if (uids.length < 2) return false;
        st.pub.tiebreak = { id: newId(6), uids, stage: 'ready', round: 0, q: '', buzz: null, out: [], typed: '' };
        st.priv.tiebreak = { a: '' };
        st.pub.card = null; st.pub.overlay = null; st.pub.timer = null;
        log(st, { kind: 'note', text: 'Sudden death tiebreaker' });
        fx(st, { kind: 'banner', text: 'SUDDEN DEATH!', sfx: 'drumroll' });
        return true;
      }
      case 'ask': {
        const q = String(a.q || '').trim().slice(0, 220);
        if (!tb || tb.stage === 'done' || !q) return false;
        st.pub.tiebreak = { ...tb, stage: 'open', round: tb.round + 1, q, buzz: null, out: [], typed: '' };
        st.priv.tiebreak = { a: String(a.a || '').trim().slice(0, 80) };
        log(st, { kind: 'note', text: `Sudden death question: ${q}` });
        fx(st, { kind: 'none', sfx: 'whoosh' });
        return true;
      }
      case 'judge': {
        if (!tb || tb.stage !== 'answer' || !tb.buzz) return false;
        if (a.ok) {
          const w = tb.buzz;
          st.pub.tiebreak = { ...tb, stage: 'done', winner: w };
          award(st, w, 1, 'Won sudden death');
          return !!endEpisode(st);
        }
        const out = [...tb.out, tb.buzz];
        const left = tb.uids.filter(u => !out.includes(u));
        st.pub.tiebreak = { ...tb, buzz: null, typed: '', out: left.length ? out : tb.uids, stage: left.length ? 'open' : 'missed' };
        fx(st, { kind: 'none', sfx: 'buzz' });
        if (!left.length) fx(st, { kind: 'banner', text: 'NOBODY! NEXT QUESTION' });
        return true;
      }
      case 'cancel':
        if (!tb || tb.stage === 'done') return false;
        st.pub.tiebreak = null;
        return true;
      default: return false;
    }
  }

  // Shop items: charge the wallet, then apply the effect.
  function applyItem(st, req) {
    const target = req.target;
    st.pub.buys[req.uid] = (st.pub.buys[req.uid] || 0) + 1;
    pendingLedger.push({ uid: req.uid, amount: -req.cost, kind: 'purchase', episodeId: ep.id, item: req.item, note: `Used ${req.name}${target ? ' on ' + (req.targetName || '') : ''}` });
    flushLedger().catch(e => console.warn('ledger write failed; it is retried when the results are saved', e));
    const purchase = { uid: req.uid, item: req.item, target: target || null, cost: req.cost, t: ctx.t() };
    st.priv.purchases = [...(st.priv.purchases || []), purchase];
    log(st, { kind: 'item', uid: req.uid, text: `Used ${req.name}${target ? ' on ' + (req.targetName || '') : ''}` });
    if (target && st.pub.buffs.shield?.[target] && req.item !== 'shield') {
      delete st.pub.buffs.shield[target];
      fx(st, { kind: 'item', uid: req.uid, target, item: req.item, name: req.name, blocked: true, sfx: 'shield' });
      log(st, { kind: 'item', uid: target, text: `Shield blocked ${req.name}` });
      return st;
    }
    fx(st, { kind: 'item', uid: req.uid, target, item: req.item, name: req.name, sfx: 'whoosh' });
    switch (req.item) {
      case 'steal':
        if (target) {
          st.pub.scores[target] = (st.pub.scores[target] || 0) - 1;
          st.pub.scores[req.uid] = (st.pub.scores[req.uid] || 0) + 1;
          fx(st, { kind: 'points', uid: target, n: -1 });
          fx(st, { kind: 'points', uid: req.uid, n: 1 });
        }
        break;
      case 'double': st.pub.buffs.double[req.uid] = true; break;
      case 'shield': st.pub.buffs.shield[req.uid] = true; break;
      default:
        if (game.item) { const n = game.item(st, req, ctx); if (n) st = n; }
        if (req.item === 'special') ctx.banner(st, `${req.name}: ${req.desc || ''}`, 'special', 6000);
    }
    return st;
  }

  // Wallet writes are queued so a flaky connection can't lose them.
  const pendingLedger = [];
  // One flush at a time: two overlapping loops would both write pendingLedger[0] (charging a wallet twice).
  let flushing = null;
  function flushLedger() {
    if (!flushing) flushing = (async () => {
      try {
        let tries = 0;
        while (pendingLedger.length) {
          const row = pendingLedger[0];
          try { await backend.addLedger(row); pendingLedger.shift(); tries = 0; }
          catch (e) { console.warn('ledger retry', e); if (++tries >= 5) throw e; await new Promise(r => setTimeout(r, 2000)); }
        }
      } finally { flushing = null; }
    })();
    return flushing;
  }

  function playerInput(inp) {
    if (!inp || !inp.from) return;
    let st = clone(state);
    switch (inp.type) {
      case 'emote':
        fx(st, { kind: 'emote', uid: inp.from, name: inp.name });
        break;
      case 'track':
        st.priv.tracks = [...(st.priv.tracks || []).filter(x => x.uid !== inp.from), { uid: inp.from, startT: Math.max(0, Math.round(inp.t0 || 0)) }];
        break;
      case 'transcript': {
        if (!forms.length || !inp.text) return;
        const hit = findSecret(inp.text, forms);
        if (!hit) return;
        const t = inp.t ?? ctx.t();
        if (st.priv.detections.some(d => d.uid === inp.from && Math.abs(d.t - t) < 4000)) return;
        const isHost = inp.from === ep.hostUid;
        st.priv.detections.push({ id: newId(8), uid: inp.from, t, text: inp.text, match: hit, status: isHost ? 'host' : 'new', final: !!inp.final, at: Date.now() });
        if (st.pub.phase === 'live') log(st, { kind: 'detect', uid: inp.from, text: `Detector heard “${hit}”${isHost ? ' (host)' : ''}` });
        break;
      }
      case 'buy': {
        if (st.pub.phase !== 'live') return;
        if (st.pub.tiebreak) { fx(st, { kind: 'toast', to: inp.from, text: 'The shop is closed during sudden death' }); break; }
        const item = (itemsFor(show, ep).find(i => i.id === inp.item));
        if (!item) return;
        const used = st.pub.buys[inp.from] || 0;
        if (used >= show.purchaseCap) { fx(st, { kind: 'toast', to: inp.from, text: `You've used all ${show.purchaseCap} purchases this episode` }); break; }
        if ((inp.balance ?? 0) < item.cost) { fx(st, { kind: 'toast', to: inp.from, text: 'Not enough ' + show.currency }); break; }
        if (st.pub.pending.some(p => p.uid === inp.from)) return;
        const req = { id: newId(8), uid: inp.from, item: item.id, name: item.name, cost: item.cost, desc: item.desc, target: inp.target || null, targetName: inp.targetName || '', extra: inp.extra || null, at: Date.now() };
        if (show.autoApprove || demo === 'auto') st = applyItem(st, req);
        else { st.pub.pending = [...st.pub.pending, req]; fx(st, { kind: 'none', sfx: 'pop' }); }
        break;
      }
      case 'game': {
        if (st.pub.tiebreak) return;           // the game is paused during sudden death
        const next = game.input(st, inp, ctx);
        if (!next) return;
        st = next;
        break;
      }
      case 'tbuzz': {
        const tb = st.pub.tiebreak;
        if (st.pub.phase !== 'live' || !tb || tb.stage !== 'open' || !tb.uids.includes(inp.from) || tb.out.includes(inp.from)) return;
        st.pub.tiebreak = { ...tb, stage: 'answer', buzz: inp.from, typed: '' };
        log(st, { kind: 'note', uid: inp.from, text: 'Buzzed in sudden death' });
        fx(st, { kind: 'buzz', uid: inp.from, sfx: 'buzzer' });
        break;
      }
      case 'tanswer': {
        const tb = st.pub.tiebreak;
        if (!tb || tb.stage !== 'answer' || tb.buzz !== inp.from) return;
        st.pub.tiebreak = { ...tb, typed: String(inp.text || '').trim().slice(0, 60) };
        break;
      }
      default: return;
    }
    commit(st);
  }

  const offInput = live.onInput(inp => playerInput(inp));
  const tickI = setInterval(() => {
    if (game.tick && !state.pub.tiebreak) {
      const st = clone(state);
      const next = game.tick(st, Date.now(), ctx);
      if (next) commit(next);
    }
    if (state.pub.timer && Date.now() > state.pub.timer.endsAt + 2500) { const st = clone(state); st.pub.timer = null; commit(st); }
    if (state.pub.banner && Date.now() > state.pub.banner.until) { const st = clone(state); st.pub.banner = null; commit(st); }
    if (state.pub.overlay === 'howto' && Date.now() - (state.pub.howto?.at || 0) > 25000) { const st = clone(state); st.pub.overlay = null; commit(st); }
  }, 250);

  // Finish: write scores, timeline, payouts and the revealed secret word to the episode.
  async function finalize(extra = {}) {
    const pub = state.pub;
    const scores = { ...pub.scores };
    const epPatch = {
      status: 'done', scores, startedAt: pub.startedAt, endedAt: pub.endedAt || Date.now(),
      duration: (pub.endedAt || Date.now()) - (pub.startedAt || Date.now()),
      timeline: state.priv.timeline, purchases: state.priv.purchases || [], tracks: state.priv.tracks || [],
      secret: pub.secret.state === 'found' ? { word: secretWord, byUid: pub.secret.by, t: pub.secret.t, quote: pub.secret.quote || '', burned: false }
        : pub.secret.state === 'burned' ? { word: secretWord, byUid: null, t: pub.secret.t, burned: true, hostSaid: true }
        : { word: secretWord, byUid: null, t: null, burned: false },
      ...extra
    };
    epPatch.winners = winnersOf({ playerUids: pub.players, scores });
    await flushLedger();
    await backend.saveEpisode(ep.id, epPatch);
    const rows = payoutsFor({ ...ep, ...epPatch, id: ep.id, playerUids: pub.players }, show);
    if (rows.length) await backend.addLedger(rows);
    await backend.savePrivate(ep.id, { liveBackup: null });
    return epPatch;
  }

  if (!restored) commit(clone(state));
  else { publish(); onState && onState(state); }

  return {
    get state() { return state; },
    restored,
    secretWord,
    forms,
    act: hostAction,
    input: playerInput,           // lets the demo bots and the host's own panel feed inputs directly
    sub(f) { listeners.add(f); return () => listeners.delete(f); },
    finalize,
    t: ctx.t,
    destroy() { offInput && offInput(); clearInterval(tickI); listeners.clear(); }
  };
}
