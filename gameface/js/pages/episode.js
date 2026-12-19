import { html, useState } from '../lib/html.js';
import { useStore, meOf } from '../store.js';
import { Icon } from '../ui/icons.js';
import { Face, Empty, Tabs, toast, confirmBox, Notice } from '../ui/kit.js';
import { Avatar } from '../avatar/anim.js';
import { href, go } from '../router.js';
import { winnersOf, GAME_NAMES, GAME_COLORS, shopItem } from '../data/rules.js';
import { byUid, GameBadge, epLabel, whenText, finaleTag } from './common.js';
import { fmtClock, fmtDate, copyText, downloadText, safeFile } from '../lib/util.js';
import { audacityLabels, csv, chapters, notesFor, describe } from '../studio/exports.js';
import { capabilities } from '../env.js';
import { SavedTakes } from '../studio/takes.js';
import { ThumbMaker } from './thumb.js';

export function EpisodePage({ id }) {
  const s = useStore();
  const me = meOf(s);
  const ep = s.episodes.find(e => e.id === id);
  if (!ep) return html`<div class="wrap section"><${Empty} icon="clapper" title="Episode not found">It may have been deleted.</${Empty}></div>`;
  const map = byUid(s.members);
  const names = Object.fromEntries(s.members.map(m => [m.uid, m.name]));
  const canEdit = me && (me.uid === ep.hostUid || me.role === 'admin');
  const inIt = me && (me.uid === ep.hostUid || (ep.playerUids || []).includes(me.uid));
  const type = ep.game?.type || 'freestyle';
  const done = ep.status === 'done';

  async function del() {
    if (!(await confirmBox('Delete this episode?', `Episode ${ep.number} and its plan will be removed. Wallet entries stay unless you remove them in the shop.`, 'Delete', true))) return;
    await s.backend.deleteEpisode(ep.id);
    toast('Episode deleted', 'good');
    go('episodes');
  }

  return html`<section class="band" style=${`background:${GAME_COLORS[type]};overflow:hidden`}>
    <div class="sunburst"></div>
    <div class="wrap" style="position:relative;padding:30px 18px">
      <div class="stack">
        <div class="row"><span class="chip ink">${epLabel(ep, s.show)}</span><${GameBadge} type=${type}/>${finaleTag(ep, s.show)}
          <span class="chip">${done ? fmtDate(ep.date) : whenText(ep.date)}</span>
          ${ep.duration ? html`<span class="chip"><${Icon} name="timer"/>${fmtClock(ep.duration)}</span>` : null}</div>
        <h1 style="color:#fff;-webkit-text-stroke:3px var(--line);paint-order:stroke fill;text-shadow:4px 4px 0 var(--line)">${ep.title || 'Episode ' + ep.number}</h1>
        <div class="row">
          <span class="who" style="color:var(--line)"><${Face} m=${map[ep.hostUid]} size=${40}/>Hosted by ${map[ep.hostUid]?.name || '?'}</span>
          ${!done && inIt ? html`<a class="btn primary" href=${href('studio', ep.id)}><${Icon} name="mic"/>${me.uid === ep.hostUid ? 'Open studio' : 'Join studio'}</a>` : null}
          ${!done && canEdit ? html`<a class="btn" href=${href('plan', ep.id)}><${Icon} name="edit"/>Edit plan</a>` : null}
          ${!done ? html`<a class="btn" href=${href('stage', ep.id)}><${Icon} name="monitor"/>Stage view</a>` : null}
          ${canEdit ? html`<button class="btn ghost" onClick=${del}><${Icon} name="trash"/>Delete</button>` : null}
        </div>
      </div>
    </div>
  </section>
  <div class="wrap section stack loose">
    ${done ? html`<${Results} ep=${ep} map=${map}/>` : html`<${Upcoming} ep=${ep} map=${map} me=${me}/>`}
    ${done ? html`<div class="grid cols-2">
      <${Timeline} ep=${ep} map=${map} names=${names}/>
      <${EditorKit} ep=${ep} names=${names} show=${s.show} canEdit=${canEdit}/>
    </div>` : null}
    ${done || ep.playerUids?.length ? html`<${ThumbMaker} ep=${ep} map=${map} show=${s.show}/>` : null}
    ${!s.demo ? html`<${SavedTakes} ep=${ep} show=${s.show} members=${s.members}/>` : null}
  </div>`;
}

