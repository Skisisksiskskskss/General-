import { html, useMemo } from '../lib/html.js';
import { useStore, meOf } from '../store.js';
import { Icon } from '../ui/icons.js';
import { Face, Money, Wave, Empty } from '../ui/kit.js';
import { Avatar, emoteFor } from '../avatar/anim.js';
import { href } from '../router.js';
import { standings, balances, seasonOf, epInSeason, sortEpisodes, rotationFrom, purchasesIn, GAME_NAMES } from '../data/rules.js';
import { byUid, GameBadge, whenText, Countdown, upcoming, useNextHost, epLabel, WinnerLine, finaleTag, nextNumber } from './common.js';

export function HomePage() {
  const s = useStore();
  const me = meOf(s);
  const map = byUid(s.members);
  const show = s.show || {};
  const len = show.seasonLength || 10;
  const next = upcoming(s.episodes);
  const nextHostUid = useNextHost(s);
  const hostUid = next ? next.hostUid : nextHostUid;
  const done = sortEpisodes(s.episodes).filter(e => e.status === 'done');
  const num = next ? next.number : nextNumber(s.episodes);
  const season = seasonOf(num, len);
  const table = useMemo(() => standings(s.episodes, s.ledger, s.members, season, len), [s.episodes, s.ledger, s.members, season, len]);
  const bal = balances(s.ledger);
  const rot = rotationFrom(show, show.rotation?.[0], s.members);
  const iAmHost = me && hostUid === me.uid;
  const cast = rot.length ? rot.map(u => map[u]).filter(Boolean) : s.members.filter(m => m.status === 'member');

  let cta;
  if (next && next.status === 'live') cta = html`<a class="btn xl primary" href=${href('studio', next.id)}><${Icon} name="mic" size=${30}/>Join the studio</a>`;
  else if (next && iAmHost) cta = html`<a class="btn xl primary" href=${href('studio', next.id)}><${Icon} name="mic" size=${30}/>Open your studio</a>
    <a class="btn lg" href=${href('plan', next.id)}><${Icon} name="edit"/>Edit plan</a>`;
  else if (next) cta = html`<a class="btn lg sun" href=${href('ep', next.id)}><${Icon} name="clapper"/>See episode ${next.number}</a>
    ${next.playerUids?.includes(me?.uid) ? html`<a class="btn lg" href=${href('studio', next.id)}><${Icon} name="headphones"/>Mic check</a>` : null}`;
  else if (iAmHost) cta = html`<a class="btn xl primary" href=${href('plan', 'new')}><${Icon} name="plus" size=${30}/>Plan episode ${num}</a>`;
  else cta = html`<span class="chip ink" style="font-size:16px;padding:8px 16px">Waiting on ${map[hostUid]?.name || 'the next host'} to plan episode ${num}</span>`;

  return html`
  <section class="band sun hero">
    <div class="sunburst"></div>
    <div class="wrap hero-grid">
      <div class="hero-copy stack">
        <div class="row">
          <span class="chip ink">Season ${season} · Episode ${epInSeason(num, len)} of ${len}</span>
          ${next ? html`<${Countdown} at=${next.date}/>` : null}
        </div>
        <h1 class="hero-title">${next ? next.title || 'Episode ' + num : 'Episode ' + num + ' is up for grabs'}</h1>
        <p class="hero-sub">${next
          ? html`${map[next.hostUid]?.name || 'Someone'} hosts ${GAME_NAMES[next.game?.type] || 'a game'} · ${whenText(next.date)}`
          : html`${map[hostUid]?.name || 'The next host'} is up in the hosting rotation.`}</p>
        <div class="row" style="margin-top:6px">${cta}<a class="btn lg" href="#watch"><${Icon} name="monitor"/>Watch a bot show</a></div>
      </div>
      <div class="cast-line" aria-label="The cast">
        ${cast.map(m => {
          const isHost = m.uid === hostUid;
          const sitting = next && next.sitOutUid === m.uid;
          return html`<button class=${'slot' + (isHost ? ' next' : '')} key=${m.uid} title=${m.name}
            style="background:none;border:0;padding:0;cursor:pointer" onMouseEnter=${() => emoteFor(m.uid, 'wave')} onClick=${() => { location.hash = href('member', m.uid); }}>
            <${Avatar} cfg=${m.avatar} uid=${m.uid} size=${isHost ? 168 : 128} title=${m.name}/>
            <span class=${'chip tag ' + (isHost ? 'tomato' : sitting ? '' : 'sky')}>${isHost ? html`<${Icon} name="mic"/>` : null}${m.name}${sitting ? ' · sits out' : ''}</span>
          </button>`;
        })}
      </div>
    </div>
  </section>
  <${Wave} color="var(--sun)" flip/>

  <div class="wrap stack loose" style="margin-top:12px">
    ${next ? html`<${NextCard} ep=${next} map=${map} show=${show} me=${me}/>` : null}

    <div class="grid cols-3">
      <div class="card pad stack">
        <div class="card-title"><${Icon} name="coin"/><h3>Your wallet</h3></div>
        ${me ? html`<${Money} n=${bal[me.uid] || 0} big/>
          <p class="small muted">${next ? `You can make ${Math.max(0, (show.purchaseCap ?? 2) - purchasesIn(s.ledger, next.id, me.uid))} more purchase${(show.purchaseCap ?? 2) === 1 ? '' : 's'} in episode ${next.number}.` : 'Win an episode to earn more.'}</p>` : null}
        ${me ? html`<div class="stack tight">${s.ledger.filter(l => l.uid === me.uid).slice(-3).reverse().map(l => html`<div class="spread small" key=${l.id}>
          <span class="muted" style="font-weight:800">${l.note || l.kind}</span><b style=${`color:${l.amount < 0 ? 'var(--tomato)' : 'var(--mint)'}`}>${l.amount > 0 ? '+' : ''}${l.amount}</b></div>`)}</div>` : null}
        <a class="btn sm" href="#shop" style="align-self:flex-start;margin-top:auto"><${Icon} name="bag"/>Open the shop</a>
      </div>
      <div class="card pad stack">
        <div class="card-title"><${Icon} name="trophy"/><h3>Season ${season} so far</h3></div>
        ${table.some(r => r.played) ? html`<div class="podium-row">
          ${[1, 0, 2].map(i => table[i] ? html`<div class=${'pod p' + (i + 1)} key=${i}>
            <${Face} m=${map[table[i].uid]} size=${i === 0 ? 56 : 44}/>
            <b class="small">${map[table[i].uid]?.name}</b>
            <div class="pod-block">${table[i].wins}<small>${table[i].wins === 1 ? 'win' : 'wins'}</small></div>
          </div>` : html`<div></div>`)}
        </div>` : html`<p class="muted">No finished episodes this season yet.</p>`}
        <a class="btn sm" href="#standings" style="align-self:flex-start"><${Icon} name="list"/>Full table</a>
      </div>
      <div class="card pad stack">
        <div class="card-title"><${Icon} name="refresh"/><h3>Hosting rotation</h3></div>
        <div class="stack tight">
          ${rotationFrom(show, hostUid, s.members).map((u, i) => html`<div class="spread" key=${u}
            style=${i === 0 ? 'background:var(--sun);color:var(--line);border:2.5px solid var(--edge);border-radius:12px;padding:4px 10px 4px 4px' : 'padding:0 10px 0 6px'}>
            <span class="who"><${Face} m=${map[u]} size=${i === 0 ? 38 : 30}/>${map[u]?.name}</span>
            <span class="small" style="font-weight:900">Episode ${num + i}${i === 0 ? ' · next' : ''}</span></div>`)}
        </div>
        <p class="small muted">Hosting goes in this order no matter who wins.</p>
      </div>
    </div>

    <section>
      <div class="section-head"><h2>Recent episodes</h2><a class="btn sm" href="#episodes">All episodes<${Icon} name="arrow"/></a></div>
      ${done.length ? html`<div class="grid cols-3">
        ${done.slice(-3).reverse().map(ep => html`<a class="card pad stack" href=${href('ep', ep.id)} key=${ep.id} style="text-decoration:none">
          <div class="spread"><span class="chip">${epLabel(ep, show)}</span><${GameBadge} type=${ep.game?.type}/></div>
          <h3>${ep.title || 'Episode ' + ep.number}</h3>
          <div class="spread"><${WinnerLine} ep=${ep} members=${s.members}/>${finaleTag(ep, show)}</div>
          <p class="small muted">${ep.secret?.byUid ? `${map[ep.secret.byUid]?.name} found the secret word “${ep.secret.word}”`
            : ep.secret?.burned ? `Secret word “${ep.secret.word}” got burned` : ep.secret?.word ? `Nobody said “${ep.secret.word}”` : ''}</p>
        </a>`)}
      </div>` : html`<${Empty} icon="clapper" title="No episodes yet">Plan the first one and it shows up here.</${Empty}>`}
    </section>
  </div>`;
}

