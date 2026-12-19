// Hot Takes: a spicy question, everyone argues, then a hidden vote (or the host judges).
import { html, useState } from '../lib/html.js';
import { Icon } from '../ui/icons.js';
import { Seg, Stepper, Face } from '../ui/kit.js';
import { Avatar } from '../avatar/anim.js';
import { Countdown } from './drawing.js';

const DEFAULTS = { mode: 'peer', seconds: 90, points: 2 };

function tally(st, ctx) {
  const g = st.pub.game, votes = st.priv.game.votes || {};
  const counts = {};
  for (const u of st.pub.players) counts[u] = 0;
  for (const v of Object.values(votes)) if (v in counts) counts[v] += 1;
  const best = Math.max(0, ...Object.values(counts));
  const winners = best > 0 ? Object.keys(counts).filter(u => counts[u] === best) : [];
  g.tally = counts; g.winners = winners; g.stage = 'reveal'; g.endsAt = null;
  g.ballots = votes;
  const cfg = { ...DEFAULTS, ...ctx.config };
  for (const w of winners) ctx.award(st, w, cfg.points, `Won the vote on “${g.topic.q}”`);
  ctx.fx(st, { kind: 'reveal', text: winners.length ? 'VOTES ARE IN' : 'NO VOTES', tone: 'good', sfx: 'drumroll' });
  return st;
}

