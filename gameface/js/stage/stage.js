// The watcher stage: a 1920x1080 cartoon game-show set driven by the live state.
// Open it in its own window and capture it (or use the built-in recorder) for the video.
import { html, useState, useEffect, useRef, useLayoutEffect, useMemo } from '../lib/html.js';
import { useStore } from '../store.js';
import { Icon, LogoFace } from '../ui/icons.js';
import { toast } from '../ui/kit.js';
import { Avatar, emoteFor } from '../avatar/anim.js';
import { levelHub } from '../voice/levels.js';
import { GAMES } from '../games/index.js';
import { GAME_NAMES, seasonOf, epInSeason } from '../data/rules.js';
import { playSfx } from './sfx.js';
import { startRecording } from '../voice/recorder.js';
import { downloadBlob, safeFile, fmtClock } from '../lib/util.js';
import { capabilities } from '../env.js';
import { byUid } from '../pages/common.js';

const CONF = ['#FF5B3B', '#FFC83A', '#43B4FF', '#38D39F', '#FF73B9', '#9B6BFF', '#FFFFFF'];

// ---------- the set ----------
export function StageView({ pub, members, extras = {}, embed, sound = false, showCue }) {
  const shell = useRef(null);
  const [scale, setScale] = useState(0.5);
  const map = useMemo(() => byUid(members || []), [members]);
  const show = useStore(s => s.show);
  useLayoutEffect(() => {
    const fit = () => {
      const el = shell.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setScale(Math.min(r.width / 1920, r.height / 1080));
    };
    fit();
    const ro = new ResizeObserver(fit);
    shell.current && ro.observe(shell.current);
    return () => ro.disconnect();
  }, []);

  const fx = useFx(pub, sound);
  if (!pub) return html`<div class=${'stage-shell' + (embed ? ' embed' : '')} ref=${shell}>
    <div class="stage" style=${`transform:scale(${scale}) translate(-50%,-50%)`}><div class="wall"></div><div class="floor"></div>
      <div class="center-card" style="top:380px"><div class="big-card sun">Waiting for the studio…</div></div></div></div>`;

  const game = GAMES[pub.game?.type] || GAMES.freestyle;
  const live = pub.phase === 'live';
  const tb = live ? pub.tiebreak : null;
  const lay = tb ? suddenDeath(tb, extras, map) : (live && game.stage) ? (game.stage(pub, extras, map) || {}) : {};
  const ended = pub.phase === 'ended';
  const winners = ended ? winnersFrom(pub) : [];
  const seats = [pub.hostUid, ...(pub.players || [])];
  const len = show?.seasonLength || 10;
  const recentPts = fx.points;

  return html`<div class=${'stage-shell' + (embed ? ' embed' : '')} ref=${shell}>
    <div class=${'stage' + (fx.says?.length ? ' has-cap' : '')} style=${`transform:scale(${scale}) translate(-50%,-50%)`}>
      <div class="wall"></div><div class="floor"></div>
      <div class="curtain l"></div><div class="curtain r"></div>
      <div class="marquee" style=${live || ended ? 'transform:translateX(-50%) scale(.62);transform-origin:50% 0;top:14px' : ''}>
        <${Bulbs}/><h1>${show?.name || 'Gameface'}</h1></div>

      ${pub.phase === 'lobby' && pub.overlay !== 'howto' ? html`<div class="center-card" style="top:300px">
        <div class="big-card sun" style="font-size:44px">Season ${seasonOf(pub.number || 1, len)} · Episode ${epInSeason(pub.number || 1, len)}</div>
        <div class="big-card" style="font-size:72px;max-width:1400px">${pub.title || GAME_NAMES[pub.game?.type]}</div>
        <div class="big-card sky" style="font-size:36px">Starting soon</div></div>` : null}

      ${live && !pub.card && !pub.overlay ? html`<div class="center-card" style=${'top:' + (lay.top || 200) + 'px'}>${lay.center || null}</div>` : null}
      ${live && pub.card ? html`<div class="center-card" style="top:220px" key=${pub.card.id}><div class=${'big-card ' + (pub.card.color || 'sun')} style="font-size:76px;max-width:1400px;animation:pop .45s var(--bounce)">${pub.card.text}</div></div>` : null}
      ${pub.picker ? html`<${Picker} p=${pub.picker} map=${map}/>` : null}
      ${pub.overlay === 'scores' ? html`<${ScoreOverlay} pub=${pub} map=${map}/>` : null}
      ${pub.overlay === 'howto' && pub.howto && !ended ? html`<${HowTo} h=${pub.howto} key=${pub.howto.at}/>` : null}
      ${ended ? html`<div class="center-card" style="top:128px;gap:14px">
        <div class="big-card sun" style="font-size:84px;transform:rotate(-2deg)">${winners.length > 1 ? 'IT’S A TIE!' : 'WINNER!'}</div>
        <div class="big-card" style="font-size:64px">${winners.map(u => map[u]?.name).join(' & ')}</div>
        ${pub.tiebreak?.stage === 'done' ? html`<div class="big-card" style="font-size:34px;background:var(--tomato);color:#fff">Won in sudden death</div>` : null}
        ${pub.secret?.word && pub.secret.state !== 'found' ? html`<div class="big-card" style="font-size:34px;background:var(--grape);color:#fff">The secret word was “${pub.secret.word}”</div>` : null}</div>` : null}

      ${live && lay.badge ? lay.badge : null}
      ${live && lay.corner ? lay.corner : null}
      ${live && (lay.timerEnds || pub.timer) ? html`<${StageTimer} endsAt=${lay.timerEnds || pub.timer.endsAt} total=${lay.timerTotal || pub.timer?.total || 30}/>` : null}

      <div class="epline">
        <span class="chip ink">S${seasonOf(pub.number || 1, len)} · E${epInSeason(pub.number || 1, len)}</span>
        <span class="chip sun">${GAME_NAMES[pub.game?.type] || 'Game'}</span>
        ${lay.chip ? html`<span class="chip">${lay.chip}</span>` : null}
        ${pub.secret?.state === 'found' ? html`<span class="chip grape">Secret word: ${pub.secret.word}</span>` : pub.secret?.state === 'burned' ? html`<span class="chip tomato">Secret word burned</span>` : live ? html`<span class="chip grape">Secret word: ???</span>` : null}
      </div>

      <div class="podiums">
        ${seats.filter(Boolean).map(u => {
          const m = map[u];
          const isHost = u === pub.hostUid;
          const lit = (lay.lit || []).includes(u) || winners.includes(u) || recentPts.some(p => p.uid === u && p.n > 0);
          const dim = tb && !isHost && !tb.uids.includes(u);
          return html`<div class=${'pod-slot' + (isHost ? ' host' : '') + (lit ? ' lit' : '') + (dim ? ' dim' : '')} key=${u}>
            ${!isHost && lay.over?.[u] ? lay.over[u] : null}
            ${fx.points.filter(p => p.uid === u).map(p => html`<div class=${'float-pts' + (p.n < 0 ? ' neg' : '')} key=${p.id} style="left:50%;margin-left:-60px;bottom:420px">${p.n > 0 ? '+' + p.n : p.n}</div>`)}
            <${Avatar} cfg=${m?.avatar} uid=${u} size=${isHost ? 210 : 230} title=${m?.name}/>
            <div class="pod-front">
              ${!isHost && lay.roles?.[u] ? html`<span class="role-tag" style="top:-30px">${lay.roles[u]}</span>` : null}
              ${isHost ? html`<span class="pod-score" style="font-size:44px">HOST</span>` : html`<span class="pod-score"><${Num} value=${pub.scores?.[u] ?? 0}/></span>`}
              <span class="pod-name">${m?.name || '…'}</span>
            </div>
          </div>`;
        })}
      </div>

      ${fx.banner ? html`<div class="banner" key=${fx.banner.id}>${fx.banner.text}</div>` : null}
      ${fx.item ? html`<${ItemBurst} f=${fx.item} map=${map} key=${fx.item.id}/>` : null}
      ${fx.secret ? html`<${MascotDrop} f=${fx.secret} map=${map} key=${fx.secret.id}/>` : null}
      ${fx.confetti ? html`<${Confetti} key=${fx.confetti}/>` : null}
      ${fx.says?.length ? html`<div class="captions">${fx.says.slice(-1).map(c => html`<div class="cap" key=${c.id}><b>${map[c.uid]?.name || ''}</b>${c.text}</div>`)}</div>` : null}
      ${showCue ? html`<div class="cue">${showCue}</div>` : null}
    </div>
  </div>`;
}

