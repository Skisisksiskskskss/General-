// Builds an avatar as one SVG string. Animation hooks are the av-* classes,
// which avatar/anim.js moves every frame.
import { normalizeAvatar } from './schema.js';

const GROUND = 228;      // bottom of the body
export const VIEWBOX = '0 -14 200 256';

const f = n => +(+n).toFixed(1);
const ellipseD = (cx, cy, rx, ry) =>
  `M${f(cx - rx)},${f(cy)} a${f(rx)},${f(ry)} 0 1,0 ${f(rx * 2)},0 a${f(rx)},${f(ry)} 0 1,0 ${f(-rx * 2)},0 Z`;
function rrectD(x, y, w, h, rx, ry = rx) {
  rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
  return `M${f(x + rx)},${f(y)} H${f(x + w - rx)} A${f(rx)},${f(ry)} 0 0 1 ${f(x + w)},${f(y + ry)} V${f(y + h - ry)} ` +
    `A${f(rx)},${f(ry)} 0 0 1 ${f(x + w - rx)},${f(y + h)} H${f(x + rx)} A${f(rx)},${f(ry)} 0 0 1 ${f(x)},${f(y + h - ry)} ` +
    `V${f(y + ry)} A${f(rx)},${f(ry)} 0 0 1 ${f(x + rx)},${f(y)} Z`;
}
const esc = s => String(s).replace(/[^#a-zA-Z0-9]/g, '');

// ---------- head ----------
function headGeom(shape) {
  switch (shape) {
    case 'wide': return { cy: 94, hw: 79, ty: 34, hb: 154, d: ellipseD(100, 94, 79, 60) };
    case 'tall': return { cy: 84, hw: 58, ty: 10, hb: 158, d: ellipseD(100, 84, 58, 74) };
    case 'boxy': return { cy: 92, hw: 68, ty: 28, hb: 156, d: rrectD(32, 28, 136, 128, 50) };
    case 'drop': return {
      cy: 98, hw: 66, ty: 14, hb: 160,
      d: 'M100,10 C116,36 166,58 166,100 C166,136 136,160 100,160 C64,160 34,136 34,100 C34,58 84,36 100,10 Z'
    };
    default: return { cy: 90, hw: 67, ty: 23, hb: 157, d: ellipseD(100, 90, 67, 67) };
  }
}

// ---------- body ----------
const BODY = {
  bean: { top: 136, half: 38, cmds: [['M', 64, 150], ['C', 64, 140, 76, 136, 100, 136], ['C', 124, 136, 136, 140, 136, 150], ['L', 144, 204], ['C', 146, 222, 132, 228, 100, 228], ['C', 68, 228, 54, 222, 56, 204], ['Z']] },
  bell: { top: 135, half: 37, cmds: [['M', 76, 138], ['C', 88, 133, 112, 133, 124, 138], ['C', 134, 142, 138, 150, 140, 164], ['L', 150, 210], ['C', 152, 224, 140, 228, 100, 228], ['C', 60, 228, 48, 224, 50, 210], ['L', 60, 164], ['C', 62, 150, 66, 142, 76, 138], ['Z']] },
  pear: { top: 135, half: 31, cmds: [['M', 84, 138], ['C', 92, 133, 108, 133, 116, 138], ['C', 124, 143, 127, 151, 130, 160], ['C', 146, 174, 152, 190, 150, 206], ['C', 148, 222, 130, 228, 100, 228], ['C', 70, 228, 52, 222, 50, 206], ['C', 48, 190, 54, 174, 70, 160], ['C', 73, 151, 76, 143, 84, 138], ['Z']] },
  pill: { top: 134, half: 40, rect: [60, 134, 80, 94, 40] },
  block: { top: 136, half: 44, rect: [56, 136, 88, 92, 18] },
  tiny: { top: 152, half: 28, rect: [72, 152, 56, 76, 26] }
};

function bodyGeom(shape, w, h) {
  const b = BODY[shape] || BODY.bean;
  const X = x => 100 + (x - 100) * w;
  const Y = y => GROUND - (GROUND - y) * h;
  let d;
  if (b.rect) {
    const [x, y, W, H, r] = b.rect;
    d = rrectD(X(x), Y(y), W * w, H * h, r * w, r * h);
  } else {
    d = b.cmds.map(([c, ...n]) => c + n.map((v, i) => f(i % 2 ? Y(v) : X(v))).join(',')).join(' ');
  }
  return { d, top: Y(b.top), half: b.half * w, X, Y };
}

// ---------- body patterns (clipped to the body) ----------
function bodyPattern(a, bg, X, Y, w, h) {
  const c = a.patternColor;
  switch (a.pattern) {
    case 'belly': return `<path d="${ellipseD(100, Y(190), 25 * w, 27 * h)}" fill="${c}"/>`;
    case 'stripes': {
      let s = '';
      for (let y = bg.top + 14 * h; y < GROUND; y += 19 * h) s += `<rect x="0" y="${f(y)}" width="200" height="${f(8 * h)}" fill="${c}"/>`;
      return s;
    }
    case 'spots':
      return [[78, 168, 8], [118, 158, 6], [124, 196, 9], [84, 206, 6], [104, 182, 5], [70, 192, 4], [134, 176, 4]]
        .map(([x, y, r]) => `<circle cx="${f(X(x))}" cy="${f(Y(y))}" r="${f(r * Math.min(w, h))}" fill="${c}"/>`).join('');
    case 'split': return `<rect x="100" y="0" width="100" height="260" fill="${c}"/>`;
    case 'zigzag': {
      const y0 = Y(176), y1 = Y(192);
      let pts = `0,${f(y0)} `;
      for (let i = 0, x = 0; x <= 200; i++, x += 14) pts += `${x},${f(i % 2 ? y0 + 10 * h : y0)} `;
      pts += `200,${f(y1)} `;
      for (let i = 0, x = 200; x >= 0; i++, x -= 14) pts += `${x},${f(i % 2 ? y1 + 10 * h : y1)} `;
      return `<polygon points="${pts}" fill="${c}"/>`;
    }
    case 'stars':
      return [[80, 170, 7], [120, 164, 6], [104, 196, 8], [74, 204, 5], [130, 204, 5]]
        .map(([x, y, r]) => `<path d="${starD(X(x), Y(y), r * Math.min(w, h))}" fill="${c}"/>`).join('');
    case 'check': {
      let s = '';
      const step = 15;
      for (let y = 120, j = 0; y < 240; y += step, j++)
        for (let x = 40, i = 0; x < 160; x += step, i++)
          if ((i + j) % 2) s += `<rect x="${x}" y="${y}" width="${step}" height="${step}" fill="${c}"/>`;
      return s;
    }
    default: return '';
  }
}

function starD(cx, cy, r) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.45 : r;
    d += (i ? 'L' : 'M') + f(cx + Math.cos(ang) * rr) + ',' + f(cy + Math.sin(ang) * rr);
  }
  return d + 'Z';
}

