// Picks the backend and feeds its data into the store.
import { store } from './store.js';
import { detectEnv } from './env.js';
import { createLocalBackend } from './data/local.js';

export async function boot() {
  const env = detectEnv();
  store.set({ env });
  let backend;
  try {
    if (env.mode === 'firebase') {
      const mod = await import('./data/firebase.js');
      backend = await mod.createFirebaseBackend(env);
    } else {
      backend = createLocalBackend();
    }
  } catch (e) {
    console.error(e);
    store.set({ boot: 'error', error: String(e && e.message || e) });
    return;
  }
  window.__gf = { backend, store };
  store.set({ backend, demo: !!backend.demo });
  backend.auth.onChange(user => store.set({ user }));
  if (backend.onStatus) backend.onStatus((status, info) => store.set({ boot: status, statusInfo: info || null, ...(status === 'error' ? { error: String(info || 'Unknown error') } : {}) }));
  else store.set({ boot: 'ready' });
  backend.watchAll(data => store.set(data));
}