// Stage layout while the tied players buzz for the win.
function suddenDeath(tb, extras, map) {
  const over = {}, roles = {};
  for (const u of tb.uids) roles[u] = tb.out.includes(u) ? 'LOCKED OUT' : 'TIED';
  if (tb.buzz) {
    roles[tb.buzz] = 'ANSWERING';
    over[tb.buzz] = html`<div class="over-head">${tb.typed ? html`<div class="bubble">${tb.typed}</div>` : null}<div class="buzz-light" style="position:relative;top:0"></div></div>`;
  }
  const center = html`<div class="sd-sign">SUDDEN DEATH</div>
    ${tb.q ? html`<div class="big-card sky" style="max-width:900px;font-size:44px" key=${'q' + tb.round}>${tb.q}</div>`
      : html`<div class="big-card" style="font-size:52px">${tb.uids.map(u => map[u]?.name || '?').join('  vs  ')}</div>`}
    ${tb.stage === 'open' ? html`<div class="big-card" style="font-size:34px;background:var(--tomato);color:#fff">BUZZERS OPEN</div>` : null}
    ${tb.stage === 'missed' ? html`<div class="big-card" style="font-size:34px">Nobody got it! Next question…</div>` : null}
    ${tb.stage === 'ready' ? html`<div class="big-card sun" style="font-size:34px">First right answer wins it all</div>` : null}`;
  const corner = extras?.answer && tb.q ? html`<div class="viewers"><small>VIEWERS ONLY · THE ANSWER IS</small><b>${extras.answer}</b></div>` : null;
  return { over, roles, center, corner, top: 150, chip: tb.round ? `SUDDEN DEATH · Q${tb.round}` : 'SUDDEN DEATH', lit: tb.buzz ? [tb.buzz] : [] };
}

