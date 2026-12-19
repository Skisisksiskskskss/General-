// Your profile: podcast name, tagline and the avatar builder.
import { html, useState, useEffect, useMemo, useRef } from '../lib/html.js';
import { useStore, meOf } from '../store.js';
import { Icon } from '../ui/icons.js';
import { Tabs, Toggle, toast, Field } from '../ui/kit.js';
import { Avatar, EMOTES, emoteFor } from '../avatar/anim.js';
import { avatarSVG } from '../avatar/render.js';
import { OPTIONS, PALETTE, PRESETS, normalizeAvatar, randomAvatar } from '../avatar/schema.js';
import { meterFor } from '../voice/levels.js';
import { capabilities } from '../env.js';
import { downloadBlob, safeFile } from '../lib/util.js';

const TABS = [
  ['body', 'Body', 'user'], ['face', 'Face', 'smile'], ['top', 'Hair & hats', 'crown'],
  ['outfit', 'Outfit', 'sparkle'], ['colors', 'Colours', 'palette'], ['motion', 'Motion', 'wave']
];

const SECTIONS = {
  body: [['headShape', 'Head shape', 'face'], ['bodyShape', 'Body shape', 'full'], ['arms', 'Arms', 'full'], ['legs', 'Legs', 'full']],
  face: [['eyes', 'Eyes', 'face'], ['mouth', 'Mouth', 'face'], ['brows', 'Brows', 'face'], ['cheeks', 'Cheeks', 'face'], ['marking', 'Markings', 'face']],
  top: [['top', 'On top', 'head']],
  outfit: [['pattern', 'Body pattern', 'full'], ['accessory', 'Accessory', 'full']],
  motion: [['idle', 'Idle motion', null], ['talk', 'Talking style', null]]
};

const SLIDERS = {
  body: [['headSize', 'Head size'], ['bodyWidth', 'Body width'], ['bodyHeight', 'Body height']],
  face: [['eyeSize', 'Eye size'], ['eyeSpacing', 'Eye spacing']]
};

const COLORS = [
  ['bodyColor', 'Body'], ['headColor', 'Head'], ['patternColor', 'Pattern'], ['markingColor', 'Markings'],
  ['topColor', 'Hair & hat'], ['accessoryColor', 'Accessory'], ['eyeColor', 'Eyes'], ['cheekColor', 'Cheeks'],
  ['mouthColor', 'Mouth inside'], ['outlineColor', 'Outline']
];

export function MePage() {
  const s = useStore();
  const me = meOf(s);
  if (!me) return html`<div class="wrap section"><p>Loading your profile…</p></div>`;
  return html`<${Builder} me=${me} key=${me.uid}/>`;
}

