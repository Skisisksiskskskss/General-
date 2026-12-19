// Season table, all-time records and everyone's wallet.
import { html, useState } from '../lib/html.js';
import { useStore, meOf } from '../store.js';
import { Icon } from '../ui/icons.js';
import { Face, Seg, Money, Empty, toast, confirmBox, currencyName } from '../ui/kit.js';
import { Avatar } from '../avatar/anim.js';
import { href } from '../router.js';
import { fmtClock } from '../lib/util.js';
import { standings, seasonOf, seasonsIn, sortEpisodes, withDefaults, winnersOf } from '../data/rules.js';
import { PageHead, byUid } from './common.js';
import { fmtDate } from '../lib/util.js';

export function StandingsPage() {
  const s = useStore();
  const me = meOf(s);
  const show = withDefaults(s.show);
  const len = show.seasonLength;
  const done = sortEpisodes(s.episodes).filter(e => e.status === 'done');
  const current = done.length ? seasonOf(done[done.length - 1].number, len) : 1;
  const seasons = seasonsIn(done, len);
  const [season, setSeason] = useState(current);
  const map = byUid(s.members);
  const table = standings(s.episodes, s.ledger, s.members, season === 'all' ? null : season, len);
  const inSeason = done.filter(e => season === 'all' || seasonOf(e.number, len) === season);
  const leftInSeason = season === 'all' ? null : Math.max(0, season * len - Math.max(0, ...done.map(e => e.number)));
  const top = table.filter(r => r.played).slice(0, 3);

  return html`<${PageHead} title="Standings" color="sky" icon="trophy"
      sub=${season === 'all' ? `All time · ${done.length} episodes` : `Season ${season} · ${inSeason.length} of ${len} episodes played${leftInSeason ? ` · ${leftInSeason} to go, the last one is the finale` : ''}`}/>
  <div class="wrap section stack loose">
    <div><${Seg} value=${season} onChange=${setSeason} options=${[...seasons.map(n => [n, 'Season ' + n]), ['all', 'All time']]}/></div>
    ${top.length ? html`<div class="card pad-lg podium-big">
      ${[1, 0, 2].map(i => top[i] ? html`<div class=${'pb p' + (i + 1)} key=${top[i].uid}>
        <a href=${href('member', top[i].uid)} class="pb-av"><${Avatar} cfg=${map[top[i].uid]?.avatar} uid=${top[i].uid} size=${i === 0 ? 190 : 150}/></a>
        <div class="pb-block"><b>${i + 1}</b><span>${map[top[i].uid]?.name}</span><small>${top[i].wins} win${top[i].wins === 1 ? '' : 's'} · ${top[i].points} pts</small></div>
      </div>` : html`<div key=${'e' + i}></div>`)}
    </div>` : html`<${Empty} icon="trophy" title="No episodes yet this season">The table fills in as episodes are recorded. Wins count first, then total points, then secret words.</${Empty}>`}

    <div class="card">
      <table class="stand-t">
        <thead><tr><th>#</th><th>Member</th><th>Wins</th><th>Points</th><th>Played</th><th>Best</th><th>Secret words</th><th>Hosted</th><th>${show.currency}</th></tr></thead>
        <tbody>${table.map((r, i) => html`<tr key=${r.uid} class=${r.uid === me?.uid ? 'mine' : ''}>
          <td data-l="Rank"><b>${i + 1}</b></td>
          <td data-l="Member"><a class="who" href=${href('member', r.uid)}><${Face} m=${map[r.uid]} size=${30}/>${map[r.uid]?.name || '?'}</a></td>
          <td data-l="Wins"><b>${r.wins}</b></td><td data-l="Points">${r.points}</td><td data-l="Played">${r.played}</td>
          <td data-l="Best">${r.best}</td><td data-l="Secrets">${r.secrets}</td><td data-l="Hosted">${r.hosted}</td>
          <td data-l=${show.currency}><${Money} n=${r.balance}/></td></tr>`)}</tbody>
      </table>
    </div>
    <p class="small muted" style="margin-top:-12px">Ranked by wins, then points, then secret words. Seasons reset the table, never the wallets.</p>

    <div class="grid cols-2">
      <${Records} done=${done} map=${map}/>
      <${Wallets} s=${s} me=${me} map=${map} show=${show}/>
    </div>
  </div>`;
}

// [uid, count] of the single leader, or null when nobody has any or it's a tie at the top.
function top(counts) {
  const r = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return r.length && (r.length === 1 || r[0][1] > r[1][1]) ? r[0] : null;
}

