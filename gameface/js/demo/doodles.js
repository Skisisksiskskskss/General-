// Little line drawings the demo bots "draw" in Doodle Dash. Designed on a 1000x750 board
// (the stage canvas is 4:3) and converted to the game's 0..1000 coordinates.
const K = 1000 / 750;
const pt = (x, y) => [Math.round(x), Math.round(y * K)];
const flat = pts => pts.flatMap(([x, y]) => pt(x, y));

function circle(cx, cy, r, ry = r, from = 0, to = Math.PI * 2, n = 34) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]); }
  return out;
}
const line = (...pts) => pts;
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const zig = (x1, y1, x2, y2, n = 6, amp = 18) => Array.from({ length: n + 1 }, (_, i) => [x1 + (x2 - x1) * i / n + (i % 2 ? amp : -amp) * 0, y1 + (y2 - y1) * i / n + (i % 2 ? amp : -amp)]);

const INK = '#25122F';
const S = (pts, c = INK, w = 9) => ({ c, w, pts });

const DRAWINGS = {
  sun: () => [S(circle(500, 375, 130), '#FFC83A', 14), ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return S(line([500 + Math.cos(a) * 170, 375 + Math.sin(a) * 170], [500 + Math.cos(a) * 250, 375 + Math.sin(a) * 250]), '#FF5B3B', 10); }),
    S(circle(455, 345, 8)), S(circle(545, 345, 8)), S(circle(500, 395, 55, 40, 0.2, Math.PI - 0.2, 14))],
  house: () => [S(rect(300, 330, 400, 330)), S(line([260, 350], [500, 140], [740, 350]), '#FF5B3B', 12), S(rect(450, 500, 100, 160), '#7B5236'), S(rect(340, 400, 80, 70), '#43B4FF'), S(rect(580, 400, 80, 70), '#43B4FF'),
    S(line([610, 250], [610, 170], [660, 170], [660, 290]))],
  fish: () => [S(circle(450, 375, 220, 130), '#43B4FF', 11), S(line([660, 375], [820, 260], [820, 490], [660, 375]), '#43B4FF', 11), S(circle(330, 340, 16)), S(circle(250, 400, 40, 30, -0.6, 0.6, 8)),
    S(line([440, 300], [480, 375], [440, 450])), S(circle(200, 230, 18), '#43B4FF', 6), S(circle(160, 160, 12), '#43B4FF', 6)],
  cat: () => [S(circle(500, 420, 190, 160)), S(line([350, 320], [360, 160], [450, 270])), S(line([550, 270], [640, 160], [650, 320])), S(circle(430, 400, 18)), S(circle(570, 400, 18)),
    S(line([480, 460], [500, 480], [520, 460]), '#FF73B9'), S(line([300, 450], [430, 470])), S(line([300, 500], [430, 490])), S(line([570, 470], [700, 450])), S(line([570, 490], [700, 500]))],
  tree: () => [S(rect(450, 450, 100, 240), '#7B5236', 12), S(circle(500, 330, 190, 150), '#38D39F', 14), S(circle(420, 300, 20), '#FF5B3B', 12), S(circle(580, 360, 20), '#FF5B3B', 12), S(circle(510, 230, 20), '#FF5B3B', 12)],
  rocket: () => [S(line([500, 80], [600, 260], [600, 560], [400, 560], [400, 260], [500, 80])), S(circle(500, 320, 50), '#43B4FF', 10), S(line([400, 460], [310, 590], [400, 560])), S(line([600, 460], [690, 590], [600, 560])),
    S(zig(430, 580, 500, 700, 4, 20), '#FF5B3B', 12), S(zig(500, 700, 570, 580, 4, 20), '#FFC83A', 12)],
  pizza: () => [S(line([500, 660], [260, 160], [740, 160], [500, 660]), '#FFC83A', 14), S(circle(500, 160, 240, 45, Math.PI, Math.PI * 2, 20), '#7B5236', 16),
    S(circle(430, 260, 32), '#FF5B3B', 12), S(circle(560, 290, 32), '#FF5B3B', 12), S(circle(490, 420, 30), '#FF5B3B', 12), S(circle(380, 330, 10), '#38D39F', 8), S(circle(600, 380, 10), '#38D39F', 8)],
  snowman: () => [S(circle(500, 560, 150)), S(circle(500, 330, 110)), S(circle(500, 160, 80)), S(line([500, 170], [600, 190], [500, 195]), '#FF5B3B', 10), S(circle(470, 140, 8)), S(circle(530, 140, 8)),
    S(line([400, 320], [260, 230])), S(line([600, 320], [740, 230])), S(rect(440, 50, 120, 40), INK, 12), S(circle(500, 300, 8)), S(circle(500, 360, 8))],
  'ice cream': () => [S(line([380, 360], [500, 700], [620, 360], [380, 360]), '#7B5236', 12), S(line([420, 430], [560, 520])), S(line([580, 430], [440, 520])),
    S(circle(500, 290, 130, 100, Math.PI * 0.95, Math.PI * 2.05, 24), '#FF73B9', 14), S(circle(500, 160, 30), '#FF5B3B', 12)],
  robot: () => [S(rect(380, 140, 240, 180)), S(line([500, 140], [500, 70])), S(circle(500, 60, 14), '#FF5B3B', 12), S(circle(450, 220, 22), '#43B4FF', 12), S(circle(550, 220, 22), '#43B4FF', 12),
    S(line([440, 280], [560, 280])), S(rect(350, 340, 300, 260)), S(line([350, 400], [250, 520])), S(line([650, 400], [750, 520])), S(line([420, 600], [420, 700])), S(line([580, 600], [580, 700])), S(rect(440, 410, 120, 80), '#FFC83A')],
  castle: () => [S(line([250, 650], [250, 250], [320, 250], [320, 300], [380, 300], [380, 250], [450, 250], [450, 650])), S(line([550, 650], [550, 250], [620, 250], [620, 300], [680, 300], [680, 250], [750, 250], [750, 650])),
    S(line([450, 380], [550, 380])), S(line([250, 650], [750, 650])), S(line([450, 650], [450, 520], [550, 520], [550, 650]), '#7B5236'), S(line([600, 250], [600, 150], [670, 180], [600, 200]), '#FF5B3B', 8)],
  ghost: () => [S([...circle(500, 300, 170, 170, Math.PI, Math.PI * 2, 20), [670, 620], [610, 580], [555, 630], [500, 580], [445, 630], [390, 580], [330, 620], [330, 300]]), S(circle(440, 300, 24)), S(circle(560, 300, 24)), S(circle(500, 400, 30, 40), INK, 10)],
  balloon: () => [S(circle(500, 280, 160, 190), '#FF5B3B', 14), S(line([480, 470], [520, 470], [500, 495], [480, 470]), '#FF5B3B', 10), S(line([500, 495], [470, 560], [530, 620], [480, 700])), S(circle(440, 200, 30, 50, Math.PI * 1.1, Math.PI * 1.5, 8), '#FFFFFF', 10)],
  mushroom: () => [S([...circle(500, 380, 270, 220, Math.PI, Math.PI * 2, 26), [770, 380], [230, 380]], '#FF5B3B', 14), S(line([420, 380], [400, 650], [600, 650], [580, 380])), S(circle(400, 280, 35), INK, 8), S(circle(560, 240, 40), INK, 8), S(circle(650, 330, 25), INK, 8)],
  umbrella: () => [S([...circle(500, 340, 280, 210, Math.PI, Math.PI * 2, 26), [780, 340], [710, 310], [640, 340], [570, 310], [500, 340], [430, 310], [360, 340], [290, 310], [220, 340]], '#9B6BFF', 12), S(line([500, 340], [500, 620])), S(circle(450, 620, 50, 50, 0, Math.PI, 10))],
  cactus: () => [S(line([440, 690], [440, 200], [500, 140], [560, 200], [560, 690]), '#38D39F', 14), S(line([440, 420], [340, 420], [340, 280]), '#38D39F', 14), S(line([560, 360], [660, 360], [660, 240]), '#38D39F', 14), S(line([360, 690], [640, 690]), '#7B5236', 12)],
  crown: () => [S(line([250, 550], [250, 230], [370, 380], [500, 180], [630, 380], [750, 230], [750, 550], [250, 550]), '#FFC83A', 14), S(circle(500, 470, 30), '#FF5B3B', 12), S(circle(370, 480, 22), '#43B4FF', 12), S(circle(630, 480, 22), '#38D39F', 12)],
  rainbow: () => ['#FF5B3B', '#FFC83A', '#38D39F', '#43B4FF', '#9B6BFF'].map((c, i) => S(circle(500, 600, 340 - i * 40, 340 - i * 40, Math.PI, Math.PI * 2, 30), c, 22))
};