function Builder({ me }) {
  const s = useStore();
  const [cfg, setCfg] = useState(() => normalizeAvatar(me.avatar));
  const [name, setName] = useState(me.name || '');
  const [tagline, setTagline] = useState(me.tagline || '');
  const [tab, setTab] = useState('body');
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [talking, setTalking] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [saving, setSaving] = useState(false);
  const micRef = useRef(null);
  const caps = capabilities();

  const dirty = JSON.stringify(normalizeAvatar(me.avatar)) !== JSON.stringify(cfg) || name !== (me.name || '') || tagline !== (me.tagline || '');

  const change = next => {
    setPast(p => [...p.slice(-59), cfg]);
    setFuture([]);
    setCfg(normalizeAvatar(next));
  };
  const set = (k, v) => change({ ...cfg, [k]: v, ...(k === 'headColor' ? { headLinked: false } : {}) });
  const undo = () => { if (!past.length) return; setFuture(f => [cfg, ...f]); setCfg(past[past.length - 1]); setPast(p => p.slice(0, -1)); };
  const redo = () => { if (!future.length) return; setPast(p => [...p, cfg]); setCfg(future[0]); setFuture(f => f.slice(1)); };

  useEffect(() => {
    const k = e => {
      if (!(e.ctrlKey || e.metaKey) || e.target.closest('input,textarea')) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  useEffect(() => () => stopMic(), []);

  const fakeTalk = useMemo(() => () => {
    const t = performance.now();
    return 0.3 + 0.4 * Math.abs(Math.sin(t / 95)) * (0.55 + 0.45 * Math.sin(t / 410));
  }, []);

  async function startMic() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const meter = meterFor(stream);
      micRef.current = { stream, meter };
      setMicOn(true);
      toast('Talk and watch your avatar talk back', 'good');
    } catch (e) {
      toast(caps.framed ? 'This preview window blocks the microphone. It works on the real site.' : 'Microphone blocked: ' + (e.message || e.name), 'bad', 5000);
    }
  }
  function stopMic() {
    const m = micRef.current;
    if (m) { m.meter.disconnect && m.meter.disconnect(); m.stream.getTracks().forEach(t => t.stop()); }
    micRef.current = null;
    setMicOn(false);
  }

  const level = micOn && micRef.current ? micRef.current.meter : talking ? fakeTalk : null;

  const taken = s.members.some(m => m.uid !== me.uid && m.name && m.name.trim().toLowerCase() === name.trim().toLowerCase());
  const nameErr = !name.trim() ? 'Pick a name' : name.trim().length > 20 ? 'Keep it to 20 characters' : taken ? 'Someone already uses that name' : '';

  async function save() {
    if (nameErr) { toast(nameErr, 'bad'); return; }
    setSaving(true);
    try {
      await s.backend.saveMember(me.uid, { name: name.trim(), tagline: tagline.trim().slice(0, 90), avatar: cfg });
      toast('Saved. Looking good!', 'good');
      emoteFor('builder-preview', 'celebrate');
    } catch (e) { toast('Could not save: ' + (e.message || e), 'bad'); }
    setSaving(false);
  }

  async function savePng() {
    const svg = avatarSVG(cfg, { title: name });
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg.replace('<svg ', '<svg width="1000" height="1280" ')], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1000; c.height = 1280;
      c.getContext('2d').drawImage(img, 0, 0, 1000, 1280);
      URL.revokeObjectURL(url);
      c.toBlob(b => b && downloadBlob(safeFile(name || 'avatar') + '.png', b), 'image/png');
    };
    img.src = url;
  }

  return html`<div class="wrap" style="padding-top:24px">
    <div class="builder">
      <div class="builder-preview stack">
        <div class="preview-stage">
          <div class="sunburst"></div><div class="floor"></div>
          <${Avatar} cfg=${cfg} uid="builder-preview" size=${250} level=${level} title=${name}/>
        </div>
        <div class="card pad stack" style="gap:12px">
          <div class="row" style="justify-content:space-between">
            <button class=${'btn' + (talking ? ' sun' : '')} onPointerDown=${() => setTalking(true)} onPointerUp=${() => setTalking(false)}
              onPointerLeave=${() => setTalking(false)} onKeyDown=${e => { if (e.key === ' ' || e.key === 'Enter') setTalking(true); }}
              onKeyUp=${() => setTalking(false)}><${Icon} name="chat"/>Hold to talk</button>
            <button class=${'btn' + (micOn ? ' mint' : '')} onClick=${() => micOn ? stopMic() : startMic()}>
              <${Icon} name=${micOn ? 'mic' : 'micOff'}/>${micOn ? 'Mic on' : 'Try with my mic'}</button>
          </div>
          <div class="row tight" style="flex-wrap:wrap">
            ${EMOTES.map(([k, l]) => html`<button class="btn sm" key=${k} onClick=${() => emoteFor('builder-preview', k)}>${l}</button>`)}
          </div>
          <div class="divider"></div>
          <div class="row tight">
            <button class="btn sm" onClick=${() => change(randomAvatar())}><${Icon} name="dice"/>Randomize</button>
            <button class="btn sm icon" onClick=${undo} disabled=${!past.length} title="Undo (Ctrl+Z)" aria-label="Undo"><${Icon} name="undo"/></button>
            <button class="btn sm icon" onClick=${redo} disabled=${!future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><${Icon} name="redo"/></button>
            ${!caps.framed ? html`<button class="btn sm" onClick=${savePng} title="Download a big transparent PNG for thumbnails"><${Icon} name="download"/>PNG</button>` : null}
          </div>
        </div>
      </div>

      <div class="stack">
        <div class="card pad stack">
          <div class="spread"><h2>You on the show</h2>
            <div class="row">${dirty ? html`<span class="chip sun">Unsaved changes</span>` : html`<span class="chip mint"><${Icon} name="check"/>Saved</span>`}
              <button class="btn primary" onClick=${save} disabled=${saving || !dirty}><${Icon} name="check"/>Save</button></div></div>
          <div class="grid cols-2">
            <${Field} label="Podcast name" hint=${nameErr || 'What everyone calls you on the show.'}>
              <input value=${name} maxlength="24" onInput=${e => setName(e.target.value)} style=${nameErr ? 'border-color:var(--tomato)' : ''}/></${Field}>
            <${Field} label="Tagline" hint="Shows on your cast card.">
              <input value=${tagline} maxlength="90" onInput=${e => setTagline(e.target.value)} placeholder="Professional loser of trivia"/></${Field}>
          </div>
        </div>

        <div class="card pad stack">
          <div class="spread"><h3>Start from a character</h3><span class="small muted">Then make it yours</span></div>
          <div class="opt-grid" style="grid-template-columns:repeat(auto-fill,minmax(80px,1fr))">
            ${PRESETS.map(p => html`<button class="opt" key=${p.name} onClick=${() => change({ ...p.avatar })} title=${'Start from ' + p.name}>
              <span class="thumb" dangerouslySetInnerHTML=${{ __html: avatarSVG(p.avatar, { face: true }) }}></span>${p.name}</button>`)}
          </div>
        </div>

        <div class="card pad stack">
          <${Tabs} value=${tab} options=${TABS} onChange=${setTab}/>
          ${tab === 'colors' ? html`<${ColorPanel} cfg=${cfg} set=${set} change=${change}/>` : html`
            ${(SLIDERS[tab] || []).length ? html`<div class="grid cols-3">${SLIDERS[tab].map(([k, l]) => html`<label class="field" key=${k}>
              <span>${l}</span><input type="range" min="0.8" max="1.25" step="0.01" value=${cfg[k]} onChange=${e => set(k, +e.target.value)}
              onInput=${e => setCfg({ ...cfg, [k]: +e.target.value })}/></label>`)}</div>` : null}
            ${(SECTIONS[tab] || []).map(([k, l, frame]) => html`<${OptionGroup} key=${k} k=${k} label=${l} frame=${frame} cfg=${cfg} set=${set}/>`)}
            ${tab === 'motion' ? html`<p class="small muted">Idle motion plays all the time on the stage. Talking style is how your mouth moves when your mic picks you up — try “Hold to talk”.</p>` : null}`}
        </div>
      </div>
    </div>
  </div>`;
}