// ---------- face ----------
function eyesSVG(a, g, ink, ow) {
  const k = a.eyeSize, ey = g.cy - 4, dx = 26 * a.eyeSpacing;
  const L = 100 - dx, R = 100 + dx;
  const sw = Math.min(ow || 2.5, 3);
  const st = ow ? `stroke="${ink}" stroke-width="${sw}"` : '';
  const ec = a.eyeColor;
  const hi = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#fff"/>`;
  const pair = fn => fn(L, -1) + fn(R, 1);
  let under = '', pupils = '', over = '';
  switch (a.eyes) {
    case 'dots':
      pupils = pair(x => `<circle cx="${x}" cy="${ey}" r="${f(7.5 * k)}" fill="${ec}"/>` + hi(x + 2.4 * k, ey - 2.4 * k, 2.2 * k));
      break;
    case 'beans':
      pupils = pair(x => `<ellipse cx="${x}" cy="${ey}" rx="${f(6 * k)}" ry="${f(10.5 * k)}" fill="${ec}"/>` + hi(x + 2 * k, ey - 4 * k, 2.2 * k));
      break;
    case 'big':
      under = pair(x => `<circle cx="${x}" cy="${ey}" r="${f(19 * k)}" fill="#fff" ${st}/>`);
      pupils = pair(x => `<circle cx="${x}" cy="${ey + 2}" r="${f(9.5 * k)}" fill="${ec}"/>` + hi(x + 3.5 * k, ey - 2 * k, 3.3 * k));
      break;
    case 'sleepy':
      under = pair(x => `<ellipse cx="${x}" cy="${ey}" rx="${f(13 * k)}" ry="${f(12 * k)}" fill="#fff" ${st}/>`);
      pupils = pair(x => `<circle cx="${x}" cy="${ey + 4 * k}" r="${f(6 * k)}" fill="${ec}"/>`);
      over = pair(x => `<path d="M${f(x - 14.5 * k)},${f(ey + 1)} A${f(14.5 * k)},${f(13 * k)} 0 0 1 ${f(x + 14.5 * k)},${f(ey + 1)} Z" fill="${a.headColor}"/>` +
        `<path d="M${f(x - 13 * k)},${f(ey + 1)} L${f(x + 13 * k)},${f(ey + 1)}" stroke="${ink === 'none' ? ec : ink}" stroke-width="3.5" stroke-linecap="round"/>`);
      break;
    case 'sparkle':
      under = pair(x => `<ellipse cx="${x}" cy="${ey}" rx="${f(15 * k)}" ry="${f(17.5 * k)}" fill="#fff" ${st}/>`);
      pupils = pair(x => `<ellipse cx="${x}" cy="${ey + 2}" rx="${f(10 * k)}" ry="${f(12.5 * k)}" fill="${ec}"/>` +
        hi(x + 3.5 * k, ey - 4 * k, 4 * k) + hi(x - 3.5 * k, ey + 6 * k, 2 * k));
      break;
    case 'angry':
      under = pair(x => `<ellipse cx="${x}" cy="${ey}" rx="${f(12 * k)}" ry="${f(14 * k)}" fill="#fff" ${st}/>`);
      pupils = pair(x => `<circle cx="${x}" cy="${ey + 3}" r="${f(6.2 * k)}" fill="${ec}"/>`);
      over = pair((x, s) => {
        const xo = x - 15 * k * s, xi = x + 15 * k * s;
        return `<path d="M${f(xo)},${f(ey - 17 * k)} L${f(xi)},${f(ey - 17 * k)} L${f(xi)},${f(ey - 1 * k)} Z" fill="${a.headColor}"/>` +
          `<path d="M${f(x - 13 * k * s)},${f(ey - 11 * k)} L${f(x + 12 * k * s)},${f(ey - 1 * k)}" stroke="${ink === 'none' ? ec : ink}" stroke-width="4" stroke-linecap="round"/>`;
      });
      break;
    case 'cyclops':
      under = `<circle cx="100" cy="${ey}" r="${f(24 * k)}" fill="#fff" ${st}/>`;
      pupils = `<circle cx="100" cy="${ey + 2}" r="${f(11 * k)}" fill="${ec}"/>` + hi(100 + 4 * k, ey - 3 * k, 3.8 * k);
      break;
    case 'visor': {
      const w = dx * 2 + 46 * k, hh = 26 * k;
      under = `<path d="${rrectD(100 - w / 2, ey - hh / 2, w, hh, hh / 2)}" fill="${ec}" ${st}/>` +
        `<path d="M${f(100 - w / 2 + 12)},${f(ey - 4 * k)} L${f(100 + w / 2 - 22)},${f(ey - 4 * k)}" stroke="#fff" stroke-opacity=".55" stroke-width="${f(4 * k)}" stroke-linecap="round"/>`;
      break;
    }
    case 'shades':
      under = pair(x => `<path d="${rrectD(x - 17 * k, ey - 11 * k, 34 * k, 23 * k, 9 * k)}" fill="#14101C" ${st}/>` +
        `<path d="M${f(x - 9 * k)},${f(ey - 4 * k)} L${f(x + 1 * k)},${f(ey - 4 * k)}" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/>`) +
        `<path d="M${f(L + 16 * k)},${f(ey - 6 * k)} L${f(R - 16 * k)},${f(ey - 6 * k)}" stroke="#14101C" stroke-width="4"/>`;
      break;
    case 'happy':
      under = pair(x => `<path d="M${f(x - 11 * k)},${f(ey + 4)} Q${f(x)},${f(ey - 14 * k)} ${f(x + 11 * k)},${f(ey + 4)}" fill="none" stroke="${ec}" stroke-width="5" stroke-linecap="round"/>`);
      break;
    default: // ovals
      under = pair(x => `<ellipse cx="${x}" cy="${ey}" rx="${f(12 * k)}" ry="${f(16 * k)}" fill="#fff" ${st}/>`);
      pupils = pair(x => `<circle cx="${x}" cy="${ey + 2}" r="${f(6.5 * k)}" fill="${ec}"/>` + hi(x + 2.4 * k, ey - 1.5 * k, 2.2 * k));
  }
  const joy = pair(x => `<path d="M${f(x - 11 * k)},${f(ey + 4)} Q${f(x)},${f(ey - 14 * k)} ${f(x + 11 * k)},${f(ey + 4)}" fill="none" stroke="${ec}" stroke-width="5" stroke-linecap="round"/>`);
  const keepsOwnEyes = a.eyes === 'visor' || a.eyes === 'shades';
  return {
    ey,
    svg: `<g class="av-eyes" data-ey="${ey}">${under}<g class="av-pupils">${pupils}</g>${over}</g>` +
      (keepsOwnEyes ? '' : `<g class="av-joy" style="display:none">${joy}</g>`)
  };
}

