// Demo bots: they play every seat you're not sitting in, and an autopilot host runs the
// show when nobody human is hosting. They talk with the browser's speech voices (when it
// has any), move their mouths, give clues, buzz, draw, argue, vote, shop, and one of them
// eventually blurts out the secret word so you can see the detector catch it.
import { levelHub } from '../voice/levels.js';
import { ASSOC, WRONG_GUESSES, fillerFor, TRIVIA } from '../games/packs.js';
import { doodleFor } from './doodles.js';
import { EMOTES } from '../avatar/anim.js';
import { normWord, pick, shuffle, uid as newId, hashStr } from '../lib/util.js';
import { balances, itemsFor, withDefaults, winnersOf } from '../data/rules.js';

const VOICE_KEY = 'gf.botvoice';
export function botVoiceOn() { try { return localStorage.getItem(VOICE_KEY) !== 'off'; } catch { return true; } }
export function setBotVoice(v) {
  try { localStorage.setItem(VOICE_KEY, v ? 'on' : 'off'); } catch { /* ignore */ }
  if (!v) try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* ignore */ }
}

let voices = [];
function loadVoices() {
  try {
    const all = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    voices = all.filter(v => /^en/i.test(v.lang));
    if (!voices.length) voices = all;
  } catch { voices = []; }
}
if (typeof window !== 'undefined' && window.speechSynthesis) {
  loadVoices();
  try { window.speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch { /* old browsers */ }
}

const PITCH = [1.35, 0.8, 1.15, 1.6, 0.95, 1.25];
const RATE = [1.08, 0.97, 1.12, 1.16, 1.0, 1.05];
const CHATTER = ['Oh, this is gonna be good.', 'No way!', 'Okay, okay, okay.', "I'm so winning this one.", 'That was robbery!', 'Wait, what?', "Let's go!", 'Hold on, hold on.',
  'I knew it!', 'This is rigged.', 'Easy points.', 'Nobody saw that coming.', "Don't look at me!", 'My brain is melting.', 'Classic.'];
const SECRET_LINES = [w => `Wait, is this like the ${w} thing?`, w => `Honestly, ${w} is all I can think about right now.`, w => `Okay but ${w}, right? Am I crazy?`, w => `This reminds me of ${w} so much.`];
const MORE = {
  a: ['awesome', 'around', 'always'], b: ['bright', 'busy', 'bouncy'], c: ['classic', 'crazy', 'common'], d: ['daily', 'deep', 'delicious'], e: ['easy', 'extra', 'early'],
  f: ['famous', 'fancy', 'fast'], g: ['giant', 'good', 'glowing'], h: ['happy', 'heavy', 'hot'], i: ['iconic', 'inside', 'icy'], j: ['juicy', 'jumbo', 'joyful'],
  k: ['kind', 'kingly', 'known'], l: ['loud', 'little', 'lovely'], m: ['magic', 'messy', 'mighty'], n: ['new', 'noisy', 'normal'], o: ['old', 'orange', 'outdoor'],
  p: ['perfect', 'pretty', 'powerful'], q: ['quick', 'quiet', 'quirky'], r: ['round', 'red', 'rare'], s: ['shiny', 'small', 'special'], t: ['tall', 'tasty', 'tiny'],
  u: ['useful', 'unusual', 'upper'], v: ['vivid', 'vast', 'velvet'], w: ['warm', 'wet', 'wonderful'], x: ['xylophone', 'xenon', 'xray'], y: ['young', 'yellow', 'yummy'], z: ['zippy', 'zany', 'zero']
};
const FREE_CARDS = ['Name something yellow!', 'Worst superpower?', 'Best pizza topping?', 'Name a sound a robot makes!', 'Weirdest food combo?', 'A movie that needs a sequel?', 'Name a famous dog!'];
const NUM = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 12: 'twelve', 100: 'hundred' };

const rand = (a, b) => a + Math.random() * (b - a);
// Each bot gets its own knack for the night, so shows don't all end in ties.
const skills = new Map();
const skill = u => { if (!skills.has(u)) skills.set(u, 0.6 + Math.random() * 0.75); return skills.get(u); };
const cap = w => String(w || '').charAt(0).toUpperCase() + String(w || '').slice(1);

