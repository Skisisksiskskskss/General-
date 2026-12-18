// art.js - drawing kit for LAST WORD. Every page is an SVG 1000 x 1414, built from these helpers.
// Panels are polygons; everything inside a panel is clipped to it. Pages read right to left.
(function () {
  const W = 1000, H = 1414;
  // Each word (power) has its own glow colour. Everything else is black and white.
  const C = { rest: '#a993f0', abridge: '#ff3b30', shion: '#2fd3c6', kindle: '#ff8a1f', anchor: '#8fa3b8' };

  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const reseed = (s) => { seed = s; };
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const attrs = (a) => Object.entries(a || {}).map(([k, v]) => `${k}="${v}"`).join(' ');
  const g = (body, a) => `<g ${attrs(a)}>${body}</g>`;
  const path = (d, a) => `<path d="${d}" ${attrs(a)}/>`;
  const at = (x, y, s = 1, flip = false) => `translate(${x} ${y}) scale(${flip ? -s : s} ${s})`;

  // Shared defs: screentones, glow filters, paper.
  function defs() {
    const glows = Object.entries(C).map(([k, c]) => `
      <filter id="glow-${k}" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="b"/>
        <feFlood flood-color="${c}"/><feComposite in2="b" operator="in" result="c"/>
        <feMerge><feMergeNode in="c"/><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>`).join('');
    return `<defs>
      <pattern id="tone" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4.5" cy="4.5" r="1.9" fill="#000"/></pattern>
      <pattern id="toneL" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4.5" cy="4.5" r="1.1" fill="#000"/></pattern>
      <pattern id="toneD" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="3.5" cy="3.5" r="2.6" fill="#000"/></pattern>
      <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>
      ${glows}</defs>`;
  }

  // A page: panels = [{pts:[[x,y]...], draw:(clipId)=>svg}], extra = svg drawn above panels (bubbles that cross borders).
  function page(panels, extra = '', no = '') {
    let out = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" class="pg" role="img">${defs()}<rect width="${W}" height="${H}" fill="#fff"/>`;
    panels.forEach((p, i) => {
      const id = `cl${no}-${i}`, pts = p.pts.map((q) => q.join(',')).join(' ');
      out += `<clipPath id="${id}"><polygon points="${pts}"/></clipPath>`;
      out += `<g clip-path="url(#${id})"><polygon points="${pts}" fill="${p.bg || '#fff'}"/>${p.draw()}</g>`;
      if (!p.bleed) out += `<polygon points="${pts}" fill="none" stroke="#000" stroke-width="6" stroke-linejoin="round"/>`;
    });
    if (no) out += `<text x="${W / 2}" y="${H - 18}" font-size="22" text-anchor="middle" class="f-n">${esc(no)}</text>`;
    return out + extra + '</svg>';
  }

  // Lines that sell motion and impact.
  function speed(x0, y0, x1, y1, angle, n = 40, col = '#000', wmax = 4) {
    reseed(x0 * 3 + y0);
    const a = angle * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), len = Math.hypot(x1 - x0, y1 - y0) * 1.6;
    let s = '';
    for (let i = 0; i < n; i++) {
      const px = x0 + rnd() * (x1 - x0), py = y0 + rnd() * (y1 - y0), l = len * (0.2 + rnd() * 0.5);
      s += `<line x1="${px - dx * l / 2}" y1="${py - dy * l / 2}" x2="${px + dx * l / 2}" y2="${py + dy * l / 2}" stroke="${col}" stroke-width="${(0.6 + rnd() * wmax).toFixed(1)}" stroke-linecap="round"/>`;
    }
    return s;
  }
  function focus(cx, cy, r0, r1, n = 90, col = '#000') {
    reseed(cx + cy * 7);
    let s = '';
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, w = 0.004 + rnd() * 0.012, ri = r0 * (0.8 + rnd() * 0.9);
      const p = (ang, r) => `${cx + Math.cos(ang) * r},${cy + Math.sin(ang) * r}`;
      s += `<polygon points="${p(a - w, r1)} ${p(a + w, r1)} ${p(a, ri)}" fill="${col}"/>`;
    }
    return s;
  }

  // Lettering. lines: array of strings. kind: talk | shout | soft | think
  function bubble(x, y, w, h, lines, o = {}) {
    const kind = o.kind || 'talk', fs = o.fs || 30, tail = o.tail; // tail: [tx, ty]
    // Grow the bubble to fit its text (lettering is upper case, about 0.6 em a letter).
    const tw = Math.max(0, ...lines.map((l) => l.length)) * fs * 0.6, th = lines.length * fs * 1.12;
    w = Math.max(w, tw * 1.3 + 30); h = Math.max(h, th * 1.45 + 24);
    let shape = '';
    if (kind === 'shout') {
      reseed(x + y);
      const pts = [];
      const n = 22;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, r = i % 2 ? 1 : 1.18 + rnd() * 0.12;
        pts.push(`${x + Math.cos(a) * w / 2 * r},${y + Math.sin(a) * h / 2 * r}`);
      }
      shape = `<polygon points="${pts.join(' ')}" fill="#fff" stroke="#000" stroke-width="4" stroke-linejoin="miter"/>`;
    } else {
      const dash = kind === 'soft' ? 'stroke-dasharray="10 7"' : '';
      if (tail) {
        const [tx, ty] = tail, a = Math.atan2(ty - y, tx - x), sp = 0.22;
        const e = (ang) => `${x + Math.cos(ang) * w * 0.42},${y + Math.sin(ang) * h * 0.42}`;
        shape += `<polygon points="${e(a - sp)} ${tx},${ty} ${e(a + sp)}" fill="#fff" stroke="#000" stroke-width="4" stroke-linejoin="round"/>`;
      }
      shape += `<ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${h / 2}" fill="#fff" stroke="#000" stroke-width="4" ${dash}/>`;
      if (tail) {
        const [tx, ty] = tail, a = Math.atan2(ty - y, tx - x), sp = 0.2;
        const e = (ang, k) => `${x + Math.cos(ang) * w * k},${y + Math.sin(ang) * h * k}`;
        shape += `<polygon points="${e(a - sp, 0.4)} ${e(a, 0.52)} ${e(a + sp, 0.4)} ${e(a, 0.3)}" fill="#fff"/>`;
      }
    }
    return shape + text(x, y, lines, fs, o.cls || 'f-t', o.col || '#000');
  }
  function text(x, y, lines, fs, cls = 'f-t', col = '#000', anchor = 'middle') {
    const lh = fs * 1.12, y0 = y - (lines.length - 1) * lh / 2;
    return `<text class="${cls}" font-size="${fs}" fill="${col}" text-anchor="${anchor}" dominant-baseline="central">${lines.map((l, i) => `<tspan x="${x}" y="${y0 + i * lh}">${esc(cls === 'f-t' ? l.toUpperCase() : l)}</tspan>`).join('')}</text>`;
  }
  // Narration box: square, serif.
  function box(x, y, w, lines, o = {}) {
    const fs = o.fs || 27, h = lines.length * fs * 1.2 + 26;
    const fill = o.dark ? '#000' : '#fff', ink = o.dark ? '#fff' : '#000';
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#000" stroke-width="3"/>` +
      text(x + w / 2, y + h / 2, lines, fs, 'f-s', ink);
  }
  // Big sound effects and technique names.
  function sfx(x, y, t, fs, o = {}) {
    const rot = o.rot || 0, col = o.col || '#000', st = o.stroke || '#fff';
    return `<text class="${o.cls || 'f-x'}" x="${x}" y="${y}" font-size="${fs}" text-anchor="middle" dominant-baseline="central" fill="${col}" stroke="${st}" stroke-width="${o.sw || fs / 9}" paint-order="stroke" transform="rotate(${rot} ${x} ${y})" ${o.glow ? `filter="url(#glow-${o.glow})"` : ''} letter-spacing="${o.ls || 0}">${esc(t)}</text>`;
  }

  // ---------- People ----------
  // Head drawn around (0,0), about 130 units tall. o: {x,y,s,flip,who,ex}
  // ex: calm | smug | shock | angry | cry | shut | sleep | grin
  const HAIR = {
    shion: { fill: '#111', back: 'M-60,-30 C-70,-95 60,-110 66,-30 L58,20 L-58,20 Z',
      front: 'M-58,-20 L-44,-58 L-30,-34 L-18,-70 L-2,-38 L14,-74 L24,-40 L42,-66 L44,-30 L60,-46 L56,-6 C40,-40 -36,-44 -58,-20 Z M-58,-20 L-64,14 L-50,-10 Z M56,-6 L64,20 L50,0 Z' },
    kuro: { fill: '#fff', back: 'M-58,-20 C-66,-96 62,-104 62,-20 L56,40 C40,60 -40,60 -56,40 Z',
      front: 'M-56,-12 C-56,-70 54,-86 58,-18 C40,-52 10,-48 -6,-56 C-20,-44 -40,-40 -56,-12 Z',
      lines: 'M-30,-60 C-20,-40 -10,-20 -12,0 M0,-64 C4,-40 10,-30 30,-14 M24,-66 C34,-50 44,-40 52,-24 M-46,-46 C-48,-30 -50,-10 -54,10' },
    kasane: { fill: '#111', back: 'M-60,-20 C-66,-96 62,-104 62,-20 L60,30 L-60,30 Z M-20,-96 C-30,-130 30,-130 20,-96 Z',
      front: 'M-58,-14 C-50,-70 50,-80 60,-14 C50,-36 30,-40 20,-50 C0,-36 -30,-40 -58,-14 Z' },
  };
  function eyes(ex, look) {
    const lx = look || 0;
    const one = (side) => {
      const x = side * 22;
      if (ex === 'shut' || ex === 'sleep') return path(`M${x - 13},4 C${x - 6},10 ${x + 6},10 ${x + 13},4`, { stroke: '#000', 'stroke-width': 3.5, fill: 'none', 'stroke-linecap': 'round' });
      const iris = ex === 'shock' ? 3.2 : 7.5;
      const lid = ex === 'smug' ? `M${x - 15},2 L${x + 15},0` : `M${x - 15},-2 C${x - 8},-9 ${x + 8},-9 ${x + 15},-3`;
      let s = path(`M${x - 14},0 C${x - 8},11 ${x + 8},11 ${x + 14},0 C${x + 8},-7 ${x - 8},-7 ${x - 14},0 Z`, { fill: '#fff' });
      s += `<circle cx="${x + lx}" cy="${ex === 'smug' ? 4 : 2}" r="${iris}" fill="#000"/>`;
      if (ex !== 'shock') s += `<circle cx="${x + lx + 2.5}" cy="-1" r="2" fill="#fff"/>`;
      s += path(lid, { stroke: '#000', 'stroke-width': ex === 'smug' ? 5 : 4.5, fill: 'none', 'stroke-linecap': 'round' });
      if (ex === 'shock') s += path(`M${x - 14},0 C${x - 8},11 ${x + 8},11 ${x + 14},0`, { stroke: '#000', 'stroke-width': 2, fill: 'none' });
      return s;
    };
    let s = one(-1) + one(1);
    const br = { calm: [-14, -14], smug: [-16, -12], shock: [-20, -20], angry: [-10, -20], cry: [-18, -10], shut: [-14, -14], sleep: [-13, -13], grin: [-16, -14] }[ex] || [-14, -14];
    // brows: [inner y, outer y]
    s += path(`M-8,${br[0]} L-34,${br[1]} M8,${br[0]} L34,${br[1]}`, { stroke: '#000', 'stroke-width': 4, 'stroke-linecap': 'round' });
    if (ex === 'cry') s += path('M-26,10 C-28,24 -24,34 -27,46 M24,10 C26,26 22,30 25,44', { stroke: '#000', 'stroke-width': 2, fill: 'none' });
    if (ex === 'shock') s += path('M-40,-38 L-46,-48 M-30,-44 L-32,-56 M40,-38 L46,-48', { stroke: '#000', 'stroke-width': 2.5 });
    return s;
  }
  function mouth(ex) {
    const st = { stroke: '#000', 'stroke-width': 3.5, fill: 'none', 'stroke-linecap': 'round' };
    if (ex === 'smug' || ex === 'grin') return path('M-12,38 C-2,44 10,42 18,32', st);
    if (ex === 'shock') return `<ellipse cx="0" cy="40" rx="6" ry="8" fill="#000"/>`;
    if (ex === 'angry') return `<rect x="-14" y="33" width="28" height="11" rx="2" fill="#fff" stroke="#000" stroke-width="3"/>` + path('M-14,38 L14,38 M-5,33 L-5,44 M5,33 L5,44', { stroke: '#000', 'stroke-width': 2 });
    if (ex === 'cry') return path('M-12,42 C-4,36 4,36 12,42', st);
    return path('M-9,39 L9,39', st);
  }
  function head(o) {
    const hr = HAIR[o.who] || HAIR.shion, ex = o.ex || 'calm';
    let s = path(hr.back, { fill: hr.fill, stroke: '#000', 'stroke-width': 4 });
    s += path('M-14,52 L-14,82 L14,82 L14,52 Z', { fill: '#fff', stroke: '#000', 'stroke-width': 3.5 });
    s += path('M-48,-30 C-50,14 -36,46 0,64 C36,46 50,14 48,-30 Z', { fill: '#fff', stroke: '#000', 'stroke-width': 4 });
    s += path('M-48,4 C-56,0 -58,16 -46,22 M48,4 C56,0 58,16 46,22', { fill: '#fff', stroke: '#000', 'stroke-width': 3 });
    s += eyes(ex, o.look) + mouth(ex) + path('M2,20 L-2,28 L4,28', { stroke: '#000', 'stroke-width': 2.5, fill: 'none' });
    s += path(hr.front, { fill: hr.fill, stroke: '#000', 'stroke-width': 4, 'stroke-linejoin': 'round' });
    if (hr.lines) s += path(hr.lines, { stroke: '#000', 'stroke-width': 2, fill: 'none' });
    if (o.who === 'shion') s += markShion(-22, 26, 0.9, o.glow);
    if (o.who === 'kuro') s += path('M30,10 L44,4', { stroke: C.abridge, 'stroke-width': 4, 'stroke-linecap': 'round', filter: o.glow ? 'url(#glow-abridge)' : '' });
    return g(s, { transform: at(o.x, o.y, o.s || 1, o.flip) });
  }
  // Shion's unreadable mark: a small glyph under his left eye and one line.
  function markShion(x, y, s = 1, glow = true) {
    const d = 'M-8,-4 C-2,-10 6,-8 8,-2 C9,4 2,7 -3,4 M-6,6 L6,10 M0,-12 L1,-6';
    return g(path(d, { stroke: C.shion, 'stroke-width': 2.6, fill: 'none', 'stroke-linecap': 'round' }) +
      path('M-2,10 C-6,20 -14,26 -24,28', { stroke: C.shion, 'stroke-width': 2, fill: 'none' }),
    { transform: at(x, y, s), filter: glow ? 'url(#glow-shion)' : '' });
  }
  // Shoulders and a kimono-style collar under a head.
  function bust(o) {
    const fill = o.cloth || '#fff';
    let s = path('M-120,200 C-110,120 -70,92 0,86 C70,92 110,120 120,200 Z', { fill, stroke: '#000', 'stroke-width': 4 });
    s += path('M-26,84 L0,150 L26,84', { stroke: '#000', 'stroke-width': 4, fill: fill === '#111' ? '#fff' : 'url(#toneL)' });
    s += path('M-44,90 L0,170 L44,90', { stroke: '#000', 'stroke-width': 3, fill: 'none' });
    return g(s, { transform: at(o.x, o.y, o.s || 1, o.flip) }) + head(o);
  }

  // Tiny figures for crowds. kind: stand | lie
  function tiny(x, y, s, kind, glow) {
    if (kind === 'lie') return g(`<ellipse cx="0" cy="0" rx="16" ry="4" fill="#000"/><circle cx="-18" cy="-1" r="4" fill="#000"/>`, { transform: at(x, y, s) });
    let b = `<circle cx="0" cy="-30" r="5" fill="#000"/><path d="M-6,-24 L6,-24 L8,0 L-8,0 Z" fill="#000"/><line x1="7" y1="-40" x2="5" y2="0" stroke="#000" stroke-width="1.5"/>`;
    if (glow) b += `<circle cx="0" cy="-18" r="2.4" fill="${glow}"/>`;
    return g(b, { transform: at(x, y, s) });
  }

  window.Art = { W, H, C, page, speed, focus, bubble, box, sfx, text, head, bust, tiny, path, g, at, rnd, reseed, markShion, esc };
})();