function browsSVG(a, g, ink, ey) {
  if (a.brows === 'none') return '';
  const k = a.eyeSize, dx = 26 * a.eyeSpacing, by = ey - 25 * k - 3;
  const col = ink === 'none' ? a.eyeColor : ink;
  const line = (x1, y1, x2, y2, w = 5) => `<path d="M${f(x1)},${f(y1)} L${f(x2)},${f(y2)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  const out = [];
  for (const s of [-1, 1]) {
    const x = 100 + dx * s;
    switch (a.brows) {
      case 'flat': out.push(line(x - 10, by, x + 10, by)); break;
      case 'arched': out.push(`<path d="M${f(x - 11)},${f(by + 3)} Q${f(x)},${f(by - 7)} ${f(x + 11)},${f(by + 3)}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round"/>`); break;
      case 'angry': out.push(line(x + 11 * s, by - 5, x - 11 * s, by + 4)); break;
      case 'worried': out.push(line(x + 11 * s, by + 4, x - 11 * s, by - 5)); break;
      case 'bushy': out.push(`<path d="${rrectD(x - 13, by - 5, 26, 10, 5)}" fill="${col}"/>`); break;
    }
  }
  return `<g class="av-brows">${out.join('')}</g>`;
}

function mouthSVG(a, g, ink, ow) {
  const my = g.cy + 32;
  const col = ink === 'none' ? '#25122F' : ink;
  const sw = 4.5;
  const st = `stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  const tongue = '#FF7A9C';
  let rest = '';
  switch (a.mouth) {
    case 'grin':
      rest = `<path d="M82,${my - 6} L118,${my - 6} Q118,${my + 15} 100,${my + 15} Q82,${my + 15} 82,${my - 6} Z" fill="${a.mouthColor}" ${st}/>` +
        `<path d="M85,${my - 4} L115,${my - 4} L114,${my + 2} L86,${my + 2} Z" fill="#fff"/>`;
      break;
    case 'open':
      rest = `<path d="M84,${my - 5} L116,${my - 5} Q116,${my + 16} 100,${my + 16} Q84,${my + 16} 84,${my - 5} Z" fill="${a.mouthColor}" ${st}/>` +
        `<ellipse cx="100" cy="${my + 9}" rx="9" ry="5" fill="${tongue}"/>`;
      break;
    case 'flat': rest = `<path d="M88,${my} L112,${my}" ${st}/>`; break;
    case 'smirk': rest = `<path d="M86,${my + 2} Q102,${my + 7} 116,${my - 6}" fill="none" ${st}/>`; break;
    case 'fangs':
      rest = `<path d="M92,${my + 1} L95,${my + 9} L98,${my + 2} Z M102,${my + 2} L105,${my + 9} L108,${my + 1} Z" fill="#fff" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>` +
        `<path d="M83,${my - 3} Q100,${my + 9} 117,${my - 3}" fill="none" ${st}/>`;
      break;
    case 'buck':
      rest = `<path d="M93,${my + 3} h14 v8 a2,2 0 0 1 -2,2 h-10 a2,2 0 0 1 -2,-2 Z M100,${my + 3} v10" fill="#fff" stroke="${col}" stroke-width="2.2"/>` +
        `<path d="M83,${my - 3} Q100,${my + 9} 117,${my - 3}" fill="none" ${st}/>`;
      break;
    case 'cat': rest = `<path d="M84,${my - 2} Q92,${my + 8} 100,${my - 1} Q108,${my + 8} 116,${my - 2}" fill="none" ${st}/>`; break;
    case 'o': rest = `<ellipse cx="100" cy="${my + 3}" rx="7" ry="9" fill="${a.mouthColor}" ${st}/>`; break;
    case 'tongue':
      rest = `<path d="M103,${my + 3} q0,12 7,12 q7,0 7,-12 Z" fill="${tongue}" stroke="${col}" stroke-width="2.5"/>` +
        `<path d="M83,${my - 3} Q100,${my + 10} 119,${my - 3}" fill="none" ${st}/>`;
      break;
    case 'wobbly': rest = `<path d="M84,${my} q4,-5 8,0 t8,0 t8,0 t8,0" fill="none" ${st}/>`; break;
    default: rest = `<path d="M83,${my - 3} Q100,${my + 13} 117,${my - 3}" fill="none" ${st}/>`;
  }
  const talk = `<g class="av-talk" style="display:none"><ellipse class="av-talk-m" cx="100" cy="${my + 3}" rx="15" ry="3" fill="${a.mouthColor}" stroke="${col}" stroke-width="${ow ? 4 : 0}"/>` +
    `<ellipse class="av-talk-t" cx="100" cy="${my + 6}" rx="9" ry="2" fill="${tongue}"/></g>`;
  return { my, svg: `<g class="av-mouth" data-my="${my}">${rest}</g>${talk}` };
}