function OptionGroup({ k, label, frame, cfg, set }) {
  const list = OPTIONS[k];
  return html`<div class="stack tight">
    <h4>${label}</h4>
    <div class="opt-grid">
      ${list.map(([v, l]) => {
        const thumb = frame ? avatarSVG({ ...cfg, [k]: v }, frame === 'face' ? { face: true } : frame === 'head' ? { frame: 'head' } : {}) : null;
        return html`<button class=${'opt' + (cfg[k] === v ? ' on' : '')} key=${v} onClick=${() => set(k, v)} aria-pressed=${cfg[k] === v}>
          ${thumb ? html`<span class="thumb" dangerouslySetInnerHTML=${{ __html: thumb }}></span>` : html`<span class="thumb" style="display:grid;place-items:center"><${Icon} name=${k === 'idle' ? 'wave' : 'chat'} size=${34}/></span>`}
          ${l}</button>`;
      })}
    </div>
  </div>`;
}

function ColorPanel({ cfg, set, change }) {
  const [which, setWhich] = useState('bodyColor');
  const value = which === 'headColor' && cfg.headLinked ? cfg.bodyColor : cfg[which];
  return html`<div class="stack">
    <div class="row tight" style="flex-wrap:wrap">
      ${COLORS.map(([k, l]) => html`<button class=${'btn sm' + (which === k ? ' sun' : '')} key=${k} onClick=${() => setWhich(k)}>
        <span style=${`width:18px;height:18px;border-radius:50%;border:2px solid var(--edge);background:${k === 'headColor' && cfg.headLinked ? cfg.bodyColor : cfg[k]}`}></span>${l}</button>`)}
    </div>
    ${which === 'headColor' ? html`<${Toggle} checked=${cfg.headLinked} label="Head matches body" onChange=${v => change({ ...cfg, headLinked: v, headColor: v ? cfg.bodyColor : cfg.headColor })}/>` : null}
    <div class="swatches">
      ${PALETTE.map(c => html`<button class=${'swatch' + (value?.toLowerCase() === c.toLowerCase() ? ' on' : '')} key=${c} style=${`background:${c}`}
        aria-label=${'Colour ' + c} onClick=${() => set(which, c)}></button>`)}
      <label class="row tight" title="Any colour"><input type="color" value=${value} onInput=${e => set(which, e.target.value)}/><span class="small" style="font-weight:800">Custom</span></label>
    </div>
    ${which === 'outlineColor' ? html`<div class="stack tight"><h4>Outline</h4><div class="opt-grid">
      ${OPTIONS.outline.map(([v, l]) => html`<button class=${'opt' + (cfg.outline === v ? ' on' : '')} key=${v} onClick=${() => set('outline', v)}>
        <span class="thumb" dangerouslySetInnerHTML=${{ __html: avatarSVG({ ...cfg, outline: v }, { face: true }) }}></span>${l}</button>`)}</div></div>` : null}
  </div>`;
}
