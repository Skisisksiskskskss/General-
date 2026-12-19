// Letter Clues — the user's game. Two clue-givers each get a random letter and must give
// one-word clues starting with it; the guesser tries to name the word.
import { html, useState, useEffect, useRef } from '../lib/html.js';
import { Icon } from '../ui/icons.js';
import { Toggle, Seg, Stepper, Face } from '../ui/kit.js';
import { normWord, pick, shuffle } from '../lib/util.js';

const NASTY = ['Q', 'X', 'Z', 'J', 'V'];
const ALL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const SOFT = ALL.filter(l => !['Q', 'X', 'Z'].includes(l));

export const PRESETS = {
  refined: { preset: 'refined', ladder: [3, 2, 1], swapEvery: 3, rotateGuesser: true, guesserScores: true, noHard: true, mustGuess: true, timer: 0, autoJudge: true },
  original: { preset: 'original', ladder: [1], swapEvery: 3, rotateGuesser: false, guesserScores: false, noHard: false, mustGuess: false, timer: 0, autoJudge: true }
};
const LADDERS = [['1', '1 flat'], ['3,2,1', '3 → 2 → 1'], ['2,1', '2 → 1'], ['5,3,1', '5 → 3 → 1']];

const same = (a, b) => {
  const x = normWord(a), y = normWord(b);
  if (!x || !y) return false;
  return x === y || x === y + 's' || y === x + 's' || x === y + 'es' || y === x + 'es';
};
const valueAt = (cfg, set) => {
  const l = cfg.ladder && cfg.ladder.length ? cfg.ladder : [1];
  return set < l.length ? l[set] : l.length === 1 ? l[0] : 0;
};

function rollLetters(st, ctx, avoid = []) {
  const g = st.pub.game, pv = st.priv.game, cfg = { ...PRESETS.refined, ...ctx.config };
  const pool = (cfg.noHard ? SOFT : ALL).filter(l => !avoid.includes(l));
  const letters = {};
  const taken = [];
  for (const u of g.givers) {
    let L;
    if (pv.golden?.[u]) { L = pv.golden[u]; delete pv.golden[u]; }
    else if (pv.curses?.[u]) { L = pick(NASTY.filter(x => !taken.includes(x)), ctx.rng); delete pv.curses[u]; ctx.fx(st, { kind: 'banner', text: 'CURSED!', sfx: 'sad' }); }
    else L = pick(pool.filter(x => !taken.includes(x)), ctx.rng);
    letters[u] = L;
    taken.push(L);
  }
  g.letters = letters;
  g.rollId = Math.floor(ctx.rng() * 1e9);
  g.goldenPending = (g.goldenPending || []).filter(u => !(u in letters) || pv.golden?.[u]);
  ctx.fx(st, { kind: 'roll', sfx: 'slot' });
  ctx.log(st, { kind: 'game', text: 'Letters: ' + g.givers.map(u => letters[u]).join(' and ') });
  writeCards(st);
  return st;
}

function writeCards(st) {
  const g = st.pub.game, pv = st.priv.game;
  const word = pv.words[g.wordNo - 1];
  const cards = {};
  for (const u of st.pub.players) {
    if (g.givers.includes(u)) cards[u] = { role: 'giver', word, letter: g.letters[u], partner: g.givers.find(x => x !== u) };
    else if (u === g.guesser) cards[u] = { role: 'guesser' };
  }
  st.cards = cards;
}

function startTurn(st, ctx) {
  const g = st.pub.game, cfg = { ...PRESETS.refined, ...ctx.config };
  g.stage = 'clue';
  g.turn = g.givers[(g.starter + g.clueNo) % 2];
  g.timerEnds = cfg.timer ? Date.now() + cfg.timer * 1000 : null;
  g.lastGuess = null;
  return st;
}

// After a clue has been judged wrong (or passed): next giver, maybe swap letters or burn.
function advance(st, ctx) {
  const g = st.pub.game, cfg = { ...PRESETS.refined, ...ctx.config };
  const per = Math.max(1, cfg.swapEvery || 3) * 2;
  if (g.clueNo > 0 && g.clueNo % per === 0) {
    g.set += 1;
    const v = valueAt(cfg, g.set);
    if (!v) return burn(st, ctx, 'Out of letter swaps');
    g.value = v;
    ctx.fx(st, { kind: 'banner', text: `LETTER SWAP · now worth ${v}` });
    rollLetters(st, ctx, Object.values(g.letters));
  }
  return startTurn(st, ctx);
}

