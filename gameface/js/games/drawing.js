// Doodle Dash: one player draws a secret prompt, the others race to guess it.
import { html, useEffect, useRef, useState } from '../lib/html.js';
import { Icon } from '../ui/icons.js';
import { Seg, Stepper, Face } from '../ui/kit.js';
import { normWord } from '../lib/util.js';

const DEFAULTS = { seconds: 60, guessPts: 1, drawPts: 1 };
const INKS = ['#25122F', '#FF5B3B', '#FFC83A', '#38D39F', '#43B4FF', '#9B6BFF', '#FF73B9', '#7B5236', '#FFFFFF'];
const MAX_POINTS = 9000;

const matches = (guess, prompt) => {
  const g = String(guess || '').toLowerCase().split(/\s+/).map(normWord).filter(Boolean).join(' ');
  const p = String(prompt || '').toLowerCase().split(/\s+/).map(normWord).filter(Boolean).join(' ');
  if (!g || !p) return false;
  return g === p || g === p + 's' || g + 's' === p || (p.includes(' ') && g.includes(p)) || (!p.includes(' ') && g.split(' ').includes(p));
};

function countPoints(strokes) { let n = 0; for (const s of strokes) n += s.p.length / 2; return n; }

export default {
  id: 'drawing',
  name: 'Doodle Dash',
  blurb: 'Draw the secret thing. Everyone else guesses.',
  defaults: DEFAULTS,

  howTo(config) {
    const c = { ...DEFAULTS, ...config };
    const pts = n => `${n} point${n === 1 ? '' : 's'}`;
    return [
      'One player draws a secret prompt while everyone else races to guess it.',
      `Each drawing gets ${c.seconds} seconds, and the artist changes every round.`,
      `A right guess is worth ${pts(c.guessPts)}${c.drawPts ? `. The artist gets ${pts(c.drawPts)} when the first person gets it` : ''}.`
    ];
  },

  init({ content }) {
    return {
      pub: { stage: 'idle', no: 0, total: content.prompts.length, drawer: null, endsAt: null, guesses: [], solved: [], prompt: null, drawing: [] },
      priv: { prompts: content.prompts.slice() }
    };
  },

  host(st, a, ctx) {
    const g = st.pub.game, cfg = { ...DEFAULTS, ...ctx.config };
    switch (a.op) {
      case 'next': {
        if (g.no >= st.priv.game.prompts.length) { g.stage = 'done'; st.cards = {}; return st; }
        g.no += 1;
        const players = st.pub.players;
        g.drawer = players[(g.no - 1) % players.length];
        Object.assign(g, { stage: 'drawing', endsAt: Date.now() + cfg.seconds * 1000, guesses: [], solved: [], prompt: null, drawing: [] });
        st.cards = { [g.drawer]: { role: 'drawer', prompt: st.priv.game.prompts[g.no - 1] } };
        ctx.log(st, { kind: 'round', text: `Drawing ${g.no}` });
        ctx.fx(st, { kind: 'banner', text: 'DRAW!', sfx: 'whoosh' });
        return st;
      }
      case 'reveal': return reveal(st, ctx);
      case 'clear': g.drawing = []; return st;
      case 'credit': {
        if (g.stage !== 'drawing' || !a.uid || g.solved.includes(a.uid) || a.uid === g.drawer) return null;
        return correct(st, ctx, a.uid, '(said it)');
      }
      case 'more': if (g.stage !== 'drawing') return null; g.endsAt += 15000; return st;
      default: return null;
    }
  },

  input(st, inp, ctx) {
    const g = st.pub.game;
    if (inp.op === 'stroke' && inp.from === g.drawer && g.stage === 'drawing') {
      if (countPoints(g.drawing) > MAX_POINTS) return null;
      const i = g.drawing.findIndex(s => s.id === inp.id);
      const pts = (inp.p || []).slice(0, 400).map(n => Math.max(0, Math.min(1000, Math.round(n))));
      if (i >= 0) g.drawing[i] = { ...g.drawing[i], p: g.drawing[i].p.concat(pts) };
      else g.drawing = [...g.drawing, { id: inp.id, c: INKS.includes(inp.c) ? inp.c : '#25122F', w: Math.max(2, Math.min(40, +inp.w || 8)), p: pts }];
      return st;
    }
    if (inp.op === 'clear' && inp.from === g.drawer) { g.drawing = []; return st; }
    if (inp.op === 'guess' && g.stage === 'drawing' && inp.from !== g.drawer && !g.solved.includes(inp.from)) {
      const word = String(inp.word || '').slice(0, 40);
      if (matches(word, st.priv.game.prompts[g.no - 1])) return correct(st, ctx, inp.from, word);
      g.guesses = [...g.guesses.slice(-12), { uid: inp.from, word, ok: false }];
      ctx.fx(st, { kind: 'guess', uid: inp.from, text: word, ok: false });
      return st;
    }
    return null;
  },

  tick(st, now, ctx) {
    const g = st.pub.game;
    if (g.stage === 'drawing' && g.endsAt && now > g.endsAt) return reveal(st, ctx);
    return null;
  },

  Setup({ config, setC }) {
    const c = { ...DEFAULTS, ...config };
    return html`<div class="grid cols-3">
      <label class="field"><span>Seconds per drawing</span><${Seg} value=${c.seconds} onChange=${v => setC('seconds', v)} options=${[[45, '45'], [60, '60'], [90, '90'], [120, '120']]}/></label>
      <label class="field"><span>Points for guessing</span><${Stepper} value=${c.guessPts} min=${1} max=${5} onChange=${v => setC('guessPts', v)}/></label>
      <label class="field"><span>Points for the drawer</span><${Stepper} value=${c.drawPts} min=${0} max=${5} onChange=${v => setC('drawPts', v)}/><span class="hint">when the first person gets it</span></label>
    </div>`;
  },

  HostPanel({ pub, priv, act, map }) {
    const g = pub.game;
    const prompt = priv.game?.prompts?.[g.no - 1];
    const left = (priv.game?.prompts?.length || 0) - g.no;
    return html`<div class="stack">
      <div class="spread"><div class="row"><span class="chip">Drawing ${g.no} of ${g.total}</span>${g.stage === 'drawing' ? html`<${Countdown} endsAt=${g.endsAt}/>` : null}</div>
        ${g.stage !== 'drawing' ? html`<button class="btn primary lg" disabled=${pub.phase !== 'live' || left <= 0} onClick=${() => act({ op: 'next' })}><${Icon} name="brush"/>${g.no ? (left > 0 ? 'Next drawing' : 'No prompts left') : 'First drawing'}</button>` : null}</div>
      ${g.no ? html`<div class="grid cols-2" style="align-items:start">
        <${DrawCanvas} strokes=${g.drawing}/>
        <div class="stack tight">
          <span class="kpi-label">PROMPT</span><span class="word-card" style="font-size:30px">${prompt}</span>
          <span class="who"><${Face} m=${map[g.drawer]} size=${32}/>${map[g.drawer]?.name} is drawing</span>
          ${g.stage === 'drawing' ? html`<span class="kpi-label">SOMEONE SAID IT OUT LOUD?</span>
            <div class="row tight">${pub.players.filter(u => u !== g.drawer && !g.solved.includes(u)).map(u => html`<button class="btn sm mint" key=${u} onClick=${() => act({ op: 'credit', uid: u })}><${Face} m=${map[u]} size=${22}/>${map[u]?.name} got it</button>`)}</div>
            <div class="row tight"><button class="btn sm" onClick=${() => act({ op: 'more' })}><${Icon} name="plus"/>15s</button>
              <button class="btn sm" onClick=${() => act({ op: 'reveal' })}><${Icon} name="eye"/>Reveal now</button>
              <button class="btn sm ghost" onClick=${() => act({ op: 'clear' })}><${Icon} name="eraser"/>Wipe canvas</button></div>` : null}
          ${g.guesses.length ? html`<div class="clue-log">${g.guesses.map((x, i) => html`<span class=${'clue' + (x.ok ? ' guess' : '')} key=${i}><${Face} m=${map[x.uid]} size=${20}/>${x.word}</span>`)}</div>` : null}
        </div></div>` : null}
    </div>`;
  },

  PlayerPanel({ pub, card, send, me, map }) {
    const g = pub.game;
    const [text, setText] = useState('');
    const drawing = card?.role === 'drawer' && g.stage === 'drawing';
    const solved = g.solved.includes(me);
    return html`<div class="stack">
      <div class="spread"><span class="chip">Drawing ${g.no} of ${g.total}</span>${g.stage === 'drawing' ? html`<${Countdown} endsAt=${g.endsAt}/>` : null}</div>
      ${!g.no ? html`<p class="muted">Waiting for the first drawing…</p>` : null}
      ${drawing ? html`<div class="row"><span class="kpi-label">DRAW THIS</span><span class="word-card" style="font-size:28px;padding:8px 16px">${card.prompt}</span></div>` : null}
      ${g.no ? html`<${DrawCanvas} strokes=${g.drawing} editable=${drawing} send=${send}/>` : null}
      ${g.stage === 'drawing' && !drawing ? (solved ? html`<div class="notice"><${Icon} name="check"/><div>You got it! Shh.</div></div>`
        : html`<div class="row"><input value=${text} onInput=${e => setText(e.target.value)} placeholder="Type your guess"
          onKeyDown=${e => { if (e.key === 'Enter' && text.trim()) { send({ op: 'guess', word: text }); setText(''); } }} style="flex:1"/>
          <button class="btn sun" onClick=${() => { if (text.trim()) { send({ op: 'guess', word: text }); setText(''); } }}>Guess</button></div>`) : null}
      ${g.stage === 'reveal' ? html`<div class="notice"><${Icon} name="eye"/><div>It was <b>${g.prompt}</b>.</div></div>` : null}
    </div>`;
  },

  stage(pub) {
    const g = pub.game, over = {}, roles = {};
    if (g.drawer) roles[g.drawer] = 'DRAWING';
    for (const u of g.solved || []) roles[u] = 'GOT IT!';
    const last = {};
    for (const x of g.guesses || []) last[x.uid] = x;
    for (const u of Object.keys(last)) if (!g.solved.includes(u)) over[u] = html`<div class="over-head"><div class="bubble" key=${last[u].word}>${last[u].word}?</div></div>`;
    const center = !g.no ? html`<div class="big-card" style="background:var(--pink)">Doodle Dash</div>`
      : html`<div class="stage-canvas"><${DrawCanvas} strokes=${g.drawing} bare/></div>
        ${g.stage === 'reveal' ? html`<div class="big-card sun" style="position:absolute;top:240px;font-size:84px;transform:rotate(-3deg)">${String(g.prompt || '').toUpperCase()}</div>` : null}`;
    return { over, roles, center, chip: g.no ? `DRAWING ${g.no} / ${g.total}` : '', timerEnds: g.stage === 'drawing' ? g.endsAt : null, timerTotal: 60, lit: g.solved || [] };
  },

  answerFor(pub, priv) { const g = pub.game; return g.stage === 'drawing' ? String(priv.game?.prompts?.[g.no - 1] || '').toUpperCase() : null; }
};