function winnersFrom(pub) {
  let best = -Infinity, out = [];
  for (const u of pub.players || []) {
    const v = pub.scores?.[u] ?? 0;
    if (v > best) { best = v; out = [u]; } else if (v === best) out.push(u);
  }
  return out;
}

// Turns new entries in pub.fx into one-off effects (and sounds when this view has sound on).
function useFx(pub, sound) {
  const seen = useRef(null);
  const [st, setSt] = useState({ points: [], banner: null, item: null, secret: null, confetti: 0, says: [] });
  useEffect(() => {
    if (!pub) return;
    const list = pub.fx || [];
    if (!seen.current) { seen.current = new Set(list.map(f => f.id)); return; }
    const fresh = list.filter(f => !seen.current.has(f.id));
    if (!fresh.length) return;
    for (const f of fresh) seen.current.add(f.id);
    const now = Date.now();
    setSt(prev => {
      const next = { ...prev, points: prev.points.filter(p => now - p.at < 1900) };
      for (const f of fresh) {
        if (sound && f.sfx) playSfx(f.sfx, true);
        switch (f.kind) {
          case 'points': next.points = [...next.points, { id: f.id, uid: f.uid, n: f.n, at: now }]; if (f.n > 0) emoteFor(f.uid, 'celebrate'); else emoteFor(f.uid, 'sad'); break;
          case 'banner': next.banner = { id: f.id, text: f.text }; break;
          case 'item': next.item = { ...f }; next.banner = { id: f.id, text: f.blocked ? 'SHIELD BLOCKED IT!' : `${String(f.name || '').toUpperCase()}!` }; break;
          case 'secret': next.secret = { ...f }; next.confetti = now; break;
          case 'burn': next.banner = { id: f.id, text: `SECRET WORD BURNED: “${f.word}”` }; break;
          case 'confetti': next.confetti = now; break;
          case 'emote': emoteFor(f.uid, f.name); break;
          case 'buzz': emoteFor(f.uid, 'shock'); break;
          case 'reveal': if (f.tone === 'good') next.confetti = now; break;
          case 'winners': for (const u of f.uids || []) emoteFor(u, 'celebrate'); break;
          case 'say': next.says = [...(next.says || []).filter(c => now - c.at < 3600), { id: f.id, uid: f.uid, text: f.text, at: now }].slice(-2); break;
          default: break;
        }
      }
      return next;
    });
  }, [pub && pub.fx]);
  useEffect(() => {
    const i = setInterval(() => setSt(prev => {
      const now = Date.now();
      const pts = prev.points.filter(p => now - p.at < 1900);
      const says = (prev.says || []).filter(c => now - c.at < 3600);
      const banner = prev.banner && now - (prev.bannerAt || (prev.bannerAt = now)) > 2600 ? null : prev.banner;
      if (pts.length === prev.points.length && banner === prev.banner && says.length === (prev.says || []).length) return prev;
      return { ...prev, points: pts, says, banner, bannerAt: banner ? prev.bannerAt : 0 };
    }), 300);
    return () => clearInterval(i);
  }, []);
  useEffect(() => { if (st.secret) { const t = setTimeout(() => setSt(p => ({ ...p, secret: null })), 6500); return () => clearTimeout(t); } }, [st.secret]);
  useEffect(() => { if (st.item) { const t = setTimeout(() => setSt(p => ({ ...p, item: null })), 2600); return () => clearTimeout(t); } }, [st.item]);
  useEffect(() => { if (st.confetti) { const t = setTimeout(() => setSt(p => ({ ...p, confetti: 0 })), 3200); return () => clearTimeout(t); } }, [st.confetti]);
  return st;
}

