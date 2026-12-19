// Getting in: connect the site to Firebase (setup), join with an invite link, sign in,
// wait for the admin's OK.
import { html, useState, useEffect } from '../lib/html.js';
import { useStore } from '../store.js';
import { Icon, LogoFace } from '../ui/icons.js';
import { Notice, toast, Field } from '../ui/kit.js';
import { Avatar } from '../avatar/anim.js';
import { PRESETS } from '../avatar/schema.js';
import { readConfig, saveConfig, clearConfig, detectEnv, capabilities } from '../env.js';
import { copyText, bytesFromB64 } from '../lib/util.js';
import { inviteLink } from './admin.js';
import { safeStorage } from '../data/local.js';

const KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];

// Accepts the JSON or the JavaScript snippet the Firebase console shows.
export function parseConfig(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  try { const j = JSON.parse(t); if (j.apiKey && j.projectId) return j; } catch { /* not JSON */ }
  const out = {};
  for (const k of KEYS) {
    const m = t.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`));
    if (m) out[k] = m[1];
  }
  return out.apiKey && out.projectId && out.appId ? out : null;
}

function reloadInto(mode) {
  const ls = safeStorage('localStorage');
  try { if (mode === 'demo') ls && ls.setItem('gf.mode', 'demo'); else ls && ls.removeItem('gf.mode'); } catch { /* ignore */ }
  const url = location.pathname + (mode === 'demo' ? '?demo' : '') + '#home';
  location.href = url;
  setTimeout(() => location.reload(), 50);
}

function Shell({ children, wide }) {
  const [face] = useState(() => PRESETS[Math.floor(Math.random() * PRESETS.length)]);
  return html`<div class="access-bg"><div class="sunburst"></div>
    <div class="wrap section" style=${`max-width:${wide ? 980 : 720}px;position:relative`}>
      <div class="access-mascot"><${Avatar} cfg=${face.avatar} uid=${'mascot-' + face.name} size=${150}/></div>
      <div class="card pad-lg stack">${children}</div>
    </div></div>`;
}

export function SignInPage() {
  const s = useStore();
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { await s.backend.auth.signIn(); }
    catch (e) {
      const code = e.code || '';
      toast(/unauthorized-domain/.test(code) ? "This website's address isn't on the Firebase project's list of authorized domains yet (see the setup guide)." : 'Sign-in failed: ' + (e.message || code), 'bad', 8000);
    }
    setBusy(false);
  }
  return html`<${Shell}>
    <div class="row"><${LogoFace} size=${56}/><h1 style="margin:0">${s.show?.name || 'Gameface'}</h1></div>
    <p style="font-size:18px;margin:0">Members only. Sign in with the Google account you gave the admin.</p>
    <button class="btn xl primary" disabled=${busy} onClick=${go} style="align-self:flex-start"><${Icon} name="google" size=${28}/>${busy ? 'Opening Google…' : 'Sign in with Google'}</button>
    <p class="small muted" style="margin:0">New here? After you sign in, the admin gets a request and lets you in. Your name and email are only visible to the five of you.</p>
    <div class="divider"></div>
    <div class="row tight small"><a href="?demo#home">Look around the demo instead</a><span class="muted">·</span><a href="#setup">Connection settings</a></div>
  </${Shell}>`;
}

export function PendingPage() {
  const s = useStore();
  const user = s.user;
  return html`<${Shell}>
    <span class="chip sun" style="align-self:flex-start"><${Icon} name="timer"/>Almost there</span>
    <h1 style="margin:0">Waiting for the admin</h1>
    <p style="font-size:18px;margin:0">You're signed in${user?.email ? html` as <b>${user.email}</b>` : ''}. The admin needs to let you in from Settings → Members. This page opens by itself the moment they do.</p>
    <${Notice} icon="info">Wrong account? Sign out and pick the one you gave the admin.</${Notice}>
    <div class="row"><button class="btn" onClick=${() => s.backend.auth.signOut()}><${Icon} name="logout"/>Sign out</button>
      <a class="btn ghost" href="?demo#home">Try the demo meanwhile</a></div>
  </${Shell}>`;
}

export function BlockedPage() {
  const s = useStore();
  return html`<${Shell}>
    <h1 style="margin:0">No access</h1>
    <p style="font-size:18px;margin:0">This account doesn't have access to the show right now. If that's a mistake, ask the admin.</p>
    <button class="btn" onClick=${() => s.backend.auth.signOut()} style="align-self:flex-start"><${Icon} name="logout"/>Sign out</button>
  </${Shell}>`;
}

export function JoinPage({ payload }) {
  let config = null;
  try {
    const b64 = String(payload || '').replace(/-/g, '+').replace(/_/g, '/');
    config = JSON.parse(new TextDecoder().decode(bytesFromB64(b64 + '==='.slice((b64.length + 3) % 4))));
  } catch { config = null; }
  const ok = config && config.apiKey && config.projectId;
  return html`<${Shell}>
    ${ok ? html`
      <span class="chip grape" style="align-self:flex-start"><${Icon} name="sparkle"/>You're invited</span>
      <h1 style="margin:0">Join the show</h1>
      <p style="font-size:18px;margin:0">This link connects your browser to the show's private site. Next you'll sign in with Google, and the admin lets you in.</p>
      <button class="btn xl primary" style="align-self:flex-start" onClick=${() => { saveConfig(config); reloadInto('real'); }}><${Icon} name="door" size=${28}/>Continue</button>
      <p class="small muted" style="margin:0">Use Chrome or Edge on a computer for recording. Phones are fine for checking scores.</p>`
    : html`<h1 style="margin:0">That invite link is broken</h1><p>Ask for a fresh one: the admin can copy it from Settings → Members.</p>`}
  </${Shell}>`;
}

export function SetupPage() {
  const env = detectEnv();
  const current = readConfig();
  const [text, setText] = useState('');
  const [rules, setRules] = useState('');
  const parsed = parseConfig(text);
  const framed = capabilities().framed;
  useEffect(() => { fetch('firestore.rules').then(r => (r.ok ? r.text() : '')).then(setRules).catch(() => setRules('')); }, []);
  const copyRules = () => copyText(rules).then(() => toast('Rules copied', 'good'), () => toast('Copy failed', 'bad'));

  if (current && env.mode === 'firebase') return html`<${Shell} wide>
    <span class="chip mint" style="align-self:flex-start"><${Icon} name="check"/>Connected</span>
    <h1 style="margin:0">This browser uses the real site</h1>
    <p style="margin:0">Firebase project <b>${current.config.projectId}</b>${current.from === 'file' ? ' (set in config.js for everyone)' : ' (saved in this browser)'}.</p>
    <div class="row">
      <a class="btn primary" href="#home"><${Icon} name="home"/>Open the site</a>
      <button class="btn" onClick=${() => copyText(inviteLink(current.config)).then(() => toast('Invite link copied', 'good'))}><${Icon} name="link"/>Copy invite link</button>
      ${current.from === 'browser' ? html`<button class="btn ghost" onClick=${() => { clearConfig(); reloadInto('demo'); }}><${Icon} name="x"/>Disconnect this browser</button>` : null}
    </div>
    <a class="small" href="?demo#home">Open the demo in this browser</a>
  </${Shell}>`;

  return html`<${Shell} wide>
    <span class="chip sun" style="align-self:flex-start"><${Icon} name="wand"/>One-time setup · about 15 minutes</span>
    <h1 style="margin:0">Make it real</h1>
    <p style="font-size:18px;margin:0">The demo lives in your browser. To share the site with the other four, connect it to a free Firebase project (Google's app backend). One person does this once.</p>
    ${framed ? html`<${Notice} kind="warn" icon="info">This is a preview inside Claude, and previews can't sign in, reach Firebase, use microphones or connect people. Put the site online first (GitHub Pages or Firebase Hosting, both free; <b>SETUP.md</b> in the code walks through it), then do these steps there.</${Notice}>` : null}
    <ol class="setup-steps">
      <li><b>Create a project.</b> Go to <a href="https://console.firebase.google.com" target="_blank" rel="noopener">console.firebase.google.com</a>, add a project (call it anything, Analytics off). The free Spark plan is plenty.</li>
      <li><b>Turn on Google sign-in.</b> Build → Authentication → Get started → Sign-in method → Google → Enable.</li>
      <li><b>Create the database.</b> Build → Firestore Database → Create database → production mode → any location near you.</li>
      <li><b>Paste the security rules.</b> In Firestore → Rules, replace everything with these and Publish. They make sure only approved members see anything, and only the host sees their secret word.
        <div class="row tight" style="margin-top:6px"><button class="btn sm" disabled=${!rules} onClick=${copyRules}><${Icon} name="copy"/>Copy the rules</button>
          ${!rules ? html`<span class="small muted">They're in the firestore.rules file next to index.html.</span>` : null}</div></li>
      <li><b>Allow your website's address.</b> Authentication → Settings → Authorized domains → add the domain where this site lives (for GitHub Pages: <code>yourname.github.io</code>).</li>
      <li><b>Register the web app.</b> Project settings (gear) → Your apps → the <code>${'</>'}</code> button → any nickname, no hosting. Copy the <code>firebaseConfig</code> it shows and paste it here:</li>
    </ol>
    <${Field} label="Firebase config"><textarea value=${text} onInput=${e => setText(e.target.value)} placeholder=${'const firebaseConfig = {\n  apiKey: "…",\n  authDomain: "…",\n  projectId: "…",\n  appId: "…"\n};'} style="min-height:150px;font-family:ui-monospace,monospace;font-size:13px"></textarea></${Field}>
    ${text && !parsed ? html`<${Notice} kind="warn" icon="alert">That doesn't look complete yet. It needs at least apiKey, projectId and appId.</${Notice}>` : null}
    ${parsed ? html`<${Notice} icon="check">Found project <b>${parsed.projectId}</b>.</${Notice}>` : null}
    <div class="row">
      <button class="btn xl primary" disabled=${!parsed || framed} onClick=${() => { saveConfig(parsed); reloadInto('real'); }}><${Icon} name="door" size=${28}/>Connect & sign in</button>
    </div>
    <p class="small muted" style="margin:0">The first person to sign in becomes the admin. Then copy the invite link from Settings → Members and send it to the others. Want everyone to connect automatically without an invite link? Put the config in <code>config.js</code> (see SETUP.md).</p>
    <div class="divider"></div>
    <a class="small" href="?demo#home">Back to the demo</a>
  </${Shell}>`;
}
