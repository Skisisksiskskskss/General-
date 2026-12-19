// Show settings (admin only): the show, members, hosting order, shop, voice, data.
import { html, useState, useEffect } from '../lib/html.js';
import { useStore, meOf } from '../store.js';
import { Icon, Coin } from '../ui/icons.js';
import { Face, Field, Toggle, Seg, Tabs, Stepper, Notice, toast, confirmBox } from '../ui/kit.js';
import { href } from '../router.js';
import { withDefaults, DEFAULT_SHOW, nextHost, GAME_NAMES } from '../data/rules.js';
import { PageHead } from './common.js';
import { clone, copyText, downloadText, b64FromBytes, uid as newId, fmtDate } from '../lib/util.js';
import { capabilities } from '../env.js';

const CURRENCY_IDEAS = [['Tokens', 'Token'], ['Chips', 'Chip'], ['Stars', 'Star'], ['Bucks', 'Buck'], ['Faces', 'Face'], ['Gems', 'Gem'], ['Gold', 'Gold'], ['Bits', 'Bit']];

export function inviteLink(config) {
  const json = JSON.stringify({ apiKey: config.apiKey, authDomain: config.authDomain, projectId: config.projectId, appId: config.appId, storageBucket: config.storageBucket || '', messagingSenderId: config.messagingSenderId || '' });
  const code = b64FromBytes(new TextEncoder().encode(json)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return location.origin + location.pathname + '#join-' + code;
}

export function AdminPage() {
  const s = useStore();
  const me = meOf(s);
  const [tab, setTab] = useState('show');
  if (!me || me.role !== 'admin') return html`<div class="wrap section"><${Notice} icon="lock">Only the show's admin can change settings.</${Notice}></div>`;
  return html`<${PageHead} title="Settings" color="ink" icon="gear" sub="Show rules, members, hosting order and the shop. Changes apply to everyone right away."/>
  <div class="wrap section stack loose">
    <${Tabs} value=${tab} onChange=${setTab} options=${[['show', 'Show', 'sliders'], ['members', 'Members', 'cast'], ['rotation', 'Hosting order', 'swap'], ['shop', 'Shop', 'bag'], ['voice', 'Voice', 'headphones'], ['data', 'Data', 'download']]}/>
    ${tab === 'show' ? html`<${ShowTab} s=${s}/>` : null}
    ${tab === 'members' ? html`<${MembersTab} s=${s} me=${me}/>` : null}
    ${tab === 'rotation' ? html`<${RotationTab} s=${s}/>` : null}
    ${tab === 'shop' ? html`<${ShopTab} s=${s}/>` : null}
    ${tab === 'voice' ? html`<${VoiceTab} s=${s}/>` : null}
    ${tab === 'data' ? html`<${DataTab} s=${s}/>` : null}
  </div>`;
}

function useDraft(source) {
  const [d, setD] = useState(() => clone(source));
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setD(clone(source)); }, [JSON.stringify(source)]);
  const set = (k, v) => { setD(x => ({ ...x, [k]: v })); setDirty(true); };
  return [d, set, dirty, setDirty, setD];
}

function SaveBar({ dirty, onSave, onReset }) {
  return html`<div class="row save-bar">
    <button class="btn primary" disabled=${!dirty} onClick=${onSave}><${Icon} name="check"/>Save changes</button>
    ${dirty ? html`<button class="btn ghost" onClick=${onReset}>Undo</button><span class="small muted">Unsaved changes</span>` : html`<span class="small muted">All saved</span>`}
  </div>`;
}