function Bulbs() {
  const b = [];
  for (let i = 0; i < 14; i++) b.push(html`<i class="bulb" key=${'t' + i} style=${`left:${4 + i * 7}%;top:-10px;animation-delay:${(i % 2) * 0.6}s`}></i>`);
  for (let i = 0; i < 14; i++) b.push(html`<i class="bulb" key=${'b' + i} style=${`left:${4 + i * 7}%;bottom:-10px;animation-delay:${((i + 1) % 2) * 0.6}s`}></i>`);
  return html`<div class="bulbs">${b}</div>`;
}

function Num({ value }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value;
    if (a === b) return;
    let raf;
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / 650);
      setShown(Math.round(a + (b - a) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step); else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = b; };
  }, [value]);
  return html`${shown}`;
}

function StageTimer({ endsAt, total }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(i); }, []);
  const left = Math.max(0, (endsAt - now) / 1000);
  return html`<div class="timer stage-timer" style=${`--p:${Math.min(1, left / Math.max(1, total))}`}><b>${Math.ceil(left)}</b></div>`;
}

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 90 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.9, dur: 2 + Math.random() * 1.4, c: CONF[i % CONF.length], rot: Math.random() * 360, w: 14 + Math.random() * 14
  })), []);
  return html`<div class="confetti">${bits.map((b, i) => html`<i key=${i} style=${`left:${b.left}%;background:${b.c};animation-delay:${b.delay}s;animation-duration:${b.dur}s;transform:rotate(${b.rot}deg);width:${b.w}px`}></i>`)}</div>`;
}

function MascotDrop({ f, map }) {
  return html`<div class="mascot-drop">
    <div class="rope"></div>
    <div class="mascot-sign">
      <div style="display:flex;justify-content:center;margin-top:-80px;margin-bottom:6px"><${LogoFace} size=${120}/></div>
      <small>SECRET WORD!</small>
      <b>${String(f.word || '').toUpperCase()}</b>
      <div style="font:900 30px var(--body);margin-top:6px">${map[f.uid]?.name || 'Someone'} said it first · +1</div>
    </div>
  </div>`;
}

function ItemBurst({ f, map }) {
  return html`<div class="center-card" style="top:150px;z-index:15">
    <div class="big-card" style=${`font-size:56px;background:${f.blocked ? 'var(--sky)' : 'var(--pink)'};transform:rotate(-3deg);animation:pop .4s var(--bounce)`}>
      ${map[f.uid]?.name} used ${f.name}${f.target ? ` on ${map[f.target]?.name}` : ''}${f.blocked ? ' … BLOCKED!' : '!'}</div></div>`;
}

function Picker({ p, map }) {
  const [shown, setShown] = useState('?');
  const [done, setDone] = useState(false);
  useEffect(() => {
    let i = 0, alive = true;
    setDone(false);
    const opts = p.options || [];
    const label = o => (p.kind === 'player' ? map[o]?.name : o);
    const spin = () => {
      if (!alive) return;
      if (i < 22) { setShown(label(opts[i % opts.length])); i++; setTimeout(spin, 50 + i * 8); }
      else { setShown(label(p.result)); setDone(true); }
    };
    spin();
    return () => { alive = false; };
  }, [p.id]);
  if (Date.now() - p.at > 9000) return null;
  return html`<div class="center-card" style="top:220px;z-index:12"><div class=${'big-card ' + (done ? 'sun' : 'sky')} style="font-size:96px;min-width:420px">${shown}</div></div>`;
}

// "How to play": the game's rules for viewers, written from the episode's settings.
function HowTo({ h }) {
  return html`<div class="center-card howto" style="top:112px;gap:0">
    <div class="howto-sign">HOW TO PLAY</div>
    <div class="big-card howto-card">
      <h2>${h.title}</h2>
      <ol>${(h.lines || []).map((l, i) => html`<li key=${i} style=${`animation-delay:${0.3 + i * 0.45}s`}>${l}</li>`)}</ol>
      ${h.extra?.length ? html`<div class="howto-extra" style=${`animation-delay:${0.5 + (h.lines || []).length * 0.45}s`}>
        ${h.extra.map((l, i) => html`<span key=${i}>${l}</span>`)}</div>` : null}
    </div>
  </div>`;
}

