// Shared UI pieces: modal, dialogs, toasts, faces, form controls.
import { html, useState, useEffect, useRef } from '../lib/html.js';
import { Icon, Coin } from './icons.js';
import { Avatar } from '../avatar/anim.js';
import { store, useStore } from '../store.js';
import { emitter } from '../lib/util.js';

// ---------- toasts ----------
const tbus = emitter();
let toastId = 0;
export function toast(text, kind = 'info', ms = 3400) {
  tbus.emit('add', { id: ++toastId, text, kind, ms });
}
export function Toasts() {
  const [list, setList] = useState([]);
  useEffect(() => tbus.on('add', t => {
    setList(l => [...l.slice(-3), t]);
    setTimeout(() => setList(l => l.filter(x => x.id !== t.id)), t.ms);
  }), []);
  const icon = { good: 'check', bad: 'alert', info: 'info', coin: 'coin' };
  return html`<div class="toasts" role="status" aria-live="polite">
    ${list.map(t => html`<div class=${'toast ' + t.kind} key=${t.id}>
      ${t.kind === 'coin' ? html`<${Coin} size=${24}/>` : html`<${Icon} name=${icon[t.kind] || 'info'}/>`}<span>${t.text}</span></div>`)}
  </div>`;
}

// ---------- modal ----------
export function Modal({ title, icon, onClose, wide, children, foot, color }) {
  const ref = useRef(null);
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') onClose && onClose(); };
    window.addEventListener('keydown', k);
    const el = ref.current && ref.current.querySelector('input,select,textarea');
    if (el) setTimeout(() => el.focus(), 30);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return html`<div class="modal-back" onMouseDown=${e => { if (e.target === e.currentTarget) onClose && onClose(); }}>
    <div class=${'card modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label=${title} ref=${ref}>
      <div class="modal-head" style=${color ? `background:${color}` : ''}>
        ${icon ? html`<${Icon} name=${icon} size=${26}/>` : null}
        <h3>${title}</h3>
        ${onClose ? html`<button class="btn icon sm" onClick=${onClose} aria-label="Close"><${Icon} name="x"/></button>` : null}
      </div>
      <div class="modal-body">${children}</div>
      ${foot ? html`<div class="modal-foot">${foot}</div>` : null}
    </div>
  </div>`;
}

// ---------- dialogs (confirm/prompt are blocked in some frames, so we draw our own) ----------
const dbus = emitter();
export function dialog(opts) {
  return new Promise(resolve => dbus.emit('open', { ...opts, resolve }));
}
export const confirmBox = (title, body, ok = 'Yes', danger = false) => dialog({ title, body, ok, danger });
export const promptBox = (title, body, value = '', ok = 'Save') => dialog({ title, body, ok, input: true, value });
// Three-way choice: resolves true (ok), 'alt' or false (cancel).
export const choiceBox = (title, body, { ok = 'OK', alt, cancel = 'Cancel', icon } = {}) => dialog({ title, body, ok, alt, cancel, icon });

export function DialogHost() {
  const [d, setD] = useState(null);
  const [val, setVal] = useState('');
  useEffect(() => dbus.on('open', o => { setD(o); setVal(o.value || ''); }), []);
  if (!d) return null;
  const done = v => { d.resolve(v); setD(null); };
  return html`<${Modal} title=${d.title} icon=${d.danger ? 'alert' : d.icon || 'question'} onClose=${() => done(d.input ? null : false)}
    color=${d.danger ? 'var(--tomato)' : null}
    foot=${html`<button class="btn" onClick=${() => done(d.input ? null : false)}>${d.cancel || 'Cancel'}</button>
      ${d.alt ? html`<button class="btn" onClick=${() => done('alt')}>${d.alt}</button>` : null}
      <button class=${'btn ' + (d.danger ? 'primary' : 'sun')} onClick=${() => done(d.input ? val : true)}>${d.ok || 'OK'}</button>`}>
    ${d.body ? html`<p style="margin-bottom:12px">${d.body}</p>` : null}
    ${d.input ? html`<input value=${val} onInput=${e => setVal(e.target.value)}
      onKeyDown=${e => { if (e.key === 'Enter') done(val); }}/>` : null}
  </${Modal}>`;
}

