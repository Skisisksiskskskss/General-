// Recordings kept in this browser's storage (written every 2 seconds while recording).
// If a tab crashed or was closed before "Save", the take is still here and can be
// downloaded from the studio preflight or the episode page.
import { html, useState, useEffect } from '../lib/html.js';
import { Icon } from '../ui/icons.js';
import { toast, confirmBox } from '../ui/kit.js';
import { listTakes, loadTake, deleteTake } from '../voice/recorder.js';
import { downloadBlob, fmtClock, fmtDate } from '../lib/util.js';
import { capabilities } from '../env.js';
import { trackFileName } from './session.js';

const LABELS = { mix: 'Backup mix', sfx: 'SFX', stage: 'Stage video' };

export function SavedTakes({ ep, show, members, unfinishedOnly = false, intro }) {
  const [takes, setTakes] = useState(null);
  const [busy, setBusy] = useState('');
  const refresh = () => listTakes().then(all => setTakes(all
    .filter(t => t.epId === ep.id && (!unfinishedOnly || !t.done))
    .sort((a, b) => (a.startedAt || 0) - (b.startedAt || 0))));
  useEffect(() => { refresh(); }, [ep.id]);
  if (capabilities().framed || !takes || !takes.length) return null;

  const nameOf = t => LABELS[t.uid] || members?.find(m => m.uid === t.uid)?.name || t.name || 'Track';
  async function save(t) {
    setBusy(t.id);
    try {
      const blob = await loadTake(t.id);
      if (!blob.size) { toast('That recording is empty', 'bad'); return; }
      downloadBlob(trackFileName(show, ep, { who: nameOf(t), t0: t.t0 || 0, blob }), blob);
    } catch (e) { toast('Could not read the recording: ' + (e.message || e), 'bad'); }
    finally { setBusy(''); }
  }
  async function remove(t) {
    if (!(await confirmBox('Delete this recording from this browser?', 'Only once the file is saved and the editor has it. This cannot be undone.', 'Delete', true))) return;
    await deleteTake(t.id);
    refresh();
  }

  return html`<div class="card pad stack">
    <div class="panel-title"><${Icon} name="download"/>${unfinishedOnly ? 'Recordings from earlier in this episode' : 'Recordings saved in this browser'}</div>
    <p class="small muted" style="margin:0">${intro || 'Everything recorded on this computer for this episode. Each file name says where it starts on the episode clock, so the editor can line the parts up.'}</p>
    ${takes.map(t => html`<div class="spread" key=${t.id}>
      <span class="stack" style="gap:0"><b>${nameOf(t)}${t.done ? '' : html` <span class="chip tiny tomato">unfinished</span>`}</b>
        <span class="small muted">${fmtDate(t.startedAt)} · starts at ${fmtClock(t.t0 || 0)} on the episode clock${t.endedAt ? ` · ${fmtClock(t.endedAt - t.startedAt)} long` : ''}</span></span>
      <span class="row tight">
        <button class="btn sm sun" disabled=${busy === t.id} onClick=${() => save(t)}><${Icon} name="download"/>${busy === t.id ? 'Reading…' : 'Save'}</button>
        <button class="btn sm ghost" onClick=${() => remove(t)} aria-label="Delete recording"><${Icon} name="trash"/></button>
      </span></div>`)}
  </div>`;
}