function ScoreOverlay({ pub, map }) {
  const rows = (pub.players || []).slice().sort((a, b) => (pub.scores?.[b] ?? 0) - (pub.scores?.[a] ?? 0));
  return html`<div class="center-card" style="top:150px"><div class="big-card" style="font-size:40px;min-width:900px;text-align:left">
    ${rows.map((u, i) => html`<div key=${u} style="display:flex;justify-content:space-between;gap:40px;padding:6px 0"><span>${i + 1}. ${map[u]?.name}</span><span>${pub.scores?.[u] ?? 0}</span></div>`)}
  </div></div>`;
}

// ---------- standalone stage page (its own window) ----------
export function StagePage({ id }) {
  const s = useStore();
  const [pub, setPub] = useState(null);
  const [extras, setExtras] = useState({});
  const [sound, setSound] = useState(false);
  const [ui, setUi] = useState(true);
  const [rec, setRec] = useState(null);
  const caps = capabilities();
  const ep = s.episodes.find(e => e.id === id);
  const uiT = useRef(null);

  useEffect(() => {
    if (!s.backend || !id) return;
    const live = s.backend.live(id);
    let relayedAt = 0;
    const off = live.watchState(p => { if (Date.now() - relayedAt > 5000) setPub(p); });
    let bc = null;
    try { bc = new BroadcastChannel('gf-stage-' + id); } catch { /* not available */ }
    if (bc) bc.onmessage = e => {
      const m = e.data || {};
      if (m.type === 'pub' && m.pub) { relayedAt = Date.now(); setPub(m.pub); }
      if (m.type === 'levels') for (const [u, v] of Object.entries(m.v || {})) levelHub.set(u, v);
      if (m.type === 'extras') setExtras(m.extras || {});
      if (m.type === 'emote') emoteFor(m.uid, m.name);
    };
    return () => { off && off(); bc && bc.close(); };
  }, [s.backend, id]);

  useEffect(() => {
    const move = () => { setUi(true); clearTimeout(uiT.current); uiT.current = setTimeout(() => setUi(false), 2600); };
    const key = e => { if (e.key === 'f' || e.key === 'F') toggleFull(); };
    window.addEventListener('mousemove', move);
    window.addEventListener('keydown', key);
    move();
    document.title = (s.show?.name || 'Gameface') + ' · Stage';
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('keydown', key); };
  }, []);

  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen is blocked here', 'bad'));
  }

  async function recordStage() {
    if (rec) {
      const r = rec; setRec(null);
      const blob = await r.handle.stop();
      r.stream.getTracks().forEach(t => t.stop());
      downloadBlob(safeFile(`${s.show?.name || 'gameface'}-ep${ep?.number || ''}-stage`) + '.webm', blob);
      toast('Stage video saved. Line it up using the offset in the episode notes.', 'good', 6000);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: 1920, height: 1080 }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' });
      const t0 = pub?.startedAt ? Date.now() - pub.startedAt : 0;
      const handle = await startRecording(stream, { epId: id, uid: 'stage', name: 'stage', video: true, t0 });
      setRec({ handle, stream, t0 });
      stream.getVideoTracks()[0].onended = () => recordStage();
      toast(`Recording the stage (started at ${fmtClock(t0)} on the episode clock)`, 'good', 5000);
    } catch (e) { toast('Screen capture was cancelled or blocked', 'bad'); }
  }

  return html`<div class=${'stage-shell' + (ui ? '' : ' cursorless')} style="position:fixed;inset:0">
    <${StageView} pub=${pub} members=${s.members} extras=${extras} sound=${sound}/>
    <div style=${`position:fixed;top:12px;right:12px;display:flex;gap:8px;transition:opacity .3s;opacity:${ui ? 1 : 0};z-index:50`}>
      <button class="btn sm" onClick=${() => setSound(!sound)}><${Icon} name=${sound ? 'volume' : 'mute'}/>${sound ? 'Sound on' : 'Sound off'}</button>
      ${caps.displayCapture && !caps.framed ? html`<button class=${'btn sm ' + (rec ? 'primary' : '')} onClick=${recordStage}><${Icon} name=${rec ? 'stop' : 'record'}/>${rec ? 'Stop & save video' : 'Record stage'}</button>` : null}
      <button class="btn sm" onClick=${toggleFull}><${Icon} name="monitor"/>Fullscreen (F)</button>
      <a class="btn sm" href=${'#ep-' + id}><${Icon} name="x"/>Close</a>
    </div>
  </div>`;
}
