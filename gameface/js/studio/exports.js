// Editor hand-off: markers and chapters built from an episode's timeline.
import { fmtClock } from '../lib/util.js';

const KIND = {
  start: 'Start', end: 'End', point: 'Point', secret: 'Secret word', burn: 'Secret word burned', item: 'Item',
  round: 'Round', game: 'Game', note: 'Marker', detect: 'Detector', minus: 'Point taken', rec: 'Recording'
};

export function describe(e, names) {
  const who = e.uid ? (names[e.uid] || e.uid) : '';
  const pts = e.n ? ` (${e.n > 0 ? '+' : ''}${e.n})` : '';
  return [who, e.text || KIND[e.kind] || e.kind].filter(Boolean).join(': ') + pts;
}

export function audacityLabels(timeline, names) {
  return timeline.map(e => {
    const s = (e.t / 1000).toFixed(3);
    return `${s}\t${s}\t${describe(e, names).replace(/\t/g, ' ')}`;
  }).join('\n') + '\n';
}

export function csv(timeline, names) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['seconds', 'clock', 'kind', 'who', 'points', 'text'].join(',')];
  for (const e of timeline) rows.push([(e.t / 1000).toFixed(2), fmtClock(e.t), e.kind, q(e.uid ? names[e.uid] || e.uid : ''), e.n ?? '', q(e.text || '')].join(','));
  return rows.join('\n') + '\n';
}

// YouTube wants the first chapter at 0:00, at least three chapters, each 10s or longer.
export function chapters(ep, names) {
  const tl = ep.timeline || [];
  const out = [{ t: 0, text: 'Cold open' }];
  let round = 0;
  for (const e of tl) {
    if (e.kind === 'round') out.push({ t: e.t, text: e.text || `Round ${++round}` });
    if (e.kind === 'secret') out.push({ t: e.t, text: `${names[e.uid] || 'Someone'} says the secret word` });
  }
  const end = ep.duration || (tl.length ? tl[tl.length - 1].t : 0);
  if (end > 90000) out.push({ t: Math.max(0, end - 60000), text: 'Final scores' });
  out.sort((a, b) => a.t - b.t);
  const clean = [];
  for (const c of out) if (!clean.length || c.t - clean[clean.length - 1].t >= 10000) clean.push(c);
  if (clean.length < 3) return '(Not enough happened for chapters yet: YouTube needs three or more, 10 seconds apart.)';
  return clean.map(c => `${fmtClock(c.t)} ${c.text}`).join('\n') + '\n';
}

export function notesFor(ep, names, show) {
  const lines = [];
  lines.push(`${show?.name || 'Gameface'} — Episode ${ep.number}: ${ep.title || ''}`.trim());
  lines.push(`Host: ${names[ep.hostUid] || '?'} · Players: ${(ep.playerUids || []).map(u => names[u]).join(', ')}${ep.sitOutUid ? ' · Sitting out: ' + names[ep.sitOutUid] : ''}`);
  const sc = ep.scores || {};
  lines.push('Final scores: ' + (ep.playerUids || []).map(u => `${names[u]} ${sc[u] ?? 0}`).join(' · '));
  if (ep.secret?.word) lines.push(`Secret word: “${ep.secret.word}”` + (ep.secret.byUid ? ` — found by ${names[ep.secret.byUid]} at ${fmtClock(ep.secret.t)}` : ep.secret.burned ? ' — burned' : ' — nobody said it'));
  if (ep.tracks?.length) {
    lines.push('', 'Track offsets (line each file up at this many seconds after the episode clock started):');
    for (const tr of ep.tracks) lines.push(`  ${names[tr.uid] || tr.uid}: ${(tr.startT / 1000).toFixed(3)}s${tr.note ? ' — ' + tr.note : ''}`);
  }
  if (ep.notes) lines.push('', 'Host notes:', ep.notes);
  return lines.join('\n') + '\n';
}