function cheeksSVG(a, g, ink) {
  const y = g.cy + 22, dx = g.hw * 0.62;
  const c = a.cheekColor;
  switch (a.cheeks) {
    case 'blush': return [-1, 1].map(s => `<ellipse cx="${f(100 + dx * s)}" cy="${f(y)}" rx="11" ry="6.5" fill="${c}" opacity=".6"/>`).join('');
    case 'freckles': return [-1, 1].map(s => [[-5, -2], [3, -4], [0, 4]].map(([x, yy]) => `<circle cx="${f(100 + dx * s + x)}" cy="${f(y + yy)}" r="2.2" fill="${c}"/>`).join('')).join('');
    case 'whiskers': {
      const col = ink === 'none' ? '#25122F' : ink;
      return [-1, 1].map(s => `<path d="M${f(100 + (dx - 6) * s)},${f(y - 2)} L${f(100 + (dx + 14) * s)},${f(y - 6)} M${f(100 + (dx - 6) * s)},${f(y + 4)} L${f(100 + (dx + 14) * s)},${f(y + 5)}" stroke="${col}" stroke-width="2.5" stroke-linecap="round"/>`).join('');
    }
    case 'paint': return [-1, 1].map(s => `<path d="M${f(100 + (dx - 8) * s)},${f(y - 5)} L${f(100 + (dx + 8) * s)},${f(y - 7)} M${f(100 + (dx - 8) * s)},${f(y + 3)} L${f(100 + (dx + 8) * s)},${f(y + 1)}" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`).join('');
    default: return '';
  }
}

function markingSVG(a, g, clip) {
  const c = a.markingColor, ey = g.cy - 4;
  let s = '';
  switch (a.marking) {
    case 'muzzle': s = `<ellipse cx="100" cy="${g.cy + 30}" rx="${f(g.hw * 0.5)}" ry="24" fill="${c}"/>`; break;
    case 'mask': s = `<path d="${rrectD(100 - g.hw - 4, ey - 17, g.hw * 2 + 8, 34, 17)}" fill="${c}"/>`; break;
    case 'patch': s = `<circle cx="${f(100 - 26 * a.eyeSpacing)}" cy="${ey}" r="25" fill="${c}"/>`; break;
    case 'stripe': s = `<path d="${rrectD(91, g.ty - 6, 18, 52, 9)}" fill="${c}"/>`; break;
    case 'cap': s = `<rect x="0" y="-20" width="200" height="${f(g.cy - 26 + 20)}" fill="${c}"/>`; break;
    default: return '';
  }
  return `<g clip-path="url(#${clip})">${s}</g>`;
}

