// Small helpers shared across the app.
const ALPHA = 'abcdefghijkmnpqrstuvwxyz23456789';

export function uid(n = 12) {
  const a = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (const b of a) s += ALPHA[b % 32];
  return s;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];

export function shuffle(arr, r = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Deterministic random numbers (mulberry32) for repeatable demo data.
export function seeded(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function fmtClock(ms) {
  ms = Math.max(0, Math.floor(ms || 0));
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = n => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`;
}

export function fmtDate(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function fmtDay(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

// Local date (not UTC) as yyyy-mm-dd for <input type=date>.
export function localDateValue(ms = Date.now()) {
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseLocalDate(v) {
  if (!v) return null;
  const [y, m, d] = v.split('-').map(Number);
  return new Date(y, m - 1, d, 19, 0, 0).getTime();
}

export function emitter() {
  const map = new Map();
  return {
    on(k, f) {
      if (!map.has(k)) map.set(k, new Set());
      map.get(k).add(f);
      return () => map.get(k)?.delete(f);
    },
    emit(k, ...a) { map.get(k)?.forEach(f => { try { f(...a); } catch (e) { console.error(e); } }); }
  };
}

export function throttle(fn, ms) {
  let last = 0, timer = null, args = null;
  return (...a) => {
    args = a;
    const now = Date.now();
    if (now - last >= ms) { last = now; fn(...args); }
    else if (!timer) timer = setTimeout(() => { timer = null; last = Date.now(); fn(...args); }, ms - (now - last));
  };
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));

// Lowercase, drop accents and punctuation except inner apostrophes.
export function normWord(w) {
  return String(w || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`]/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'+|'+$/g, '');
}

export function words(text) {
  return String(text || '').split(/[\s\-–—/]+/).map(normWord).filter(Boolean);
}

export function initials(name) {
  return String(name || '?').trim().slice(0, 1).toUpperCase() || '?';
}

export function plural(n, one, many = one + 's') { return `${n} ${n === 1 ? one : many}`; }

export function byNum(key) { return (a, b) => (a[key] ?? 0) - (b[key] ?? 0); }

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

export function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function downloadText(name, text, type = 'text/plain') {
  downloadBlob(name, new Blob([text], { type: type + ';charset=utf-8' }));
}

export function safeFile(s) {
  return String(s || 'file').replace(/[^a-z0-9\-_.]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'file';
}

export function b64FromBytes(bytes) {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(s);
}
export function bytesFromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
