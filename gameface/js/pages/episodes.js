import { html, useState } from '../lib/html.js';
import { useStore, meOf } from '../store.js';
import { Icon } from '../ui/icons.js';
import { Face, Seg, Empty } from '../ui/kit.js';
import { href } from '../router.js';
import { sortEpisodes, seasonOf, seasonsIn, isFinale } from '../data/rules.js';
import { PageHead, GameBadge, byUid, WinnerLine, whenText, useNextHost, nextNumber } from './common.js';
import { fmtDate, fmtClock } from '../lib/util.js';

export function EpisodesPage() {
  const s = useStore();
  const me = meOf(s);
  const len = s.show?.seasonLength || 10;
  const seasons = seasonsIn(s.episodes, len);
  const [season, setSeason] = useState('all');
  const map = byUid(s.members);
  const nextHostUid = useNextHost(s);
  const eps = sortEpisodes(s.episodes).filter(e => season === 'all' || seasonOf(e.number, len) === season);
  const upcoming = eps.filter(e => e.status !== 'done');
  const done = eps.filter(e => e.status === 'done').reverse();
  const canPlan = me && (me.uid === nextHostUid || me.role === 'admin') && !s.episodes.some(e => e.status === 'draft' || e.status === 'ready' || e.status === 'live');
  return html`<${PageHead} title="Episodes" color="tomato" icon="clapper" sub=${`${done.length} recorded · seasons are ${len} episodes long and the last one is a finale.`}>
      ${canPlan ? html`<a class="btn lg sun" href=${href('plan', 'new')}><${Icon} name="plus"/>Plan episode ${nextNumber(s.episodes)}</a>` : null}
    </${PageHead}>
  <div class="wrap section stack loose">
    ${seasons.length > 1 ? html`<${Seg} value=${season} onChange=${setSeason} options=${[['all', 'All seasons'], ...seasons.map(n => [n, 'Season ' + n])]}/>` : null}
    ${upcoming.length ? html`<section class="stack"><h2>Coming up</h2>${upcoming.map(e => html`<${EpRow} ep=${e} map=${map} show=${s.show} members=${s.members} key=${e.id}/>`)}</section>` : null}
    <section class="stack">
      <h2>Recorded</h2>
      ${done.length ? done.map(e => html`<${EpRow} ep=${e} map=${map} show=${s.show} members=${s.members} key=${e.id}/>`)
        : html`<${Empty} icon="clapper" title="Nothing recorded yet">Finished episodes land here with scores, the secret word and editor markers.</${Empty}>`}
    </section>
  </div>`;
}

function EpRow({ ep, map, show, members }) {
  const len = show?.seasonLength || 10;
  const fin = isFinale(ep.number, len);
  return html`<a class=${'card ep-card' + (fin ? ' finale' : '')} href=${href('ep', ep.id)} style="text-decoration:none">
    <div class="ep-num"><small>S${seasonOf(ep.number, len)}</small><b>${ep.number}</b><small>${fin ? 'FINALE' : 'EPISODE'}</small></div>
    <div class="stack tight">
      <div class="row tight"><${GameBadge} type=${ep.game?.type}/>
        ${ep.status === 'done' ? html`<span class="chip">${fmtDate(ep.date)}</span>` : html`<span class=${'chip ' + (ep.status === 'live' ? 'live' : ep.status === 'ready' ? 'mint' : '')}>${ep.status === 'live' ? 'Live now' : ep.status === 'ready' ? 'Ready' : 'Draft'} · ${whenText(ep.date)}</span>`}
        ${ep.duration ? html`<span class="chip"><${Icon} name="timer"/>${fmtClock(ep.duration)}</span>` : null}</div>
      <h3>${ep.title || 'Episode ' + ep.number}</h3>
      <div class="row" style="gap:14px">
        <span class="who"><${Face} m=${map[ep.hostUid]} size=${28}/><span class="small">Host · ${map[ep.hostUid]?.name || '?'}</span></span>
        <span class="row tight">${(ep.playerUids || []).map(u => html`<${Face} m=${map[u]} size=${28} key=${u}/>`)}</span>
      </div>
    </div>
    <div class="stack tight" style="align-items:flex-end">
      ${ep.status === 'done' ? html`<${WinnerLine} ep=${ep} members=${members}/>
        <span class="small muted">${ep.secret?.byUid ? `Secret word: ${ep.secret.word} · ${map[ep.secret.byUid]?.name}` : ep.secret?.burned ? `Secret word burned` : ep.secret?.word ? `Secret word unclaimed` : ''}</span>`
        : html`<span class="btn sm">Open<${Icon} name="arrow"/></span>`}
    </div>
  </a>`;
}
