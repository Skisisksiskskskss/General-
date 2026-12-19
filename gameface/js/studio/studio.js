// The studio: where the episode happens. Host controls on one side, players' cards and
// buzzers on the other, voice chat underneath everything, stage preview in the middle.
import { html, useState, useEffect, useRef, useMemo } from '../lib/html.js';
import { store, useStore, meOf } from '../store.js';
import { Icon, Coin } from '../ui/icons.js';
import { Face, Toggle, Tabs, toast, confirmBox, choiceBox, Notice, Money, Modal, Field } from '../ui/kit.js';
import { Avatar, EMOTES } from '../avatar/anim.js';
import { href, go } from '../router.js';
import { GAMES } from '../games/index.js';
import { GAME_NAMES, balances, itemsFor, withDefaults, payoutsFor, winnersOf } from '../data/rules.js';
import { StageView } from '../stage/stage.js';
import { SFX_NAMES, sfxEnabled, setSfxEnabled, playSfx } from '../stage/sfx.js';
import { joinSession, getSession, trackFileName, listenPref } from './session.js';
import { SavedTakes } from './takes.js';
import { meterFor, levelHub } from '../voice/levels.js';
import { capabilities } from '../env.js';
import { speechSupported } from './listener.js';
import { byUid } from '../pages/common.js';
import { fmtClock, downloadBlob, pick, shuffle } from '../lib/util.js';
import { startBots, botVoiceOn, setBotVoice } from '../demo/bots.js';
import { TRIVIA } from '../games/packs.js';

export function StudioPage({ id }) {
  const s = useStore();
  const me = meOf(s);
  const ep = s.episodes.find(e => e.id === id);
  const [S, setS] = useState(() => getSession(id));
  useEffect(() => { setS(getSession(id)); }, [id]);
  useEffect(() => { if (S && me && S.me.uid !== me.uid) S.setMe(me); }, [me?.uid, S]);
  if (!ep) return html`<div class="wrap section"><${Notice} icon="alert">Episode not found.</${Notice}></div>`;
  if (!me) return html`<div class="wrap section"><p>Loading…</p></div>`;
  if (ep.status === 'done' && !S) return html`<div class="wrap section"><${Notice} icon="flag">This episode is finished. <a href=${href('ep', ep.id)}>See the results</a>.</${Notice}></div>`;
  if (!S) return html`<${Preflight} ep=${ep} me=${me} onJoined=${setS}/>`;
  return html`<${Room} S=${S} ep=${ep} onLeft=${() => setS(null)}/>`;
}

function useSession(S) {
  const [, force] = useState(0);
  useEffect(() => S ? S.on('change', () => force(x => x + 1)) : undefined, [S]);
  return S;
}