function Records({ done, map }) {
  let best = null, close = null, secretFast = null;
  const streak = {}; let longest = { uid: null, n: 0 };
  const found = {}, used = {};
  for (const e of done) {
    if (e.secret?.byUid) found[e.secret.byUid] = (found[e.secret.byUid] || 0) + 1;
    for (const p of e.purchases || []) if (p.uid) used[p.uid] = (used[p.uid] || 0) + 1;
    for (const u of e.playerUids || []) {
      const p = e.scores?.[u] ?? 0;
      if (!best || p > best.p) best = { uid: u, p, ep: e };
    }
    const sc = (e.playerUids || []).map(u => e.scores?.[u] ?? 0).sort((a, b) => b - a);
    if (sc.length > 1 && sc[0] !== sc[1] && (!close || sc[0] - sc[1] < close.gap)) close = { gap: sc[0] - sc[1], ep: e };
    if (e.secret?.byUid && e.secret.t != null && (!secretFast || e.secret.t < secretFast.t)) secretFast = { uid: e.secret.byUid, t: e.secret.t, ep: e };
    const w = winnersOf(e);
    for (const u of Object.keys(streak)) if (!w.includes(u)) streak[u] = 0;
    for (const u of w) { streak[u] = (streak[u] || 0) + 1; if (streak[u] > longest.n) longest = { uid: u, n: streak[u] }; }
  }
  const rows = [
    best && ['star', 'Biggest score', `${map[best.uid]?.name} · ${best.p} points`, best.ep],
    longest.uid && longest.n > 1 && ['fire', 'Longest win streak', `${map[longest.uid]?.name} · ${longest.n} in a row`, null],
    close && ['bolt', 'Closest finish', `Won by ${close.gap} point${close.gap === 1 ? '' : 's'}`, close.ep],
    secretFast && ['lock', 'Fastest secret word', `${map[secretFast.uid]?.name} · ${fmtClock(secretFast.t)} into the episode`, secretFast.ep],
    top(found) && ['ear', 'Secret word hunter', `${map[top(found)[0]]?.name} · found ${top(found)[1]}`, null],
    top(used) && ['bag', 'Biggest shopper', `${map[top(used)[0]]?.name} · ${top(used)[1]} item${top(used)[1] === 1 ? '' : 's'} used`, null]
  ].filter(Boolean);
  return html`<div class="card pad stack">
    <div class="panel-title"><${Icon} name="crown"/>Records</div>
    ${rows.length ? rows.map(([ic, label, text, ep]) => html`<div class="spread" key=${label}>
      <span class="row tight"><span class="chip sun"><${Icon} name=${ic}/></span><span class="stack" style="gap:0"><b>${label}</b><span class="small muted">${text}</span></span></span>
      ${ep ? html`<a class="btn sm ghost" href=${href('ep', ep.id)}>Ep ${ep.number}</a>` : null}</div>`)
      : html`<p class="small muted">Records show up after a few episodes.</p>`}
  </div>`;
}

function Wallets({ s, me, map, show }) {
  const [who, setWho] = useState('all');
  const isAdmin = me?.role === 'admin';
  const rows = s.ledger.slice().reverse().filter(l => who === 'all' || l.uid === who).slice(0, 40);
  const epNum = id => s.episodes.find(e => e.id === id)?.number;
  async function remove(l) {
    if (!(await confirmBox('Remove this entry?', `${map[l.uid]?.name}: ${l.amount > 0 ? '+' : ''}${l.amount} · ${l.note || l.kind}`, 'Remove', true))) return;
    await s.backend.removeLedger(l.id);
    toast('Entry removed', 'good');
  }
  return html`<div class="card pad stack">
    <div class="spread"><div class="panel-title" style="margin:0"><${Icon} name="coin"/>Wallet history</div>
      <select value=${who} onChange=${e => setWho(e.target.value)} style="width:auto" aria-label="Whose history">
        <option value="all">Everyone</option>${s.members.filter(m => m.status === 'member').map(m => html`<option value=${m.uid}>${m.name}</option>`)}</select></div>
    ${rows.length ? html`<div class="feed" style="max-height:360px">${rows.map(l => html`<div class="feed-item spread" key=${l.id}>
      <span class="row tight"><${Face} m=${map[l.uid]} size=${24}/><span><b>${map[l.uid]?.name}</b> · ${l.note || l.kind}${l.episodeId && epNum(l.episodeId) ? html` <span class="muted">(ep ${epNum(l.episodeId)})</span>` : ''}</span></span>
      <span class="row tight"><b style=${`color:${l.amount > 0 ? 'var(--mint-deep, #17a673)' : 'var(--tomato)'}`}>${l.amount > 0 ? '+' : ''}${l.amount}</b>
        <span class="tiny muted">${fmtDate(l.at)}</span>
        ${isAdmin ? html`<button class="btn sm icon ghost" title="Remove" aria-label="Remove entry" onClick=${() => remove(l)}><${Icon} name="trash" size=${16}/></button>` : null}</span>
    </div>`)}</div>` : html`<p class="small muted">No ${currencyName()} have changed hands yet.</p>`}
    ${isAdmin ? html`<${Adjust} s=${s} show=${show}/>` : null}
  </div>`;
}

function Adjust({ s, show }) {
  const [uid, setUid] = useState('');
  const [amount, setAmount] = useState(1);
  const [note, setNote] = useState('');
  async function add() {
    if (!uid || !amount) return;
    await s.backend.addLedger({ uid, amount: Number(amount), kind: 'adjust', note: note.trim() || (amount > 0 ? 'Bonus from the admin' : 'Adjustment by the admin') });
    setNote('');
    toast('Wallet updated', 'coin');
  }
  return html`<details class="tiny-details"><summary><b class="small">Admin: adjust a wallet</b></summary>
    <div class="row" style="margin-top:8px">
      <select value=${uid} onChange=${e => setUid(e.target.value)} style="width:auto"><option value="">Who…</option>${s.members.filter(m => m.status === 'member').map(m => html`<option value=${m.uid}>${m.name}</option>`)}</select>
      <input type="number" value=${amount} onInput=${e => setAmount(e.target.value)} style="width:90px" aria-label=${'Amount of ' + show.currency}/>
      <input value=${note} onInput=${e => setNote(e.target.value)} placeholder="Why" style="flex:1;min-width:140px"/>
      <button class="btn sun" onClick=${add} disabled=${!uid || !Number(amount)}>Apply</button></div>
  </details>`;
}
