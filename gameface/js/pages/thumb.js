// Thumbnail maker for finished episodes: a 1280×720 picture (the size YouTube
// asks for) drawn on a canvas from the cast's own avatars. It all happens in
// the browser; the result is saved as a PNG.
import { html, useState, useEffect, useRef } from '../lib/html.js';
import { avatarSVG } from '../avatar/render.js';
import { winnersOf, GAME_NAMES } from '../data/rules.js';
import { Icon } from '../ui/icons.js';
import { Tabs, Toggle, toast } from '../ui/kit.js';
import { capabilities } from '../env.js';
import { downloadBlob, safeFile } from '../lib/util.js';

export const THUMB_W = 1280, THUMB_H = 720;
const W = THUMB_W, H = THUMB_H;
const INK = '#25122F', SUN = '#FFC83A';
export const THUMB_COLORS = [
  ['#FFC83A', 'Sun'], ['#43B4FF', 'Sky'], ['#FF5B3B', 'Tomato'], ['#FF73B9', 'Pink'],
  ['#2FD199', 'Mint'], ['#8E63F0', 'Grape'], ['#FF8A2A', 'Orange'], ['#25122F', 'Night']
];
const GAME_HEX = { letters: '#FFC83A', trivia: '#43B4FF', drawing: '#FF73B9', debate: '#2FD199', freestyle: '#8E63F0' };
// The other side of a Versus split, for each background.
const RIVAL = { '#FFC83A': '#8E63F0', '#43B4FF': '#FF5B3B', '#FF5B3B': '#43B4FF', '#FF73B9': '#2FD199',
  '#2FD199': '#FF73B9', '#8E63F0': '#FFC83A', '#FF8A2A': '#43B4FF', '#25122F': '#FF5B3B' };
const FONT = '"Lilita One","Baloo 2","Arial Rounded MT Bold","Trebuchet MS",sans-serif';
// A roomier box than the avatar's own, so tall hats and capes are not cut off.
const VB = [-40, -70, 280, 340];
const FEET = (243 - VB[1]) / VB[3];   // where the feet sit, as a share of the box height
const HEAD = (-14 - VB[1]) / VB[3];   // where a plain head starts

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isDark(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 110;
}
const isWarm = hex => ['#FFC83A', '#FF8A2A'].includes(String(hex).toUpperCase());

async function fontsReady() {
  if (!document.fonts?.load) return;
  try {
    await Promise.race([document.fonts.load(`400 100px ${FONT}`), new Promise(r => setTimeout(r, 2500))]);
  } catch { /* the fallback fonts are fine */ }
}

// ---------- avatars ----------
function withMood(a, mood) {
  const cfg = a || {};
  if (mood === 'win') return { ...cfg, mouth: 'open', brows: ['angry', 'arched', 'bushy', 'flat'].includes(cfg.brows) ? cfg.brows : 'arched' };
  if (mood === 'shock') return { ...cfg, mouth: 'o', brows: 'worried' };
  return cfg;
}

function loadAvatar(cfg, mood, h) {
  const w = Math.round(h * VB[2] / VB[3]);
  const svg = avatarSVG(withMood(cfg, mood))
    .replace(/<ellipse class="av-shadow"[^>]*\/>/, '')
    .replace(/viewBox="[^"]*"/, `viewBox="${VB.join(' ')}"`)
    .replace('<svg ', `<svg width="${w}" height="${Math.round(h)}" `);
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('An avatar could not be drawn')); };
    img.src = url;
  });
}

function silhouette(img, pad, color) {
  const c = document.createElement('canvas');
  c.width = img.width + pad * 2; c.height = img.height + pad * 2;
  const x = c.getContext('2d');
  x.drawImage(img, pad, pad);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

function ring(ctx, sil, r, steps = 32) {
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    ctx.drawImage(sil, Math.cos(t) * r, Math.sin(t) * r);
  }
  ctx.drawImage(sil, 0, 0);
}