function NextCard({ ep, map, show, me }) {
  const host = map[ep.hostUid];
  return html`<div class="card ticket" style="display:grid;grid-template-columns:auto minmax(0,1fr);overflow:hidden">
    <div style="background:var(--tomato);color:#fff;border-right:3px dashed var(--edge);padding:20px 22px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:120px">
      <span style="font-weight:900;font-size:13px;letter-spacing:1px">EPISODE</span>
      <b style="font:400 62px/1 var(--display);-webkit-text-stroke:2px var(--line);paint-order:stroke fill;text-shadow:3px 3px 0 var(--line)">${ep.number}</b>
      ${finaleTag(ep, show)}
    </div>
    <div style="padding:18px 20px" class="stack">
      <div class="spread">
        <div class="row"><${GameBadge} type=${ep.game?.type} big/><span class="chip">${epLabel(ep, show)}</span>
          <span class=${'chip ' + (ep.status === 'ready' ? 'mint' : ep.status === 'live' ? 'live' : '')}>${ep.status === 'ready' ? 'Ready to record' : ep.status === 'live' ? 'Live' : 'Being planned'}</span></div>
        <span class="small" style="font-weight:900"><${Icon} name="calendar" size=${18}/> ${whenText(ep.date)}</span>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px">
        <div class="stack tight"><span class="kpi-label">HOST</span><span class="who"><${Face} m=${host} size=${44}/>${host?.name}</span></div>
        <div class="stack tight"><span class="kpi-label">PLAYERS</span><span class="row tight">${(ep.playerUids || []).map(u => html`<${Face} m=${map[u]} size=${44} key=${u}/>`)}</span></div>
        <div class="stack tight"><span class="kpi-label">SITTING OUT</span>${ep.sitOutUid ? html`<span class="who"><${Face} m=${map[ep.sitOutUid]} size=${44}/>${map[ep.sitOutUid]?.name}</span>` : html`<span class="muted">Nobody</span>`}</div>
        <div class="stack tight"><span class="kpi-label">HOST SPECIAL</span>${ep.special?.name ? html`<span style="font-weight:900"><${Icon} name="gift" size=${18}/> ${ep.special.name} · ${ep.special.cost}</span>` : html`<span class="muted">None yet</span>`}</div>
      </div>
      <div class="row">
        ${ep.secretSet ? html`<span class="chip grape"><${Icon} name="lock"/>Secret word locked in</span>`
          : ep.hostUid === me?.uid ? html`<a class="chip tomato" href=${href('plan', ep.id)}><${Icon} name="alert"/>Pick your secret word</a>`
          : html`<span class="chip"><${Icon} name="lock"/>No secret word yet</span>`}
        <a class="btn sm" href=${href('ep', ep.id)}>Details<${Icon} name="arrow"/></a>
      </div>
    </div>
  </div>`;
}