// ---------- tops: hair, ears, hats ----------
function topSVG(a, g, ink, ow) {
  const c = a.topColor, { ty, hw, cy } = g;
  const st = ow ? `stroke="${ink}" stroke-width="${ow}" stroke-linejoin="round" stroke-linecap="round"` : '';
  const P = (d, fill = c, extra = '') => `<path d="${d}" fill="${fill}" ${st} ${extra}/>`;
  const x = v => f(100 + v);
  const pink = '#FFA9CF';
  switch (a.top) {
    case 'tuft': return { front: P(`M90,${ty + 7} C84,${ty - 8} 94,${ty - 20} 104,${ty - 25} C100,${ty - 13} 107,${ty - 8} 117,${ty - 15} C119,${ty - 2} 113,${ty + 8} 104,${ty + 9} Z`) };
    case 'spikes': {
      const vr = cy - ty; let d = '';
      for (let i = 0; i <= 10; i++) {
        const ang = (-72 + i * 14.4) * Math.PI / 180;
        const r = i % 2 ? 1.3 : 0.94;
        d += (i ? 'L' : 'M') + f(100 + hw * r * Math.sin(ang)) + ',' + f(cy - vr * r * Math.cos(ang));
      }
      for (let i = 10; i >= 0; i -= 2) {
        const ang = (-72 + i * 14.4) * Math.PI / 180;
        d += 'L' + f(100 + hw * 0.7 * Math.sin(ang)) + ',' + f(cy - vr * 0.7 * Math.cos(ang));
      }
      return { front: P(d + 'Z') };
    }
    case 'swoop': return {
      front: P(`M${x(-hw * 0.96)},${f(cy - 8)} C${x(-hw * 1.04)},${f(ty + 2)} ${x(-hw * 0.2)},${f(ty - 14)} ${x(hw * 0.55)},${f(ty + 1)} C${x(hw * 0.98)},${f(ty + 14)} ${x(hw * 1.03)},${f(cy - 20)} ${x(hw * 0.93)},${f(cy - 4)} C${x(hw * 0.55)},${f(ty + 30)} ${x(-hw * 0.1)},${f(ty + 36)} ${x(-hw * 0.96)},${f(cy - 8)} Z`)
    };
    case 'bob': return {
      back: P(rrectD(100 - hw - 9, ty - 6, hw * 2 + 18, cy + 36 - ty, hw * 0.9, (cy + 36 - ty) * 0.6)),
      front: P(`M${x(-hw * 0.92)},${f(cy - 8)} C${x(-hw * 0.98)},${f(ty - 4)} ${x(hw * 0.98)},${f(ty - 4)} ${x(hw * 0.92)},${f(cy - 8)} L${x(hw * 0.62)},${f(ty + 34)} L${x(hw * 0.3)},${f(ty + 27)} L${x(0)},${f(ty + 34)} L${x(-hw * 0.3)},${f(ty + 27)} L${x(-hw * 0.62)},${f(ty + 34)} Z`)
    };
    case 'mohawk': return { front: P(`M91,${ty + 9} C88,${ty - 16} 93,${ty - 34} 100,${ty - 42} C107,${ty - 34} 112,${ty - 16} 109,${ty + 9} Z`) };
    case 'curls': {
      const vr = cy - ty; let s = '';
      for (let i = 0; i < 7; i++) {
        const ang = (-78 + i * 26) * Math.PI / 180;
        s += `<circle cx="${f(100 + hw * 0.96 * Math.sin(ang))}" cy="${f(cy - vr * 0.96 * Math.cos(ang))}" r="15" fill="${c}" ${st}/>`;
      }
      return { front: s };
    }
    case 'flame': return {
      front: P(`M${x(-hw * 0.72)},${f(ty + 20)} C${x(-hw * 0.82)},${f(ty - 8)} ${x(-hw * 0.42)},${f(ty - 12)} ${x(-hw * 0.32)},${f(ty - 34)} C${x(-hw * 0.12)},${f(ty - 18)} ${x(-hw * 0.02)},${f(ty - 26)} ${x(hw * 0.04)},${f(ty - 52)} C${x(hw * 0.26)},${f(ty - 28)} ${x(hw * 0.34)},${f(ty - 30)} ${x(hw * 0.46)},${f(ty - 42)} C${x(hw * 0.66)},${f(ty - 18)} ${x(hw * 0.86)},${f(ty - 6)} ${x(hw * 0.72)},${f(ty + 20)} Z`) +
        `<path d="M${x(-hw * 0.38)},${f(ty + 14)} C${x(-hw * 0.4)},${f(ty - 4)} ${x(-hw * 0.12)},${f(ty - 8)} ${x(hw * 0.04)},${f(ty - 30)} C${x(hw * 0.2)},${f(ty - 10)} ${x(hw * 0.44)},${f(ty - 4)} ${x(hw * 0.38)},${f(ty + 14)} Z" fill="#FFE66B" opacity=".85"/>`
    };
    case 'antenna': {
      const col = ink === 'none' ? c : ink;
      return {
        back: `<path d="M88,${ty + 10} L74,${ty - 24} M112,${ty + 10} L126,${ty - 24}" stroke="${col}" stroke-width="4.5" stroke-linecap="round"/>`,
        front: `<circle cx="74" cy="${ty - 26}" r="8.5" fill="${c}" ${st}/><circle cx="126" cy="${ty - 26}" r="8.5" fill="${c}" ${st}/>`
      };
    }
    case 'catears': return {
      back: [-1, 1].map(s => P(`M${x(s * hw * 0.92)},${f(cy - (cy - ty) * 0.45)} L${x(s * hw * 0.66)},${f(ty - 24)} L${x(s * hw * 0.14)},${f(ty + 6)} Z`) +
        `<path d="M${x(s * hw * 0.78)},${f(cy - (cy - ty) * 0.52)} L${x(s * hw * 0.64)},${f(ty - 10)} L${x(s * hw * 0.32)},${f(ty + 8)} Z" fill="${pink}"/>`).join('')
    };
    case 'bunny': return {
      back: [-1, 1].map(s => `<g transform="rotate(${s * 9} ${x(s * 24)} ${f(ty)})">` + P(ellipseD(100 + s * 24, ty - 30, 13, 38)) +
        `<path d="${ellipseD(100 + s * 24, ty - 27, 6, 27)}" fill="${pink}"/></g>`).join('')
    };
    case 'bear': return {
      back: [-1, 1].map(s => P(ellipseD(100 + s * hw * 0.72, ty + 12, 19, 19)) +
        `<path d="${ellipseD(100 + s * hw * 0.72, ty + 13, 10, 10)}" fill="${pink}" opacity=".8"/>`).join('')
    };
    case 'horns': return {
      front: [-1, 1].map(s => {
        const bx = 100 + s * hw * 0.48;
        return P(`M${f(bx - 10 * s)},${f(ty + 13)} C${f(bx - 14 * s)},${f(ty - 6)} ${f(bx + 4 * s)},${f(ty - 22)} ${f(bx + 24 * s)},${f(ty - 32)} C${f(bx + 18 * s)},${f(ty - 14)} ${f(bx + 14 * s)},${f(ty)} ${f(bx + 12 * s)},${f(ty + 12)} Z`);
      }).join('')
    };
    case 'sprout': return {
      front: `<path d="M100,${ty + 6} C100,${ty - 6} 101,${ty - 14} 103,${ty - 24}" fill="none" stroke="${ink === 'none' ? '#3F8A3A' : ink}" stroke-width="4.5" stroke-linecap="round"/>` +
        `<g transform="rotate(-32 91 ${ty - 22})">${P(ellipseD(91, ty - 22, 12, 6.5))}</g><g transform="rotate(26 115 ${ty - 29})">${P(ellipseD(115, ty - 29, 13, 7))}</g>`
    };
    case 'beanie': return {
      front: P(`M${x(-hw * 0.96)},${f(cy - 30)} C${x(-hw * 1.0)},${f(ty - 30)} ${x(hw * 1.0)},${f(ty - 30)} ${x(hw * 0.96)},${f(cy - 30)} Z`) +
        P(rrectD(100 - hw * 1.02, cy - 40, hw * 2.04, 18, 9)) +
        `<circle cx="100" cy="${f(ty - 22)}" r="12" fill="#F4EFE6" ${st}/>`
    };
    case 'cap': return {
      front: P(`M${x(-hw * 0.95)},${f(cy - 30)} C${x(-hw * 0.96)},${f(ty - 18)} ${x(hw * 0.96)},${f(ty - 18)} ${x(hw * 0.95)},${f(cy - 30)} Z`) +
        P(`M${x(hw * 0.15)},${f(cy - 34)} C${x(hw * 0.8)},${f(cy - 44)} ${x(hw * 1.5)},${f(cy - 38)} ${x(hw * 1.44)},${f(cy - 27)} C${x(hw * 1.1)},${f(cy - 24)} ${x(hw * 0.5)},${f(cy - 24)} ${x(hw * 0.15)},${f(cy - 27)} Z`) +
        `<circle cx="100" cy="${f(ty - 7)}" r="5" fill="${c}" ${st}/>`
    };
    case 'tophat': return {
      front: P(rrectD(100 - hw * 0.5, ty - 58, hw, 70, 6)) +
        `<rect x="${x(-hw * 0.5 + 2)}" y="${f(ty - 6)}" width="${f(hw - 4)}" height="11" fill="#FF5B3B"/>` +
        P(ellipseD(100, ty + 10, hw * 0.86, 10))
    };
    case 'crown': return {
      front: P(`M${x(-hw * 0.55)},${f(ty + 14)} L${x(-hw * 0.62)},${f(ty - 22)} L${x(-hw * 0.3)},${f(ty - 4)} L100,${f(ty - 30)} L${x(hw * 0.3)},${f(ty - 4)} L${x(hw * 0.62)},${f(ty - 22)} L${x(hw * 0.55)},${f(ty + 14)} Z`) +
        `<circle cx="100" cy="${f(ty + 4)}" r="5" fill="#FF5B3B"/><circle cx="${x(-hw * 0.34)}" cy="${f(ty + 6)}" r="4" fill="#43B4FF"/><circle cx="${x(hw * 0.34)}" cy="${f(ty + 6)}" r="4" fill="#43B4FF"/>`
    };
    case 'party': return {
      front: `<g transform="rotate(10 100 ${ty})">` + P(`M${x(-hw * 0.4)},${f(ty + 14)} L100,${f(ty - 58)} L${x(hw * 0.4)},${f(ty + 14)} Z`) +
        `<path d="M${x(-hw * 0.27)},${f(ty - 8)} L${x(hw * 0.2)},${f(ty - 22)} M${x(-hw * 0.34)},${f(ty + 6)} L${x(hw * 0.32)},${f(ty - 12)}" stroke="#FFE66B" stroke-width="6" stroke-linecap="round"/>` +
        `<circle cx="100" cy="${f(ty - 60)}" r="9" fill="#FFE66B" ${st}/></g>`
    };
    case 'wizard': return {
      front: P(ellipseD(100, ty + 12, hw * 0.96, 12)) +
        P(`M${x(-hw * 0.55)},${f(ty + 10)} C${x(-hw * 0.32)},${f(ty - 30)} ${x(-hw * 0.12)},${f(ty - 62)} ${x(hw * 0.5)},${f(ty - 76)} C${x(hw * 0.2)},${f(ty - 52)} ${x(hw * 0.38)},${f(ty - 22)} ${x(hw * 0.55)},${f(ty + 10)} Z`) +
        `<path d="${starD(92, ty - 18, 7)}" fill="#FFE66B"/><path d="${starD(112, ty - 38, 5)}" fill="#FFE66B"/>`
    };
    case 'headphones': {
      const band = `M${x(-hw - 4)},${f(cy)} C${x(-hw - 6)},${f(ty - 34)} ${x(hw + 6)},${f(ty - 34)} ${x(hw + 4)},${f(cy)}`;
      return {
        front: (ow ? `<path d="${band}" fill="none" stroke="${ink}" stroke-width="${f(10 + ow * 2)}" stroke-linecap="round"/>` : '') +
          `<path d="${band}" fill="none" stroke="${c}" stroke-width="10" stroke-linecap="round"/>` +
          [-1, 1].map(s => P(rrectD(100 + s * (hw + 6) - 11, cy - 22, 22, 44, 10)) + `<path d="${rrectD(100 + s * (hw + 6) - 4, cy - 14, 8, 28, 4)}" fill="#fff" opacity=".35"/>`).join('')
      };
    }
    case 'bow': {
      const bx = 100 + hw * 0.52, by = ty + 16;
      return {
        front: P(`M${f(bx)},${f(by)} L${f(bx - 22)},${f(by - 13)} Q${f(bx - 27)},${f(by)} ${f(bx - 22)},${f(by + 13)} Z`) +
          P(`M${f(bx)},${f(by)} L${f(bx + 22)},${f(by - 13)} Q${f(bx + 27)},${f(by)} ${f(bx + 22)},${f(by + 13)} Z`) +
          `<circle cx="${f(bx)}" cy="${f(by)}" r="7" fill="${c}" ${st}/>`
      };
    }
    case 'halo': return {
      front: (ow ? `<path d="${ellipseD(100, ty - 22, 34, 9)}" fill="none" stroke="${ink}" stroke-width="${f(6 + ow * 2)}"/>` : '') +
        `<path d="${ellipseD(100, ty - 22, 34, 9)}" fill="none" stroke="${c === '#25122F' ? '#FFE66B' : c}" stroke-width="6"/>`
    };
    default: return {};
  }
}

