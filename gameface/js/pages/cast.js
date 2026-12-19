import { html, useMemo } from '../lib/html.js';
import { useStore } from '../store.js';
import { Icon } from '../ui/icons.js';
import { Money, tint, Empty } from '../ui/kit.js';
import { Avatar, EMOTES, emoteFor } from '../avatar/anim.js';
import { href } from '../router.js';
import { standings, sortEpisodes, winnersOf, balances } from '../data/rules.js';
import { PageHead, GameBadge, epLabel, byUid } from './common.js';
import { fmtDate } from '../lib/util.js';

export function CastPage() {
  const s = useStore();
  const table = useMemo(() => standings(s.episodes, s.ledger, s.members), [s.episodes, s.ledger, s.members]);
  const rows = byUid(table);
  const rot = s.show?.rotation || [];
  const cast = s.members.filter(m => m.status === 'member').sort((a, b) => (rot.indexOf(a.uid) + 99) % 99 - (rot.indexOf(b.uid) + 99) % 99);
  return html`<${PageHead} title="The cast" color="pink" icon="cast" sub="Five friends, one rotating host chair, zero mercy."/>
  <div class="wrap section">
    <div class="grid cols-auto" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">
      ${cast.map((m, i) => {
        const r = rows[m.uid] || {};
        return html`<a class=${'card ' + (i % 2 ? 'tilt-r' : 'tilt-l')} href=${href('member', m.uid)} key=${m.uid}
          style="text-decoration:none;overflow:hidden" onMouseEnter=${() => emoteFor(m.uid, 'wave')}>
          <div style=${`background:${tint(m.avatar?.bodyColor, 0.6)};border-bottom:3px solid var(--edge);display:grid;place-items:center;padding:20px 0 6px`}>
            <${Avatar} cfg=${m.avatar} uid=${m.uid} size=${140} title=${m.name}/></div>
          <div class="pad stack tight" style="padding:14px 16px 16px">
            <h3>${m.name}</h3>
            <p class="small muted" style="min-height:40px">${m.tagline || ''}</p>
            <div class="row tight" style="flex-wrap:wrap">
              <span class="chip sun"><${Icon} name="crown"/>${r.wins || 0}</span>
              <span class="chip sky"><${Icon} name="star"/>${r.points || 0} pts</span>
              <span class="chip grape"><${Icon} name="ear"/>${r.secrets || 0}</span>
              <span class="chip"><${Icon} name="coin"/>${r.balance || 0}</span>
            </div>
          </div>
        </a>`;
      })}
    </div>
    <p class="small muted" style="margin-top:18px">Crown = episode wins · star = points scored · ear = secret words found · coin = wallet.</p>
  </div>`;
}

export function MemberPage({ uid }) {
  const s = useStore();
  const m = s.members.find(x => x.uid === uid);
  const map = byUid(s.members);
  const table = useMemo(() => standings(s.episodes, s.ledger, s.members), [s.episodes, s.ledger, s.members]);
  if (!m) return html`<div class="wrap section"><${Empty} icon="user" title="Nobody here">That cast member was not found.</${Empty}></div>`;
  const r = table.find(x => x.uid === uid) || {};
  const rank = table.findIndex(x => x.uid === uid) + 1;
  const eps = sortEpisodes(s.episodes).filter(e => e.hostUid === uid || e.sitOutUid === uid || (e.playerUids || []).includes(uid)).reverse();
  const bal = balances(s.ledger)[uid] || 0;
  return html`<section class="band" style=${`background:${tint(m.avatar?.bodyColor, 0.45)};overflow:hidden`}>
    <div class="sunburst"></div>
    <div class="wrap" style="position:relative;display:grid;grid-template-columns:auto minmax(0,1fr);gap:24px;align-items:end;padding-top:24px">
      <${Avatar} cfg=${m.avatar} uid=${uid} size=${220} title=${m.name}/>
      <div class="stack" style="padding-bottom:26px">
        <span class="chip ink" style="align-self:flex-start">${rank ? '#' + rank + ' all time' : 'New face'}${m.role === 'admin' ? ' · admin' : ''}</span>
        <h1 style="color:#fff;-webkit-text-stroke:3px var(--line);paint-order:stroke fill;text-shadow:4px 4px 0 var(--line)">${m.name}</h1>
        <p style="font-weight:800;font-size:18px;color:var(--line)">${m.tagline || ''}</p>
        <div class="row tight">${EMOTES.slice(0, 5).map(([k, l]) => html`<button class="btn sm" key=${k} onClick=${() => emoteFor(uid, k)}>${l}</button>`)}</div>
      </div>
    </div>
  </section>
  <div class="wrap section stack loose">
    <div class="grid cols-4">
      ${[['crown', 'Wins', r.wins || 0, 'sun'], ['star', 'Points scored', r.points || 0, 'sky'], ['ear', 'Secret words', r.secrets || 0, 'grape'], ['mic', 'Episodes hosted', r.hosted || 0, 'pink']]
        .map(([ic, l, v, c]) => html`<div class=${'card pad ' + c} key=${l}><div class="row"><${Icon} name=${ic} size=${28}/><span style="font-weight:900">${l}</span></div><div class="kpi">${v}</div></div>`)}
    </div>
    <div class="grid cols-2">
      <div class="card pad stack">
        <div class="card-title"><${Icon} name="coin"/><h3>Wallet</h3></div>
        <${Money} n=${bal} big/>
        <p class="small muted">Earned ${r.earned || 0} · spent ${r.spent || 0} · played ${r.played || 0} · sat out ${r.sitouts || 0}</p>
      </div>
      <div class="card pad stack">
        <div class="card-title"><${Icon} name="trophy"/><h3>Best night</h3></div>
        <div class="kpi">${r.best || 0} <span class="kpi-label">points in one episode</span></div>
      </div>
    </div>
    <section class="stack">
      <h2>Episode history</h2>
      ${eps.length ? html`<div class="card"><table class="stack-t">
        <thead><tr><th>Episode</th><th>Game</th><th>Role</th><th class="num">Score</th><th>Result</th></tr></thead>
        <tbody>${eps.map(e => {
          const role = e.hostUid === uid ? 'Host' : e.sitOutUid === uid ? 'Sat out' : 'Player';
          const won = winnersOf(e).includes(uid) && e.status === 'done' && role === 'Player';
          return html`<tr key=${e.id}>
            <td data-l="Episode"><a href=${href('ep', e.id)} style="font-weight:900">${epLabel(e, s.show)} · ${e.title || 'Episode ' + e.number}</a><div class="tiny muted">${fmtDate(e.date)}</div></td>
            <td data-l="Game"><${GameBadge} type=${e.game?.type}/></td>
            <td data-l="Role">${role}</td>
            <td data-l="Score" class="num" style="font:400 22px var(--display)">${role === 'Player' ? (e.scores?.[uid] ?? 0) : '–'}</td>
            <td data-l="Result">${e.status !== 'done' ? html`<span class="chip">Upcoming</span>` : won ? html`<span class="chip sun"><${Icon} name="crown"/>Won</span>`
              : e.secret?.byUid === uid ? html`<span class="chip grape"><${Icon} name="ear"/>Found the word</span>` : ''}</td>
          </tr>`;
        })}</tbody></table></div>` : html`<${Empty} icon="clapper" title="No episodes yet"/>`}
    </section>
  </div>`;
}
