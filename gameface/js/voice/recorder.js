// Per-person recording of your own mic, saved to IndexedDB every 2 seconds so a crash
// or a closed tab never loses the take. Download it after the episode.
const DB = 'gf-recordings', V = 1;

function openDb() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) { rej(new Error('No IndexedDB')); return; }
    const r = indexedDB.open(DB, V);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('takes')) db.createObjectStore('takes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('chunks')) db.createObjectStore('chunks', { keyPath: ['id', 'seq'] });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx(db, stores, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(stores, mode);
    const out = fn(t);
    t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
    t.onerror = () => rej(t.error);
  });
}

export function pickMime(video) {
  const c = video ? ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  return c.find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
}

export async function startRecording(stream, meta) {
  const mime = pickMime(meta.video);
  const rec = new MediaRecorder(stream, meta.video ? { mimeType: mime || undefined, videoBitsPerSecond: 6000000 } : { mimeType: mime || undefined, audioBitsPerSecond: 160000 });
  const id = meta.id || `${meta.epId}-${meta.uid}-${Date.now()}`;
  let db = null, seq = 0, bytes = 0;
  try { db = await openDb(); await tx(db, ['takes'], 'readwrite', t => t.objectStore('takes').put({ id, ...meta, mime: rec.mimeType || mime, startedAt: Date.now(), done: false })); } catch (e) { console.warn('recording storage unavailable', e); }
  const memory = [];
  rec.ondataavailable = e => {
    if (!e.data || !e.data.size) return;
    bytes += e.data.size;
    const n = seq++;
    if (db) tx(db, ['chunks'], 'readwrite', t => t.objectStore('chunks').put({ id, seq: n, blob: e.data })).catch(() => memory.push(e.data));
    else memory.push(e.data);
  };
  rec.start(2000);
  const started = Date.now();
  return {
    id,
    get bytes() { return bytes; },
    get seconds() { return (Date.now() - started) / 1000; },
    state: () => rec.state,
    async stop() {
      if (rec.state !== 'inactive') {
        await new Promise(r => { rec.onstop = r; rec.stop(); });
      }
      await new Promise(r => setTimeout(r, 150));
      let blob;
      if (db) {
        blob = await loadTake(id);
        await tx(db, ['takes'], 'readwrite', t => { const s = t.objectStore('takes'); const g = s.get(id); g.onsuccess = () => g.result && s.put({ ...g.result, done: true, endedAt: Date.now() }); });
      }
      if (!blob || !blob.size) blob = new Blob(memory, { type: rec.mimeType || mime || 'audio/webm' });
      return blob;
    }
  };
}

export async function loadTake(id) {
  const db = await openDb();
  const take = await tx(db, ['takes'], 'readonly', t => t.objectStore('takes').get(id));
  const chunks = await tx(db, ['chunks'], 'readonly', t => t.objectStore('chunks').getAll(IDBKeyRange.bound([id, 0], [id, Infinity])));
  return new Blob((chunks || []).sort((a, b) => a.seq - b.seq).map(c => c.blob), { type: take?.mime || 'audio/webm' });
}

export async function listTakes() {
  try {
    const db = await openDb();
    return (await tx(db, ['takes'], 'readonly', t => t.objectStore('takes').getAll())) || [];
  } catch { return []; }
}

export async function deleteTake(id) {
  const db = await openDb();
  await tx(db, ['takes', 'chunks'], 'readwrite', t => {
    t.objectStore('takes').delete(id);
    t.objectStore('chunks').delete(IDBKeyRange.bound([id, 0], [id, Infinity]));
  });
}