// ---------- accessories ----------
function accessorySVG(a, bg, ink, ow) {
  const c = a.accessoryColor, y0 = bg.top + 23, half = bg.half;
  const st = ow ? `stroke="${ink}" stroke-width="${Math.min(ow, 3.5)}" stroke-linejoin="round"` : '';
  const P = (d, fill = c) => `<path d="${d}" fill="${fill}" ${st}/>`;
  switch (a.accessory) {
    case 'bowtie': return { front: P(`M100,${f(y0 + 6)} L82,${f(y0 - 4)} L82,${f(y0 + 16)} Z`) + P(`M100,${f(y0 + 6)} L118,${f(y0 - 4)} L118,${f(y0 + 16)} Z`) + P(rrectD(94, y0, 12, 12, 4)) };
    case 'tie': return { front: P(`M94,${f(y0)} L106,${f(y0)} L104,${f(y0 + 10)} L96,${f(y0 + 10)} Z`) + P(`M96,${f(y0 + 10)} L104,${f(y0 + 10)} L111,${f(y0 + 46)} L100,${f(y0 + 57)} L89,${f(y0 + 46)} Z`) };
    case 'scarf': return {
      front: P(rrectD(100 - half - 5, y0 - 12, half * 2 + 10, 19, 9)) +
        P(`M${f(100 - half + 6)},${f(y0 + 6)} L${f(100 - half + 1)},${f(y0 + 42)} L${f(100 - half + 19)},${f(y0 + 40)} L${f(100 - half + 22)},${f(y0 + 8)} Z`)
    };
    case 'chain': return {
      front: `<path d="M${f(100 - half * 0.7)},${f(y0 - 4)} Q100,${f(y0 + 34)} ${f(100 + half * 0.7)},${f(y0 - 4)}" fill="none" stroke="${c}" stroke-width="5" stroke-dasharray="1 7" stroke-linecap="round"/>` +
        `<circle cx="100" cy="${f(y0 + 24)}" r="10" fill="${c}" ${st}/><path d="${starD(100, y0 + 24, 5.5)}" fill="#fff" opacity=".85"/>`
    };
    case 'collar': return { front: P(`M100,${f(y0 + 2)} L80,${f(y0 - 7)} L86,${f(y0 + 13)} Z`, '#fff') + P(`M100,${f(y0 + 2)} L120,${f(y0 - 7)} L114,${f(y0 + 13)} Z`, '#fff') };
    case 'badge': return { front: `<path d="${starD(100 + half * 0.45, y0 + 30, 12)}" fill="${c}" ${st}/>` };
    case 'mic': {
      const mx = 100 + half + 8, my = y0 + 34;
      return {
        front: `<g transform="rotate(-24 ${f(mx)} ${f(my)})">` + P(rrectD(mx - 5, my - 2, 10, 32, 4), '#3B4050') +
          `<circle cx="${f(mx)}" cy="${f(my - 8)}" r="11" fill="${c}" ${st}/>` +
          `<path d="M${f(mx - 7)},${f(my - 10)} H${f(mx + 7)} M${f(mx - 7)},${f(my - 5)} H${f(mx + 7)}" stroke="#25122F" stroke-opacity=".35" stroke-width="2"/></g>`
      };
    }
    case 'cape': return {
      back: P(`M${f(100 - half)},${f(y0 - 16)} C${f(100 - half - 22)},${f(y0 + 30)} ${f(100 - half - 28)},${f(GROUND - 10)} ${f(100 - half - 16)},${f(GROUND - 1)} L${f(100 + half + 16)},${f(GROUND - 1)} C${f(100 + half + 28)},${f(GROUND - 10)} ${f(100 + half + 22)},${f(y0 + 30)} ${f(100 + half)},${f(y0 - 16)} Z`)
    };
    default: return {};
  }
}