// The avatar as a sticker: a thick white border inside a thin ink one.
function cutout(img) {
  const white = Math.max(5, Math.round(img.height / 50)), ink = Math.max(3, Math.round(img.height / 120));
  const pad = white + ink + 2;
  const c = document.createElement('canvas');
  c.width = img.width + pad * 2; c.height = img.height + pad * 2;
  const x = c.getContext('2d');
  ring(x, silhouette(img, pad, INK), white + ink);
  ring(x, silhouette(img, pad, '#FFFFFF'), white);
  x.drawImage(img, pad, pad);
  return { c, pad, h: img.height };
}

function drawPerson(ctx, cut, cx, feetY, tilt = 0) {
  ctx.save();
  ctx.translate(cx, feetY);
  ctx.rotate(tilt);
  ctx.shadowColor = 'rgba(37,18,47,.5)';
  ctx.shadowOffsetX = Math.round(cut.h / 55);
  ctx.shadowOffsetY = Math.round(cut.h / 55);
  ctx.drawImage(cut.c, -cut.c.width / 2, -FEET * cut.h - cut.pad);
  ctx.restore();
}

// ---------- paint ----------
function backdrop(ctx, color, fx, fy, R) {
  const dark = isDark(color);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(R() * Math.PI);
  ctx.fillStyle = dark ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.2)';
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 1900, a, a + Math.PI / n); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  const glow = ctx.createRadialGradient(fx, fy, 0, fx, fy, 560);
  glow.addColorStop(0, dark ? 'rgba(255,200,58,.3)' : 'rgba(255,255,255,.5)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  halftone(ctx, fx > W / 2 ? 0 : W, H, dark);
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
  v.addColorStop(0, 'rgba(37,18,47,0)');
  v.addColorStop(1, 'rgba(37,18,47,.36)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

function halftone(ctx, ox, oy, dark) {
  ctx.fillStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(37,18,47,.12)';
  for (let y = 10, row = 0; y < H + 20; y += 24, row++) {
    for (let x = row % 2 ? 12 : 0; x < W + 20; x += 24) {
      const r = 8.5 * (1 - Math.hypot(x - ox, y - oy) / 760);
      if (r > 0.8) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
  }
}

const setFont = (ctx, size) => { ctx.font = `400 ${size}px ${FONT}`; };

function wrap(ctx, text, maxW) {
  const lines = [];
  let cur = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = cur ? cur + ' ' + word : word;
    if (!cur || ctx.measureText(next).width <= maxW) cur = next;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// The biggest size at which the text fits the box in at most maxLines lines.
// A long headline may take one more line, a little smaller; no word is dropped.
function fit(ctx, text, maxW, maxH, maxLines, big, small) {
  for (const [most, least] of [[maxLines, small], [maxLines + 1, Math.round(small * 0.8)]]) {
    for (let size = big; size >= least; size -= 4) {
      setFont(ctx, size);
      const lines = wrap(ctx, text, maxW);
      const widest = Math.max(0, ...lines.map(l => ctx.measureText(l).width));
      if (lines.length <= most && widest <= maxW && lines.length * size * 0.95 <= maxH) return { size, lines };
    }
  }
  const size = Math.round(small * 0.8);
  setFont(ctx, size);
  return { size, lines: wrap(ctx, text, maxW) };
}

// Cartoon lettering: an ink outline, a hard ink shadow, then the fill.
function letter(ctx, lines, x, y, size, { fill = '#fff', accent = null, align = 'left', tilt = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  setFont(ctx, size);
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  const sw = Math.max(5, size * 0.13), sh = Math.max(4, size * 0.07);
  lines.forEach((l, i) => {
    const ly = i * size * 0.95;
    ctx.fillStyle = ctx.strokeStyle = INK;
    ctx.lineWidth = sw * 2;
    ctx.strokeText(l, sh, ly + sh);
    ctx.fillText(l, sh, ly + sh);
    ctx.strokeText(l, 0, ly);
    ctx.fillStyle = accent && i === lines.length - 1 && lines.length > 1 ? accent : fill;
    ctx.fillText(l, 0, ly);
  });
  ctx.restore();
}

function label(ctx, text, x, y, { size = 46, fill = SUN, color = INK, tilt = -0.06 } = {}) {
  setFont(ctx, size);
  const w = ctx.measureText(text).width + size * 0.9, h = size * 1.32;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.beginPath(); ctx.roundRect(-w / 2 + 8, -h / 2 + 8, w, h, h * 0.3);
  ctx.fillStyle = INK; ctx.fill();
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.3);
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = Math.max(4, size / 8); ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, size * 0.05);
  ctx.restore();
  return w;
}

function sparkle(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2, rad = i % 2 ? r * 0.3 : r;
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
}

function burst(ctx, x, y, r, fill) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.12);
  const path = () => {
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, rad = i % 2 ? r * 0.72 : r;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  };
  ctx.translate(10, 10); path(); ctx.fillStyle = INK; ctx.fill(); ctx.translate(-10, -10);
  path(); ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
}

function brand(ctx, name, x, y) {
  const text = String(name || 'Gameface').toUpperCase();
  letter(ctx, [text], x, y, 52, { fill: SUN, tilt: -0.05 });
  setFont(ctx, 52);
  return ctx.measureText(text).width;
}

// ---------- layouts ----------
async function people(list, size) {
  return Promise.all(list.map(async p => ({ ...p, cut: cutout(await loadAvatar(p.avatar, p.mood, size(p))) })));
}

async function winnerLayout(ctx, P, o, R) {
  const wins = P.filter(p => p.win), rest = P.filter(p => !p.win);
  backdrop(ctx, o.color, 925, 330, R);
  const bigH = wins.length > 1 ? 560 : 700, smallH = rest.length > 2 ? 250 : 300;
  const drawn = await people([...rest, ...wins], p => (p.win ? bigH : smallH));
  const xs = wins.length > 1 ? [770, 1080] : [925];
  const warm = isWarm(o.color);
  // Headline in the space above the runners-up.
  const top = 150, bottom = H + 8 - FEET * smallH + HEAD * smallH - 24;
  [[735, 150, 40], [1150, 205, 30], [1190, 470, 44], [715, 430, 28]].forEach(([x, y, r]) =>
    sparkle(ctx, x + (R() - 0.5) * 30, y + (R() - 0.5) * 30, r, R() < 0.5 ? '#fff' : SUN));
  const head = fit(ctx, o.headline, 610, bottom - top, 3, 150, 54);
  letter(ctx, head.lines, 56, top, head.size, { accent: warm ? null : SUN });
  drawn.filter(p => !p.win).forEach((p, i) => drawPerson(ctx, p.cut, 150 + i * 205, H + 8, (R() - 0.5) * 0.12));
  drawn.filter(p => p.win).forEach((p, i) => drawPerson(ctx, p.cut, xs[i] || xs[0], H + 4, (R() - 0.5) * 0.08));
  if (o.sticker) label(ctx, o.sticker, wins.length > 1 ? 925 : xs[0], 615, { size: 52, fill: warm ? '#fff' : SUN });
  return { brandX: 52, brandY: 36, badge: 'after' };
}

async function lineupLayout(ctx, P, o, R) {
  const react = o.faces === 'react';
  let order = P;
  if (react) {
    const wins = P.filter(p => p.win), rest = P.filter(p => !p.win);
    const mid = Math.floor(rest.length / 2);
    order = [...rest.slice(0, mid), ...wins, ...rest.slice(mid)];
  }
  const n = order.length;
  backdrop(ctx, o.color, W / 2, 500, R);
  const baseH = n >= 4 ? 380 : 440;
  const drawn = await people(order, p => (react && p.win ? baseH + 80 : baseH));
  const head = fit(ctx, o.headline, 1140, 230, 2, 136, 54);
  letter(ctx, head.lines, W / 2, 118, head.size, { align: 'center', accent: isWarm(o.color) ? null : SUN });
  const gap = W / n;
  const tilts = drawn.map(() => (R() - 0.5) * 0.12);
  // Winners last, so they sit in front.
  const idx = drawn.map((p, i) => i).sort((a, b) => (react ? (drawn[a].win ? 1 : 0) - (drawn[b].win ? 1 : 0) : 0));
  for (const i of idx) drawPerson(ctx, drawn[i].cut, gap * (i + 0.5), H + 30, tilts[i]);
  if (o.sticker) label(ctx, o.sticker, W / 2, 655, { size: 46, fill: isWarm(o.color) ? '#fff' : SUN, tilt: -0.04 });
  return { brandX: 48, brandY: 30, badge: 'right' };
}

async function versusLayout(ctx, P, o, R) {
  const react = o.faces === 'react';
  const byScore = P.slice().sort((a, b) => b.score - a.score);
  let pair = byScore.slice(0, 2);
  if (!react) pair = P.filter(p => pair.includes(p));   // keep the cast order so nothing gives the winner away
  const rival = RIVAL[String(o.color).toUpperCase()] || '#FF5B3B';
  backdrop(ctx, o.color, W * 0.27, 420, R);
  // The right half in the rival colour, split on a slant.
  ctx.save();
  ctx.beginPath(); ctx.moveTo(W / 2 + 110, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(W / 2 - 110, H); ctx.closePath();
  ctx.clip();
  backdrop(ctx, rival, W * 0.73, 420, R);
  ctx.restore();
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = INK; ctx.lineWidth = 26;
  ctx.beginPath(); ctx.moveTo(W / 2 + 110, -10); ctx.lineTo(W / 2 - 110, H + 10); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 12;
  ctx.beginPath(); ctx.moveTo(W / 2 + 110, -10); ctx.lineTo(W / 2 - 110, H + 10); ctx.stroke();
  ctx.restore();
  const drawn = await people(pair, () => 600);
  const head = fit(ctx, o.headline, 1100, 160, 2, 112, 50);
  letter(ctx, head.lines, W / 2, 112, head.size, { align: 'center' });
  if (drawn[0]) drawPerson(ctx, drawn[0].cut, 300, H + 20, 0.05);
  if (drawn[1]) drawPerson(ctx, drawn[1].cut, 980, H + 20, -0.05);
  burst(ctx, W / 2, 440, 118, SUN);
  letter(ctx, ['VS'], W / 2 - 4, 440 - 56, 112, { align: 'center', tilt: -0.1 });
  if (o.sticker) label(ctx, o.sticker, W / 2, 640, { size: 46, fill: '#FF5B3B', color: '#fff', tilt: -0.05 });
  return { brandX: 48, brandY: 30, badge: 'right' };
}

const LAYOUTS = { winner: winnerLayout, lineup: lineupLayout, versus: versusLayout };

// Draws the thumbnail into `canvas`. Everything it needs is in `o`.
export async function drawThumbnail(canvas, ep, map, show, o) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  await fontsReady();
  // A finished episode stars its winners. A teaser for one that hasn't been
  // played stars the host, with the players around them.
  const teaser = isTeaser(ep);
  const wins = teaser ? [ep.hostUid] : winnersOf(ep);
  const cast = teaser ? [ep.hostUid, ...(ep.playerUids || []).filter(u => u !== ep.hostUid)].filter(Boolean) : (ep.playerUids || []);
  const P = cast.map(uid => {
    const win = wins.includes(uid);
    const mood = o.faces === 'react' ? (win ? 'win' : 'shock') : o.faces === 'shock' ? 'shock' : null;
    return { uid, win, mood, avatar: map[uid]?.avatar, score: teaser ? 0 : ep.scores?.[uid] ?? 0 };
  });
  const R = rng(o.seed || 1);
  const spot = await (LAYOUTS[o.layout] || winnerLayout)(ctx, P, o, R);
  if (o.logo !== false) {
    const bw = brand(ctx, show?.name, spot.brandX, spot.brandY);
    if (o.epBadge) {
      const text = 'EP ' + ep.number;
      setFont(ctx, 38);
      const lw = ctx.measureText(text).width + 38 * 0.9;
      const x = spot.badge === 'right' ? W - 48 - lw / 2 : spot.brandX + bw + 30 + lw / 2;
      label(ctx, text, x, spot.brandY + 34, { size: 38, fill: '#fff', tilt: 0.04 });
    }
  } else if (o.epBadge) {
    label(ctx, 'EP ' + ep.number, 110, 66, { size: 38, fill: '#fff', tilt: 0.04 });
  }
  return canvas;
}

export const isTeaser = ep => ep.status !== 'done';

export function autoSticker(ep, layout, map = {}) {
  if (isTeaser(ep)) {
    const host = map[ep.hostUid]?.name;
    return layout === 'winner' && host ? `HOSTED BY ${host.toUpperCase()}` : 'NEXT EPISODE!';
  }
  const wins = winnersOf(ep);
  const sudden = (ep.timeline || []).some(e => e.text === 'Won sudden death');
  if (layout === 'winner') return wins.length > 1 ? 'TIE!' : sudden ? 'SUDDEN DEATH WIN!' : 'WINNER!';
  if (layout === 'versus') return sudden ? 'SUDDEN DEATH!' : 'WHO WINS?';
  return String(GAME_NAMES[ep.game?.type] || '').toUpperCase();
}

// ---------- the card ----------
export function ThumbMaker({ ep, map, show }) {
  const caps = capabilities();
  const players = ep.playerUids || [];
  const teaser = isTeaser(ep);
  const wins = teaser ? [] : winnersOf(ep);
  const [layout, setLayout] = useState(wins.length > 2 ? 'lineup' : 'winner');
  const [headline, setHeadline] = useState(String(ep.title || 'Episode ' + ep.number).toUpperCase());
  const [sticker, setSticker] = useState(null);   // null follows the layout
  const [color, setColor] = useState(GAME_HEX[ep.game?.type] || SUN);
  const [faces, setFaces] = useState('react');
  const [epBadge, setEpBadge] = useState(true);
  const [logo, setLogo] = useState(true);
  const [seed, setSeed] = useState(7);
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  const blob = useRef(null), urlRef = useRef(null);
  const stickerText = sticker ?? autoSticker(ep, layout, map);
  const looks = [ep.hostUid, ...players].map(u => JSON.stringify(map[u]?.avatar || null)).join('|')
    + (teaser ? '|' + (map[ep.hostUid]?.name || '') : '');

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const c = await drawThumbnail(document.createElement('canvas'), ep, map, show,
          { layout, headline: headline.trim(), sticker: stickerText.trim(), color, faces, epBadge, logo, seed });
        const b = await new Promise(r => c.toBlob(r, 'image/png'));
        if (!live || !b) return;
        blob.current = b;
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = URL.createObjectURL(b);
        setUrl(urlRef.current);
        setFailed(false);
      } catch (e) {
        console.warn('thumbnail', e);
        if (live) setFailed(true);
      }
    }, 160);
    return () => { live = false; clearTimeout(t); };
  }, [ep.id, ep.number, ep.title, ep.status, looks, show?.name, layout, headline, stickerText, color, faces, epBadge, logo, seed]);

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  function pickLayout(v) {
    setLayout(v);
    setSticker(null);
  }
  function remix() {
    setSeed(n => n + 1);
    const i = THUMB_COLORS.findIndex(([c]) => c === color);
    setColor(THUMB_COLORS[(i + 1) % THUMB_COLORS.length][0]);
  }
  function download() {
    if (!blob.current) return toast('Still drawing. Try again in a second.');
    downloadBlob(safeFile(`${show?.name || 'gameface'}-ep${ep.number}-${teaser ? 'teaser' : 'thumbnail'}`) + '.png', blob.current);
  }
  async function copy() {
    try {
      if (!blob.current || !window.ClipboardItem) throw new Error('unsupported');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob.current })]);
      toast('Thumbnail copied. Paste it anywhere.', 'good');
    } catch {
      toast(caps.framed ? 'Copying pictures is off in this preview. Right-click the picture to save it.' : 'Your browser would not copy the picture. Use Download instead.', 'bad');
    }
  }

  const tip = teaser ? 'A teaser to post before you record. Once the episode is played, this turns into the thumbnail maker.'
    : layout === 'winner' ? 'This one shows who won. For a spoiler-free thumbnail, pick Lineup or Versus with “All gasping”.'
    : faces === 'react' ? 'The faces give the winner away. “All gasping” keeps it a secret.'
    : 'Spoiler-free: nobody looks like the winner.';
  const layouts = teaser ? [['winner', 'Host', 'mic'], ['lineup', 'Lineup', 'cast']]
    : [['winner', 'Winner', 'crown'], ['lineup', 'Lineup', 'cast'], ...(players.length > 1 ? [['versus', 'Versus', 'bolt']] : [])];

  return html`<div class="card pad stack thumb-card">
    <div class="card-title"><${Icon} name="palette"/><h3>${teaser ? 'Teaser maker' : 'Thumbnail maker'}</h3><span class="chip">1280 × 720</span></div>
    <div class="thumb-grid">
      <div class="stack tight">
        ${url ? html`<img class="thumb-img" src=${url} width=${W} height=${H} alt=${'Thumbnail for episode ' + ep.number}/>`
          : html`<div class="thumb-img thumb-wait">${failed ? 'The picture could not be drawn here.' : 'Drawing…'}</div>`}
        <div class="row" style="flex-wrap:wrap">
          ${!caps.framed ? html`<button class="btn primary" onClick=${download} disabled=${!url}><${Icon} name="download"/>Download PNG</button>` : null}
          <button class="btn" onClick=${copy} disabled=${!url}><${Icon} name="copy"/>Copy</button>
          <button class="btn" onClick=${remix}><${Icon} name="shuffle"/>Remix</button>
        </div>
        <p class="small muted" style="margin:0">${caps.framed
          ? 'Downloads are off in this preview: right-click the picture and choose “Save image as…”.'
          : teaser ? 'Post it wherever your viewers hang out.' : 'The size YouTube asks for. Upload it as the episode’s custom thumbnail.'}</p>
      </div>
      <div class="stack">
        <div class="field"><span>Layout</span>
          <${Tabs} value=${layout} onChange=${pickLayout} options=${layouts}/></div>
        <label class="field"><span>Headline <span class="muted" style="font-weight:700">· short reads best on phones</span></span>
          <input value=${headline} maxlength="60" onInput=${e => setHeadline(e.target.value)} placeholder="What happened?"/></label>
        <label class="field"><span>Sticker</span>
          <input value=${stickerText} maxlength="24" onInput=${e => setSticker(e.target.value)} placeholder="Leave empty for none"/></label>
        <div class="field"><span>Background</span>
          <div class="swatches">${THUMB_COLORS.map(([c, n]) => html`<button type="button" key=${c} class=${'swatch' + (c === color ? ' on' : '')}
            style=${`background:${c}`} aria-label=${n} title=${n} onClick=${() => setColor(c)}></button>`)}</div></div>
        <div class="field"><span>Faces</span>
          <${Tabs} value=${faces} onChange=${setFaces} options=${[['react', 'Reactions'], ['shock', 'All gasping'], ['plain', 'Normal']]}/></div>
        <p class="small muted" style="margin:0">${tip}</p>
        <div class="row" style="flex-wrap:wrap">
          <${Toggle} checked=${logo} onChange=${setLogo} label="Show name"/>
          <${Toggle} checked=${epBadge} onChange=${setEpBadge} label="Episode number"/>
        </div>
      </div>
    </div>
  </div>`;
}