function burn(st, ctx, why) {
  const g = st.pub.game, pv = st.priv.game;
  g.stage = 'burned';
  g.answer = pv.words[g.wordNo - 1];
  g.timerEnds = null;
  ctx.log(st, { kind: 'game', text: `Nobody got “${g.answer}”${why ? ' (' + why + ')' : ''}` });
  ctx.fx(st, { kind: 'reveal', text: g.answer, tone: 'bad', sfx: 'sad' });
  st.cards = {};
  return st;
}

function solve(st, ctx) {
  const g = st.pub.game, pv = st.priv.game, cfg = { ...PRESETS.refined, ...ctx.config };
  const word = pv.words[g.wordNo - 1];
  g.stage = 'solved';
  g.answer = word;
  g.timerEnds = null;
  const giver = g.lastClueBy;
  if (giver) ctx.award(st, giver, g.value, `Clue “${g.clues.filter(c => c.ok).slice(-1)[0]?.word || '…'}” got “${word}” guessed`);
  if (cfg.guesserScores && g.guesser) ctx.award(st, g.guesser, g.value, `Guessed “${word}”`);
  ctx.fx(st, { kind: 'reveal', text: word, tone: 'good', sfx: 'win' });
  ctx.fx(st, { kind: 'confetti' });
  st.cards = {};
  return st;
}

function nextWord(st, ctx) {
  const g = st.pub.game, pv = st.priv.game, cfg = { ...PRESETS.refined, ...ctx.config };
  if (g.wordNo >= pv.words.length) { g.stage = 'done'; st.cards = {}; return st; }
  g.wordNo += 1;
  const players = st.pub.players;
  const gi = cfg.rotateGuesser ? (g.wordNo - 1) % players.length : players.length - 1;
  g.guesser = players[gi];
  g.givers = players.filter(u => u !== g.guesser).slice(0, 2);
  g.starter = (g.wordNo - 1) % 2;
  g.clueNo = 0; g.set = 0; g.value = valueAt(cfg, 0);
  g.clues = []; g.guesses = []; g.lastClueBy = null; g.answer = null; g.lastGuess = null;
  ctx.log(st, { kind: 'round', text: `Word ${g.wordNo}` });
  rollLetters(st, ctx);
  return startTurn(st, ctx);
}

function giveClue(st, ctx, uid, word, force) {
  const g = st.pub.game, pv = st.priv.game;
  if (g.stage !== 'clue' || uid !== g.turn) return null;
  const target = pv.words[g.wordNo - 1];
  const w = String(word || '').trim().split(/\s+/)[0] || '';
  let why = '';
  if (w && !force) {
    if (normWord(w)[0] !== g.letters[uid].toLowerCase()) why = `doesn't start with ${g.letters[uid]}`;
    else if (same(w, target) || normWord(w).includes(normWord(target))) why = 'that is the word!';
    else if (g.clues.some(c => c.ok && same(c.word, w))) why = 'already used';
  }
  if (why) {
    g.clues = [...g.clues, { uid, word: w, ok: false, why }];
    ctx.fx(st, { kind: 'toast', to: uid, text: `“${w}” ${why}. Try again.`, sfx: 'buzz' });
    return st;
  }
  g.clues = [...g.clues, { uid, word: w || '(spoken)', ok: true, letter: g.letters[uid] }];
  g.lastClueBy = uid;
  g.clueNo += 1;
  g.stage = 'guess';
  g.timerEnds = null;
  ctx.fx(st, { kind: 'clue', uid, text: w || '', sfx: 'pop' });
  return st;
}

function guess(st, ctx, word, ok) {
  const g = st.pub.game, pv = st.priv.game;
  if (g.stage !== 'guess') return null;
  const target = pv.words[g.wordNo - 1];
  const right = ok ?? same(word, target);
  g.lastGuess = { word: word || '', ok: right };
  g.guesses = [...g.guesses, { word: word || '(spoken)', ok: right }];
  ctx.fx(st, { kind: 'guess', uid: g.guesser, text: word || '', ok: right });
  if (right) return solve(st, ctx);
  ctx.fx(st, { kind: 'none', sfx: 'buzz' });
  return advance(st, ctx);
}

