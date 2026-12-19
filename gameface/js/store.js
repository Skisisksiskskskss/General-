// One small global store for show data (members, episodes, ledger, settings).
// Live studio state lives in the studio's own session object, not here.
import { useState, useEffect, useRef } from './lib/html.js';

const listeners = new Set();

export const store = {
  state: {
    boot: 'loading',        // loading | setup | signin | pending | ready | error
    error: null,
    demo: false,
    backend: null,          // the backend object
    user: null,             // signed-in account {uid, name, email}
    show: null,             // settings doc
    members: [],
    episodes: [],
    ledger: [],
    theme: 'auto'
  },
  get() { return this.state; },
  set(patch) {
    const next = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = { ...this.state, ...next };
    for (const f of listeners) f(this.state);
  },
  sub(fn) { listeners.add(fn); return () => listeners.delete(fn); }
};

// Re-renders when the selected slice changes (shallow compare for objects/arrays).
export function useStore(sel = s => s) {
  const [, force] = useState(0);
  const selRef = useRef(sel);
  selRef.current = sel;
  const last = useRef(undefined);
  const value = sel(store.state);
  last.current = value;
  useEffect(() => store.sub(s => {
    const v = selRef.current(s);
    if (!same(v, last.current)) { last.current = v; force(x => x + 1); }
  }), []);
  return value;
}

function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (a[k] !== b[k]) return false;
  return true;
}

export const meOf = s => (s.user ? s.members.find(m => m.uid === s.user.uid) : null) || null;
export const memberMap = s => {
  const m = {};
  for (const x of s.members) m[x.uid] = x;
  return m;
};