export default {
  id: 'debate',
  name: 'Hot Takes',
  blurb: 'Argue a spicy question, then vote for the best case.',
  defaults: DEFAULTS,

  howTo(config) {
    const c = { ...DEFAULTS, ...config };
    return [
      'The host reveals a hot take, and everyone argues their side.',
      `Each round lasts ${c.seconds} seconds.`,
      c.mode === 'judge' ? `Then the host picks the best take: ${c.points} points.`
        : `Then everyone votes for the best argument, never their own: ${c.points} points to the winner.`
    ];
  },

  init({ content }) {
    return {
      pub: { stage: 'idle', no: 0, total: content.topics.length, topic: null, endsAt: null, voted: [], tally: null, winners: [] },
      priv: { topics: content.topics.slice(), votes: {} }
    };
  },

  host(st, a, ctx) {
    const g = st.pub.game, cfg = { ...DEFAULTS, ...ctx.config };
    switch (a.op) {
      case 'next':
        if (g.no >= st.priv.game.topics.length) { g.stage = 'done'; return st; }
        g.no += 1;
        Object.assign(g, { stage: 'argue', topic: st.priv.game.topics[g.no - 1], endsAt: Date.now() + cfg.seconds * 1000, voted: [], tally: null, winners: [], ballots: null });
        st.priv.game.votes = {};
        ctx.log(st, { kind: 'round', text: `Hot take ${g.no}: ${g.topic.q}` });
        ctx.fx(st, { kind: 'banner', text: 'HOT TAKE!', sfx: 'whoosh' });
        return st;
      case 'vote':
        if (g.stage !== 'argue') return null;
        if (cfg.mode === 'judge') { g.stage = 'judge'; g.endsAt = null; return st; }
        g.stage = 'vote'; g.endsAt = null;
        ctx.fx(st, { kind: 'banner', text: 'VOTE NOW', sfx: 'tick' });
        return st;
      case 'reveal': if (g.stage !== 'vote') return null; return tally(st, ctx);
      case 'pick': {
        if (g.stage !== 'judge' && g.stage !== 'argue') return null;
        g.stage = 'reveal'; g.winners = [a.uid]; g.tally = null; g.endsAt = null;
        ctx.award(st, a.uid, cfg.points, `Host picked their take on “${g.topic.q}”`);
        ctx.fx(st, { kind: 'reveal', text: 'WINNING TAKE', tone: 'good', sfx: 'win' });
        return st;
      }
      case 'more': if (g.stage !== 'argue') return null; g.endsAt = (g.endsAt || Date.now()) + 30000; return st;
      default: return null;
    }
  },

  input(st, inp) {
    const g = st.pub.game;
    if (inp.op === 'vote' && g.stage === 'vote' && st.pub.players.includes(inp.from) && inp.target !== inp.from && st.pub.players.includes(inp.target)) {
      st.priv.game.votes = { ...st.priv.game.votes, [inp.from]: inp.target };
      g.voted = Object.keys(st.priv.game.votes);
      return st;
    }
    return null;
  },

  tick(st, now, ctx) {
    const g = st.pub.game;
    if (g.stage === 'argue' && g.endsAt && now > g.endsAt) return this.host(st, { op: 'vote' }, ctx);
    if (g.stage === 'vote' && g.voted.length >= st.pub.players.length) return tally(st, ctx);
    return null;
  },

  Setup({ config, setC }) {
    const c = { ...DEFAULTS, ...config };
    return html`<div class="grid cols-3">
      <label class="field"><span>Who decides</span><${Seg} value=${c.mode} onChange=${v => setC('mode', v)} options=${[['peer', 'Players vote'], ['judge', 'Host judges']]}/>
        <span class="hint">${c.mode === 'peer' ? 'Hidden vote for the best argument (not your own).' : 'You pick the winning take.'}</span></label>
      <label class="field"><span>Arguing time</span><${Seg} value=${c.seconds} onChange=${v => setC('seconds', v)} options=${[[60, '1m'], [90, '1½m'], [120, '2m'], [180, '3m']]}/></label>
      <label class="field"><span>Points for winning</span><${Stepper} value=${c.points} min=${1} max=${5} onChange=${v => setC('points', v)}/></label>
    </div>`;
  },

  HostPanel({ pub, priv, act, map }) {
    const g = pub.game;
    const left = (priv.game?.topics?.length || 0) - g.no;
    const votes = priv.game?.votes || {};
    return html`<div class="stack">
      <div class="spread"><div class="row"><span class="chip">Take ${g.no} of ${g.total}</span>${g.stage === 'argue' ? html`<${Countdown} endsAt=${g.endsAt}/>` : null}
        ${g.stage === 'vote' ? html`<span class="chip live">Voting · ${g.voted.length}/${pub.players.length}</span>` : null}</div>
        ${['idle', 'reveal', 'done'].includes(g.stage) ? html`<button class="btn primary lg" disabled=${pub.phase !== 'live' || left <= 0} onClick=${() => act({ op: 'next' })}><${Icon} name="fire"/>${g.no ? (left > 0 ? 'Next hot take' : 'No topics left') : 'First hot take'}</button>` : null}</div>
      ${g.topic ? html`<div class="qcard" style="background:var(--mint)">${g.topic.q}<div class="row" style="margin-top:8px;font-size:18px">
        <span class="chip">A: ${g.topic.a}</span><span class="chip">B: ${g.topic.b}</span></div></div>` : null}
      ${g.stage === 'argue' ? html`<div class="row"><button class="btn sun lg" onClick=${() => act({ op: 'vote' })}><${Icon} name="ballot"/>Time's up: vote</button>
        <button class="btn sm" onClick=${() => act({ op: 'more' })}><${Icon} name="plus"/>30s</button></div>` : null}
      ${g.stage === 'vote' ? html`<div class="stack tight"><p class="small muted">Votes stay hidden from everyone until you reveal (you can peek).</p>
        ${pub.players.map(u => html`<div class="spread small" key=${u}><span class="who"><${Face} m=${map[u]} size=${24}/>${map[u]?.name}</span>
          <span>${votes[u] ? html`voted <b>${map[votes[u]]?.name}</b>` : html`<span class="muted">thinking…</span>`}</span></div>`)}
        <button class="btn sun" style="align-self:flex-start" onClick=${() => act({ op: 'reveal' })}><${Icon} name="eye"/>Reveal the votes</button></div>` : null}
      ${g.stage === 'judge' || (g.stage === 'argue' && false) ? html`<div class="stack tight"><b>Pick the winning take</b>
        <div class="row">${pub.players.map(u => html`<button class="btn" key=${u} onClick=${() => act({ op: 'pick', uid: u })}><${Face} m=${map[u]} size=${28}/>${map[u]?.name}</button>`)}</div></div>` : null}
      ${g.stage === 'reveal' ? html`<div class="notice"><${Icon} name="crown"/><div>${g.winners.length ? html`<b>${g.winners.map(u => map[u]?.name).join(' & ')}</b> won this one.` : 'Nobody got a vote.'}</div></div>` : null}
    </div>`;
  },

  PlayerPanel({ pub, send, me, map }) {
    const g = pub.game;
    const [mine, setMine] = useState(null);
    const voted = g.voted.includes(me);
    return html`<div class="stack">
      <div class="spread"><span class="chip">Take ${g.no} of ${g.total}</span>${g.stage === 'argue' ? html`<${Countdown} endsAt=${g.endsAt}/>` : null}</div>
      ${g.topic ? html`<div class="qcard" style="background:var(--mint)">${g.topic.q}<div class="row" style="margin-top:8px;font-size:18px">
        <span class="chip">A: ${g.topic.a}</span><span class="chip">B: ${g.topic.b}</span></div></div>` : html`<p class="muted">Waiting for the first hot take…</p>`}
      ${g.stage === 'argue' ? html`<p style="font-weight:800">Make your case out loud. Pick a side, or both, if you dare.</p>` : null}
      ${g.stage === 'vote' && pub.players.includes(me) ? html`<div class="stack tight"><b>${voted ? 'Vote locked in. You can still change it.' : 'Who argued best? (not you)'}</b>
        <div class="row">${pub.players.filter(u => u !== me).map(u => html`<button class=${'btn lg' + (mine === u ? ' sun' : '')} key=${u}
          onClick=${() => { setMine(u); send({ op: 'vote', target: u }); }}><${Face} m=${map[u]} size=${34}/>${map[u]?.name}</button>`)}</div></div>` : null}
      ${g.stage === 'reveal' ? html`<div class="notice"><${Icon} name="crown"/><div>${g.winners.length ? html`<b>${g.winners.map(u => map[u]?.name).join(' & ')}</b> won this one.` : 'No votes.'}</div></div>` : null}
    </div>`;
  },

  stage(pub, extras, map) {
    const g = pub.game, over = {}, roles = {};
    if (g.stage === 'vote') for (const u of pub.players) roles[u] = g.voted.includes(u) ? 'VOTED' : 'VOTING…';
    for (const u of g.winners || []) roles[u] = 'WINNER';
    let center;
    if (!g.topic) center = html`<div class="big-card" style="background:var(--mint)">Hot Takes</div>`;
    else if (g.stage === 'reveal' && g.tally) {
      const max = Math.max(1, ...Object.values(g.tally));
      center = html`<div class="big-card" style="background:var(--mint);font-size:44px;max-width:1200px">${g.topic.q}</div>
        <div class="stage-votes">${pub.players.map(u => html`<div class="vote-bar" key=${u}>
          <i style=${`width:${(g.tally[u] || 0) / max * 100}%;background:${g.winners.includes(u) ? 'var(--sun)' : 'var(--sky)'}`}></i>
          <span>${map?.[u]?.name || ''}</span><b>${g.tally[u] || 0}</b></div>`)}</div>`;
    } else {
      center = html`<div class="big-card" style="background:var(--mint);max-width:1300px">${g.topic.q}</div>
        <div class="row" style="gap:30px"><div class="big-card sun" style="font-size:44px">${g.topic.a}</div><div class="big-card" style="font-size:44px;background:var(--line);color:#fff">VS</div><div class="big-card sky" style="font-size:44px">${g.topic.b}</div></div>`;
    }
    return { over, roles, center, chip: g.no ? `HOT TAKE ${g.no} / ${g.total}` : '', timerEnds: g.stage === 'argue' ? g.endsAt : null, lit: g.winners || [] };
  }
};
