// Bits several pages share.
import { html, useState, useEffect, useMemo } from '../lib/html.js';
import { Icon } from '../ui/icons.js';
import { Face } from '../ui/kit.js';
import { GAME_NAMES, GAME_COLORS, GAME_ICONS, seasonOf, isFinale, epInSeason, sortEpisodes, nextHost, winnersOf } from '../data/rules.js';
import { fmtDay } from '../lib/util.js';

export function byUid(members) {
  const m = {};
  for (const x of members) m[x.uid] = x;
  return m;
}

export function GameBadge({ type, big }) {
  const t = type || 'freestyle';
  return html`<span class="chip" style=${`background:${GAME_COLORS[t]};color:${t === 'freestyle' ? '#fff' : 'var(--line)'};${big ? 'font-size:16px;padding:5px 14px' : ''}`}>
    <${Icon} name=${GAME_ICONS[t]}/>${GAME_NAMES[t] || 'Game'}</span>`;
}

export function epLabel(ep, show) {
  const len = show?.seasonLength || 10;
  return `S${seasonOf(ep.number, len)} · E${epInSeason(ep.number, len)}`;
}

export function whenText(ms, now = Date.now()) {
  if (!ms) return 'Date to be set';
  const d = new Date(ms), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = 86400000;
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const diff = Math.floor((new Date(ms).setHours(0, 0, 0, 0) - start.getTime()) / day);
  if (diff === 0) return 'Tonight · ' + t;
  if (diff === 1) return 'Tomorrow · ' + t;
  if (diff > 1 && diff < 7) return d.toLocaleDateString([], { weekday: 'long' }) + ' · ' + t;
  if (diff < 0) return fmtDay(ms);
  return fmtDay(ms) + ' · ' + t;
}

export function Countdown({ at }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(i); }, []);
  if (!at) return null;
  const ms = at - now;
  if (ms <= 0) return html`<span class="chip tomato">Recording time</span>`;
  const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, m = Math.floor(ms / 60000) % 60;
  const parts = d ? [d + 'd', h + 'h'] : h ? [h + 'h', m + 'm'] : [m + 'm'];
  return html`<span class="chip ink"><${Icon} name="timer"/>in ${parts.join(' ')}</span>`;
}

// The episode that matters right now: live > ready/draft (soonest) > none.
export function upcoming(episodes) {
  const eps = sortEpisodes(episodes);
  return eps.find(e => e.status === 'live') || eps.find(e => e.status === 'ready' || e.status === 'draft') || null;
}

export function nextNumber(episodes) {
  return episodes.reduce((m, e) => Math.max(m, e.number || 0), 0) + 1;
}

export function useNextHost(s) {
  return useMemo(() => nextHost(s.show, s.episodes.filter(e => e.status === 'done' || e.status === 'live'), s.members), [s.show, s.episodes, s.members]);
}

export function FacesRow({ uids, members, size = 34 }) {
  const map = byUid(members);
  return html`<span class="row tight">${uids.map(u => html`<${Face} m=${map[u]} size=${size} key=${u}/>`)}</span>`;
}

export function WinnerLine({ ep, members }) {
  const map = byUid(members);
  const w = winnersOf(ep);
  if (!w.length) return html`<span class="muted">No winner</span>`;
  return html`<span class="row tight"><${Icon} name="crown" size=${18}/>${w.map(u => html`<span class="who" key=${u}><${Face} m=${map[u]} size=${26}/>${map[u]?.name}</span>`)}</span>`;
}

export function finaleTag(ep, show) {
  return isFinale(ep.number, show?.seasonLength || 10) ? html`<span class="chip tomato"><${Icon} name="fire"/>Finale</span>` : null;
}

export function PageHead({ title, sub, color = 'sky', children, icon }) {
  return html`<section class=${'band ' + color} style="overflow:hidden">
    <div class="sunburst"></div>
    <div class="wrap" style="position:relative;padding:34px 18px 30px">
      <div class="spread">
        <div class="stack tight">
          <h1 style="color:#fff;-webkit-text-stroke:2.5px var(--line);paint-order:stroke fill;text-shadow:4px 4px 0 var(--line)">
            ${icon ? html`<span style="display:inline-flex;vertical-align:-4px;margin-right:10px;color:${color === 'ink' ? 'var(--sun)' : 'var(--line)'}"><${Icon} name=${icon} size=${40}/></span>` : null}${title}</h1>
          ${sub ? html`<p style="font-weight:800;font-size:17px;max-width:640px">${sub}</p>` : null}
        </div>
        ${children ? html`<div class="row">${children}</div>` : null}
      </div>
    </div>
  </section>`;
}