function sameAnswer(a, b) {
  const x = normWord(a), y = normWord(b);
  if (!x || !y) return false;
  if (x === y || x === y + 's' || y === x + 's') return true;
  const nx = NUM[x] || x, ny = NUM[y] || y;
  if (nx === ny) return true;
  return (x.length >= 4 && y.includes(x)) || (y.length >= 4 && x.includes(y));
}

export function startBots(S, { autopilot = false, allSeats = false, members = [], ledger = () => [], show: showIn = {} } = {}) {
  let alive = true;
  const show = withDefaults(showIn);
  const timers = new Map();
  const done = new Set();
  const talk = new Map();                         // uid -> { until, phase }
  const srcFor = new Set();
  const nameOf = uid => members.find(m => m.uid === uid)?.name || 'Someone';
  const used = new Map();                         // word number -> Set of clue words
  let secretPlan = null, secretSaid = false, lastChatter = Date.now(), shopPlan = null, startedAt = 0, suddenAsked = false, rulesDone = false;
  const tbAsked = new Set(), tbRight = new Map();
  const B = { autopilot: autopilot || allSeats, allSeats, stop, replay, say };

  function once(key, ms, fn) {
    if (done.has(key) || timers.has(key)) return;
    timers.set(key, setTimeout(() => {
      timers.delete(key);
      done.add(key);
      if (!alive) return;
      try { fn(); } catch (e) { console.warn('bot', e); }
    }, ms));
  }

  // Mouth movement for a bot while it "talks".
  function levelFn(uid) {
    return () => {
      const t = talk.get(uid);
      const now = performance.now();
      if (!t || now > t.until) return 0;
      return 0.22 + 0.6 * Math.abs(Math.sin(now * 0.017 + t.phase)) * (0.45 + 0.55 * Math.abs(Math.sin(now * 0.0043 + t.phase)));
    };
  }
  function ensureSource(uid) {
    if (srcFor.has(uid)) return;
    srcFor.add(uid);
    levelHub.setSource(uid, levelFn(uid));
  }

  function say(uid, text, { caption = true, transcript = true, critical = true } = {}) {
    if (!alive || !text) return 0;
    const est = Math.min(6500, 450 + String(text).length * 62);
    const synth = window.speechSynthesis;
    const canSpeak = synth && botVoiceOn() && voices.length && typeof SpeechSynthesisUtterance === 'function';
    if (!critical && canSpeak && (synth.speaking || synth.pending)) return 0;
    ensureSource(uid);
    const phase = (hashStr(uid) % 100) / 10;
    const startTalk = ms => { talk.set(uid, { until: performance.now() + ms, phase }); S.botSpeakingUntil = Date.now() + ms + 2500; };
    if (canSpeak) {
      try {
        const u = new SpeechSynthesisUtterance(text);
        const i = hashStr(uid) % 6;
        u.voice = voices[hashStr(uid) % voices.length];
        u.pitch = PITCH[i]; u.rate = RATE[i]; u.volume = 1;
        let started = false;
        u.onstart = () => { started = true; startTalk(est + 400); };
        u.onend = () => { talk.set(uid, { until: 0, phase }); };
        u.onerror = () => { if (!started) startTalk(est); };
        synth.speak(u);
        setTimeout(() => { if (!started && alive) startTalk(est); }, 1400);
      } catch { startTalk(est); }
    } else startTalk(est);
    if (caption && S.engine) S.act({ type: 'fx', fx: { kind: 'say', uid, text } });
    if (transcript && S.engine) S.engine.input({ type: 'transcript', from: uid, text, final: true, t: S.engine.t() });
    return est;
  }

  function replay(d) { say(d.uid, d.text, { caption: false, transcript: false }); }

  const send = (uid, inp) => S.engine && S.engine.input({ ...inp, from: uid, t: S.engine.t(), id: newId(8) });
  const act = a => S.act(a);
  const gameAct = a => S.act({ type: 'game', ...a });

  function step() {
    if (!alive || !S.engine) return;
    const st = S.engine.state, pub = st.pub, g = pub.game || {}, pv = st.priv.game || {};
    const human = allSeats ? null : S.me.uid;
    const hostBot = autopilot || allSeats || human !== pub.hostUid;
    const seats = (pub.players || []).filter(u => u !== human);
    for (const u of [pub.hostUid, ...pub.players]) if (u !== human) ensureSource(u);
    // A seat you just switched into stops being a bot (the session rewires your mic to it).
    if (human && srcFor.has(human)) { srcFor.delete(human); if (!S.stream) levelHub.setSource(human, null); }

    if (pub.phase === 'lobby') {
      if (hostBot) once('start', 2600, () => {
        act({ type: 'start' }); act({ type: 'rec', on: true });
        setTimeout(() => say(pub.hostUid, `Welcome to ${show.name || 'Gameface'}! Episode ${pub.number}. Let's play!`), 600);
      });
      return;
    }
    if (pub.phase !== 'live') return;
    if (!startedAt) startedAt = pub.startedAt;

    // The bot host puts the rules on stage first, so viewers know the game.
    if (hostBot && !rulesDone) {
      once('howto', 1800, () => { act({ type: 'howto', on: true }); say(pub.hostUid, "Here's how it works."); });
      once('howto-off', 12500, () => { rulesDone = true; act({ type: 'howto', on: false }); });
      return;
    }

    // The host approves shop requests and reviews secret-word detections.
    if (hostBot) {
      for (const r of pub.pending || []) once('buy:' + r.id, 2400, () => act({ type: 'buyDecide', id: r.id, ok: true }));
      for (const d of st.priv.detections || []) if (d.status === 'new' && pub.secret.state === 'hidden') once('det:' + d.id, 3400, () => {
        if (S.engine.state.pub.secret.state !== 'hidden') return;
        act({ type: 'secretConfirm', id: d.id });
        say(pub.hostUid, `${nameOf(d.uid)} said the secret word!`, { critical: false });
      });
    }

    if (pub.tiebreak) return suddenDeath(st, pub, seats, hostBot);

    // One bot says the secret word at some point.
    const word = S.engine.secretWord;
    if (word && pub.secret.state === 'hidden' && seats.length) {
      if (!secretPlan) secretPlan = { at: pub.startedAt + (allSeats ? rand(30000, 70000) : rand(50000, 120000)), uid: pick(seats) };
      if (!secretSaid && Date.now() > secretPlan.at && seats.includes(secretPlan.uid) && !isBusy()) { secretSaid = true; say(secretPlan.uid, pick(SECRET_LINES)(word)); }
    }

    // A little shopping, a little chatter, a few emotes.
    if (!shopPlan) shopPlan = Object.fromEntries(pub.players.map(u => [u, Math.random() < 0.55 ? pub.startedAt + rand(25000, 140000) : 0]));
    for (const u of seats) if (shopPlan[u] && Date.now() > shopPlan[u]) { shopPlan[u] = 0; botShop(u, pub); }
    if (Date.now() - lastChatter > rand(16000, 30000) && !isBusy()) { lastChatter = Date.now(); const u = pick(seats); if (u) say(u, pick(CHATTER), { critical: false }); }
    for (const u of seats) once('emote:' + u + ':' + Math.floor((Date.now() - pub.startedAt) / 25000), rand(2000, 22000), () => send(u, { type: 'emote', name: pick(EMOTES)[0] }));

    const type = g.type;
    if (type === 'letters') letters(st, pub, g, pv, seats, hostBot);
    else if (type === 'trivia') trivia(st, pub, g, pv, seats, hostBot);
    else if (type === 'drawing') drawing(st, pub, g, pv, seats, hostBot);
    else if (type === 'debate') debate(st, pub, g, pv, seats, hostBot);
    else freestyle(st, pub, g, seats, hostBot);
  }

  function isBusy() { const now = performance.now(); for (const t of talk.values()) if (t.until > now) return true; return false; }

  function botShop(u, pub) {
    const bal = balances(ledger())[u] || 0;
    if ((pub.buys?.[u] || 0) >= show.purchaseCap || (pub.pending || []).some(p => p.uid === u)) return;
    const items = itemsFor(show, S.ep).filter(i => i.cost <= bal && ['steal', 'double', 'shield'].includes(i.id));
    if (!items.length) return;
    const it = pick(items);
    const others = pub.players.filter(x => x !== u);
    const target = it.target ? pick(others) : null;
    say(u, it.id === 'steal' ? `I'm buying a Steal. Sorry, ${nameOf(target)}!` : it.id === 'double' ? 'Double Up, baby!' : 'Shield up. Try me.', { critical: false });
    send(u, { type: 'buy', item: it.id, target, balance: bal, targetName: target ? nameOf(target) : '' });
  }

  function endShow(pub, hostBot, line = "That's the show! Let's see who won.") {
    if (!hostBot) return;
    once('end', 4200, () => {
      const cur = S.engine.state.pub;
      const tied = winnersOf({ playerUids: cur.players, scores: cur.scores });
      if (tied.length > 1 && !suddenAsked) {
        suddenAsked = true;
        say(cur.hostUid, `It's a tie between ${tied.map(nameOf).join(' and ')}! You know what that means. Sudden death!`);
        setTimeout(() => alive && act({ type: 'tiebreak', op: 'start' }), 2200);
        return;
      }
      say(cur.hostUid, line);
      setTimeout(() => alive && act({ type: 'end' }), 1800);
    });
  }

  // ---------- sudden death ----------
  function suddenDeath(st, pub, seats, hostBot) {
    const tb = pub.tiebreak, key = tb.id + ':' + tb.round;
    if (hostBot && (tb.stage === 'ready' || tb.stage === 'missed')) once('tbq:' + key, tb.stage === 'ready' ? 3400 : 2600, () => {
      const used = new Set((S.engine.state.priv.game?.questions || []).map(x => x.q));
      const pool = TRIVIA.filter(([q]) => !used.has(q) && !tbAsked.has(q));
      const [q, a] = pick(pool.length ? pool : TRIVIA);
      tbAsked.add(q);
      say(pub.hostUid, (tb.round ? 'Next question. ' : 'First right answer wins. ') + q);
      setTimeout(() => alive && act({ type: 'tiebreak', op: 'ask', q, a }), 900);
    });
    if (tb.stage === 'open') for (const u of tb.uids) if (seats.includes(u) && !tb.out.includes(u))
      once(`tbb:${key}:${tb.out.length}:${u}`, rand(1600, 5200) / skill(u), () => send(u, { type: 'tbuzz' }));
    if (tb.stage === 'answer' && seats.includes(tb.buzz)) once(`tba:${key}:${tb.buzz}`, rand(900, 1500), () => {
      const a = S.engine.state.priv.tiebreak?.a || '';
      const right = !a || Math.random() < Math.min(0.9, 0.5 * skill(tb.buzz));
      const wrongs = ['Seven', 'Blue', 'Paris', 'Mars', 'Twelve', 'Elephant', 'Gold', 'Africa', 'Ten', 'The moon'].filter(w => !sameAnswer(w, a));
      const guess = right ? a : pick(wrongs);
      tbRight.set(key + ':' + tb.buzz, right);
      say(tb.buzz, guess ? `${cap(guess)}!` : 'Uh…', { caption: false });
      send(tb.buzz, { type: 'tanswer', text: guess });
    });
    if (tb.stage === 'answer' && hostBot) {
      const k = key + ':' + tb.buzz;
      if (tbRight.has(k) || tb.typed) once('tbj:' + k, 2300, () => {
        const a = S.engine.state.priv.tiebreak?.a || '';
        const typed = S.engine.state.pub.tiebreak?.typed || '';
        const ok = tbRight.has(k) ? tbRight.get(k) : sameAnswer(typed, a);
        say(pub.hostUid, ok ? pick(['Correct! That wins it!', 'Yes! We have a winner!']) : pick(['Nope!', 'Wrong! Locked out.']));
        act({ type: 'tiebreak', op: 'judge', ok });
      });
      else if (!seats.includes(tb.buzz)) once('tbt:' + k, 12000, () => {        // a human buzzed and never answered
        const cur = S.engine.state.pub.tiebreak;
        if (!cur || cur.stage !== 'answer' || cur.round !== tb.round || cur.buzz !== tb.buzz || cur.typed) return;
        say(pub.hostUid, "Time's up!", { critical: false });
        act({ type: 'tiebreak', op: 'judge', ok: false });
      });
    }
  }

  // ---------- Letter Clues ----------
  function letters(st, pub, g, pv, seats, hostBot) {
    const answer = (pv.words || [])[g.wordNo - 1] || '';
    if (g.stage === 'idle' || g.stage === 'solved' || g.stage === 'burned') {
      if (hostBot && g.wordNo < (pv.words || []).length) once('ln:' + g.wordNo, g.wordNo ? 4600 : 2400, () => {
        say(pub.hostUid, g.wordNo ? pick(['Next word!', 'Okay, new word.', 'Moving on!']) : 'First word! Clue-givers, check your cards.');
        gameAct({ op: 'next' });
      });
      else if (hostBot && g.wordNo >= (pv.words || []).length && g.wordNo) endShow(pub, hostBot);
      return;
    }
    if (g.stage === 'done') return endShow(pub, hostBot);
    // golden letter picks
    for (const u of g.goldenPending || []) if (seats.includes(u)) once('gold:' + u + g.wordNo, 1500, () => send(u, { type: 'game', op: 'golden', letter: pick('ABCDEFGHILMNOPRSTW'.split('')) }));
    if (g.stage === 'clue' && seats.includes(g.turn)) {
      const fails = g.clues.filter(c => !c.ok && c.uid === g.turn).length;
      once(`lc:${g.wordNo}:${g.clueNo}:${g.clues.length}`, rand(2300, 4300), () => {
        const cur = S.engine.state.pub.game;
        if (cur.stage !== 'clue' || cur.turn !== g.turn) return;
        if (fails >= 3 && hostBot) { gameAct({ op: 'pass' }); return; }
        const clue = clueFor(answer, cur.letters[g.turn], g.wordNo, cur.clues);
        say(g.turn, cap(clue) + '!', { caption: false });
        send(g.turn, { type: 'game', op: 'clue', word: clue });
      });
    }
    if (g.stage === 'guess' && seats.includes(g.guesser)) {
      once(`lg:${g.wordNo}:${g.clueNo}`, rand(2100, 3600), () => {
        const cur = S.engine.state.pub.game;
        if (cur.stage !== 'guess') return;
        const good = cur.clues.filter(c => c.ok).length;
        const p = ASSOC[answer] ? Math.min(0.9, 0.12 + 0.2 * good) : Math.min(0.75, 0.08 + 0.12 * good);
        const right = Math.random() < Math.min(0.95, p * skill(g.guesser));
        const tried = new Set(cur.guesses.map(x => normWord(x.word)));
        const wrongs = shuffle([...(WRONG_GUESSES[answer] || []), ...cur.clues.filter(c => c.ok).map(c => c.word), 'banana', 'shoe', 'cloud', 'treasure', 'music']).filter(w => !tried.has(normWord(w)) && !sameAnswer(w, answer));
        const guess = right || !wrongs.length ? answer : wrongs[0];
        say(g.guesser, `Is it ${guess}?`, { caption: false });
        send(g.guesser, { type: 'game', op: 'guess', word: guess });
      });
    }
    if (g.stage === 'guess' && hostBot && g.pendingGuess) once(`lj:${g.wordNo}:${g.clueNo}`, 1800, () => gameAct({ op: 'judge', word: g.pendingGuess, ok: sameAnswer(g.pendingGuess, answer) }));
  }

  function clueFor(answer, letter, wordNo, clues) {
    const l = String(letter || 'a').toLowerCase();
    if (!used.has(wordNo)) used.set(wordNo, new Set());
    const u = used.get(wordNo);
    for (const c of clues) u.add(normWord(c.word));
    const a = normWord(answer);
    const pool = [...shuffle((ASSOC[answer] || '').split(' ').filter(Boolean)), ...(MORE[l] || []), fillerFor(l)];
    const hit = pool.find(w => w[0] === l && !u.has(normWord(w)) && !normWord(w).includes(a));
    const w = hit || (MORE[l] || ['thing'])[Math.floor(Math.random() * 3)];
    u.add(normWord(w));
    return w;
  }

  // ---------- Buzzer Trivia ----------
  function trivia(st, pub, g, pv, seats, hostBot) {
    const q = (pv.questions || [])[g.qNo - 1];
    if (g.stage === 'idle' || g.stage === 'reveal') {
      if (hostBot && g.qNo < (pv.questions || []).length) once('tn:' + g.qNo, g.qNo ? 5200 : 2400, () => gameAct({ op: 'next' }));
      else if (hostBot && g.qNo) endShow(pub, hostBot);
      return;
    }
    if (g.stage === 'done') return endShow(pub, hostBot);
    if (g.stage === 'ask' && hostBot) once('tq:' + g.qNo, 500, () => {
      const ms = say(pub.hostUid, g.question);
      setTimeout(() => { if (alive && S.engine.state.pub.game.stage === 'ask') gameAct({ op: 'open' }); }, ms + 700);
    });
    if (g.stage === 'open') {
      for (const u of seats) if (!g.locked.includes(u) && !g.buzzes.some(b => b.uid === u)) {
        once(`tb:${g.qNo}:${u}:${g.locked.length}`, rand(700, 3800) / skill(u), () => {
          const cur = S.engine.state.pub.game;
          if (cur.stage === 'open' && Math.random() < 0.72) send(u, { type: 'game', op: 'buzz' });
        });
      }
      if (hostBot) once(`tr:${g.qNo}:${g.locked.length}`, 9000, () => {
        const cur = S.engine.state.pub.game;
        if (cur.stage === 'open' && !cur.buzzes.length) { say(pub.hostUid, 'Nobody? Okay!'); gameAct({ op: 'reveal' }); }
      });
    }
    if (g.stage === 'answering' && q) {
      if (seats.includes(g.answering)) once(`ta:${g.qNo}:${g.answering}:${g.locked.length}`, 1300, () => {
        const right = Math.random() < Math.min(0.92, 0.55 * skill(g.answering));
        const ans = right ? q.a : pick(['Saturn', 'Blue', 'Seven', 'Paris', 'Twelve', 'Gold', 'The moon', 'Purple', 'Ten']);
        say(g.answering, right ? ans + '!' : `Um... ${ans}?`, { caption: false });
        send(g.answering, { type: 'game', op: 'answer', text: ans });
      });
      if (hostBot) {
        if (g.typed) once(`tj:${g.qNo}:${g.answering}:${g.typed}`, 2300, () => {
          const ok = sameAnswer(g.typed, q.a);
          say(pub.hostUid, ok ? 'Correct!' : 'Nope!');
          gameAct({ op: 'judge', ok });
        });
        else once(`tw:${g.qNo}:${g.answering}:${g.locked.length}`, 12000, () => {
          const cur = S.engine.state.pub.game;
          if (cur.stage === 'answering' && cur.answering === g.answering && !cur.typed) { say(pub.hostUid, "Time's up!"); gameAct({ op: 'judge', ok: false }); }
        });
      }
    }
  }

  // ---------- Doodle Dash ----------
  function drawing(st, pub, g, pv, seats, hostBot) {
    const prompt = (pv.prompts || [])[g.no - 1] || '';
    if (g.stage === 'idle' || g.stage === 'reveal') {
      if (hostBot && g.no < (pv.prompts || []).length) once('dn:' + g.no, g.no ? 5200 : 2400, () => { say(pub.hostUid, g.no ? 'Next artist, you are up!' : 'Pens ready. Go!'); gameAct({ op: 'next' }); });
      else if (hostBot && g.no) endShow(pub, hostBot);
      return;
    }
    if (g.stage === 'done') return endShow(pub, hostBot);
    if (g.stage !== 'drawing') return;
    if (seats.includes(g.drawer)) once('dd:' + g.no, 900, () => drawSlowly(g.drawer, g.no, prompt));
    for (const u of seats) {
      if (u === g.drawer || g.solved.includes(u)) continue;
      const k = Math.floor(Date.now() / 6500);
      once(`dg:${g.no}:${u}:${k}`, rand(1500, 6000), () => {
        const cur = S.engine.state.pub.game;
        if (cur.stage !== 'drawing' || cur.solved.includes(u)) return;
        // Guess chance grows with how much of the picture is on the board (doodles differ a lot in size).
        const ink = (cur.drawing || []).reduce((n, s) => n + s.p.length, 0);
        const full = Math.max(40, doodleFor(prompt).reduce((n, s) => n + s.p.length, 0));
        const p = Math.min(0.85, (0.08 + 0.7 * Math.min(1, ink / full)) * skill(u)) * (seats.includes(g.drawer) ? 1 : 0.5);
        const guess = Math.random() < p ? prompt : pick(['blob', 'potato', 'hat', 'cloud', 'face', 'ball', 'bug', 'car', 'lamp', 'shoe', 'egg', 'flower']);
        say(u, Math.random() < 0.5 ? `${cap(guess)}?` : `Is that a ${guess}?`, { caption: true, transcript: false, critical: false });
        send(u, { type: 'game', op: 'guess', word: guess });
      });
    }
  }

  function drawSlowly(uid, no, prompt) {
    const strokes = doodleFor(prompt);
    let si = 0, pi = 0, id = newId(6);
    const tick = () => {
      if (!alive) return;
      const g = S.engine.state.pub.game;
      if (g.stage !== 'drawing' || g.no !== no || g.drawer !== uid) return;
      const s = strokes[si];
      if (!s) return;
      const chunk = s.p.slice(pi, pi + 8);
      send(uid, { type: 'game', op: 'stroke', id, c: s.c, w: s.w, p: chunk });
      pi += 8;
      if (pi >= s.p.length) { si += 1; pi = 0; id = newId(6); setTimeout(tick, 380); }
      else setTimeout(tick, 90);
    };
    tick();
  }

  // ---------- Hot Takes ----------
  function debate(st, pub, g, pv, seats, hostBot) {
    if (g.stage === 'idle' || g.stage === 'reveal') {
      if (hostBot && g.no < (pv.topics || []).length) once('bn:' + g.no, g.no ? 6000 : 2400, () => gameAct({ op: 'next' }));
      else if (hostBot && g.no) endShow(pub, hostBot);
      return;
    }
    if (g.stage === 'done') return endShow(pub, hostBot);
    if (g.stage === 'argue') {
      if (hostBot) once('bq:' + g.no, 400, () => say(pub.hostUid, `Hot take: ${g.topic?.q}`));
      seats.forEach((u, i) => once(`ba:${g.no}:${u}`, 4200 + i * 5200, () => {
        const side = Math.random() < 0.5 ? g.topic?.a : g.topic?.b;
        say(u, pick([`${side}. Obviously. It's not even close.`, `Hear me out: ${side}. Think about it.`, `${side}, and I'll die on this hill.`, `Anyone who says otherwise is wrong. ${side}!`]));
      }));
      if (hostBot) once('bv:' + g.no, 4200 + seats.length * 5200 + 3500, () => { if (S.engine.state.pub.game.stage === 'argue') { say(pub.hostUid, "Time's up. Vote!"); gameAct({ op: 'vote' }); } });
    }
    if (g.stage === 'vote') {
      for (const u of seats) if (!g.voted.includes(u)) once(`bvo:${g.no}:${u}`, rand(1500, 4200), () => send(u, { type: 'game', op: 'vote', target: pick(pub.players.filter(x => x !== u)) }));
      if (hostBot) once('br:' + g.no, 16000, () => { if (S.engine.state.pub.game.stage === 'vote') gameAct({ op: 'reveal' }); });
    }
    if (g.stage === 'judge' && hostBot) once('bj:' + g.no, 2500, () => gameAct({ op: 'pick', uid: pick(pub.players) }));
  }

  // ---------- Freestyle ----------
  function freestyle(st, pub, g, seats, hostBot) {
    if (!hostBot) {
      if (g.buzzes.length === 0) for (const u of seats) once(`fb:${g.segment}:${u}:${pub.card?.id || ''}`, rand(1500, 5000), () => { if (pub.card && Math.random() < 0.7) send(u, { type: 'game', op: 'buzz' }); });
      return;
    }
    if (g.segment >= 5) return endShow(pub, hostBot);
    once('fs:' + g.segment, g.segment ? 9000 : 2500, () => {
      const text = pick(FREE_CARDS);
      gameAct({ op: 'segment' });
      act({ type: 'card', text });
      say(pub.hostUid, text);
    });
    if (pub.card && !g.buzzes.length) for (const u of seats) once(`fb:${g.segment}:${u}`, rand(2000, 5000), () => send(u, { type: 'game', op: 'buzz' }));
    if (g.buzzes.length) once(`fa:${g.segment}`, 3500, () => {
      const u = g.buzzes[0].uid;
      act({ type: 'award', uid: u, n: 1, text: 'First to answer' });
      act({ type: 'card', text: '' });
      gameAct({ op: 'clearBuzz' });
    });
  }

  const loop = setInterval(step, 300);
  function stop() {
    alive = false;
    clearInterval(loop);
    for (const t of timers.values()) clearTimeout(t);
    timers.clear();
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* ignore */ }
    for (const u of srcFor) levelHub.setSource(u, null);
    srcFor.clear();
  }
  return B;
}
