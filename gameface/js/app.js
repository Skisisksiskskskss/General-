// App shell: top bar, routes, demo controls, sign-in gates.
import { html, useState, useEffect } from './lib/html.js';
import { useStore, store, meOf } from './store.js';
import { useRoute, href, go } from './router.js';
import { Icon, LogoFace } from './ui/icons.js';
import { Toasts, DialogHost, Face, toast, confirmBox } from './ui/kit.js';
import { safeStorage } from './data/local.js';
import { HomePage } from './pages/home.js';
import { CastPage, MemberPage } from './pages/cast.js';
import { MePage } from './pages/me.js';
import { EpisodesPage } from './pages/episodes.js';
import { EpisodePage } from './pages/episode.js';
import { PlanPage } from './pages/plan.js';
import { StandingsPage } from './pages/standings.js';
import { ShopPage } from './pages/shop.js';
import { RulesPage } from './pages/rules.js';
import { AdminPage } from './pages/admin.js';
import { SetupPage, JoinPage, SignInPage, PendingPage, BlockedPage } from './pages/access.js';
import { StudioPage } from './studio/studio.js';
import { StagePage } from './stage/stage.js';
import { WatchPage } from './demo/watch.js';

const NAV = [
  ['home', 'Home', 'home'], ['episodes', 'Episodes', 'clapper'], ['cast', 'Cast', 'cast'],
  ['standings', 'Standings', 'trophy'], ['shop', 'Shop', 'bag'], ['rules', 'Rules', 'book']
];

export function App() {
  const route = useRoute();
  const boot = useStore(s => s.boot);
  const error = useStore(s => s.error);

  useEffect(() => { window.scrollTo(0, 0); }, [route.name, route.arg]);

  // Pages that work before sign-in.
  if (route.name === 'setup') return html`<${Chrome} bare><${SetupPage}/></${Chrome}>`;
  if (route.name === 'join') return html`<${Chrome} bare><${JoinPage} payload=${route.arg}/></${Chrome}>`;

  if (boot === 'loading') return html`<div class="boot"><${LogoFace} size=${64}/></div>`;
  if (boot === 'error') return html`<${Chrome} bare><div class="wrap section"><div class="card pad-lg stack">
    <h2>Something went wrong while starting up</h2><p class="muted">${error}</p>
    <div class="row"><button class="btn sun" onClick=${() => location.reload()}><${Icon} name="refresh"/>Try again</button>
    <a class="btn" href="#setup"><${Icon} name="gear"/>Connection settings</a></div></div></div></${Chrome}>`;
  if (boot === 'signin') return html`<${Chrome} bare><${SignInPage}/></${Chrome}>`;
  if (boot === 'pending') return html`<${Chrome} bare><${PendingPage}/></${Chrome}>`;
  if (boot === 'blocked') return html`<${Chrome} bare><${BlockedPage}/></${Chrome}>`;

  if (route.name === 'stage') return html`<${StagePage} id=${route.arg} key=${route.arg}/><${Toasts}/>`;
  if (route.name === 'studio') return html`<${Chrome} studio><${StudioPage} id=${route.arg} key=${route.arg}/></${Chrome}>`;

  let page;
  // Pages for one episode or member are keyed by it, so moving straight from one
  // to another starts fresh instead of carrying over the last one's form state.
  switch (route.name) {
    case 'cast': page = html`<${CastPage}/>`; break;
    case 'member': page = html`<${MemberPage} uid=${route.arg} key=${route.arg}/>`; break;
    case 'me': page = html`<${MePage}/>`; break;
    case 'episodes': page = html`<${EpisodesPage}/>`; break;
    case 'ep': page = html`<${EpisodePage} id=${route.arg} key=${route.arg}/>`; break;
    case 'plan': page = html`<${PlanPage} id=${route.arg} key=${route.arg}/>`; break;
    case 'standings': page = html`<${StandingsPage}/>`; break;
    case 'shop': page = html`<${ShopPage}/>`; break;
    case 'rules': page = html`<${RulesPage}/>`; break;
    case 'admin': page = html`<${AdminPage}/>`; break;
    case 'watch': page = html`<${WatchPage} type=${route.arg} key=${route.arg}/>`; break;
    default: page = html`<${HomePage}/>`;
  }
  return html`<${Chrome} route=${route}>${page}</${Chrome}>`;
}

function Chrome({ children, bare, studio, route }) {
  const demo = useStore(s => s.demo);
  return html`
    ${bare ? html`<${BareTop}/>` : html`<${Topbar} route=${route} studio=${studio}/>`}
    <main class=${studio ? '' : 'page'} id="main">${children}</main>
    ${!bare && !studio ? html`<${Footer}/>` : null}
    ${!bare && !studio ? html`<${TabBar} route=${route}/>` : null}
    ${demo && !bare && route?.name !== 'watch' ? html`<${DemoBar} compact=${studio}/>` : null}
    <${Toasts}/><${DialogHost}/>`;
}

function BareTop() {
  return html`<header class="topbar"><div class="wrap"><a class="brand" href="#home"><${LogoFace}/><span class="brand-word">Gameface</span></a></div></header>`;
}

