// "Watch a demo episode": the real show engine and stage, with bots in every seat.
// Nothing here is saved. Good for showing people what watchers get, and for rehearsing.
import { html, useState, useEffect, useRef } from '../lib/html.js';
import { store, useStore, meOf } from '../store.js';
import { Icon } from '../ui/icons.js';
import { Toggle, toast } from '../ui/kit.js';
import { StageView } from '../stage/stage.js';
import { joinSession } from '../studio/session.js';
import { startBots, botVoiceOn, setBotVoice } from './bots.js';
import { DOODLE_NAMES } from './doodles.js';
import { localLive } from '../data/local.js';
import { GAME_NAMES, GAME_ICONS, GAME_COLORS } from '../data/rules.js';
import { ASSOC, TRIVIA, DEBATES, SECRET_IDEAS } from '../games/packs.js';
import { sfxEnabled, setSfxEnabled, playSfx } from '../stage/sfx.js';
import { audioCtx } from '../voice/levels.js';
import { shuffle, pick, uid as newId } from '../lib/util.js';
import { href } from '../router.js';

const TYPES = ['letters', 'trivia', 'drawing', 'debate'];
const BLURB = {
  letters: 'Two clue-givers get random letters. One-word clues only, starting with their letter. The guesser has to get the word.',
  trivia: 'The host reads, buzzers open, first buzz answers. Wrong answers lock you out.',
  drawing: 'One player draws, everyone else races to guess. The drawer scores when someone gets it.',
  debate: 'Everyone argues a hot take, then votes for the best case (not their own).'
};

function makeEpisode(type, members, episodes) {
  const active = members.filter(m => m.status === 'member');
  const pool = shuffle(active.length >= 4 ? active : members);
  const number = Math.max(0, ...episodes.map(e => e.number || 0)) + 1;
  const priv = { secretWord: pick(SECRET_IDEAS[type]) };
  if (type === 'letters') priv.words = shuffle(Object.keys(ASSOC)).slice(0, 4);
  if (type === 'trivia') priv.questions = shuffle(TRIVIA).slice(0, 6).map(([q, a]) => ({ q, a }));
  if (type === 'drawing') priv.prompts = shuffle(DOODLE_NAMES).slice(0, 3);
  if (type === 'debate') priv.topics = shuffle(DEBATES).slice(0, 3).map(([q, a, b]) => ({ q, a, b }));
  const config = type === 'drawing' ? { seconds: 45 } : type === 'debate' ? { seconds: 60 } : {};
  const ep = {
    id: 'watch-' + newId(6), number, title: GAME_NAMES[type], status: 'ready',
    hostUid: pool[0]?.uid, playerUids: pool.slice(1, 4).map(m => m.uid), sitOutUid: pool[4]?.uid || null, game: { type, config }
  };
  return { ep, priv };
}

function watchBackend(id) {
  const live = localLive(id, null, 'watch-' + newId(4));   // in memory only
  return { kind: 'local', demo: true, live: () => live, getPrivate: async () => null, savePrivate: async () => {}, saveEpisode: async () => {}, addLedger: async () => {} };
}

