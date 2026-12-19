// Episode planner: date, cast, game and its content, the secret word, the host special.
import { html, useState, useEffect } from '../lib/html.js';
import { useStore, meOf } from '../store.js';
import { Icon } from '../ui/icons.js';
import { Face, Field, Toggle, Seg, Stepper, toast, Notice, Empty } from '../ui/kit.js';
import { Avatar } from '../avatar/anim.js';
import { go, href } from '../router.js';
import { GAME_NAMES, GAME_COLORS, GAME_ICONS, suggestSitOut, activeMembers, seasonOf, isFinale } from '../data/rules.js';
import { useNextHost, nextNumber, byUid } from './common.js';
import { LETTER_WORDS, TRIVIA, DOODLES, DEBATES, SECRET_IDEAS } from '../games/packs.js';
import { shuffle, pick } from '../lib/util.js';
import { GAMES } from '../games/index.js';

const SPECIALS = [
  { name: 'Golden Letter', cost: 3, desc: 'At the next letter swap, you choose your own letter.', game: 'letters' },
  { name: 'Phone a Friend', cost: 2, desc: 'Ask whoever is sitting out for help for 10 seconds.' },
  { name: 'Mulligan', cost: 2, desc: 'Redo your last clue, answer or vote. Once.' },
  { name: 'Second Chance', cost: 2, desc: 'After a wrong buzz you get to answer again.', game: 'trivia' },
  { name: 'Veto', cost: 2, desc: 'Cancel one person’s vote in a round.', game: 'debate' },
  { name: 'Eraser', cost: 2, desc: 'Wipe the current drawer’s canvas. Once. Chaos.', game: 'drawing' },
  { name: 'Hint', cost: 1, desc: 'The host gives you a one-word hint.' }
];