export function useTheme() {
  const ls = safeStorage('localStorage');
  const [theme, setTheme] = useState(() => { try { return (ls && ls.getItem('gf.theme')) || 'auto'; } catch { return 'auto'; } });
  const set = t => {
    setTheme(t);
    try { ls && ls.setItem('gf.theme', t); } catch { /* ignore */ }
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  };
  return [theme, set];
}

function Topbar({ route, studio }) {
  const s = useStore();
  const me = meOf(s);
  const [theme, setTheme] = useTheme();
  const name = route?.name || 'home';
  const active = n => name === n || (n === 'episodes' && (name === 'ep' || name === 'plan')) || (n === 'cast' && name === 'member');
  const isAdmin = me?.role === 'admin';
  const live = s.episodes.find(e => e.status === 'live');
  const nextTheme = theme === 'dark' ? 'light' : theme === 'light' ? 'auto' : 'dark';
  return html`<header class="topbar"><div class="wrap">
    <a class="brand" href="#home" aria-label="Gameface home"><${LogoFace}/><span class="brand-word">${s.show?.name || 'Gameface'}</span></a>
    ${studio ? null : html`<nav class="nav" aria-label="Main">
      ${NAV.map(([n, l]) => html`<a href=${href(n)} class=${active(n) ? 'on' : ''} aria-current=${active(n) ? 'page' : null}>${l}</a>`)}
    </nav>`}
    <div class="topbar-right">
      ${live && !studio ? html`<a class="chip live" href=${href('studio', live.id)}><span class="dot"></span>Live now</a>` : null}
      <button class="btn icon sm ghost" title=${'Theme: ' + theme} aria-label=${'Theme: ' + theme + '. Switch to ' + nextTheme}
        onClick=${() => setTheme(nextTheme)}><${Icon} name=${theme === 'dark' ? 'moon' : theme === 'light' ? 'sun' : 'smile'}/></button>
      ${isAdmin ? html`<a class="btn icon sm ghost" href="#admin" title="Show settings" aria-label="Show settings"><${Icon} name="gear"/></a>` : null}
      ${me ? html`<a class="me-btn" href="#me" title="Your profile and avatar"><${Face} m=${me} size=${40}/><span class="me-name" style="font-weight:900">${me.name}</span></a>` : null}
    </div>
  </div></header>`;
}

function TabBar({ route }) {
  const name = route?.name || 'home';
  const items = [['home', 'Home', 'home'], ['episodes', 'Episodes', 'clapper'], ['cast', 'Cast', 'cast'], ['standings', 'Table', 'trophy'], ['shop', 'Shop', 'bag']];
  return html`<nav class="tabbar" aria-label="Main">
    ${items.map(([n, l, ic]) => html`<a href=${href(n)} class=${name === n ? 'on' : ''}><${Icon} name=${ic}/>${l}</a>`)}
  </nav>`;
}

function Footer() {
  const show = useStore(s => s.show);
  const demo = useStore(s => s.demo);
  return html`<footer class="foot"><div class="wrap spread">
    <span>${show?.name || 'Gameface'} · members only${demo ? ' · demo data' : ''}</span>
    <span class="row"><a href="#rules">Rules</a><a href="#me">Your avatar</a>${demo ? html`<a href="#setup">Set up the real site</a>` : null}</span>
  </div></footer>`;
}

// Demo mode: switch which cast member you are, reset the data.
function DemoBar({ compact }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const me = meOf(s);
  const be = s.backend;
  if (!be || !be.demo) return null;
  return html`<div class=${'demo-flag' + (compact ? ' compact' : '')}>
    <div class="card" style="padding:8px 10px;display:flex;align-items:center;gap:8px;box-shadow:var(--shadow)">
      <span class="chip grape">DEMO</span>
      <button class="btn sm" onClick=${() => setOpen(!open)} aria-expanded=${open}>
        ${me ? html`<${Face} m=${me} size=${24}/>` : null}<span class="demo-who">Playing as ${me?.name || '…'}</span><${Icon} name=${open ? 'down' : 'up'}/></button>
    </div>
    ${open ? html`<div class="card pad" style="position:absolute;bottom:62px;left:0;width:290px;display:flex;flex-direction:column;gap:10px">
      <b>Switch seat</b>
      <p class="tiny muted">The demo has five pretend members. Pick who you are to see the site from their side (host, player, sit-out).</p>
      ${s.members.map(m => html`<button class=${'btn sm' + (me?.uid === m.uid ? ' sun' : '')} style="justify-content:flex-start"
        onClick=${() => { be.auth.setSeat(m.uid); setOpen(false); toast('You are now ' + m.name, 'info'); }}>
        <${Face} m=${m} size=${26}/>${m.name}${m.role === 'admin' ? html`<span class="chip tiny" style="margin-left:auto">admin</span>` : null}</button>`)}
      <div class="divider"></div>
      <button class="btn sm" onClick=${async () => {
        if (await confirmBox('Reset the demo?', 'All demo changes in this browser go back to the starting data.', 'Reset', true)) { await be.resetDemo(); toast('Demo reset', 'good'); go('home'); }
      }}><${Icon} name="refresh"/>Reset demo data</button>
      <a class="btn sm" href="#watch"><${Icon} name="monitor"/>Watch a bot show</a>
      <a class="btn sm" href="#setup"><${Icon} name="sparkle"/>Set up the real site</a>
    </div>` : null}
  </div>`;
}
