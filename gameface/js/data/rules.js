// The show's rules as code: rotation, seasons, payouts, wallet balances, standings.
// Everything here is pure so both backends and every page agree on the numbers.

export const DEFAULT_SHOW = {
  name: 'Gameface',
  currency: 'Tokens',
  currencyOne: 'Token',
  winnerPayout: 3,
  runnerUpPayout: 0,
  tiePolicy: 'all',          // all: every tied winner gets the full payout · split: rounded down share
  secretBonus: 1,            // points for saying the secret word first
  purchaseCap: 2,            // purchases per player per episode
  seasonLength: 10,
  rotation: [],              // member uids in hosting order
  autoApprove: false,        // host approves shop purchases by default
  turn: { urls: '', username: '', credential: '' },
  shop: [
    { id: 'steal', name: 'Steal', cost: 2, icon: 'bolt', target: true, desc: 'Take 1 point from a player of your choice.' },
    { id: 'double', name: 'Double Up', cost: 2, icon: 'layers', desc: 'The next points you earn this episode count double.' },
    { id: 'shield', name: 'Shield', cost: 1, icon: 'shield', desc: 'Blocks the next item someone uses on you.' },
    { id: 'reroll', name: 'Reroll', cost: 1, icon: 'dice', game: 'letters', desc: 'Letter Clues: swap your letter for a new random one.' },
    { id: 'curse', name: 'Curse', cost: 2, icon: 'fire', game: 'letters', target: true, desc: 'Letter Clues: hand an opponent a nasty letter (Q, X, Z, J or V) at the next letter swap.' }
  ]
};

export function withDefaults(show) {
  const s = { ...DEFAULT_SHOW, ...(show || {}) };
  s.turn = { ...DEFAULT_SHOW.turn, ...(show?.turn || {}) };
  if (!Array.isArray(s.shop) || !s.shop.length) s.shop = DEFAULT_SHOW.shop;
  if (!Array.isArray(s.rotation)) s.rotation = [];
  return s;
}

export const seasonOf = (n, len = 10) => Math.floor((Math.max(1, n) - 1) / Math.max(1, len)) + 1;
export const isFinale = (n, len = 10) => n > 0 && n % Math.max(1, len) === 0;
export const epInSeason = (n, len = 10) => ((Math.max(1, n) - 1) % Math.max(1, len)) + 1;

export const activeMembers = members => members.filter(m => m.status === 'member');

export function sortEpisodes(eps) {
  return eps.slice().sort((a, b) => (a.number || 0) - (b.number || 0) || (a.date || 0) - (b.date || 0));
}

export function lastHosted(episodes) {
  const done = sortEpisodes(episodes).filter(e => e.hostUid);
  return done.length ? done[done.length - 1] : null;
}

// Hosting goes in a fixed order: the next host is whoever follows the last episode's host.
export function nextHost(show, episodes, members) {
  const rot = (show?.rotation || []).filter(uid => members.some(m => m.uid === uid && m.status === 'member'));
  if (!rot.length) return activeMembers(members)[0]?.uid || null;
  const last = lastHosted(episodes);
  if (!last) return rot[0];
  const i = rot.indexOf(last.hostUid);
  return rot[(i + 1) % rot.length];
}

export function rotationFrom(show, startUid, members) {
  const rot = (show?.rotation || []).filter(uid => members.some(m => m.uid === uid && m.status === 'member'));
  const i = Math.max(0, rot.indexOf(startUid));
  return rot.slice(i).concat(rot.slice(0, i));
}

// Sit-out is picked per episode. Suggest whoever has sat out least recently (then least often).
export function suggestSitOut(show, episodes, hostUid, members) {
  const pool = activeMembers(members).map(m => m.uid).filter(u => u !== hostUid);
  if (pool.length <= 3) return null;
  const eps = sortEpisodes(episodes).filter(e => e.status === 'done');
  const lastSat = {}, count = {};
  eps.forEach((e, i) => { if (e.sitOutUid) { lastSat[e.sitOutUid] = i; count[e.sitOutUid] = (count[e.sitOutUid] || 0) + 1; } });
  const rot = show?.rotation || [];
  return pool.slice().sort((a, b) =>
    (lastSat[a] ?? -1) - (lastSat[b] ?? -1) || (count[a] || 0) - (count[b] || 0) || rot.indexOf(a) - rot.indexOf(b))[0];
}

export function winnersOf(ep) {
  const sc = ep?.scores || {};
  const players = ep?.playerUids || Object.keys(sc);
  let best = -Infinity, out = [];
  for (const u of players) {
    const v = sc[u] ?? 0;
    if (v > best) { best = v; out = [u]; } else if (v === best) out.push(u);
  }
  return best === -Infinity ? [] : out;
}