function ShowTab({ s }) {
  const show = withDefaults(s.show);
  const [d, set, dirty, setDirty, setD] = useDraft({
    name: show.name, currency: show.currency, currencyOne: show.currencyOne, winnerPayout: show.winnerPayout, runnerUpPayout: show.runnerUpPayout,
    tiePolicy: show.tiePolicy, secretBonus: show.secretBonus, purchaseCap: show.purchaseCap, seasonLength: show.seasonLength, autoApprove: show.autoApprove
  });
  async function save() {
    if (!d.name.trim() || !d.currency.trim()) return toast('The show and the currency need names', 'bad');
    await s.backend.saveShow({ ...d, name: d.name.trim(), currency: d.currency.trim(), currencyOne: (d.currencyOne || d.currency).trim() });
    setDirty(false);
    toast('Settings saved', 'good');
  }
  return html`<div class="grid cols-2">
    <div class="card pad-lg stack">
      <h2>The show</h2>
      <${Field} label="Show name"><input value=${d.name} maxlength="30" onInput=${e => set('name', e.target.value)}/></${Field}>
      <div class="grid cols-2">
        <${Field} label="Currency (plural)"><input value=${d.currency} maxlength="16" onInput=${e => set('currency', e.target.value)}/></${Field}>
        <${Field} label="One of them"><input value=${d.currencyOne} maxlength="16" onInput=${e => set('currencyOne', e.target.value)}/></${Field}>
      </div>
      <div class="row tight" style="flex-wrap:wrap"><span class="small muted">Ideas:</span>${CURRENCY_IDEAS.map(([p, o]) => html`<button class="btn sm" key=${p} onClick=${() => { set('currency', p); set('currencyOne', o); }}><${Coin} size=${16}/>${p}</button>`)}</div>
      <${Field} label="Season length" hint="The last episode of each season is the finale. Seasons reset the standings, never the wallets.">
        <${Stepper} value=${d.seasonLength} min=${3} max=${30} onChange=${v => set('seasonLength', v)}/></${Field}>
    </div>
    <div class="card pad-lg stack">
      <h2>Winning & spending</h2>
      <div class="grid cols-2">
        <${Field} label=${`Winner gets (${d.currency})`}><${Stepper} value=${d.winnerPayout} min=${0} max=${20} onChange=${v => set('winnerPayout', v)}/></${Field}>
        <${Field} label="Second place gets"><${Stepper} value=${d.runnerUpPayout} min=${0} max=${20} onChange=${v => set('runnerUpPayout', v)}/></${Field}>
      </div>
      <${Field} label="Ties"><${Seg} value=${d.tiePolicy} onChange=${v => set('tiePolicy', v)} options=${[['all', 'Everyone tied gets the full payout'], ['split', 'Split it']]}/></${Field}>
      <div class="grid cols-2">
        <${Field} label="Secret word bonus (points)"><${Stepper} value=${d.secretBonus} min=${0} max=${5} onChange=${v => set('secretBonus', v)}/></${Field}>
        <${Field} label="Purchases per episode"><${Stepper} value=${d.purchaseCap} min=${0} max=${10} onChange=${v => set('purchaseCap', v)}/></${Field}>
      </div>
      <${Toggle} checked=${d.autoApprove} onChange=${v => set('autoApprove', v)} label="Purchases go through without the host's OK"/>
    </div>
    <div style="grid-column:1/-1"><${SaveBar} dirty=${dirty} onSave=${save} onReset=${() => { setDirty(false); setD(clone(d)); location.reload(); }}/></div>
  </div>`;
}