export function WatchPage({ type: wanted }) {
  const s = useStore();
  const [run, setRun] = useState(null);       // { S, ep, type }
  const [started, setStarted] = useState(false);
  const [, force] = useState(0);
  const box = useRef(null);
  const pub = run?.S?.pub;

  async function prepare(type, autostart) {
    const { ep, priv } = makeEpisode(type, s.members, s.episodes);
    if (!ep.hostUid || ep.playerUids.length < 2) { toast('The demo needs at least three members', 'bad'); return; }
    const me = meOf(s) || { uid: 'viewer', name: 'Viewer' };
    const S = await joinSession({ backend: watchBackend(ep.id), ep, me, show: s.show, demo: true, opts: { noMic: true, listenOnly: true, autopilot: true, priv } });
    S.on('change', () => force(x => x + 1));
    if (autostart) S.bots = startBots(S, { allSeats: true, members: s.members, ledger: () => store.state.ledger, show: s.show });
    setRun({ S, ep, type });
    setStarted(!!autostart);
  }
  useEffect(() => { if (s.members.length) prepare(TYPES.includes(wanted) ? wanted : pick(['letters', 'letters', 'trivia', 'drawing', 'debate'])); }, [s.members.length > 0, wanted]);
  useEffect(() => () => { if (run) run.S.leave(); }, [run]);

  function unlockAudio() { try { audioCtx(); window.speechSynthesis && window.speechSynthesis.resume(); } catch { /* ignore */ } playSfx('pop', true); }
  // On phones the start button sits under the stage, so bring the stage back into view.
  const showStage = () => setTimeout(() => box.current && box.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
  function start() {
    if (!run) return;
    unlockAudio();
    run.S.bots = startBots(run.S, { allSeats: true, members: s.members, ledger: () => store.state.ledger, show: s.show });
    setStarted(true);
    showStage();
  }
  function another(type) { unlockAudio(); prepare(type, true); showStage(); }
  function full() {
    const el = box.current;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (el && el.requestFullscreen) el.requestFullscreen().catch(() => toast('Fullscreen is blocked here', 'bad'));
  }

  const ended = pub?.phase === 'ended';
  return html`<div class="wrap stack" style="max-width:1400px;padding-top:18px;padding-bottom:30px">
    <div class="spread" style="align-items:flex-end">
      <div class="stack" style="gap:4px"><h1 style="margin:0;font-size:clamp(28px,4vw,40px)">Watch a demo episode</h1>
        <p class="muted" style="margin:0;max-width:760px">The real show engine and stage with bots in every seat: what viewers get in the edited video. Nothing here counts or gets saved.</p></div>
      <div class="row tight">
        <${Toggle} checked=${sfxEnabled()} onChange=${v => { setSfxEnabled(v); force(x => x + 1); }} label="Sounds"/>
        <${Toggle} checked=${botVoiceOn()} onChange=${v => { setBotVoice(v); force(x => x + 1); }} label="Voices"/>
        <button class="btn sm" onClick=${full}><${Icon} name="monitor"/>Fullscreen</button>
      </div>
    </div>
    <div ref=${box} class="watch-box" style="position:relative">
      <${StageView} pub=${pub} members=${s.members} extras=${run?.S?.extras || {}} embed/>
      ${run && !started ? html`<div class="watch-cover">
        <div class="card pad-lg stack" style="max-width:640px;text-align:center;align-items:center">
          <span class="chip" style=${`background:${GAME_COLORS[run.type] || 'var(--sun)'};color:var(--line)`}><${Icon} name=${GAME_ICONS[run.type] || 'star'}/>${GAME_NAMES[run.type]}</span>
          <h2 style="margin:0">Tonight's game: ${GAME_NAMES[run.type]}</h2>
          <p class="muted" style="margin:0">${BLURB[run.type]}</p>
          <button class="btn xl primary" onClick=${start}><${Icon} name="play" size=${30}/>Start the show</button>
          <div class="row tight" style="justify-content:center">${TYPES.filter(t => t !== run.type).map(t => html`<button class="btn sm" key=${t} onClick=${() => prepare(t)}><${Icon} name=${GAME_ICONS[t] || 'star'}/>${GAME_NAMES[t]}</button>`)}</div>
        </div></div>` : null}
    </div>
    ${ended ? html`<div class="card pad row" style="justify-content:center;animation:pop .4s var(--bounce)">
      <b>That's the show! Watch another?</b>
      ${TYPES.map(t => html`<button class="btn sm" key=${t} onClick=${() => another(t)}><${Icon} name=${GAME_ICONS[t] || 'star'}/>${GAME_NAMES[t]}</button>`)}
    </div>` : null}
    <div class="grid cols-3">
      <div class="card pad stack tight"><div class="panel-title"><${Icon} name="eye"/>Viewers see the answer</div><p class="small muted" style="margin:0">The purple card in the corner is for the video only. Players never see it in the studio, so the audience is always one step ahead.</p></div>
      <div class="card pad stack tight"><div class="panel-title"><${Icon} name="lock"/>The secret word</div><p class="small muted" style="margin:0">Somebody says it eventually. The detector catches it, the host confirms it with a replay, and the sign drops on stage.</p></div>
      <div class="card pad stack tight"><div class="panel-title"><${Icon} name="mic"/>Your real show</div><p class="small muted" style="margin:0">In the studio, the stage follows your real voices: whoever talks, their avatar talks. <a href=${href('episodes')}>Plan an episode</a> to try it.</p></div>
    </div>
  </div>`;
}