// ---------- arms & legs ----------
function armsSVG(a, bg, ink, ow) {
  if (a.arms === 'none') return { l: '', r: '', ly: 0 };
  const sy = bg.top + 26, c = a.bodyColor;
  const st = ow ? `stroke="${ink}" stroke-width="${ow}"` : '';
  const one = s => {
    if (a.arms === 'nubs') return `<ellipse cx="${f(s * 5)}" cy="15" rx="11" ry="17" fill="${c}" ${st} transform="rotate(${s * 16})"/>`;
    const d = `M0,0 C${s * 7},14 ${s * 11},28 ${s * 7},42`;
    const under = ow ? `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f(12 + ow * 2)}" stroke-linecap="round"/>` : '';
    const hand = a.arms === 'mitts' ? `<circle cx="${s * 7}" cy="44" r="10" fill="${c}" ${st}/>` : '';
    return under + `<path d="${d}" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round"/>` + hand;
  };
  const lx = 100 - bg.half - 1, rx = 100 + bg.half + 1;
  return {
    l: `<g transform="translate(${f(lx)},${f(sy)})"><g class="av-arm-l">${one(-1)}</g></g>`,
    r: `<g transform="translate(${f(rx)},${f(sy)})"><g class="av-arm-r">${one(1)}</g></g>`
  };
}

