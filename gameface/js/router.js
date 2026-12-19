// Hash routes: #home, #cast, #member-<uid>, #me, #episodes, #ep-<id>, #plan-<id>,
// #studio-<id>, #stage-<id>, #shop, #standings, #rules, #admin, #setup, #join-<payload>.
import { useState, useEffect } from './lib/html.js';

export function parseHash(h = location.hash) {
  const s = decodeURIComponent(String(h || '').replace(/^#\/?/, ''));
  if (!s) return { name: 'home', arg: '' };
  const m = /^([a-z]+)(?:-(.*))?$/.exec(s);
  if (!m) return { name: 'home', arg: '' };
  return { name: m[1], arg: m[2] || '' };
}

export function href(name, arg) { return '#' + name + (arg ? '-' + arg : ''); }

export function go(name, arg, { replace = false } = {}) {
  const h = href(name, arg);
  if (replace) history.replaceState(null, '', h);
  else if (location.hash !== h) location.hash = h;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute() {
  const [r, setR] = useState(parseHash());
  useEffect(() => {
    const on = () => { setR(parseHash()); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}