function Upcoming({ ep, map, me }) {
  const type = ep.game?.type;
  const cfg = ep.game?.config || {};
  return html`<div class="grid cols-2">
    <div class="card pad stack">
      <div class="card-title"><${Icon} name="cast"/><h3>Who's in</h3></div>
      <div class="grid cols-3">
        ${(ep.playerUids || []).map(u => html`<div class="stack tight" style="align-items:center" key=${u}>
          <${Avatar} cfg=${map[u]?.avatar} uid=${u} size=${90}/><b>${map[u]?.name}</b></div>`)}
      </div>
      ${ep.sitOutUid ? html`<p class="small muted"><${Icon} name="headphones" size=${18}/> ${map[ep.sitOutUid]?.name} sits this one out.</p>` : null}
    </div>
    <div class="card pad stack">
      <div class="card-title"><${Icon} name="sparkle"/><h3>The game</h3></div>
      <h4>${GAME_NAMES[type]}</h4>
      ${type === 'letters' ? html`<ul class="small" style="margin:0;padding-left:20px">
        <li>${cfg.preset === 'original' ? 'Original rules' : 'Gameface refined rules'}</li>
        <li>Letters swap every ${cfg.swapEvery || 3} rounds${cfg.ladder ? ` · word value ${cfg.ladder.join(' → ')}` : ''}</li>
        <li>${cfg.rotateGuesser ? 'Guesser rotates each word' : 'Same guesser all game'}${cfg.guesserScores ? ' · guesser scores too' : ''}</li>
        ${cfg.noHard ? html`<li>No Q, X or Z in the letter pool (unless someone buys a Curse)</li>` : null}
      </ul>` : html`<p class="small muted">The host's content stays hidden until it's played.</p>`}
      ${ep.special?.name ? html`<div class="notice"><${Icon} name="gift"/><div><b>Host special: ${ep.special.name} · ${ep.special.cost}</b><br/>${ep.special.desc}</div></div>` : null}
      ${ep.secretSet ? html`<${Notice} icon="lock">The host has locked in a secret word. Say it first for +1.</${Notice}>`
        : me?.uid === ep.hostUid ? html`<${Notice} kind="warn" icon="alert">You haven't picked your secret word yet. <a href=${href('plan', ep.id)}>Pick it now</a>.</${Notice}>` : null}
    </div>
  </div>`;
}

function Results({ ep, map }) {
  const wins = winnersOf(ep);
  const order = (ep.playerUids || []).slice().sort((a, b) => (ep.scores?.[b] ?? 0) - (ep.scores?.[a] ?? 0));
  return html`<div class="grid cols-2">
    <div class="card pad stack">
      <div class="card-title"><${Icon} name="trophy"/><h3>Final scores</h3></div>
      <div class="grid cols-3" style="align-items:end">
        ${order.map(u => html`<div class="stack tight" style="align-items:center" key=${u}>
          <${Avatar} cfg=${map[u]?.avatar} uid=${u} size=${wins.includes(u) ? 110 : 84} emote=${wins.includes(u) ? 'celebrate' : null}/>
          <b>${map[u]?.name}</b>
          <span class=${'chip ' + (wins.includes(u) ? 'sun' : '')} style="font:400 24px var(--display);padding:2px 14px">${wins.includes(u) ? html`<${Icon} name="crown"/>` : null}${ep.scores?.[u] ?? 0}</span>
        </div>`)}
      </div>
      ${ep.purchases?.length ? html`<div class="stack tight"><h4>Shop items used</h4>
        ${ep.purchases.map((p, i) => html`<div class="spread small" key=${i}><span class="who"><${Face} m=${map[p.uid]} size=${24}/>${map[p.uid]?.name} used ${shopItem(null, p.item, ep)?.name || p.item}${p.target ? ' on ' + (map[p.target]?.name || '?') : ''}</span>
          <span class="muted">${fmtClock(p.t)} · ${p.cost}</span></div>`)}</div>` : null}
    </div>
    <div class="card pad stack secret-card">
      <div class="card-title"><${Icon} name="lock"/><h3>The secret word</h3></div>
      ${ep.secret?.word ? html`<span class="secret-word" style="align-self:flex-start">${ep.secret.word}</span>` : html`<p>No secret word was set.</p>`}
      ${ep.secret?.byUid ? html`<div class="row"><${Face} m=${map[ep.secret.byUid]} size=${54}/>
        <div><b style="font-size:18px">${map[ep.secret.byUid]?.name} said it first</b><br/>at ${fmtClock(ep.secret.t)} into the episode</div></div>
        ${ep.secret.quote ? html`<p style="font-style:italic;opacity:.9">“${ep.secret.quote}”</p>` : null}`
        : ep.secret?.burned ? html`<p><b>Burned.</b> The host said it out loud at ${fmtClock(ep.secret.t)}, so nobody could claim it.</p>`
        : ep.secret?.word ? html`<p>Nobody said it. The word survives to haunt another day.</p>` : null}
    </div>
  </div>`;
}

const KIND_COLOR = { point: 'var(--mint)', secret: 'var(--grape)', burn: 'var(--tomato)', item: 'var(--pink)', start: 'var(--sky)', end: 'var(--sky)', round: 'var(--sun)', minus: 'var(--tomato)' };

function Timeline({ ep, map, names }) {
  const tl = ep.timeline || [];
  return html`<div class="card pad stack">
    <div class="card-title"><${Icon} name="list"/><h3>Timeline</h3><span class="chip">${tl.length} moments</span></div>
    ${tl.length ? html`<div class="timeline" style="max-height:520px;overflow:auto">
      ${tl.map((e, i) => html`<div class="tl-item" style=${`--c:${KIND_COLOR[e.kind] || 'var(--card-2)'}`} key=${i}>
        <span class="tl-time">${fmtClock(e.t)}</span>${e.uid ? html`<${Face} m=${map[e.uid]} size=${22}/> ` : null}<span style="font-weight:800">${describe(e, names)}</span></div>`)}
    </div>` : html`<p class="muted">No moments were logged.</p>`}
  </div>`;
}

function EditorKit({ ep, names, show, canEdit }) {
  const s = useStore();
  const [tab, setTab] = useState('labels');
  const [notes, setNotes] = useState(ep.notes || '');
  const caps = capabilities();
  const text = tab === 'labels' ? audacityLabels(ep.timeline || [], names)
    : tab === 'chapters' ? chapters(ep, names) : tab === 'csv' ? csv(ep.timeline || [], names) : notesFor({ ...ep, notes }, names, show);
  const file = safeFile(`${show?.name || 'gameface'}-ep${ep.number}`) + (tab === 'labels' ? '-labels.txt' : tab === 'chapters' ? '-chapters.txt' : tab === 'csv' ? '-markers.csv' : '-notes.txt');
  return html`<div class="card pad stack">
    <div class="card-title"><${Icon} name="scissors"/><h3>Editor kit</h3></div>
    <p class="small muted">Every point, item and secret-word moment, timed from when the host pressed Start. Import the labels in Audacity (File → Import → Labels) on top of the tracks.</p>
    <${Tabs} value=${tab} onChange=${setTab} options=${[['labels', 'Audacity labels'], ['chapters', 'YouTube chapters'], ['csv', 'CSV'], ['notes', 'Episode notes']]}/>
    <textarea readonly style="min-height:220px;font:600 13px/1.5 ui-monospace,Menlo,Consolas,monospace" value=${text}></textarea>
    <div class="row">
      <button class="btn sun" onClick=${async () => toast((await copyText(text)) ? 'Copied' : 'Copy failed', 'good')}><${Icon} name="copy"/>Copy</button>
      ${!caps.framed ? html`<button class="btn" onClick=${() => downloadText(file, text, tab === 'csv' ? 'text/csv' : 'text/plain')}><${Icon} name="download"/>Download</button>` : null}
    </div>
    ${canEdit ? html`<label class="field"><span>Notes for the editor</span>
      <textarea value=${notes} onInput=${e => setNotes(e.target.value)} placeholder="Cut the bit where the dog barked at 14:20…"></textarea></label>
      <button class="btn sm" style="align-self:flex-start" onClick=${async () => { await s.backend.saveEpisode(ep.id, { notes }); toast('Notes saved', 'good'); }}><${Icon} name="check"/>Save notes</button>` : null}
  </div>`;
}