// ---------- pre-flight check ----------
function Preflight({ ep, me, onJoined }) {
  const s = useStore();
  const caps = capabilities();
  const demo = s.demo;
  const role = me.uid === ep.hostUid ? 'host' : (ep.playerUids || []).includes(me.uid) ? 'player' : me.uid === ep.sitOutUid ? 'sitout' : 'guest';
  const [devices, setDevices] = useState([]);
  const [micId, setMicId] = useState('');
  const [testing, setTesting] = useState(null);
  const [level, setLevel] = useState(0);
  const [headphones, setHeadphones] = useState(true);
  const [autopilot, setAutopilot] = useState(false);
  const [joining, setJoining] = useState(false);
  const isChromium = /Chrome|Edg\//.test(navigator.userAgent);

  useEffect(() => () => stopTest(), []);
  async function test() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: micId ? { deviceId: { exact: micId } } : true });
      const meter = meterFor(stream);
      const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput');
      setDevices(list);
      const i = setInterval(() => setLevel(meter()), 60);
      setTesting({ stream, meter, i });
    } catch (e) { toast(caps.framed ? 'This preview window blocks microphones. On the real site this works.' : 'Mic blocked: ' + (e.message || e.name), 'bad', 5000); }
  }
  function stopTest() {
    setTesting(t => { if (t) { clearInterval(t.i); t.meter.disconnect && t.meter.disconnect(); t.stream.getTracks().forEach(x => x.stop()); } return null; });
  }
  async function join() {
    setJoining(true);
    stopTest();
    try {
      const S = await joinSession({ backend: s.backend, ep, me, show: s.show, demo, opts: { micId, headphones, autopilot, noMic: demo && !caps.mic } });
      if (demo && !S.bots) S.bots = startBots(S, { autopilot, members: s.members, ledger: () => store.state.ledger, show: s.show });
      onJoined(S);
    } catch (e) { console.error(e); toast('Could not join: ' + (e.message || e), 'bad', 6000); }
    setJoining(false);
  }

  const checks = [
    ['Browser', isChromium ? 'Chrome or Edge — good' : 'Use Chrome or Edge for speech detection', isChromium],
    ['Microphone', caps.mic ? (testing ? 'Working' : 'Click Test to check it') : 'Not available here', caps.mic && !!testing],
    ['Voice chat', caps.rtc && !caps.framed ? 'Ready' : demo ? 'Demo: the other seats are bots' : 'Not available here', caps.rtc && !caps.framed],
    ['Secret word listening', caps.framed ? 'Not in this preview (bots say their lines out loud instead)' : speechSupported() ? 'Ready (Chrome sends audio to Google for transcription)' : 'Not supported in this browser', speechSupported() && !caps.framed],
    ['Local recording', caps.framed ? 'Not in this preview' : demo ? 'Off in the demo; on the real site your mic is recorded on this computer' : caps.recorder ? 'Your mic is recorded on this computer' : 'Not supported', caps.recorder && !caps.framed && !demo]
  ];
  return html`<div class="wrap section" style="max-width:900px">
    <div class="card pad-lg stack">
      <div class="spread"><div class="stack tight"><span class="chip ink" style="align-self:flex-start">Episode ${ep.number} · ${GAME_NAMES[ep.game?.type]}</span>
        <h1>${role === 'host' ? 'Your studio' : 'Studio check-in'}</h1>
        <p class="muted">${role === 'host' ? 'You run the show. Everyone else joins from their own computer.' : role === 'player' ? "You're playing tonight." : role === 'sitout' ? "You're sitting this one out. Join to listen in, or run the stage window." : "You're not in this episode, but you can listen in."}</p></div>
        <${Avatar} cfg=${me.avatar} uid=${me.uid} size=${120} level=${testing ? testing.meter : null}/></div>
      <div class="stack tight">${checks.map(([a, b, ok]) => html`<div class="check-row" key=${a}><span class=${ok ? 'ok' : 'bad'}><${Icon} name=${ok ? 'check' : 'alert'}/></span><b style="min-width:180px">${a}</b><span class="muted small">${b}</span></div>`)}</div>
      <div class="divider"></div>
      <div class="grid cols-2">
        <div class="stack tight">
          ${devices.length ? html`<${Field} label="Microphone"><select value=${micId} onChange=${e => { setMicId(e.target.value); stopTest(); }}>
            ${devices.map(d => html`<option value=${d.deviceId}>${d.label || 'Microphone'}</option>`)}</select></${Field}>` : null}
          <div class="row"><button class="btn" onClick=${() => testing ? stopTest() : test()}><${Icon} name="mic"/>${testing ? 'Stop test' : 'Test my mic'}</button>
            <div class="meter grow"><i style=${`width:${Math.round(level * 100)}%`}></i></div></div>
          <p class="small muted">Talk normally: the bar should jump and your avatar should talk.</p>
        </div>
        <div class="stack tight">
          <${Toggle} checked=${headphones} onChange=${setHeadphones} label="I'm wearing headphones"/>
          <p class="small muted">${headphones ? 'Echo cancellation off: your recording sounds cleaner.' : "Echo cancellation on so the others don't hear themselves."}</p>
          ${demo && role === 'host' ? html`<${Toggle} checked=${autopilot} onChange=${setAutopilot} label="Let a bot host for me (just watch)"/>` : null}
        </div>
      </div>
      ${demo ? html`<${Notice} icon="sparkle">Demo studio: the other seats are played by bots so you can try everything alone. Switch seats with the DEMO button to see the show from a player's side.</${Notice}>` : null}
      ${!demo ? html`<${SavedTakes} ep=${ep} show=${s.show} members=${s.members} unfinishedOnly
        intro="Looks like the studio closed early on this computer. These parts were saved as they recorded: save them now and send them to the editor with the rest."/>` : null}
      <div class="row" style="justify-content:flex-end">
        <a class="btn" href=${href('ep', ep.id)}>Back</a>
        <button class="btn primary lg" disabled=${joining} onClick=${join}><${Icon} name="door"/>${joining ? 'Joining…' : 'Enter the studio'}</button>
      </div>
    </div>
  </div>`;
}

// ---------- the room ----------
function Room({ S: S0, ep, onLeft }) {
  const S = useSession(S0);
  const s = useStore();
  const map = byUid(s.members);
  const pub = S.pub;
  const me = S.me;
  const role = S.role();
  const host = role === 'host' && !!S.engine;
  const autopilot = S.bots && S.bots.autopilot;
  const [bigStage, setBigStage] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i); }, []);
  useEffect(() => {
    const k = e => { if ((e.key === 'm' || e.key === 'M') && !e.target.closest('input,textarea,select')) S.setMuted(!S.muted); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [S]);
  if (!pub) return html`<div class="wrap section"><p>Connecting to the studio…</p></div>`;

  const game = GAMES[pub.game?.type] || GAMES.freestyle;
  const clock = pub.startedAt ? (pub.endedAt || now) - pub.startedAt : 0;
  const seats = [pub.hostUid, ...(pub.players || [])];
  const listeners = s.members.filter(m => m.status === 'member' && !seats.includes(m.uid));
  const peerOf = uid => (S.peers || []).find(p => p.uid === uid);

  async function leave() {
    if (pub.phase === 'live' && !(await confirmBox('Leave the studio?', host ? 'The show keeps its state, but nobody can run it until you come back.' : "You'll drop out of the voice chat. Your recording so far is saved.", 'Leave', true))) return;
    await S.leave();
    onLeft();
    go('ep', ep.id);
  }
  async function endEpisode() {
    const tied = winnersOf({ playerUids: pub.players, scores: pub.scores });
    if (tied.length > 1 && !pub.tiebreak) {
      const split = withDefaults(s.show).tiePolicy === 'split';
      const r = await choiceBox('It’s a tie!', `${tied.map(u => map[u]?.name || '?').join(' and ')} are tied on ${pub.scores?.[tied[0]] ?? 0}. Settle it with a sudden-death buzz-off, or end it as a tie (${split ? 'tied winners split the payout' : 'every tied winner gets the full payout'}).`,
        { ok: 'End as a tie', alt: 'Sudden death', cancel: 'Keep playing', icon: 'bolt' });
      if (r === 'alt') S.act({ type: 'tiebreak', op: 'start' });
      else if (r === true) S.act({ type: 'end' });
      return;
    }
    if (await confirmBox('End the episode?', 'Scores lock in and the winner is announced on stage.', 'End it')) S.act({ type: 'end' });
  }
  function popStage() {
    const w = window.open(href('stage', ep.id), 'gf-stage-' + ep.id, 'width=1280,height=760');
    if (!w) { setBigStage(true); toast('Pop-ups are blocked, so the stage opened here instead.', 'info'); }
  }

  return html`<div style="max-width:1600px;margin:0 auto;padding:0 16px">
    <div class="card studio-bar" style="margin-top:14px">
      <a class="btn sm ghost" href=${href('ep', ep.id)} title="Episode page"><${Icon} name="left"/></a>
      <div class="stack" style="gap:0"><b style="font:400 22px var(--display)">${ep.title || 'Episode ' + ep.number}</b>
        <span class="tiny muted">Episode ${ep.number} · ${GAME_NAMES[pub.game?.type]} · you're the ${role === 'sitout' ? 'sit-out' : role}${S.demo ? ' (demo)' : ''}</span></div>
      <span class="clock" title="Episode clock">${fmtClock(clock)}</span>
      ${pub.phase === 'live' ? html`<span class="chip live"><span class="dot"></span>LIVE</span>` : pub.phase === 'ended' ? html`<span class="chip">Wrapped</span>` : html`<span class="chip">Lobby</span>`}
      ${pub.rec?.on && pub.phase !== 'ended' ? html`<span class="rec"><span class="dot"></span>${S.recording ? `REC ${fmtClock(S.recording.seconds * 1000)}` : S.demo ? 'REC (demo)' : 'REC'}</span>` : null}
      <span class="grow"></span>
      ${host && pub.phase === 'lobby' ? html`<button class="btn primary" onClick=${() => { S.act({ type: 'start' }); S.act({ type: 'rec', on: true }); }}><${Icon} name="play"/>Start episode</button>` : null}
      ${host && pub.phase === 'live' ? html`<button class="btn" onClick=${endEpisode}><${Icon} name="stop"/>End episode</button>` : null}
      <button class=${'btn sm' + (S.muted ? ' primary' : '')} onClick=${() => S.setMuted(!S.muted)} title="Mute (M)" disabled=${!S.stream}><${Icon} name=${S.muted ? 'micOff' : 'mic'}/>${S.muted ? 'Muted' : 'Mic'}</button>
      <button class="btn sm" onClick=${() => setBigStage(true)}><${Icon} name="monitor"/>Big stage</button>
      ${!capabilities().framed ? html`<button class="btn sm" onClick=${popStage} title="Open the stage in its own window to capture it"><${Icon} name="external"/>Stage window</button>` : null}
      <button class="btn sm ghost" onClick=${leave}><${Icon} name="door"/>Leave</button>
    </div>
    ${S.needsClick ? html`<div style="margin-top:10px"><${Notice} kind="warn" icon="volume">Your browser paused incoming audio. <button class="btn sm" onClick=${() => S.resumeAudio()}>Turn sound on</button></${Notice}></div>` : null}

    <div class="studio">
      <aside class="stack">
        <div class="card pad stack tight">
          <div class="panel-title"><${Icon} name="cast"/>On air</div>
          ${seats.filter(Boolean).map(u => {
            const m = map[u], peer = peerOf(u), mine = u === me.uid;
            const status = S.demo ? (mine ? 'you' : 'bot') : mine ? (S.micState === 'on' ? (S.muted ? 'muted' : 'you') : 'no mic') : peer ? (peer.state === 'connected' ? 'connected' : peer.state) : 'not here';
            return html`<div class=${'seat' + (mine ? ' me' : '')} key=${u}>
              <div class="mini"><${Face} m=${m} size=${56} talk still=${false}/></div>
              <div class="stack" style="gap:0"><b>${m?.name}</b><span class="tiny muted">${u === pub.hostUid ? 'Host' : 'Player'} · ${status}</span></div>
              ${u === pub.hostUid ? html`<${Icon} name="mic"/>` : html`<span class="score">${pub.scores?.[u] ?? 0}</span>`}
            </div>`;
          })}
          ${listeners.length ? html`<div class="tiny muted" style="margin-top:4px">Also around: ${listeners.map(m => m.name).join(', ')}</div>` : null}
        </div>
        <div class="card pad stack tight">
          <div class="panel-title"><${Icon} name="smile"/>React</div>
          <div class="row tight" style="flex-wrap:wrap">${EMOTES.map(([k, l]) => html`<button class="btn sm" key=${k} onClick=${() => S.emote(k)}>${l}</button>`)}</div>
          <${Toggle} checked=${sfxEnabled()} onChange=${v => { setSfxEnabled(v); playSfx('pop', true); }} label="Sound effects"/>
          ${S.bots ? html`<${Toggle} checked=${botVoiceOn()} onChange=${v => { setBotVoice(v); S.resumeAudio(); }} label="Bot voices"/>` : null}
          ${S.canListen ? html`<${Toggle} checked=${listenPref()} onChange=${v => S.setListening(v)} label="Listen for the secret word"/>
            <span class="tiny muted">${S.speech === 'listening' ? 'Listening on your mic. Only the host sees what it hears.' : listenPref() ? 'Starting…' : 'Off. The host can still award it by hand.'}</span>` : null}
        </div>
      </aside>

      <section class="stack">
        <div style="position:relative">
          <${StageView} pub=${pub} members=${s.members} extras=${host ? S.extras : {}} embed/>
          ${pub.phase === 'lobby' && host ? html`<div style="position:absolute;inset:auto 0 18px 0;display:flex;justify-content:center"><button class="btn xl primary" onClick=${() => { S.act({ type: 'start' }); S.act({ type: 'rec', on: true }); }}><${Icon} name="play" size=${30}/>Start episode</button></div>` : null}
        </div>
        <div class="card pad">
          ${pub.tiebreak && pub.phase === 'live' ? html`<${SuddenDeath} S=${S} pub=${pub} map=${map} host=${host} me=${me} watching=${autopilot && role === 'host'}/>`
            : host ? html`<${game.HostPanel} pub=${pub} priv=${S.engine.state.priv} act=${a => S.act({ type: 'game', ...a })} map=${map} config=${ep.game?.config || {}}/>`
            : role === 'player' || (S.demo && pub.players.includes(me.uid))
              ? html`<${game.PlayerPanel} pub=${pub} card=${S.card} send=${x => S.game(x)} me=${me.uid} map=${map}/>`
              : html`<p class="muted">${autopilot && role === 'host' ? 'A bot is hosting this one. Sit back and watch the stage.' : "You're listening in. Watch the stage above."}</p>`}
        </div>
        ${host ? html`<${Toolbox} S=${S} pub=${pub} map=${map}/>` : null}
        ${S.tracks.length ? html`<${Tracks} S=${S} ep=${ep}/>` : null}
      </section>

      <aside class="stack studio-right">
        ${host ? html`<${SecretPanel} S=${S} pub=${pub} map=${map}/>` : html`<${SecretStatus} pub=${pub} map=${map}/>`}
        ${host ? html`<${Requests} S=${S} pub=${pub} map=${map}/>` : null}
        ${!host && pub.players.includes(me.uid) ? html`<${ShopPanel} S=${S} pub=${pub} ep=${ep} map=${map}/>` : null}
        ${host ? html`<${Feed} S=${S} map=${map}/>` : null}
      </aside>
    </div>
    ${bigStage ? html`<div style="position:fixed;inset:0;z-index:70;background:#0b0614">
      <${StageView} pub=${pub} members=${s.members} extras=${host ? S.extras : {}} sound=${false}/>
      <button class="btn sm" style="position:fixed;top:12px;right:12px;z-index:80" onClick=${() => setBigStage(false)}><${Icon} name="x"/>Close stage</button>
    </div>` : null}
    ${pub.phase === 'ended' ? html`<${WrapUp} S=${S} ep=${ep} pub=${pub} map=${map} host=${host} onLeft=${onLeft}/>` : null}
  </div>`;
}

// ---------- sudden death (tiebreaker) ----------
function SuddenDeath({ S, pub, map, host, me, watching }) {
  const tb = pub.tiebreak;
  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [typed, setTyped] = useState('');
  const [edit, setEdit] = useState(false);
  const name = u => map[u]?.name || '?';
  const mine = tb.uids.includes(me.uid) && !host;
  const canBuzz = mine && tb.stage === 'open' && !tb.out.includes(me.uid);
  useEffect(() => {
    if (!mine) return;
    const k = e => { if (e.code === 'Space' && !e.target.closest('input,textarea,select,button') && canBuzz) { e.preventDefault(); S.send({ type: 'tbuzz' }); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [canBuzz, mine]);
  const answer = host ? S.engine?.state?.priv?.tiebreak?.a : '';
  const randomQ = () => { const used = new Set((S.engine?.state?.priv?.game?.questions || []).map(x => x.q)); const [qq, aa] = pick(TRIVIA.filter(([x]) => !used.has(x) && x !== tb.q && x !== q)) || pick(TRIVIA); setQ(qq); setA(aa); };
  const ask = () => { S.act({ type: 'tiebreak', op: 'ask', q, a }); setQ(''); setA(''); setEdit(false); };
  const asking = host && !watching && (tb.stage === 'ready' || tb.stage === 'missed' || edit);
  const head = html`<div class="spread">
    <div class="row"><span class="chip" style="background:var(--tomato);color:#fff"><${Icon} name="bolt"/>SUDDEN DEATH</span>
      <b>${tb.uids.map(name).join(' vs ')}</b>${tb.round ? html`<span class="chip">Question ${tb.round}</span>` : null}</div>
    ${host && !watching ? html`<button class="btn sm ghost" onClick=${async () => { if (await confirmBox('Stop sudden death?', 'Back to the game. You can still end it as a tie.', 'Stop it')) S.act({ type: 'tiebreak', op: 'cancel' }); }}>Cancel</button>` : null}
  </div>`;

  if (host && !watching) return html`<div class="stack sd-panel">
    ${head}
    ${asking ? html`<div class="stack tight">
      <p class="small muted" style="margin:0">Read a question out loud and open the buzzers. The first of them to buzz answers and you judge it. A wrong answer locks them out of that question; the first right answer gets +1 and wins the episode.</p>
      <label class="field"><span>Question</span><textarea rows="2" value=${q} onInput=${e => setQ(e.target.value)} placeholder="Ask anything: trivia, a riddle, “name 3…”"></textarea></label>
      <label class="field"><span>Answer (optional: you see it, and the stage shows it to viewers only)</span><input value=${a} onInput=${e => setA(e.target.value)}/></label>
      <div class="row"><button class="btn" onClick=${randomQ}><${Icon} name="dice"/>Random question</button>
        <button class="btn primary" disabled=${!q.trim()} onClick=${ask}><${Icon} name="play"/>Open the buzzers</button>
        ${edit ? html`<button class="btn ghost" onClick=${() => setEdit(false)}>Back</button>` : null}</div>
      ${tb.stage === 'missed' ? html`<${Notice} kind="warn" icon="x">Nobody got it. Ask another one.</${Notice}>` : null}
    </div>` : null}
    ${!asking && tb.q ? html`<div class="qcard">${tb.q}${answer ? html`<div style="margin-top:8px;font:800 16px var(--body)">Answer: <span class="chip sun tiny">${answer}</span></div>` : null}</div>` : null}
    ${!asking && tb.stage === 'open' ? html`<div class="spread"><span class="chip sky">Buzzers open</span>
      <span class="row tight">${tb.uids.map(u => html`<span class="who" key=${u}><${Face} m=${map[u]} size=${28}/>${name(u)}${tb.out.includes(u) ? html`<span class="chip tiny">locked out</span>` : null}</span>`)}</span>
      <button class="btn sm" onClick=${() => setEdit(true)}>New question</button></div>` : null}
    ${!asking && tb.stage === 'answer' ? html`<div class="card flat pad stack tight" style="background:var(--sky-pale);color:var(--line)">
      <b>${name(tb.buzz)} buzzed!${tb.typed ? html` They typed “${tb.typed}”.` : ''}</b>
      <div class="row"><button class="btn mint lg" onClick=${() => S.act({ type: 'tiebreak', op: 'judge', ok: true })}><${Icon} name="check"/>Correct, they win!</button>
        <button class="btn primary lg" onClick=${() => S.act({ type: 'tiebreak', op: 'judge', ok: false })}><${Icon} name="x"/>Wrong</button></div></div>` : null}
  </div>`;

  return html`<div class="stack sd-panel" style="align-items:center;text-align:center">
    ${head}
    ${tb.q ? html`<div class="qcard" style="width:100%">${tb.q}</div>` : html`<p class="muted">${watching ? 'The host is picking a question…' : 'Waiting for the host’s question…'}</p>`}
    ${mine ? html`<button class=${'big-buzz' + (tb.buzz === me.uid ? ' down' : '')} disabled=${!canBuzz} onClick=${() => S.send({ type: 'tbuzz' })}>
        ${tb.out.includes(me.uid) ? 'LOCKED' : tb.buzz === me.uid ? 'YOU!' : 'BUZZ'}</button>
      <span class="small muted">${canBuzz ? 'Space bar works too' : tb.stage === 'ready' ? 'Buzzers open when the host has read the question' : ''}</span>` : html`<p class="muted" style="margin:0">${tb.uids.map(name).join(' and ')} are buzzing for the win.</p>`}
    ${mine && tb.stage === 'answer' && tb.buzz === me.uid ? html`<div class="row" style="width:100%"><input value=${typed} onInput=${e => setTyped(e.target.value)} placeholder="Say it, or type it for the stage"
      onKeyDown=${e => { if (e.key === 'Enter') { S.send({ type: 'tanswer', text: typed }); setTyped(''); } }} style="flex:1"/>
      <button class="btn sun" onClick=${() => { S.send({ type: 'tanswer', text: typed }); setTyped(''); }}>Show</button></div>` : null}
    ${tb.stage === 'answer' && tb.buzz !== me.uid ? html`<p><b>${name(tb.buzz)}</b> is answering…${tb.typed ? html` “${tb.typed}”` : ''}</p>` : null}
  </div>`;
}

// ---------- host toolbox ----------
function Toolbox({ S, pub, map }) {
  const [tab, setTab] = useState('scores');
  const [card, setCard] = useState('');
  const [marker, setMarker] = useState('');
  const act = a => S.act(a);
  return html`<div class="card pad stack">
    <${Tabs} value=${tab} onChange=${setTab} options=${[['scores', 'Scores', 'star'], ['stage', 'Stage', 'monitor'], ['random', 'Random', 'dice'], ['sounds', 'Sounds', 'volume']]}/>
    ${tab === 'scores' ? html`<div class="stack tight">
      ${pub.players.map(u => html`<div class="spread" key=${u}><span class="who"><${Face} m=${map[u]} size=${34}/>${map[u]?.name}</span>
        <span class="row tight"><button class="btn sm icon" aria-label="Minus one" onClick=${() => act({ type: 'award', uid: u, n: -1 })}><${Icon} name="minus"/></button>
          <b style="font:400 28px var(--display);min-width:44px;text-align:center">${pub.scores?.[u] ?? 0}</b>
          <button class="btn sm icon mint" aria-label="Plus one" onClick=${() => act({ type: 'award', uid: u, n: 1 })}><${Icon} name="plus"/></button>
          <button class="btn sm" onClick=${() => act({ type: 'award', uid: u, n: 2 })}>+2</button><button class="btn sm" onClick=${() => act({ type: 'award', uid: u, n: 3 })}>+3</button></span></div>`)}
      <${Toggle} checked=${pub.overlay === 'scores'} onChange=${v => act({ type: 'showStandings', on: v })} label="Show the scoreboard on stage"/>
      <${Toggle} checked=${pub.overlay === 'howto'} onChange=${v => act({ type: 'howto', on: v })} label="Explain the rules on stage"/>
      <p class="small muted" style="margin:0">The rules card hides itself once you start playing, or after 25 seconds.</p>
    </div>` : null}
    ${tab === 'stage' ? html`<div class="stack tight">
      <label class="field"><span>Reveal card</span><div class="row"><input value=${card} onInput=${e => setCard(e.target.value)} placeholder="Big text for the stage" style="flex:1"/>
        <button class="btn sun" onClick=${() => act({ type: 'card', text: card })} disabled=${!card.trim()}>Show</button>
        <button class="btn" onClick=${() => act({ type: 'card', text: '' })} disabled=${!pub.card}>Hide</button></div></label>
      <div class="row tight"><b class="small">Timer:</b>${[10, 30, 60, 90].map(n => html`<button class="btn sm" key=${n} onClick=${() => act({ type: 'timer', seconds: n })}>${n}s</button>`)}
        <button class="btn sm ghost" onClick=${() => act({ type: 'timer', seconds: 0 })} disabled=${!pub.timer}>Stop</button></div>
      <label class="field"><span>Editor marker</span><div class="row"><input value=${marker} onInput=${e => setMarker(e.target.value)} placeholder="Funny bit, cut here, retake…" style="flex:1"
        onKeyDown=${e => { if (e.key === 'Enter') { act({ type: 'marker', text: marker }); setMarker(''); } }}/>
        <button class="btn" onClick=${() => { act({ type: 'marker', text: marker }); setMarker(''); }}><${Icon} name="pin"/>Mark</button></div>
        <span class="hint">Lands in the Audacity labels and CSV with the exact time.</span></label>
    </div>` : null}
    ${tab === 'random' ? html`<div class="row">
      <button class="btn" onClick=${() => act({ type: 'picker', kind: 'player', options: shuffle(pub.players), result: pick(pub.players) })}><${Icon} name="user"/>Pick a player</button>
      <button class="btn" onClick=${() => { const L = 'ABCDEFGHIJKLMNOPRSTUVWY'.split(''); act({ type: 'picker', kind: 'text', options: shuffle(L), result: pick(L) }); }}><${Icon} name="type"/>Random letter</button>
      <button class="btn" onClick=${() => { const n = Array.from({ length: 10 }, (_, i) => String(i + 1)); act({ type: 'picker', kind: 'text', options: shuffle(n), result: pick(n) }); }}><${Icon} name="hash"/>1 to 10</button>
      <button class="btn" onClick=${() => act({ type: 'picker', kind: 'text', options: ['HEADS', 'TAILS'], result: pick(['HEADS', 'TAILS']) })}><${Icon} name="coin"/>Coin flip</button>
    </div>` : null}
    ${tab === 'sounds' ? html`<div class="row tight" style="flex-wrap:wrap">${SFX_NAMES.map(n => html`<button class="btn sm" key=${n} onClick=${() => act({ type: 'fx', fx: { kind: 'none', sfx: n } })}>${n}</button>`)}
      <p class="tiny muted" style="width:100%">Plays for everyone in the studio and goes on your SFX track.</p></div>` : null}
  </div>`;
}

// ---------- secret word (host) ----------
function SecretPanel({ S, pub, map }) {
  const [show, setShow] = useState(false);
  const word = S.engine.secretWord;
  const dets = (S.engine.state.priv.detections || []).slice().reverse();
  const sec = pub.secret || {};
  const [manual, setManual] = useState(false);
  function replay(d) {
    if (S.clips[d.id]) { const a = new Audio(S.clips[d.id]); a.play().catch(() => toast('Could not play the clip', 'bad')); return; }
    if (S.demo && S.bots) { S.bots.replay(d); return; }
    toast('The clip is still being cut, try again in a second', 'info');
  }
  return html`<div class="card pad stack secret-card">
    <div class="panel-title" style="color:#fff"><${Icon} name="lock"/>Secret word</div>
    ${word ? html`<div class="row"><span class="secret-word">${show ? word : '•'.repeat(Math.min(12, word.length))}</span>
      <button class="btn sm" onClick=${() => setShow(!show)}><${Icon} name=${show ? 'eyeOff' : 'eye'}/></button></div>`
      : html`<p>No secret word set for this episode.</p>`}
    ${sec.state === 'found' ? html`<div class="notice"><${Icon} name="check"/><div><b>${map[sec.by]?.name}</b> found it at ${fmtClock(sec.t)} (+${withDefaults(useStore(x => x.show)).secretBonus}).</div></div>`
      : sec.state === 'burned' ? html`<div class="notice bad"><${Icon} name="x"/><div>Burned at ${fmtClock(sec.t)}.</div></div>`
      : html`<p class="small" style="font-weight:700">${pub.phase === 'live' ? 'Listening… Detections show up here with a replay.' : 'Detection starts when the episode starts.'}</p>`}
    ${dets.length ? html`<div class="stack tight" style="max-height:330px;overflow:auto">
      ${dets.map(d => html`<div class="detect" key=${d.id} style="color:var(--ink)">
        <${Face} m=${map[d.uid]} size=${40}/>
        <div class="stack tight">
          <div class="spread"><b>${map[d.uid]?.name}${d.status === 'host' ? ' (you!)' : ''}</b><span class="tiny muted">${fmtClock(d.t)}</span></div>
          <span class="small">“${highlight(d.text, d.match)}”</span>
          <div class="row tight">
            <button class="btn sm" onClick=${() => replay(d)}><${Icon} name="play"/>Replay</button>
            ${sec.state === 'hidden' && d.status === 'new' ? html`<button class="btn sm mint" onClick=${() => S.act({ type: 'secretConfirm', id: d.id })}><${Icon} name="check"/>Award</button>
              <button class="btn sm" onClick=${() => S.act({ type: 'secretReject', id: d.id })}>Not it</button>` : null}
            ${sec.state === 'hidden' && d.status === 'host' ? html`<button class="btn sm primary" onClick=${() => S.act({ type: 'secretBurn', t: d.t })}>Burn it</button>
              <button class="btn sm" onClick=${() => S.act({ type: 'secretReject', id: d.id })}>False alarm</button>` : null}
            ${d.status === 'confirmed' ? html`<span class="chip mint tiny">awarded</span>` : d.status === 'rejected' ? html`<span class="chip tiny">dismissed</span>` : null}
          </div>
        </div></div>`)}
    </div>` : null}
    ${sec.state === 'hidden' && pub.phase === 'live' ? html`<div class="stack tight">
      <button class="btn sm" onClick=${() => setManual(!manual)} style="align-self:flex-start"><${Icon} name="ear"/>The detector missed it</button>
      ${manual ? html`<div class="row tight">${pub.players.map(u => html`<button class="btn sm" key=${u} onClick=${() => { S.act({ type: 'secretConfirm', uid: u, t: S.t(), text: '(heard by the host)' }); setManual(false); }}><${Face} m=${map[u]} size=${22}/>${map[u]?.name}</button>`)}
        <button class="btn sm primary" onClick=${() => { S.act({ type: 'secretBurn', t: S.t() }); setManual(false); }}>I said it (burn)</button></div>` : null}
    </div>` : null}
  </div>`;
}

function highlight(text, match) {
  if (!match) return text;
  const i = String(text).toLowerCase().indexOf(String(match).toLowerCase());
  if (i < 0) return text;
  return html`${text.slice(0, i)}<mark>${text.slice(i, i + match.length)}</mark>${text.slice(i + match.length)}`;
}

function SecretStatus({ pub, map }) {
  const sec = pub.secret || {};
  return html`<div class="card pad stack secret-card">
    <div class="panel-title" style="color:#fff"><${Icon} name="lock"/>Secret word</div>
    ${sec.state === 'found' ? html`<p><b>${map[sec.by]?.name}</b> said <span class="secret-word" style="font-size:24px">${sec.word}</span> first.</p>`
      : sec.state === 'burned' ? html`<p>The host said it. It was <b>${sec.word}</b>. Burned!</p>`
      : sec.state === 'revealed' ? html`<p>Nobody said it. It was <b>${sec.word}</b>.</p>`
      : html`<p style="font-weight:700">Hidden. It's about tonight's game. Say it first for a bonus point — but no fishing with word lists.</p>`}
  </div>`;
}

// ---------- purchases ----------
function Requests({ S, pub, map }) {
  if (!pub.pending?.length) return null;
  return html`<div class="card pad stack tight">
    <div class="panel-title"><${Icon} name="bag"/>Shop requests</div>
    ${pub.pending.map(r => html`<div class="detect" key=${r.id}><${Face} m=${map[r.uid]} size=${36}/>
      <div class="stack tight"><span><b>${map[r.uid]?.name}</b> wants ${r.name}${r.target ? html` on <b>${map[r.target]?.name}</b>` : ''} · ${r.cost}</span>
        <div class="row tight"><button class="btn sm mint" onClick=${() => S.act({ type: 'buyDecide', id: r.id, ok: true })}><${Icon} name="check"/>Allow</button>
          <button class="btn sm" onClick=${() => S.act({ type: 'buyDecide', id: r.id, ok: false })}>Deny</button></div></div></div>`)}
  </div>`;
}

function ShopPanel({ S, pub, ep, map }) {
  const s = useStore();
  const show = withDefaults(s.show);
  const bal = balances(s.ledger)[S.me.uid] || 0;
  const used = pub.buys?.[S.me.uid] || 0;
  const left = Math.max(0, show.purchaseCap - used);
  const items = itemsFor(show, ep);
  const [pickFor, setPickFor] = useState(null);
  const waiting = (pub.pending || []).some(p => p.uid === S.me.uid);
  const buy = (item, target) => { S.buy(item.id, target, bal, target ? map[target]?.name : ''); setPickFor(null); toast(show.autoApprove || S.demo ? `${item.name}!` : 'Sent to the host for approval', 'coin'); };
  return html`<div class="card pad stack tight">
    <div class="spread"><div class="panel-title" style="margin:0"><${Icon} name="bag"/>Shop</div><${Money} n=${bal}/></div>
    <span class="small muted">${left} of ${show.purchaseCap} purchases left this episode${waiting ? ' · waiting for the host…' : ''}</span>
    ${items.map(it => html`<div class="spread" key=${it.id} style="padding:6px 0;border-top:2px solid color-mix(in srgb,var(--edge) 12%,transparent)">
      <div class="stack" style="gap:0;flex:1"><b><${Icon} name=${it.icon || 'gift'} size=${18}/> ${it.name}</b><span class="tiny muted">${it.desc}</span></div>
      <button class="btn sm sun" disabled=${pub.phase !== 'live' || !left || bal < it.cost || waiting} onClick=${() => it.target ? setPickFor(it) : buy(it)}><${Coin} size=${18}/>${it.cost}</button>
    </div>`)}
    ${pickFor ? html`<${Modal} title=${'Use ' + pickFor.name + ' on…'} icon=${pickFor.icon || 'gift'} onClose=${() => setPickFor(null)}>
      <div class="row">${pub.players.filter(u => u !== S.me.uid).map(u => html`<button class="btn lg" key=${u} onClick=${() => buy(pickFor, u)}><${Face} m=${map[u]} size=${34}/>${map[u]?.name}</button>`)}</div>
    </${Modal}>` : null}
  </div>`;
}

function Feed({ S, map }) {
  const tl = (S.engine.state.priv.timeline || []).slice(-14).reverse();
  return html`<div class="card pad stack tight">
    <div class="panel-title"><${Icon} name="list"/>Timeline</div>
    ${tl.length ? html`<div class="feed">${tl.map((e, i) => html`<div class="feed-item" key=${i}><span class="tl-time">${fmtClock(e.t)}</span>${e.uid ? html`<b>${map[e.uid]?.name}</b> ` : null}${e.text}${e.n ? ` (${e.n > 0 ? '+' : ''}${e.n})` : ''}</div>`)}</div>`
      : html`<p class="small muted">Points, items and secret-word moments show up here with their time.</p>`}
  </div>`;
}

function Tracks({ S, ep }) {
  const s = useStore();
  return html`<div class="card pad stack tight">
    <div class="panel-title"><${Icon} name="download"/>Your recordings</div>
    ${S.tracks.map((t, i) => html`<div class="spread" key=${i}><span><b>${t.who}</b> · ${(t.blob.size / 1048576).toFixed(1)} MB · starts at ${(t.t0 / 1000).toFixed(2)}s on the episode clock</span>
      <button class="btn sm sun" onClick=${() => downloadBlob(trackFileName(s.show, ep, t), t.blob)}><${Icon} name="download"/>Save</button></div>`)}
    <p class="tiny muted">Send your file to whoever edits. The start time in the file name lines every track up.</p>
  </div>`;
}

// ---------- end of show ----------
function WrapUp({ S, ep, pub, map, host, onLeft }) {
  const s = useStore();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState(true);
  const wins = winnersOf({ playerUids: pub.players, scores: pub.scores });
  const pay = payoutsFor({ ...ep, playerUids: pub.players, scores: pub.scores }, s.show);
  async function save() {
    setSaving(true);
    try {
      // The results never wait long on the recorder: the track keeps finishing in the background.
      if (S.recording) await Promise.race([S.stopRecording().catch(() => {}), new Promise(r => setTimeout(r, 6000))]);
      await S.engine.finalize();
      setSaved(true);
      toast('Results saved. Wallets paid out.', 'coin', 5000);
    } catch (e) { toast('Could not save: ' + (e.message || e), 'bad', 6000); }
    setSaving(false);
  }
  async function done() { await S.leave(); onLeft(); go('ep', ep.id); }
  if (!open) return html`<button class="btn primary" style="position:fixed;right:16px;bottom:16px;z-index:60" onClick=${() => setOpen(true)}><${Icon} name="trophy"/>Wrap-up</button>`;
  return html`<${Modal} title="That's a wrap!" icon="trophy" onClose=${() => setOpen(false)} wide>
    <div class="stack">
      <div class="grid cols-3" style="align-items:end">${pub.players.map(u => html`<div class="stack tight" style="align-items:center" key=${u}>
        <${Avatar} cfg=${map[u]?.avatar} uid=${u} size=${wins.includes(u) ? 120 : 90}/><b>${map[u]?.name}</b>
        <span class=${'chip ' + (wins.includes(u) ? 'sun' : '')} style="font:400 24px var(--display)">${pub.scores?.[u] ?? 0}</span></div>`)}</div>
      <p style="font-weight:800">${wins.length > 1 ? 'Tie! ' : ''}${wins.map(u => map[u]?.name).join(' & ')} ${wins.length > 1 ? 'share' : 'takes'} the win${pay.length ? ` and ${pay.map(p => `${map[p.uid]?.name} gets ${p.amount}`).join(', ')} ${s.show?.currency || 'Tokens'}` : ''}.</p>
      ${S.tracks.length ? html`<${Tracks} S=${S} ep=${ep}/>` : S.recording ? html`<p class="small muted">Finishing your recording…</p>` : null}
      ${host ? (saved ? html`<div class="row"><span class="chip mint"><${Icon} name="check"/>Saved to the show</span><button class="btn primary" onClick=${done}>Leave the studio</button></div>`
        : html`<div class="row"><button class="btn primary lg" disabled=${saving} onClick=${save}><${Icon} name="check"/>${saving ? 'Saving…' : 'Save results & pay out'}</button>
          <span class="small muted">Writes the scores, the timeline for the editor and the wallet payouts.</span></div>`)
        : html`<div class="row"><button class="btn" onClick=${done}>Leave the studio</button><span class="small muted">The host saves the results.</span></div>`}
    </div>
  </${Modal}>`;
}