function toLocalInput(ms) {
  const d = new Date(ms || Date.now() + 3 * 86400000);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fromLocalInput(v) {
  if (!v) return null;
  const [d, t] = v.split('T');
  const [y, m, dd] = d.split('-').map(Number);
  const [hh, mm] = (t || '19:00').split(':').map(Number);
  return new Date(y, m - 1, dd, hh, mm).getTime();
}

export function PlanPage({ id }) {
  const s = useStore();
  const me = meOf(s);
  const isNew = id === 'new';
  const ep = isNew ? null : s.episodes.find(e => e.id === id);
  const nextHostUid = useNextHost(s);
  const hostUid = ep ? ep.hostUid : nextHostUid;
  const canEdit = me && (me.uid === hostUid || me.role === 'admin');
  const [priv, setPriv] = useState(null);
  useEffect(() => {
    let off = false;
    if (ep && me && me.uid === ep.hostUid) s.backend.getPrivate(ep.id).then(p => { if (!off) setPriv(p || {}); }).catch(() => setPriv({}));
    else setPriv({});
    return () => { off = true; };
  }, [id, me?.uid]);
  if (!isNew && !ep) return html`<div class="wrap section"><${Empty} icon="clapper" title="Episode not found"/></div>`;
  if (!canEdit) return html`<div class="wrap section"><${Notice} icon="lock">Only the host of this episode (or an admin) can plan it.</${Notice}></div>`;
  if (ep && ep.status === 'done') return html`<div class="wrap section"><${Notice} icon="info">This episode is finished. <a href=${href('ep', ep.id)}>See the results</a>.</${Notice}></div>`;
  if (priv === null) return html`<div class="wrap section"><p>Loading your plan…</p></div>`;
  return html`<${PlanForm} ep=${ep} priv=${priv} hostUid=${hostUid} me=${me} key=${id + (me?.uid || '')}/>`;
}

function PlanForm({ ep, priv, hostUid: initialHost, me }) {
  const s = useStore();
  const map = byUid(s.members);
  const len = s.show?.seasonLength || 10;
  const number = ep ? ep.number : nextNumber(s.episodes);
  const [title, setTitle] = useState(ep?.title || '');
  const [when, setWhen] = useState(toLocalInput(ep?.date));
  const [hostUid, setHostUid] = useState(initialHost);
  const cands = activeMembers(s.members).filter(m => m.uid !== hostUid);
  const suggested = suggestSitOut(s.show, s.episodes, hostUid, s.members);
  const [sitOut, setSitOut] = useState(ep ? ep.sitOutUid || null : suggested);
  const [chosen, setChosen] = useState(ep?.playerUids || cands.map(m => m.uid).filter(u => u !== suggested).slice(0, 3));
  const [type, setType] = useState(ep?.game?.type || 'letters');
  const [config, setConfig] = useState({ ...(GAMES[ep?.game?.type || 'letters']?.defaults || {}), ...(ep?.game?.config || {}) });
  const [special, setSpecial] = useState(ep?.special || { name: '', cost: 2, desc: '' });
  const [secret, setSecret] = useState(priv.secretWord || '');
  const [showSecret, setShowSecret] = useState(!priv.secretWord);
  const [content, setContent] = useState(() => ({
    words: (priv.words || []).join('\n'),
    questions: (priv.questions || []).map(q => `${q.q} | ${q.a}`).join('\n'),
    prompts: (priv.prompts || []).join('\n'),
    topics: (priv.topics || []).map(t => [t.q, t.a, t.b].filter(Boolean).join(' | ')).join('\n'),
    rundown: priv.rundown || ''
  }));
  const [saving, setSaving] = useState(false);
  const isHost = me.uid === hostUid;
  const isAdmin = me.role === 'admin';

  // Players: with 4 candidates you pick who sits out; with more, pick 3.
  const players = cands.length === 4 ? cands.map(m => m.uid).filter(u => u !== sitOut) : cands.length <= 3 ? cands.map(m => m.uid) : chosen;
  const pickType = t => { setType(t); setConfig({ ...(GAMES[t]?.defaults || {}) }); };
  const setC = (k, v) => setConfig(c => ({ ...c, [k]: v }));
  const setT = (k, v) => setContent(c => ({ ...c, [k]: v }));

  const parsed = {
    words: content.words.split('\n').map(x => x.trim()).filter(Boolean),
    questions: content.questions.split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0]).map(([q, a]) => ({ q, a: a || '' })),
    prompts: content.prompts.split('\n').map(x => x.trim()).filter(Boolean),
    topics: content.topics.split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0]).map(([q, a, b]) => ({ q, a: a || 'Yes', b: b || 'No' })),
    rundown: content.rundown
  };
  const contentCount = { letters: parsed.words.length, trivia: parsed.questions.length, drawing: parsed.prompts.length, debate: parsed.topics.length, freestyle: 99 }[type];
  const problems = [];
  if (players.length < 2) problems.push('Pick at least two players.');
  if (!fromLocalInput(when)) problems.push('Set a date and time.');
  if (isHost && !secret.trim()) problems.push('Pick a secret word.');
  if (isHost && contentCount < 3) problems.push(`Add at least three ${{ letters: 'words', trivia: 'questions', drawing: 'prompts', debate: 'topics' }[type]}.`);

  function addStarters() {
    if (type === 'letters') setT('words', [...parsed.words, ...shuffle(LETTER_WORDS.filter(w => !parsed.words.includes(w))).slice(0, 10)].join('\n'));
    if (type === 'trivia') setT('questions', [...content.questions.split('\n').filter(Boolean), ...shuffle(TRIVIA).slice(0, 10).map(([q, a]) => `${q} | ${a}`)].join('\n'));
    if (type === 'drawing') setT('prompts', [...parsed.prompts, ...shuffle(DOODLES.filter(w => !parsed.prompts.includes(w))).slice(0, 10)].join('\n'));
    if (type === 'debate') setT('topics', [...content.topics.split('\n').filter(Boolean), ...shuffle(DEBATES).slice(0, 6).map(d => d.join(' | '))].join('\n'));
  }

  async function save(status) {
    if (status === 'ready' && problems.length) { toast(problems[0], 'bad'); return; }
    setSaving(true);
    try {
      const data = {
        number, title: title.trim() || `${GAME_NAMES[type]} night`, date: fromLocalInput(when), hostUid,
        playerUids: players, sitOutUid: cands.length === 4 ? sitOut : null,
        game: { type, config }, special: special.name.trim() ? { name: special.name.trim(), cost: Math.max(0, +special.cost || 0), desc: special.desc.trim(), target: !!special.target } : null,
        status: status || ep?.status || 'draft'
      };
      if (isHost) data.secretSet = !!secret.trim();
      let id = ep?.id;
      if (id) await s.backend.saveEpisode(id, data);
      else id = await s.backend.createEpisode({ ...data, scores: {}, timeline: [], purchases: [] });
      if (isHost) await s.backend.savePrivate(id, { secretWord: secret.trim(), words: parsed.words, questions: parsed.questions, prompts: parsed.prompts, topics: parsed.topics, rundown: parsed.rundown });
      toast(status === 'ready' ? 'Episode is ready to record' : 'Plan saved', 'good');
      go('ep', id);
    } catch (e) { toast('Could not save: ' + (e.message || e), 'bad'); }
    setSaving(false);
  }

  const specials = SPECIALS.filter(x => !x.game || x.game === type);
  return html`<section class="band sun" style="overflow:hidden"><div class="sunburst"></div>
    <div class="wrap" style="position:relative;padding:28px 18px"><div class="spread">
      <div class="stack tight"><span class="chip ink" style="align-self:flex-start">Season ${seasonOf(number, len)} · Episode ${number}${isFinale(number, len) ? ' · FINALE' : ''}</span>
        <h1 style="color:#fff;-webkit-text-stroke:3px var(--line);paint-order:stroke fill;text-shadow:4px 4px 0 var(--line)">${ep ? 'Edit the plan' : 'Plan your episode'}</h1></div>
      <div class="row">
        <button class="btn" disabled=${saving} onClick=${() => save(null)}><${Icon} name="check"/>Save draft</button>
        <button class="btn primary lg" disabled=${saving} onClick=${() => save('ready')}><${Icon} name="flag"/>Ready to record</button>
      </div></div></div></section>
  <div class="wrap section stack loose" style="max-width:980px">
    ${problems.length ? html`<${Notice} kind="warn" icon="alert"><b>Before it's ready:</b> ${problems.join(' ')}</${Notice}>` : null}

    <div class="card pad-lg stack">
      <h2>1 · The basics</h2>
      <div class="grid cols-2">
        <${Field} label="Episode title" hint="Optional. Leave blank for a default."><input value=${title} onInput=${e => setTitle(e.target.value)} placeholder=${`${GAME_NAMES[type]} night`}/></${Field}>
        <${Field} label="Recording date and time"><input type="datetime-local" value=${when} onInput=${e => setWhen(e.target.value)}/></${Field}>
      </div>
      ${isAdmin ? html`<${Field} label="Host" hint="Hosting follows the rotation. As admin you can override it.">
        <select value=${hostUid} onChange=${e => setHostUid(e.target.value)}>${activeMembers(s.members).map(m => html`<option value=${m.uid}>${m.name}</option>`)}</select></${Field}>`
        : html`<p class="who"><${Face} m=${map[hostUid]} size=${36}/>Hosted by ${map[hostUid]?.name}</p>`}
    </div>

    <div class="card pad-lg stack">
      <h2>2 · Who's playing</h2>
      ${cands.length === 4 ? html`<p class="muted">Tap who sits out this time. ${suggested ? html`Suggested: <b>${map[suggested]?.name}</b> (sat out least recently).` : ''}</p>` : null}
      <div class="grid cols-4">
        ${cands.map(m => {
          const out = cands.length === 4 ? sitOut === m.uid : !players.includes(m.uid);
          return html`<button type="button" class="card" key=${m.uid} style=${`padding:12px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px;${out ? 'opacity:.55;background:var(--bg-2)' : ''}`}
            onClick=${() => {
              if (cands.length === 4) setSitOut(m.uid);
              else if (cands.length > 4) setChosen(c => c.includes(m.uid) ? c.filter(x => x !== m.uid) : [...c, m.uid].slice(-3));
            }}>
            <${Avatar} cfg=${m.avatar} uid=${m.uid} size=${86} still=${out}/>
            <b>${m.name}</b><span class=${'chip ' + (out ? '' : 'mint')}>${out ? 'Sits out' : 'Playing'}</span>
            ${m.uid === suggested ? html`<span class="tiny muted">suggested sit-out</span>` : null}
          </button>`;
        })}
      </div>
    </div>

    <div class="card pad-lg stack">
      <h2>3 · The game</h2>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        ${Object.keys(GAME_NAMES).map(t => html`<button type="button" class="card" key=${t} onClick=${() => pickType(t)} aria-pressed=${type === t}
          style=${`padding:14px;cursor:pointer;text-align:left;display:flex;flex-direction:column;gap:6px;background:${type === t ? GAME_COLORS[t] : 'var(--card)'};color:${type === t ? (t === 'freestyle' ? '#fff' : 'var(--line)') : 'var(--ink)'};${type === t ? 'transform:translateY(-3px)' : ''}`}>
          <${Icon} name=${GAME_ICONS[t]} size=${30}/><b style="font:400 20px var(--display)">${GAME_NAMES[t]}</b><span class="tiny" style="font-weight:700">${GAMES[t]?.blurb || ''}</span></button>`)}
      </div>
      <${GameConfig} type=${type} config=${config} setC=${setC} setConfig=${setConfig}/>
      ${isHost ? html`<div class="stack tight">
        <div class="spread"><h4>${{ letters: 'Words to guess', trivia: 'Questions (question | answer)', drawing: 'Things to draw', debate: 'Topics (question | side A | side B)', freestyle: 'Rundown' }[type]}
          <span class="chip grape" style="margin-left:8px"><${Icon} name="lock"/>only you see this</span></h4>
          ${type !== 'freestyle' ? html`<button type="button" class="btn sm" onClick=${addStarters}><${Icon} name="sparkle"/>Add starter ${{ letters: 'words', trivia: 'questions', drawing: 'prompts', debate: 'topics' }[type]}</button>` : null}</div>
        <textarea style="min-height:180px" value=${{ letters: content.words, trivia: content.questions, drawing: content.prompts, debate: content.topics, freestyle: content.rundown }[type]}
          onInput=${e => setT({ letters: 'words', trivia: 'questions', drawing: 'prompts', debate: 'topics', freestyle: 'rundown' }[type], e.target.value)}
          placeholder=${{ letters: 'pizza\nvolcano\nlighthouse', trivia: 'What is the capital of Japan? | Tokyo', drawing: 'haunted house\nrollercoaster', debate: 'Is a hot dog a sandwich? | Yes | No', freestyle: 'Segment 1: …' }[type]}></textarea>
        <span class="hint">${type === 'freestyle' ? 'Notes only you see during the show.' : `${contentCount} ready. One per line.`}</span>
      </div>` : html`<${Notice} icon="lock">Only the host sees and edits the game content and the secret word.</${Notice}>`}
    </div>

    ${isHost ? html`<div class="card pad-lg stack secret-card">
      <div class="spread"><h2 style="color:#fff">4 · Your secret word</h2>
        <button type="button" class="btn sm" onClick=${() => setShowSecret(!showSecret)}><${Icon} name=${showSecret ? 'eyeOff' : 'eye'}/>${showSecret ? 'Hide' : 'Show'}</button></div>
      <p style="font-weight:700">Pick a word that fits the game. Whoever says it first during the episode gets +${s.show?.secretBonus ?? 1}. Lock it in before you record and don't drop hints.</p>
      <input type=${showSecret ? 'text' : 'password'} value=${secret} onInput=${e => setSecret(e.target.value)} placeholder="e.g. alphabet" autocomplete="off"
        style="font:400 26px var(--display);letter-spacing:1px;background:#fff;color:var(--line)"/>
      <div class="row tight">${(SECRET_IDEAS[type] || []).map(w => html`<button type="button" class="btn sm" key=${w} onClick=${() => { setSecret(w); setShowSecret(true); }}>${w}</button>`)}
        <button type="button" class="btn sm" onClick=${() => { setSecret(pick(Object.values(SECRET_IDEAS).flat())); setShowSecret(true); }}><${Icon} name="dice"/>Random</button></div>
      <p class="small" style="font-weight:700;opacity:.92">How detection works: each player's browser transcribes their own mic and sends the text to your studio only. Your studio spots the word, shows who said it and when, and lets you replay that moment before you award the point. Nobody else ever sees the word until it's found.</p>
    </div>` : null}

    <div class="card pad-lg stack">
      <h2>${isHost ? '5' : '4'} · Host special</h2>
      <p class="muted">One extra shop item that only exists in this episode. Players buy it with their ${s.show?.currency || 'Tokens'} during the show (it counts toward the ${s.show?.purchaseCap ?? 2}-purchase limit).</p>
      <div class="row tight">${specials.map(x => html`<button type="button" class=${'btn sm' + (special.name === x.name ? ' sun' : '')} key=${x.name} onClick=${() => setSpecial({ ...x })}>${x.name}</button>`)}
        <button type="button" class="btn sm ghost" onClick=${() => setSpecial({ name: '', cost: 2, desc: '' })}>None</button></div>
      <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)">
        <${Field} label="Name"><input value=${special.name} onInput=${e => setSpecial({ ...special, name: e.target.value })} placeholder="Leave blank for no special"/></${Field}>
        <${Field} label="Cost"><${Stepper} value=${+special.cost || 0} min=${0} max=${10} onChange=${v => setSpecial({ ...special, cost: v })}/></${Field}>
      </div>
      <${Field} label="What it does"><input value=${special.desc} onInput=${e => setSpecial({ ...special, desc: e.target.value })}/></${Field}>
      <${Toggle} checked=${!!special.target} onChange=${v => setSpecial({ ...special, target: v })} label="It's used on another player"/>
    </div>

    <div class="row" style="justify-content:flex-end">
      <button class="btn" disabled=${saving} onClick=${() => save(null)}><${Icon} name="check"/>Save draft</button>
      <button class="btn primary lg" disabled=${saving} onClick=${() => save('ready')}><${Icon} name="flag"/>Ready to record</button>
    </div>
  </div>`;
}

function GameConfig({ type, config, setC, setConfig }) {
  const G = GAMES[type];
  if (!G || !G.Setup) return null;
  return html`<${G.Setup} config=${config} setC=${setC} setConfig=${setConfig}/>`;
}