// ---------- people ----------
export function tint(hex, amt = 0.62) {
  const h = String(hex || '#43B4FF').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = v => Math.round(v + (255 - v) * amt);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

export function Face({ m, size = 36, still = true, talk = false, class: cls = '' }) {
  if (!m) return html`<span class=${'face-crop ' + cls} style=${`width:${size}px;height:${size}px`}></span>`;
  const bg = tint(m.avatar?.bodyColor, 0.55);
  return html`<span class=${'face-crop ' + cls} style=${`width:${size}px;height:${size}px;background:${bg}`}>
    <${Avatar} cfg=${m.avatar} uid=${talk ? m.uid : null} face size="100%" still=${still} title=${m.name}/>
  </span>`;
}

export function Who({ m, size = 30, sub, talk }) {
  return html`<span class="who"><${Face} m=${m} size=${size} talk=${talk} still=${!talk}/>
    <span style="display:flex;flex-direction:column;line-height:1.15"><span>${m ? m.name : 'Someone'}</span>
    ${sub ? html`<span class="tiny muted">${sub}</span>` : null}</span></span>`;
}

// ---------- money ----------
export function Money({ n, big, plain }) {
  const show = useStore(s => s.show);
  const name = show ? (Math.abs(n) === 1 ? show.currencyOne || 'Token' : show.currency || 'Tokens') : 'Tokens';
  return html`<span class="token" style=${big ? 'font:400 34px/1 var(--display);gap:8px' : ''}>
    <${Coin} size=${big ? 34 : 20}/>${n}${plain ? '' : html`<span class="muted" style="font-weight:800;font-size:.85em">${' ' + name}</span>`}</span>`;
}
export function currencyName(n = 2) {
  const s = store.state.show || {};
  return Math.abs(n) === 1 ? s.currencyOne || 'Token' : s.currency || 'Tokens';
}

// ---------- form controls ----------
export function Field({ label, hint, children, style }) {
  return html`<label class="field" style=${style}><span>${label}</span>${children}${hint ? html`<span class="hint">${hint}</span>` : null}</label>`;
}
export function Toggle({ checked, onChange, label, disabled }) {
  return html`<label class="toggle"><input type="checkbox" checked=${!!checked} disabled=${disabled}
    onChange=${e => onChange(e.target.checked)}/>${label ? html`<span>${label}</span>` : null}</label>`;
}
export function Seg({ value, options, onChange, label }) {
  return html`<div class="seg" role="radiogroup" aria-label=${label || null}>
    ${options.map(([v, l]) => html`<button type="button" role="radio" aria-checked=${value === v} class=${value === v ? 'on' : ''}
      onClick=${() => onChange(v)}>${l}</button>`)}</div>`;
}
export function Tabs({ value, options, onChange }) {
  return html`<div class="tabs" role="tablist">
    ${options.map(([v, l, ic]) => html`<button type="button" role="tab" aria-selected=${value === v} class=${'tab' + (value === v ? ' on' : '')}
      onClick=${() => onChange(v)}>${ic ? html`<${Icon} name=${ic}/>` : null}${l}</button>`)}</div>`;
}
export function Stepper({ value, onChange, min = 0, max = 99, step = 1 }) {
  return html`<div class="row tight">
    <button type="button" class="btn icon sm" aria-label="Less" onClick=${() => onChange(Math.max(min, value - step))}><${Icon} name="minus"/></button>
    <b style="min-width:34px;text-align:center;font:400 24px var(--display)">${value}</b>
    <button type="button" class="btn icon sm" aria-label="More" onClick=${() => onChange(Math.min(max, value + step))}><${Icon} name="plus"/></button>
  </div>`;
}

export function Empty({ icon = 'sparkle', title, children }) {
  return html`<div class="empty"><${Icon} name=${icon} size=${34}/><h4 style="margin:8px 0 4px">${title}</h4>${children}</div>`;
}

export function Notice({ kind = '', icon = 'info', children }) {
  return html`<div class=${'notice ' + kind}><${Icon} name=${icon}/><div>${children}</div></div>`;
}

export function Wave({ color = 'var(--bg)', flip }) {
  return html`<svg class="wave" viewBox="0 0 1200 26" preserveAspectRatio="none" aria-hidden="true" style=${flip ? 'transform:scaleY(-1)' : ''}>
    <path d="M0 26V10c100 0 100 12 200 12S300 4 400 4s100 18 200 18S700 4 800 4s100 18 200 18S1100 10 1200 10v16Z" fill=${color} stroke="var(--edge)" stroke-width="3"/>
  </svg>`;
}
