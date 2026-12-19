// Freestyle: no fixed rules. The host runs segments with the toolbox (cards, timers,
// random picks, manual points) and players get a general-purpose buzzer.
import { html } from '../lib/html.js';
import { Icon } from '../ui/icons.js';
import { Face } from '../ui/kit.js';

export default {
  id: 'freestyle',
  name: 'Freestyle',
  blurb: 'Your own format. Use the host toolbox.',
  defaults: {},

  howTo() {
    return ['Anything goes: the host runs the segments.', 'Buzz in when the host asks, and the host hands out the points.'];
  },

  init({ content }) {
    return { pub: { stage: 'free', buzzes: [], segment: 0 }, priv: { rundown: content.rundown || '' } };
  },

  host(st, a, ctx) {
    const g = st.pub.game;
    if (a.op === 'clearBuzz') { g.buzzes = []; return st; }
    if (a.op === 'segment') { g.segment += 1; ctx.log(st, { kind: 'round', text: a.text || `Segment ${g.segment}` }); ctx.fx(st, { kind: 'banner', text: a.text || `SEGMENT ${g.segment}`, sfx: 'whoosh' }); return st; }
    return null;
  },

  input(st, inp, ctx) {
    const g = st.pub.game;
    if (inp.op === 'buzz' && !g.buzzes.some(b => b.uid === inp.from)) {
      g.buzzes = [...g.buzzes, { uid: inp.from, t: inp.t ?? ctx.t() }].sort((a, b) => a.t - b.t);
      if (g.buzzes.length === 1) ctx.fx(st, { kind: 'buzz', uid: inp.from, sfx: 'buzzer' });
      return st;
    }
    return null;
  },

  Setup() {
    return html`<p class="small muted">Write your rundown below. During the show you get a reveal card, timers, random pickers, a buzzer for everyone and manual scoring.</p>`;
  },

  HostPanel({ pub, priv, act, map }) {
    const g = pub.game;
    return html`<div class="stack">
      <div class="row"><button class="btn sun" onClick=${() => act({ op: 'segment' })} disabled=${pub.phase !== 'live'}><${Icon} name="flag"/>Next segment</button>
        <span class="chip">Segment ${g.segment}</span></div>
      ${priv.game?.rundown ? html`<div class="card flat pad" style="white-space:pre-wrap;background:var(--card-2)"><b>Your rundown</b><br/>${priv.game.rundown}</div>` : null}
      <div class="stack tight"><div class="spread"><b>Buzzer order</b><button class="btn sm" onClick=${() => act({ op: 'clearBuzz' })}><${Icon} name="refresh"/>Reset buzzers</button></div>
        ${g.buzzes.length ? html`<div class="row">${g.buzzes.map((b, i) => html`<span class="chip sun" key=${b.uid}>${i + 1}. <${Face} m=${map[b.uid]} size=${20}/>${map[b.uid]?.name}</span>`)}</div>` : html`<p class="small muted">Nobody has buzzed.</p>`}</div>
    </div>`;
  },

  PlayerPanel({ pub, send, me }) {
    const g = pub.game;
    const pos = g.buzzes.findIndex(b => b.uid === me);
    return html`<div class="stack" style="align-items:center">
      <button class=${'big-buzz' + (pos >= 0 ? ' down' : '')} disabled=${pos >= 0} onClick=${() => send({ op: 'buzz' })}>${pos >= 0 ? '#' + (pos + 1) : 'BUZZ'}</button>
      <p class="small muted">The host runs this one freestyle. Buzz when they say so.</p>
    </div>`;
  },

  stage(pub) {
    const g = pub.game, over = {}, roles = {};
    g.buzzes.forEach((b, i) => { roles[b.uid] = i === 0 ? 'FIRST!' : '#' + (i + 1); });
    if (g.buzzes[0]) over[g.buzzes[0].uid] = html`<div class="over-head"><div class="buzz-light" style="position:relative;top:0"></div></div>`;
    return { over, roles, center: null, chip: g.segment ? `SEGMENT ${g.segment}` : '', lit: g.buzzes[0] ? [g.buzzes[0].uid] : [] };
  }
};