export const DOODLE_NAMES = Object.keys(DRAWINGS);
export const hasDoodle = p => !!DRAWINGS[String(p || '').toLowerCase()];

// Strokes ready for the drawing game: [{ c, w, p: [x, y, x, y, ...] }]
export function doodleFor(prompt, rng = Math.random) {
  const f = DRAWINGS[String(prompt || '').toLowerCase()];
  const parts = f ? f() : mystery(rng);
  return parts.map(s => ({ c: s.c, w: s.w, p: flat(s.pts.map(([x, y]) => [x + (rng() - 0.5) * 6, y + (rng() - 0.5) * 6])) }));
}

function mystery(rng) {
  const cx = 400 + rng() * 200, cy = 330 + rng() * 80;
  return [S(circle(cx, cy, 160 + rng() * 60, 120 + rng() * 40)), S(line([cx - 60, cy - 20], [cx - 40, cy - 30])), S(line([cx + 40, cy - 30], [cx + 60, cy - 20])),
    S(circle(cx, cy + 50, 50, 20, 0, Math.PI, 10)), S(line([cx + 200, cy - 120], [cx + 240, cy - 160], [cx + 280, cy - 120], [cx + 240, cy - 70], [cx + 240, cy - 40]), '#FF5B3B', 10), S(circle(cx + 240, cy - 5, 6), '#FF5B3B', 10)];
}