function correct(st, ctx, uid, word) {
  const g = st.pub.game, cfg = { ...DEFAULTS, ...ctx.config };
  const first = !g.solved.length;
  g.solved = [...g.solved, uid];
  g.guesses = [...g.guesses.slice(-12), { uid, word, ok: true }];
  ctx.award(st, uid, cfg.guessPts, `Guessed the drawing “${st.priv.game.prompts[g.no - 1]}”`);
  if (first && cfg.drawPts) ctx.award(st, g.drawer, cfg.drawPts, 'Their drawing got guessed');
  const guessers = st.pub.players.filter(u => u !== g.drawer);
  if (guessers.every(u => g.solved.includes(u))) return reveal(st, ctx);
  return st;
}

function reveal(st, ctx) {
  const g = st.pub.game;
  if (g.stage !== 'drawing') return null;
  g.stage = 'reveal';
  g.prompt = st.priv.game.prompts[g.no - 1];
  g.endsAt = null;
  st.cards = {};
  ctx.fx(st, { kind: 'reveal', text: g.prompt, tone: g.solved.length ? 'good' : 'bad', sfx: g.solved.length ? 'win' : 'sad' });
  return st;
}

export function Countdown({ endsAt }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(i); }, []);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return html`<span class=${'chip ' + (left <= 10 ? 'tomato' : 'ink')}><${Icon} name="timer"/>${left}s</span>`;
}