export default {
  id: 'letters',
  name: 'Letter Clues',
  blurb: 'One-word clues, but only with your letter.',
  defaults: { ...PRESETS.refined },

  // Short rules for the stage's "How to play" card, from this episode's settings.
  howTo(config) {
    const c = { ...PRESETS.refined, ...config };
    const l = c.ladder && c.ladder.length ? c.ladder : [1];
    return [
      `Two clue-givers each get a random letter${c.noHard ? ' (no Q, X or Z)' : ''}.`,
      'Every clue is one word that starts with your letter.',
      `${c.rotateGuesser ? 'The guesser changes every word' : 'One guesser for the whole game'}${c.mustGuess ? ', and guesses after every clue' : ''}.`,
      `A right guess scores for whoever gave the last clue${c.guesserScores ? ', and for the guesser' : ''}.`,
      l.length > 1 ? `Words are worth ${l.join(' → ')} points as the letters swap every ${c.swapEvery || 3} rounds.`
        : `The letters swap every ${c.swapEvery || 3} rounds.`
    ];
  },

  init({ config, content, players }) {
    const cfg = { ...PRESETS.refined, ...config };
    return {
      pub: { stage: 'idle', wordNo: 0, total: content.words.length, guesser: null, givers: [], letters: {}, turn: null, clueNo: 0, set: 0, value: valueAt(cfg, 0), clues: [], guesses: [], lastClueBy: null, answer: null, starter: 0, goldenPending: [] },
      priv: { words: content.words.slice(), curses: {}, golden: {} },
      cards: {}
    };
  },

  host(st, a, ctx) {
    const g = st.pub.game;
    switch (a.op) {
      case 'next': if (g.stage === 'clue' || g.stage === 'guess') burn(st, ctx, 'Skipped'); return nextWord(st, ctx);
      case 'clue': return giveClue(st, ctx, g.turn, a.word, a.force);
      case 'judge': return guess(st, ctx, a.word || g.pendingGuess || '', !!a.ok);
      case 'pass':
        if (g.stage === 'clue') { g.clueNo += 1; ctx.fx(st, { kind: 'toast', text: 'Turn skipped', sfx: 'buzz' }); return advance(st, ctx); }
        if (g.stage === 'guess') { g.guesses = [...g.guesses, { word: '(pass)', ok: false }]; return advance(st, ctx); }
        return null;
      case 'skip': if (g.stage !== 'clue' && g.stage !== 'guess') return null; return burn(st, ctx, 'Skipped by host');
      case 'swap': {
        if (!g.givers.length) return null;
        rollLetters(st, ctx, Object.values(g.letters));
        return st;
      }
      case 'setLetter': if (!g.givers.includes(a.uid)) return null; g.letters = { ...g.letters, [a.uid]: String(a.letter).toUpperCase().slice(0, 1) }; writeCards(st); return st;
      case 'undoClue': {
        const last = g.clues[g.clues.length - 1];
        if (!last) return null;
        g.clues = g.clues.slice(0, -1);
        if (last.ok) { g.clueNo = Math.max(0, g.clueNo - 1); g.lastClueBy = g.clues.filter(c => c.ok).slice(-1)[0]?.uid || null; }
        return startTurn(st, ctx);
      }
      default: return null;
    }
  },

  input(st, inp, ctx) {
    const g = st.pub.game;
    if (inp.op === 'clue') return giveClue(st, ctx, inp.from, inp.word, false);
    if (inp.op === 'guess' && inp.from === g.guesser && g.stage === 'guess') {
      const cfg = { ...PRESETS.refined, ...ctx.config };
      if (cfg.autoJudge && inp.word) return guess(st, ctx, inp.word);
      g.pendingGuess = inp.word || '';
      ctx.fx(st, { kind: 'guess', uid: g.guesser, text: inp.word || '' });
      return st;
    }
    if (inp.op === 'golden' && (g.goldenPending || []).includes(inp.from) && /^[A-Z]$/.test(inp.letter || '')) {
      st.priv.game.golden = { ...(st.priv.game.golden || {}), [inp.from]: inp.letter };
      g.goldenPending = g.goldenPending.filter(u => u !== inp.from);
      ctx.fx(st, { kind: 'toast', to: inp.from, text: `Golden letter ${inp.letter} locked in for the next swap` });
      return st;
    }
    return null;
  },

  item(st, req, ctx) {
    const g = st.pub.game;
    if (req.item === 'reroll' && g.givers.includes(req.uid)) {
      const pool = (ctx.config.noHard === false ? ALL : SOFT).filter(l => !Object.values(g.letters).includes(l));
      g.letters = { ...g.letters, [req.uid]: pick(pool, ctx.rng) };
      g.rollId = Math.floor(ctx.rng() * 1e9);
      ctx.fx(st, { kind: 'roll', sfx: 'slot' });
      writeCards(st);
      return st;
    }
    if (req.item === 'curse' && req.target) { st.priv.game.curses = { ...(st.priv.game.curses || {}), [req.target]: true }; return st; }
    if (req.item === 'special' && /golden/i.test(req.name || '')) { g.goldenPending = [...new Set([...(g.goldenPending || []), req.uid])]; return st; }
    return st;
  },

  tick(st, now, ctx) {
    const g = st.pub.game;
    if (g.stage === 'clue' && g.timerEnds && now > g.timerEnds) {
      g.clueNo += 1;
      g.clues = [...g.clues, { uid: g.turn, word: '(too slow)', ok: false, why: 'timer' }];
      ctx.fx(st, { kind: 'banner', text: 'TOO SLOW!', sfx: 'buzz' });
      return advance(st, ctx);
    }
    return null;
  },

  // ---------- planner ----------
  Setup({ config, setC, setConfig }) {
    const c = { ...PRESETS.refined, ...config };
    return html`<div class="stack">
      <${Seg} value=${c.preset} onChange=${v => setConfig({ ...PRESETS[v] })} options=${[['refined', 'Gameface refined'], ['original', 'Original rules']]}/>
      <p class="small muted">${c.preset === 'original'
        ? 'Same guesser all game, 1 point to whoever gave the last clue, guessing is optional, any letter can come up.'
        : 'Guesser rotates each word, the word is worth less after every letter swap, the guesser scores too, guessing after every clue is required, and Q/X/Z only show up through a Curse.'}</p>
      <div class="grid cols-2">
        <${Toggle} checked=${c.rotateGuesser} onChange=${v => setC('rotateGuesser', v)} label="Guesser rotates each word"/>
        <${Toggle} checked=${c.guesserScores} onChange=${v => setC('guesserScores', v)} label="Guesser scores too"/>
        <${Toggle} checked=${c.mustGuess} onChange=${v => setC('mustGuess', v)} label="Must guess after every clue"/>
        <${Toggle} checked=${c.noHard} onChange=${v => setC('noHard', v)} label="No Q, X or Z (Curse only)"/>
        <${Toggle} checked=${c.autoJudge} onChange=${v => setC('autoJudge', v)} label="Typed guesses are judged automatically"/>
      </div>
      <div class="grid cols-3">
        <label class="field"><span>Word value</span><select value=${(c.ladder || [1]).join(',')} onChange=${e => setC('ladder', e.target.value.split(',').map(Number))}>
          ${LADDERS.map(([v, l]) => html`<option value=${v}>${l}</option>`)}</select></label>
        <label class="field"><span>Swap letters every</span><${Stepper} value=${c.swapEvery} min=${1} max=${6} onChange=${v => setC('swapEvery', v)}/><span class="hint">rounds (both givers clue once = 1 round)</span></label>
        <label class="field"><span>Clue timer</span><${Seg} value=${c.timer} onChange=${v => setC('timer', v)} options=${[[0, 'Off'], [5, '5s'], [10, '10s'], [15, '15s']]}/></label>
      </div>
    </div>`;
  },

  // ---------- host controls ----------
  HostPanel({ pub, priv, act, map, config }) {
    const g = pub.game;
    const word = priv.game?.words?.[g.wordNo - 1];
    const [clue, setClue] = useState('');
    const left = (priv.game?.words?.length || 0) - g.wordNo;
    const name = u => map[u]?.name || '?';
    const cfg = { ...PRESETS.refined, ...(config || {}) };
    return html`<div class="stack">
      <div class="spread">
        <div class="row"><span class="chip">Word ${g.wordNo || 0} of ${g.total}</span><span class="chip mint">Worth ${g.value}</span>
          ${g.stage === 'guess' ? html`<span class="chip sky">Waiting for a guess</span>` : g.stage === 'clue' ? html`<span class="chip sun">${name(g.turn)} is giving a clue</span>` : null}</div>
        ${g.stage !== 'clue' && g.stage !== 'guess' ? html`<button class="btn primary lg" onClick=${() => act({ op: 'next' })} disabled=${pub.phase !== 'live' || left <= 0 && g.stage !== 'idle'}>
          <${Icon} name="play"/>${g.wordNo ? (left > 0 ? 'Next word' : 'No words left') : 'First word'}</button>` : null}
      </div>
      ${pub.phase !== 'live' ? html`<p class="small muted">Press Start episode up top first.</p>` : null}
      ${g.wordNo ? html`<div class="grid cols-2" style="align-items:center">
        <div class="stack tight"><span class="kpi-label">THE WORD (only you and the clue-givers see it)</span><span class="word-card">${word || '…'}</span></div>
        <div class="stack tight">
          ${g.givers.map(u => html`<div class="spread" key=${u}><span class="who"><${Face} m=${map[u]} size=${32}/>${name(u)}${g.turn === u && g.stage === 'clue' ? html`<span class="chip sun tiny">their turn</span>` : null}</span>
            <span class="row tight"><span class="letter-tile sm">${g.letters[u] || '?'}</span>
              <select style="width:64px;min-height:36px;padding:2px 6px" value="" aria-label=${'Set letter for ' + name(u)} onChange=${e => { if (e.target.value) act({ op: 'setLetter', uid: u, letter: e.target.value }); e.target.value = ''; }}>
                <option value="">set</option>${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => html`<option value=${l}>${l}</option>`)}</select></span></div>`)}
          <div class="spread"><span class="who"><${Face} m=${map[g.guesser]} size=${32}/>${name(g.guesser)}</span><span class="chip sky">Guesser</span></div>
        </div>
      </div>` : null}
      ${g.stage === 'clue' ? html`<div class="card flat pad stack tight" style="background:var(--sun-pale);color:var(--line)">
        <b>${name(g.turn)}'s clue, starting with ${g.letters[g.turn]}</b>
        <div class="row"><input style="flex:1;min-width:160px" placeholder="Type what they said (optional)" value=${clue} onInput=${e => setClue(e.target.value)}
            onKeyDown=${e => { if (e.key === 'Enter') { act({ op: 'clue', word: clue }); setClue(''); } }}/>
          <button class="btn sun" onClick=${() => { act({ op: 'clue', word: clue }); setClue(''); }}><${Icon} name="check"/>Clue given</button>
          <button class="btn" onClick=${() => act({ op: 'clue', word: clue, force: true })} title="Accept even if it breaks a rule">Accept anyway</button>
          <button class="btn ghost" onClick=${() => act({ op: 'pass' })}>Skip turn</button></div>
      </div>` : null}
      ${g.stage === 'guess' ? html`<div class="card flat pad stack tight" style="background:var(--sky-pale);color:var(--line)">
        <b>${name(g.guesser)} guesses${g.pendingGuess ? html`: “${g.pendingGuess}”` : '…'}</b>
        <div class="row"><button class="btn mint lg" onClick=${() => act({ op: 'judge', ok: true })}><${Icon} name="check"/>Correct!</button>
          <button class="btn primary lg" onClick=${() => act({ op: 'judge', ok: false })}><${Icon} name="x"/>Wrong</button>
          ${!cfg.mustGuess ? html`<button class="btn ghost" onClick=${() => act({ op: 'pass' })}>No guess</button>` : null}</div>
      </div>` : null}
      ${(g.stage === 'solved' || g.stage === 'burned') ? html`<div class=${'notice ' + (g.stage === 'burned' ? 'bad' : '')}><${Icon} name=${g.stage === 'solved' ? 'check' : 'x'}/>
        <div>${g.stage === 'solved' ? html`<b>${name(g.guesser)} got it: ${g.answer}</b> · ${name(g.lastClueBy)} gave the winning clue.` : html`<b>Nobody got “${g.answer}”.</b>`}</div></div>` : null}
      ${g.stage === 'done' ? html`<div class="notice"><${Icon} name="flag"/><div>That was the last word. End the episode when you're ready.</div></div>` : null}
      ${g.clues.length ? html`<div class="clue-log">${g.clues.map((c, i) => html`<span class=${'clue' + (c.ok ? '' : ' bad')} key=${i} title=${c.why || ''}>
        <${Face} m=${map[c.uid]} size=${22}/>${c.word}</span>`)}${g.guesses.map((x, i) => html`<span class="clue guess" key=${'g' + i}>${x.ok ? '✓' : '✗'} ${x.word}</span>`)}</div>` : null}
      ${g.wordNo && (g.stage === 'clue' || g.stage === 'guess') ? html`<div class="row tight">
        <button class="btn sm" onClick=${() => act({ op: 'swap' })}><${Icon} name="shuffle"/>Re-roll letters</button>
        <button class="btn sm" onClick=${() => act({ op: 'undoClue' })}><${Icon} name="undo"/>Undo last clue</button>
        <button class="btn sm ghost" onClick=${() => act({ op: 'skip' })}><${Icon} name="x"/>Burn this word</button></div>` : null}
    </div>`;
  },

  // ---------- player view ----------
  PlayerPanel({ pub, card, send, me, map }) {
    const g = pub.game;
    const [text, setText] = useState('');
    const inputRef = useRef(null);
    const myTurn = g.stage === 'clue' && g.turn === me;
    const guessing = g.stage === 'guess' && g.guesser === me;
    useEffect(() => { if ((myTurn || guessing) && inputRef.current) inputRef.current.focus(); }, [myTurn, guessing]);
    const submit = () => { const w = text.trim(); if (!w) return; send({ op: myTurn ? 'clue' : 'guess', word: w }); setText(''); };
    const goldenOpen = (g.goldenPending || []).includes(me);
    return html`<div class="stack">
      <div class="row"><span class="chip">Word ${g.wordNo || 0} of ${g.total}</span><span class="chip mint">Worth ${g.value}</span></div>
      ${!g.wordNo ? html`<p class="muted">Waiting for the host to start the first word…</p>` : null}
      ${card?.role === 'giver' ? html`<div class="grid cols-2" style="align-items:center">
        <div class="stack tight"><span class="kpi-label">YOUR WORD (the guesser can't see this)</span><span class="word-card">${card.word}</span></div>
        <div class="stack tight" style="align-items:flex-start"><span class="kpi-label">YOUR LETTER</span><span class="letter-tile">${card.letter}</span></div>
      </div>` : null}
      ${card?.role === 'guesser' ? html`<div class="stack tight"><span class="kpi-label">YOU'RE GUESSING</span>
        <div class="row">${g.givers.map(u => html`<span class="who" key=${u}><${Face} m=${map[u]} size=${34}/>${map[u]?.name}<span class="letter-tile sm">${g.letters[u]}</span></span>`)}</div></div>` : null}
      ${!card && g.wordNo && g.stage !== 'done' ? html`<p class="muted">You're watching this word.</p>` : null}
      ${myTurn ? html`<div class="card flat pad stack tight" style="background:var(--sun);color:var(--line)">
        <b style="font:400 22px var(--display)">Your turn! Say a word starting with ${card?.letter}</b>
        <div class="row"><input ref=${inputRef} value=${text} onInput=${e => setText(e.target.value)} onKeyDown=${e => e.key === 'Enter' && submit()}
          placeholder=${`${card?.letter || ''}… (type it too so it shows on stage)`} style="flex:1;min-width:160px"/>
          <button class="btn primary" onClick=${submit}><${Icon} name="arrow"/>Send</button></div></div>` : null}
      ${guessing ? html`<div class="card flat pad stack tight" style="background:var(--sky);color:var(--line)">
        <b style="font:400 22px var(--display)">Your guess!</b>
        <div class="row"><input ref=${inputRef} value=${text} onInput=${e => setText(e.target.value)} onKeyDown=${e => e.key === 'Enter' && submit()} placeholder="Type or just say it" style="flex:1;min-width:160px"/>
          <button class="btn primary" onClick=${submit}><${Icon} name="arrow"/>Guess</button></div></div>` : null}
      ${goldenOpen ? html`<div class="card flat pad stack tight" style="background:var(--sun-pale);color:var(--line)"><b>Golden Letter: pick your next letter</b>
        <div class="row tight" style="flex-wrap:wrap">${'ABCDEFGHIJKLMNOPRSTUVWY'.split('').map(l => html`<button class="btn sm" key=${l} onClick=${() => send({ op: 'golden', letter: l })}>${l}</button>`)}</div></div>` : null}
      ${g.stage === 'solved' || g.stage === 'burned' ? html`<div class=${'notice ' + (g.stage === 'burned' ? 'bad' : '')}><${Icon} name=${g.stage === 'solved' ? 'check' : 'x'}/><div>The word was <b>${g.answer}</b>.</div></div>` : null}
      ${g.clues.length ? html`<div class="clue-log">${g.clues.filter(c => c.ok).map((c, i) => html`<span class="clue" key=${i}><${Face} m=${map[c.uid]} size=${22}/>${c.word}</span>`)}
        ${g.guesses.map((x, i) => html`<span class="clue guess" key=${'g' + i}>${x.ok ? '✓' : '✗'} ${x.word}</span>`)}</div>` : null}
    </div>`;
  },

  // ---------- stage layout ----------
  stage(pub, extras) {
    const g = pub.game;
    const over = {}, roles = {};
    if (!g.wordNo) return { center: html`<div class="big-card sun">Letter Clues</div>`, over, roles };
    const lastClue = [...g.clues].reverse().find(c => c.ok && c.word && c.word !== '(spoken)');
    for (const u of g.givers) {
      roles[u] = g.turn === u && g.stage === 'clue' ? 'THEIR TURN' : '';
      over[u] = html`<div class="over-head">
        ${lastClue && lastClue.uid === u && g.stage !== 'solved' && g.stage !== 'burned' ? html`<div class="bubble" key=${'c' + g.clues.length}>${lastClue.word}</div>` : null}
        <span class="letter-tile stage-letter" key=${'l' + g.rollId + u}><${Slot} letter=${g.letters[u]} rollId=${g.rollId}/></span>
      </div>`;
    }
    if (g.guesser) {
      roles[g.guesser] = 'GUESSER';
      if (g.lastGuess?.word) over[g.guesser] = html`<div class="over-head"><div class="bubble" style=${`background:${g.lastGuess.ok ? 'var(--mint)' : '#fff'}`} key=${'g' + g.guesses.length}>${g.lastGuess.word}${g.lastGuess.ok ? '!' : '?'}</div></div>`;
    }
    const center = g.stage === 'solved' || g.stage === 'burned'
      ? html`<div class=${'big-card ' + (g.stage === 'solved' ? 'sun' : '')} style="font-size:96px;padding:20px 60px">${String(g.answer || '').toUpperCase()}</div>
        <div class="big-card sky" style="font-size:40px">${g.stage === 'solved' ? 'Got it!' : 'Nobody got it'}</div>`
      : extras?.answer ? null : null;
    return {
      over, roles, center,
      badge: html`<div class="value-badge"><b>${g.value}</b><small>${g.value === 1 ? 'POINT' : 'POINTS'}</small></div>`,
      corner: extras?.answer && (g.stage === 'clue' || g.stage === 'guess') ? html`<div class="viewers"><small>VIEWERS ONLY · THE WORD IS</small><b>${extras.answer}</b></div>` : null,
      chip: `WORD ${g.wordNo} / ${g.total}`,
      timerEnds: g.timerEnds
    };
  },

  answerFor(pub, priv) { const g = pub.game; return g.wordNo && (g.stage === 'clue' || g.stage === 'guess') ? String(priv.game?.words?.[g.wordNo - 1] || '').toUpperCase() : null; }
};

// Slot-machine letter: spins through letters, then lands.
function Slot({ letter, rollId }) {
  const [shown, setShown] = useState(letter);
  useEffect(() => {
    let i = 0, alive = true;
    const pool = shuffle('ABCDEFGHIJKLMNOPRSTUVWY'.split(''));
    const spin = () => {
      if (!alive) return;
      if (i < 14) { setShown(pool[i % pool.length]); i++; setTimeout(spin, 45 + i * 9); }
      else setShown(letter);
    };
    spin();
    return () => { alive = false; };
  }, [rollId, letter]);
  return html`<span>${shown}</span>`;
}