function legsSVG(a, w, ink, ow) {
  const c = a.bodyColor, st = ow ? `stroke="${ink}" stroke-width="${ow}"` : '';
  if (a.legs === 'stubs') return [-1, 1].map(s => `<path d="${rrectD(100 + s * 21 * w - 8, 214, 16, 21, 7)}" fill="${c}" ${st}/>`).join('');
  if (a.legs === 'feet') return [-1, 1].map(s => `<path d="${ellipseD(100 + s * 22 * w, 229, 17, 9)}" fill="${c}" ${st}/>`).join('');
  return '';
}

// ---------- assemble ----------
let counter = 0;
export function avatarSVG(input, opts = {}) {
  const a = normalizeAvatar(input);
  const id = 'av' + (++counter).toString(36) + Math.random().toString(36).slice(2, 6);
  const ink = a.outline === 'none' ? 'none' : a.outlineColor;
  const ow = a.outline === 'bold' ? 4.5 : a.outline === 'thin' ? 2.6 : 0;
  const st = ow ? `stroke="${ink}" stroke-width="${ow}" stroke-linejoin="round"` : '';
  const headColor = a.headLinked ? a.bodyColor : a.headColor;
  a.headColor = headColor;

  const bg = bodyGeom(a.bodyShape, a.bodyWidth, a.bodyHeight);
  const g = headGeom(a.headShape);
  const neckTarget = bg.top + 17;
  const headDy = neckTarget - g.hb;
  const hs = a.headSize;

  const eyes = eyesSVG(a, g, ink, ow);
  const mouth = mouthSVG(a, g, ink, ow);
  const top = topSVG(a, g, ink, ow);
  const acc = accessorySVG(a, bg, ink, ow);
  const arms = armsSVG(a, bg, ink, ow);
  const bodyClip = id + 'b', headClip = id + 'h';

  const headTransform = `translate(0 ${f(headDy)}) translate(100 ${g.hb}) scale(${f(hs)}) translate(-100 -${g.hb})`;
  const title = opts.title ? `<title>${String(opts.title).replace(/[<&>]/g, '')}</title>` : '';

  // Face mode frames just the head (for chips, seats and lists).
  let vb = VIEWBOX;
  if (opts.face || opts.frame === 'head') {
    const cyF = headDy + g.hb - (g.hb - g.cy) * hs;
    const S = g.hw * hs * 2 + (opts.face ? 16 : 74);
    vb = `${f(100 - S / 2)} ${f(cyF - S / 2 - (opts.face ? 4 : 24))} ${f(S)} ${f(S)}`;
  }
  return `<svg class="av" viewBox="${vb}" overflow="visible" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(opts.title || 'avatar')}"` +
    ` data-neck="${f(neckTarget)}" data-hb="${g.hb}" data-hdy="${f(headDy)}" data-hs="${f(hs)}">${title}` +
    `<defs><clipPath id="${bodyClip}"><path d="${bg.d}"/></clipPath><clipPath id="${headClip}"><path d="${g.d}"/></clipPath></defs>` +
    `<ellipse class="av-shadow" cx="100" cy="236" rx="${f(54 * a.bodyWidth)}" ry="7" fill="#000" opacity=".16"/>` +
    `<g class="av-root"><g class="av-body">` +
    (acc.back || '') + legsSVG(a, a.bodyWidth, ink, ow) + arms.l +
    `<path d="${bg.d}" fill="${a.bodyColor}"/>` +
    `<g clip-path="url(#${bodyClip})">${bodyPattern(a, bg, bg.X, bg.Y, a.bodyWidth, a.bodyHeight)}</g>` +
    (ow ? `<path d="${bg.d}" fill="none" ${st}/>` : '') +
    arms.r + (acc.front || '') +
    `</g><g transform="${headTransform}"><g class="av-head">` +
    (top.back || '') +
    `<path d="${g.d}" fill="${headColor}"/>` +
    markingSVG(a, g, headClip) +
    (ow ? `<path d="${g.d}" fill="none" ${st}/>` : '') +
    cheeksSVG(a, g, ink) + eyes.svg + browsSVG(a, g, ink, eyes.ey) + mouth.svg +
    (top.front || '') +
    `</g></g></g></svg>`;
}