// Shared canvas: draws strokes (0..1000 coords) and, when editable, captures the drawer's pen.
export function DrawCanvas({ strokes, editable, send, bare }) {
  const ref = useRef(null);
  const local = useRef({ cur: null, buf: [], timer: null, color: '#25122F', width: 10, mine: [] });
  const [color, setColor] = useState('#25122F');
  const [width, setWidth] = useState(10);
  local.current.color = color; local.current.width = width;

  const paint = () => {
    const c = ref.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.lineCap = 'round'; x.lineJoin = 'round';
    const all = [...(strokes || [])];
    // While drawing, show our own in-progress points right away.
    for (const m of local.current.mine) if (!all.some(s => s.id === m.id && s.p.length >= m.p.length)) { const i = all.findIndex(s => s.id === m.id); if (i >= 0) all[i] = m; else all.push(m); }
    for (const s of all) {
      if (!s.p || s.p.length < 2) continue;
      x.strokeStyle = s.c; x.lineWidth = s.w * W / 1000 * 1.6;
      x.beginPath();
      x.moveTo(s.p[0] * W / 1000, s.p[1] * H / 1000);
      if (s.p.length === 2) x.lineTo(s.p[0] * W / 1000 + 0.1, s.p[1] * H / 1000);
      for (let i = 2; i < s.p.length; i += 2) x.lineTo(s.p[i] * W / 1000, s.p[i + 1] * H / 1000);
      x.stroke();
    }
  };
  useEffect(paint);
  useEffect(() => { const ro = new ResizeObserver(paint); ref.current && ro.observe(ref.current); return () => ro.disconnect(); }, []);
  useEffect(() => { if (!strokes || !strokes.length) local.current.mine = []; }, [strokes && strokes.length === 0]);

  const flush = () => {
    const L = local.current;
    if (!L.cur || !L.buf.length) return;
    send({ op: 'stroke', id: L.cur.id, c: L.cur.c, w: L.cur.w, p: L.buf });
    L.buf = [];
  };
  const pos = e => {
    const r = ref.current.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)];
  };
  const down = e => {
    if (!editable) return;
    e.preventDefault();
    ref.current.setPointerCapture(e.pointerId);
    const L = local.current;
    const p = pos(e);
    L.cur = { id: Math.random().toString(36).slice(2, 9), c: L.color, w: L.width, p: [...p] };
    L.mine.push(L.cur);
    L.buf = [...p];
    clearInterval(L.timer);
    L.timer = setInterval(flush, 110);
    paint();
  };
  const move = e => {
    const L = local.current;
    if (!editable || !L.cur) return;
    const p = pos(e);
    const n = L.cur.p.length;
    if (Math.abs(p[0] - L.cur.p[n - 2]) + Math.abs(p[1] - L.cur.p[n - 1]) < 4) return;
    L.cur.p.push(...p); L.buf.push(...p);
    paint();
  };
  const up = () => { const L = local.current; if (!L.cur) return; flush(); clearInterval(L.timer); L.cur = null; };

  return html`<div class="stack tight">
    <div class=${bare ? '' : 'canvas-wrap'} style=${bare ? 'width:100%;height:100%' : ''}>
      <canvas ref=${ref} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}
        style=${`width:100%;height:100%;cursor:${editable ? 'crosshair' : 'default'};touch-action:none`} aria-label="Drawing canvas"></canvas>
    </div>
    ${editable ? html`<div class="tools">
      ${INKS.map(c => html`<button class=${'swatch' + (color === c ? ' on' : '')} key=${c} style=${`background:${c};width:30px;height:30px`} onClick=${() => setColor(c)} aria-label=${'Ink ' + c}></button>`)}
      <${Seg} value=${width} onChange=${setWidth} options=${[[5, 'Thin'], [10, 'Medium'], [22, 'Thick']]}/>
      <button class="btn sm" onClick=${() => { local.current.mine = []; send({ op: 'clear' }); }}><${Icon} name="eraser"/>Clear</button>
    </div>` : null}
  </div>`;
}
