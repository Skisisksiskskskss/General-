// Buzzer Trivia: the host reads a question, opens the buzzers, first buzz answers.
import { html, useEffect, useState } from '../lib/html.js';
import { Icon } from '../ui/icons.js';
import { Toggle, Seg, Stepper, Face } from '../ui/kit.js';

const DEFAULTS = { points: 1, penalty: 0, lockout: true, autoOpen: false };

export default {
  id: 'trivia',
  name: 'Buzzer Trivia',
  blurb: 'Fastest finger. Wrong answers lock you out.',
  defaults: DEFAULTS,

  howTo(config) {
    const c = { ...DEFAULTS, ...config };
    const pts = n => `${n} point${n === 1 ? '' : 's'}`;
    return [
      'The host reads a question, then opens the buzzers.',
      `First to buzz gets to answer${c.lockout ? '. Get it wrong and you are locked out of that question' : ''}.`,
      `A right answer is worth ${pts(c.points)}${c.penalty ? `, and a wrong one costs ${pts(Math.abs(c.penalty))}` : ''}.`
    ];
  },

  init({ content }) {
    return {
      pub: { stage: 'idle', qNo: 0, total: content.questions.length, question: '', buzzes: [], answering: null, locked: [], answer: null, typed: null, buzzWindow: null },
      priv: { questions: content.questions.slice() }
    };
  },

  host(st, a, ctx) {
    const g = st.pub.game, qs = st.priv.game.questions, cfg = { ...DEFAULTS, ...ctx.config };
    switch (a.op) {
      case 'next':
        if (g.qNo >= qs.length) { g.stage = 'done'; return st; }
        g.qNo += 1;
        Object.assign(g, { stage: cfg.autoOpen ? 'open' : 'ask', question: qs[g.qNo - 1].q, buzzes: [], answering: null, locked: [], answer: null, typed: null, buzzWindow: null });
        ctx.log(st, { kind: 'round', text: `Question ${g.qNo}` });
        ctx.fx(st, { kind: 'none', sfx: 'whoosh' });
        return st;
      case 'open':
        if (g.stage !== 'ask' && g.stage !== 'answering') return null;
        g.stage = 'open'; g.answering = null; g.buzzes = []; g.typed = null;
        ctx.fx(st, { kind: 'none', sfx: 'tick' });
        return st;
      case 'judge': {
        if (g.stage !== 'answering' || !g.answering) return null;
        const u = g.answering;
        if (a.ok) {
          ctx.award(st, u, cfg.points, `Answered “${qs[g.qNo - 1].a}”`);
          g.stage = 'reveal'; g.answer = qs[g.qNo - 1].a;
          ctx.fx(st, { kind: 'reveal', text: g.answer, tone: 'good', sfx: 'win' });
        } else {
          if (cfg.penalty) ctx.award(st, u, -Math.abs(cfg.penalty), 'Wrong answer');
          else ctx.fx(st, { kind: 'none', sfx: 'buzz' });
          if (cfg.lockout) g.locked = [...g.locked, u];
          g.answering = null; g.buzzes = []; g.typed = null;
          const left = st.pub.players.filter(p => !g.locked.includes(p));
          if (!left.length) { g.stage = 'reveal'; g.answer = qs[g.qNo - 1].a; ctx.fx(st, { kind: 'reveal', text: g.answer, tone: 'bad' }); }
          else g.stage = 'open';
        }
        return st;
      }
      case 'reveal':
        if (!g.qNo) return null;
        g.stage = 'reveal'; g.answer = qs[g.qNo - 1].a; g.answering = null;
        ctx.fx(st, { kind: 'reveal', text: g.answer, tone: 'info', sfx: 'pop' });
        return st;
      default: return null;
    }
  },

  input(st, inp, ctx) {
    const g = st.pub.game;
    if (inp.op === 'buzz') {
      if (g.stage !== 'open' || g.locked.includes(inp.from) || g.buzzes.some(b => b.uid === inp.from)) return null;
      g.buzzes = [...g.buzzes, { uid: inp.from, t: inp.t ?? ctx.t(), at: Date.now() }];
      if (!g.buzzWindow) g.buzzWindow = Date.now() + (ctx.remote ? 650 : 140);
      return st;
    }
    if (inp.op === 'answer' && inp.from === g.answering && g.stage === 'answering') { g.typed = String(inp.text || '').slice(0, 60); return st; }
    return null;
  },

  tick(st, now, ctx) {
    const g = st.pub.game;
    if (g.stage === 'open' && g.buzzWindow && now >= g.buzzWindow && g.buzzes.length) {
      const first = g.buzzes.slice().sort((a, b) => a.t - b.t || a.at - b.at)[0];
      g.answering = first.uid; g.stage = 'answering'; g.buzzWindow = null;
      ctx.fx(st, { kind: 'buzz', uid: first.uid, sfx: 'buzzer' });
      return st;
    }
    return null;
  },

  Setup({ config, setC }) {
    const c = { ...DEFAULTS, ...config };
    return html`<div class="grid cols-2">
      <label class="field"><span>Points for a right answer</span><${Stepper} value=${c.points} min=${1} max=${5} onChange=${v => setC('points', v)}/></label>
      <label class="field"><span>Wrong answer</span><${Seg} value=${c.penalty} onChange=${v => setC('penalty', v)} options=${[[0, 'No penalty'], [1, '−1 point']]}/></label>
      <${Toggle} checked=${c.lockout} onChange=${v => setC('lockout', v)} label="A wrong answer locks you out of that question"/>
      <${Toggle} checked=${c.autoOpen} onChange=${v => setC('autoOpen', v)} label="Open buzzers as soon as the question shows"/>
    </div>`;
  },

  HostPanel({ pub, priv, act, map }) {
    const g = pub.game;
    const q = priv.game?.questions?.[g.qNo - 1];
    const left = (priv.game?.questions?.length || 0) - g.qNo;
    return html`<div class="stack">
      <div class="spread"><div class="row"><span class="chip">Question ${g.qNo} of ${g.total}</span>
        ${g.stage === 'open' ? html`<span class="chip live">Buzzers open</span>` : null}</div>
        ${['idle', 'reveal', 'done'].includes(g.stage) ? html`<button class="btn primary lg" disabled=${pub.phase !== 'live' || left <= 0} onClick=${() => act({ op: 'next' })}><${Icon} name="play"/>${g.qNo ? (left > 0 ? 'Next question' : 'No questions left') : 'First question'}</button>` : null}</div>
      ${q ? html`<div class="qcard">${q.q}</div><div class="row"><span class="kpi-label">ANSWER</span><b style="font:400 24px var(--display)">${q.a}</b></div>` : null}
      ${g.stage === 'ask' ? html`<button class="btn sun lg" onClick=${() => act({ op: 'open' })}><${Icon} name="bell"/>Open buzzers</button>` : null}
      ${g.stage === 'answering' ? html`<div class="card flat pad stack tight" style="background:var(--sun);color:var(--line)">
        <span class="who" style="font-size:20px"><${Face} m=${map[g.answering]} size=${44}/>${map[g.answering]?.name} buzzed first${g.typed ? html`: “${g.typed}”` : ''}</span>
        <div class="row"><button class="btn mint lg" onClick=${() => act({ op: 'judge', ok: true })}><${Icon} name="check"/>Right</button>
          <button class="btn primary lg" onClick=${() => act({ op: 'judge', ok: false })}><${Icon} name="x"/>Wrong</button></div></div>` : null}
      ${g.buzzes.length > 1 ? html`<p class="small muted">Buzz order: ${g.buzzes.slice().sort((a, b) => a.t - b.t).map(b => map[b.uid]?.name).join(' → ')}</p>` : null}
      ${g.locked.length ? html`<p class="small muted">Locked out: ${g.locked.map(u => map[u]?.name).join(', ')}</p>` : null}
      ${(g.stage === 'open' || g.stage === 'ask' || g.stage === 'answering') ? html`<button class="btn sm" style="align-self:flex-start" onClick=${() => act({ op: 'reveal' })}><${Icon} name="eye"/>Reveal answer</button>` : null}
    </div>`;
  },

  PlayerPanel({ pub, send, me, map }) {
    const g = pub.game;
    const [text, setText] = useState('');
    const can = g.stage === 'open' && !g.locked.includes(me) && !g.buzzes.some(b => b.uid === me);
    useEffect(() => {
      const k = e => { if (e.code === 'Space' && !e.target.closest('input,textarea,select,button') && can) { e.preventDefault(); send({ op: 'buzz' }); } };
      window.addEventListener('keydown', k);
      return () => window.removeEventListener('keydown', k);
    }, [can]);
    return html`<div class="stack" style="align-items:center;text-align:center">
      <span class="chip">Question ${g.qNo} of ${g.total}</span>
      ${g.question ? html`<div class="qcard" style="width:100%">${g.question}</div>` : html`<p class="muted">Waiting for the first question…</p>`}
      <button class=${'big-buzz' + (g.buzzes.some(b => b.uid === me) ? ' down' : '')} disabled=${!can} onClick=${() => send({ op: 'buzz' })}>
        ${g.locked.includes(me) ? 'LOCKED' : g.answering === me ? 'YOU!' : 'BUZZ'}</button>
      <span class="small muted">${can ? 'Space bar works too' : g.stage === 'ask' ? 'Buzzers open when the host is done reading' : ''}</span>
      ${g.stage === 'answering' && g.answering === me ? html`<div class="row" style="width:100%"><input value=${text} onInput=${e => setText(e.target.value)} placeholder="Say it, or type it for the stage"
        onKeyDown=${e => { if (e.key === 'Enter') { send({ op: 'answer', text }); setText(''); } }} style="flex:1"/>
        <button class="btn sun" onClick=${() => { send({ op: 'answer', text }); setText(''); }}>Show</button></div>` : null}
      ${g.stage === 'answering' && g.answering !== me ? html`<p><b>${map[g.answering]?.name}</b> is answering…</p>` : null}
      ${g.stage === 'reveal' ? html`<div class="notice"><${Icon} name="check"/><div>Answer: <b>${g.answer}</b></div></div>` : null}
    </div>`;
  },

  stage(pub) {
    const g = pub.game, over = {}, roles = {};
    for (const u of g.locked || []) roles[u] = 'LOCKED OUT';
    if (g.answering) {
      roles[g.answering] = 'ANSWERING';
      over[g.answering] = html`<div class="over-head">${g.typed ? html`<div class="bubble">${g.typed}</div>` : null}<div class="buzz-light" style="position:relative;top:0"></div></div>`;
    }
    const center = g.stage === 'idle' ? html`<div class="big-card sky">Buzzer Trivia</div>`
      : html`<div class="big-card sky" style="max-width:1300px">${g.question}</div>
        ${g.stage === 'reveal' ? html`<div class="big-card sun" style="font-size:72px">${g.answer}</div>` : null}
        ${g.stage === 'open' ? html`<div class="big-card" style="font-size:44px;background:var(--tomato);color:#fff">BUZZERS OPEN</div>` : null}`;
    return { over, roles, center, chip: g.qNo ? `QUESTION ${g.qNo} / ${g.total}` : '', lit: g.answering ? [g.answering] : [] };
  },

  answerFor(pub, priv) { const g = pub.game; return g.qNo && g.stage !== 'reveal' ? priv.game?.questions?.[g.qNo - 1]?.a || null : null; }
};