// Payout entries for a finished episode (ledger rows, not yet saved).
export function payoutsFor(ep, showIn) {
  const show = withDefaults(showIn);
  const wins = winnersOf(ep);
  const rows = [];
  if (!wins.length) return rows;
  const share = show.tiePolicy === 'split' ? Math.floor(show.winnerPayout / wins.length) : show.winnerPayout;
  for (const u of wins) if (share > 0) rows.push({ uid: u, amount: share, kind: 'payout', episodeId: ep.id, note: wins.length > 1 ? 'Tied for the win' : 'Won the episode' });
  if (show.runnerUpPayout > 0 && wins.length === 1) {
    const sc = ep.scores || {};
    const rest = (ep.playerUids || []).filter(u => !wins.includes(u));
    const second = Math.max(...rest.map(u => sc[u] ?? 0));
    for (const u of rest) if ((sc[u] ?? 0) === second) rows.push({ uid: u, amount: show.runnerUpPayout, kind: 'payout', episodeId: ep.id, note: 'Runner-up' });
  }
  return rows;
}

export function balances(ledger) {
  const b = {};
  for (const e of ledger) b[e.uid] = (b[e.uid] || 0) + (Number(e.amount) || 0);
  return b;
}

export function purchasesIn(ledger, epId, uid) {
  return ledger.filter(e => e.episodeId === epId && e.uid === uid && e.kind === 'purchase').length;
}

export function shopItem(show, id, episode) {
  if (id === 'special' && episode?.special) return { id: 'special', icon: 'gift', ...episode.special };
  return withDefaults(show).shop.find(i => i.id === id) || null;
}

// Items a player can buy in this episode.
export function itemsFor(show, episode) {
  const s = withDefaults(show);
  const game = episode?.game?.type;
  const list = s.shop.filter(i => !i.game || i.game === game);
  if (episode?.special?.name) list.push({ id: 'special', icon: 'gift', target: !!episode.special.target, ...episode.special });
  return list;
}

// Season and all-time table.
export function standings(episodes, ledger, members, season = null, seasonLength = 10) {
  const rows = {};
  const row = uid => rows[uid] || (rows[uid] = { uid, wins: 0, points: 0, played: 0, hosted: 0, sitouts: 0, secrets: 0, earned: 0, spent: 0, best: 0 });
  for (const m of members) if (m.status === 'member') row(m.uid);
  const eps = episodes.filter(e => e.status === 'done' && (season == null || seasonOf(e.number, seasonLength) === season));
  const ids = new Set(eps.map(e => e.id));
  for (const e of eps) {
    if (e.hostUid) row(e.hostUid).hosted++;
    if (e.sitOutUid) row(e.sitOutUid).sitouts++;
    for (const u of e.playerUids || []) {
      const r = row(u);
      r.played++;
      const p = e.scores?.[u] ?? 0;
      r.points += p;
      r.best = Math.max(r.best, p);
    }
    for (const u of winnersOf(e)) row(u).wins++;
    if (e.secret?.byUid && !e.secret?.burned) row(e.secret.byUid).secrets++;
  }
  for (const l of ledger) {
    if (season != null && l.episodeId && !ids.has(l.episodeId)) continue;
    const r = row(l.uid);
    if (l.amount > 0) r.earned += l.amount; else r.spent -= l.amount;
  }
  const bal = balances(ledger);
  return Object.values(rows).map(r => ({ ...r, balance: bal[r.uid] || 0 }))
    .sort((a, b) => b.wins - a.wins || b.points - a.points || b.secrets - a.secrets);
}

export function seasonsIn(episodes, len = 10) {
  const set = new Set(episodes.map(e => seasonOf(e.number, len)));
  if (!set.size) set.add(1);
  return [...set].sort((a, b) => a - b);
}

export const GAME_NAMES = {
  letters: 'Letter Clues', trivia: 'Buzzer Trivia', drawing: 'Doodle Dash', debate: 'Hot Takes', freestyle: 'Freestyle'
};
export const GAME_COLORS = {
  letters: 'var(--sun)', trivia: 'var(--sky)', drawing: 'var(--pink)', debate: 'var(--mint)', freestyle: 'var(--grape)'
};
export const GAME_ICONS = { letters: 'type', trivia: 'question', drawing: 'brush', debate: 'ballot', freestyle: 'wand' };

// Simple matching for the secret word: plural/ing/ed forms, multi-word phrases.
export function stems(word) {
  const w = String(word || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9' ]/g, ' ').trim().replace(/\s+/g, ' ');
  if (!w) return [];
  if (w.includes(' ')) return [w];
  const out = new Set([w]);
  out.add(w + 's'); out.add(w + 'es'); out.add(w + "'s");
  if (w.endsWith('y')) out.add(w.slice(0, -1) + 'ies');
  if (w.endsWith('s')) out.add(w.slice(0, -1));
  if (w.endsWith('es')) out.add(w.slice(0, -2));
  if (w.endsWith('e')) { out.add(w.slice(0, -1) + 'ing'); out.add(w + 'd'); }
  else { out.add(w + 'ing'); out.add(w + 'ed'); }
  return [...out].filter(x => x.length > 1);
}

// Returns the matched slice of the transcript, or null.
export function findSecret(text, forms) {
  const t = ' ' + String(text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ') + ' ';
  for (const f of forms) {
    const i = t.indexOf(' ' + f + ' ');
    if (i >= 0) return f;
  }
  return null;
}