function MembersTab({ s, me }) {
  const show = withDefaults(s.show);
  const pending = s.members.filter(m => m.status === 'pending');
  const active = s.members.filter(m => m.status === 'member');
  const blocked = s.members.filter(m => m.status === 'blocked');
  const fb = s.backend?.kind === 'firebase';
  async function approve(m) {
    await s.backend.saveMember(m.uid, { status: 'member' });
    if (!show.rotation.includes(m.uid)) await s.backend.saveShow({ rotation: [...show.rotation, m.uid] });
    toast(`${m.name} is in! They're at the end of the hosting order.`, 'good');
  }
  async function block(m) {
    if (!(await confirmBox(`Remove ${m.name}'s access?`, 'They keep their history but can no longer open the site. You can let them back in later.', 'Remove access', true))) return;
    await s.backend.saveMember(m.uid, { status: 'blocked' });
    await s.backend.saveShow({ rotation: show.rotation.filter(u => u !== m.uid) });
  }
  async function role(m, r) { await s.backend.saveMember(m.uid, { role: r }); toast(r === 'admin' ? `${m.name} can now change settings` : `${m.name} is a regular member again`, 'good'); }
  async function forget(m) {
    if (!(await confirmBox(`Delete ${m.name} for good?`, 'Their member record is deleted. Past episodes still mention their ID.', 'Delete', true))) return;
    await s.backend.removeMember(m.uid);
  }
  function copyInvite() {
    copyText(inviteLink(s.backend.config)).then(() => toast('Invite link copied. Send it to the others.', 'good'), () => toast('Copy failed', 'bad'));
  }
  return html`<div class="stack loose">
    <div class="card pad-lg stack">
      <div class="spread"><h2 style="margin:0">Invite the others</h2>${fb ? html`<button class="btn sun" onClick=${copyInvite}><${Icon} name="link"/>Copy invite link</button>` : null}</div>
      ${fb ? html`<p class="small muted" style="margin:0">The link connects their browser to this show. They sign in with Google, then show up below as waiting until you let them in. Nobody gets in without your OK, even with the link.</p>`
        : html`<${Notice} icon="info">This is the demo, so there's nobody to invite. On the real site (see <a href="#setup">setup</a>) this button copies an invite link.</${Notice}>`}
    </div>
    ${pending.length ? html`<div class="card pad-lg stack">
      <h2 style="margin:0">Waiting for you <span class="chip sun">${pending.length}</span></h2>
      ${pending.map(m => html`<div class="member-row" key=${m.uid}><${Face} m=${m} size=${44}/>
        <div class="stack" style="gap:0"><b>${m.name}</b><span class="small muted">${m.email || 'no email'} · asked ${fmtDate(m.joinedAt)}</span></div>
        <div class="row tight"><button class="btn sm mint" onClick=${() => approve(m)}><${Icon} name="check"/>Let them in</button><button class="btn sm" onClick=${() => block(m)}>Not them</button></div></div>`)}
    </div>` : null}
    <div class="card pad-lg stack">
      <h2 style="margin:0">Members <span class="chip">${active.length}</span></h2>
      ${active.length > 5 ? html`<${Notice} kind="warn" icon="alert">The show is built for five. More works, but rotation and sit-outs assume five.</${Notice}>` : null}
      ${active.map(m => html`<div class="member-row" key=${m.uid}><${Face} m=${m} size=${44}/>
        <div class="stack" style="gap:0"><b>${m.name}${m.uid === me.uid ? ' (you)' : ''}</b><span class="small muted">${m.role === 'admin' ? 'Admin' : 'Member'}${m.email ? ' · ' + m.email : ''}</span></div>
        <div class="row tight">
          <a class="btn sm ghost" href=${href('member', m.uid)}>Profile</a>
          ${m.uid !== me.uid ? html`${m.role === 'admin' ? html`<button class="btn sm" onClick=${() => role(m, 'member')}>Remove admin</button>` : html`<button class="btn sm" onClick=${() => role(m, 'admin')}>Make admin</button>`}
            <button class="btn sm ghost" onClick=${() => block(m)}><${Icon} name="x"/>Remove</button>` : null}
        </div></div>`)}
    </div>
    ${blocked.length ? html`<div class="card pad-lg stack">
      <h2 style="margin:0">No access</h2>
      ${blocked.map(m => html`<div class="member-row" key=${m.uid}><${Face} m=${m} size=${40}/><div class="stack" style="gap:0"><b>${m.name}</b><span class="small muted">${m.email || ''}</span></div>
        <div class="row tight"><button class="btn sm" onClick=${() => approve(m)}>Let back in</button><button class="btn sm ghost" onClick=${() => forget(m)}><${Icon} name="trash"/>Delete</button></div></div>`)}
    </div>` : null}
  </div>`;
}

function RotationTab({ s }) {
  const show = withDefaults(s.show);
  const active = s.members.filter(m => m.status === 'member');
  const base = [...show.rotation.filter(u => active.some(m => m.uid === u)), ...active.map(m => m.uid).filter(u => !show.rotation.includes(u))];
  const [order, setOrder] = useState(base);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setOrder(base); }, [base.join()]);
  const map = Object.fromEntries(s.members.map(m => [m.uid, m]));
  const move = (i, d) => { const o = order.slice(); const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; setOrder(o); setDirty(true); };
  const next = nextHost({ ...show, rotation: order }, s.episodes, s.members);
  async function save() { await s.backend.saveShow({ rotation: order }); setDirty(false); toast('Hosting order saved', 'good'); }
  return html`<div class="grid cols-2">
    <div class="card pad-lg stack">
      <h2 style="margin:0">Hosting order</h2>
      <p class="small muted" style="margin:0">Hosting goes down this list and wraps around. The next host is whoever comes after the last episode's host.</p>
      <ol class="order-list">${order.map((u, i) => html`<li key=${u} class=${u === next ? 'next' : ''}>
        <span class="n">${i + 1}</span><${Face} m=${map[u]} size=${40}/><b>${map[u]?.name}</b>${u === next ? html`<span class="chip sun tiny">hosts next</span>` : null}
        <span class="row tight" style="margin-left:auto"><button class="btn sm icon" aria-label="Move up" disabled=${i === 0} onClick=${() => move(i, -1)}><${Icon} name="up"/></button>
          <button class="btn sm icon" aria-label="Move down" disabled=${i === order.length - 1} onClick=${() => move(i, 1)}><${Icon} name="down"/></button></span></li>`)}</ol>
      <${SaveBar} dirty=${dirty} onSave=${save} onReset=${() => { setOrder(base); setDirty(false); }}/>
    </div>
    <div class="card pad-lg stack">
      <h2 style="margin:0">Sit-outs</h2>
      <p class="small" style="margin:0">With five of you, one person sits out each episode. The host picks who when planning; the planner suggests whoever sat out least recently, so it evens out over a season.</p>
      <p class="small muted" style="margin:0">Need to skip someone's turn? Move them down the list, or as admin, pick a different host in the planner.</p>
    </div>
  </div>`;
}

function ShopTab({ s }) {
  const show = withDefaults(s.show);
  const [items, setItems] = useState(clone(show.shop));
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setItems(clone(show.shop)); }, [JSON.stringify(show.shop)]);
  const upd = (i, k, v) => { setItems(list => list.map((it, j) => (j === i ? { ...it, [k]: v } : it))); setDirty(true); };
  const builtin = id => DEFAULT_SHOP_IDS.includes(id);
  async function save() {
    const clean = items.filter(it => it.name.trim()).map(it => ({ ...it, name: it.name.trim(), cost: Math.max(0, Number(it.cost) || 0), desc: (it.desc || '').trim() }));
    await s.backend.saveShow({ shop: clean });
    setDirty(false);
    toast('Shop saved', 'good');
  }
  return html`<div class="stack">
    <p class="muted" style="margin:0">Steal, Double Up and Shield have their effects built in. Reroll and Curse work in Letter Clues. Items you add here are "announce" items: buying one puts a banner on stage and the host makes it happen.</p>
    <div class="grid cols-2">${items.map((it, i) => html`<div class="card pad stack tight" key=${it.id}>
      <div class="row tight"><span class="item-ic" style="width:44px;height:44px"><${Icon} name=${it.icon || 'gift'}/></span>
        <input value=${it.name} onInput=${e => upd(i, 'name', e.target.value)} style="flex:1;font-weight:900" aria-label="Item name"/>
        <span class="row tight"><${Coin} size=${18}/><input type="number" min="0" value=${it.cost} onInput=${e => upd(i, 'cost', e.target.value)} style="width:70px" aria-label="Cost"/></span></div>
      <textarea value=${it.desc} onInput=${e => upd(i, 'desc', e.target.value)} style="min-height:60px" aria-label="Description"></textarea>
      <div class="row tight" style="flex-wrap:wrap">
        <${Toggle} checked=${!!it.target} onChange=${v => upd(i, 'target', v)} label="Needs a target"/>
        <select value=${it.game || ''} onChange=${e => upd(i, 'game', e.target.value || null)} style="width:auto" aria-label="Which games">
          <option value="">Any game</option>${Object.entries(GAME_NAMES).map(([k, n]) => html`<option value=${k}>${n} only</option>`)}</select>
        ${builtin(it.id) ? html`<span class="chip tiny mint">built-in effect</span>` : html`<button class="btn sm ghost" style="margin-left:auto" onClick=${() => { setItems(items.filter((_, j) => j !== i)); setDirty(true); }}><${Icon} name="trash"/>Remove</button>`}
      </div></div>`)}
      <button class="card pad add-card" onClick=${() => { setItems([...items, { id: 'x' + newId(5), name: 'New item', cost: 1, icon: 'gift', desc: 'What it does.' }]); setDirty(true); }}><${Icon} name="plus" size=${30}/><b>Add an item</b></button>
    </div>
    <div class="row"><${SaveBar} dirty=${dirty} onSave=${save} onReset=${() => { setItems(clone(show.shop)); setDirty(false); }}/>
      <button class="btn ghost" onClick=${async () => { if (await confirmBox('Reset the shop?', 'Puts back the five standard items with their standard prices.', 'Reset')) { setItems(clone(DEFAULT_SHOW.shop)); setDirty(true); } }}>Back to the standard shop</button></div>
  </div>`;
}
const DEFAULT_SHOP_IDS = ['steal', 'double', 'shield', 'reroll', 'curse'];

function VoiceTab({ s }) {
  const show = withDefaults(s.show);
  const [t, setT] = useState(clone(show.turn));
  const [dirty, setDirty] = useState(false);
  const set = (k, v) => { setT(x => ({ ...x, [k]: v })); setDirty(true); };
  async function save() { await s.backend.saveShow({ turn: t }); setDirty(false); toast('Voice settings saved. Rejoin the studio to use them.', 'good'); }
  return html`<div class="grid cols-2">
    <div class="card pad-lg stack">
      <h2 style="margin:0">How voice works</h2>
      <p class="small" style="margin:0">Voice goes straight between your five computers (WebRTC), not through a server, so it's free and the audio stays private. Each person also records their own mic locally in full quality.</p>
      <p class="small" style="margin:0">On most home internet that just works. If someone can never hear the others (some school, work or mobile networks block direct connections), add a TURN relay here. Free and cheap ones exist (for example Metered or Twilio).</p>
    </div>
    <div class="card pad-lg stack">
      <h2 style="margin:0">TURN relay (optional)</h2>
      <${Field} label="TURN address(es)" hint="Comma-separated, like turn:relay.example.com:3478"><input value=${t.urls} onInput=${e => set('urls', e.target.value)} placeholder="turn:…"/></${Field}>
      <div class="grid cols-2">
        <${Field} label="Username"><input value=${t.username} onInput=${e => set('username', e.target.value)} autocomplete="off"/></${Field}>
        <${Field} label="Password"><input type="password" value=${t.credential} onInput=${e => set('credential', e.target.value)} autocomplete="new-password"/></${Field}>
      </div>
      <p class="tiny muted" style="margin:0">Members can read this (their browsers need it to connect). Use a relay account made just for the show.</p>
      <${SaveBar} dirty=${dirty} onSave=${save} onReset=${() => { setT(clone(show.turn)); setDirty(false); }}/>
    </div>
  </div>`;
}

function DataTab({ s }) {
  const [text, setText] = useState('');
  const framed = capabilities().framed;
  async function exp(kind) {
    const dump = await s.backend.exportAll();
    const json = JSON.stringify(dump, null, 1);
    if (kind === 'copy') copyText(json).then(() => toast('Backup copied', 'good'), () => toast('Copy failed', 'bad'));
    else downloadText(`${(s.show?.name || 'gameface').replace(/\W+/g, '-')}-backup-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
  }
  async function imp() {
    let dump;
    try { dump = JSON.parse(text); } catch { return toast("That doesn't look like a backup file", 'bad'); }
    if (!(await confirmBox('Restore this backup?', 'Episodes, wallets and settings from the backup are written over what is here now.', 'Restore', true))) return;
    try { await s.backend.importAll(dump); setText(''); toast('Backup restored', 'good'); } catch (e) { toast(e.message || 'Restore failed', 'bad'); }
  }
  return html`<div class="grid cols-2">
    <div class="card pad-lg stack">
      <h2 style="margin:0">Back up</h2>
      <p class="small muted" style="margin:0">Everything except secret words and game content: settings, members, episodes, timelines and wallets.</p>
      <div class="row"><button class="btn sun" onClick=${() => exp('copy')}><${Icon} name="copy"/>Copy backup</button>
        ${!framed ? html`<button class="btn" onClick=${() => exp('file')}><${Icon} name="download"/>Download backup</button>` : null}</div>
    </div>
    <div class="card pad-lg stack">
      <h2 style="margin:0">Restore</h2>
      <textarea value=${text} onInput=${e => setText(e.target.value)} placeholder="Paste a backup here" style="min-height:120px;font-family:ui-monospace,monospace;font-size:13px"></textarea>
      <button class="btn" disabled=${!text.trim()} onClick=${imp} style="align-self:flex-start"><${Icon} name="upload"/>Restore</button>
      ${s.demo ? html`<p class="tiny muted" style="margin:0">Tip: you can move your demo data into the real site with a backup and restore.</p>` : null}
    </div>
  </div>`;
}
