// pages.js - the pages of LAST WORD, chapter 1. Each entry: { no, title, svg() }.
// Read right to left: the first panel on each page is the top-right one.
(function () {
  const A = window.Art, C = A.C;
  const MARKS = ['#ff3b30', '#ff8a1f', '#2fd3c6', '#8fd16a', '#e8d44d', '#a993f0', '#6fb7ff'];

  // ---------- Test page A: chapter 1, page 2 ("Kagerō Field") ----------
  function kageroField() {
    const p1 = {
      pts: [[40, 40], [960, 40], [960, 420], [40, 470]],
      draw() {
        let s = `<rect x="0" y="0" width="1000" height="300" fill="url(#toneL)"/>`;
        s += A.path('M40,300 L140,236 L230,282 L330,214 L450,276 L560,226 L680,280 L790,230 L960,290 L960,330 L40,330 Z', { fill: 'url(#tone)', stroke: '#000', 'stroke-width': 2 });
        s += `<line x1="40" y1="330" x2="960" y2="330" stroke="#000" stroke-width="2"/>`;
        A.reseed(11);
        for (let row = 0; row < 5; row++) for (let i = 0; i < 26; i++) {
          const y = 350 + row * 22, sc = 0.55 + row * 0.12, col = MARKS[Math.floor(A.rnd() * MARKS.length)];
          s += A.tiny(70 + i * 14 + row * 6, y, sc, 'stand', col);
          s += A.tiny(930 - i * 14 - row * 6, y, sc, 'stand', col);
        }
        s += A.box(560, 64, 370, ['Kagerō Field.', 'Thirty years ago.']);
        s += A.box(76, 150, 330, ['The last day of', 'the Long War.']);
        return s;
      },
    };
    const p2 = {
      pts: [[522, 492], [960, 466], [960, 830], [522, 830]],
      draw() {
        // A soldier seen from behind. His tribe's marks sit across the shoulders; seven lines climb his neck.
        let s = A.speed(522, 470, 960, 830, 90, 26, '#000', 1.2), f = '';
        f += A.path('M560,830 C570,700 640,650 742,640 C844,650 914,700 924,830 Z', { fill: '#fff', stroke: '#000', 'stroke-width': 5 });
        f += A.path('M560,830 C570,700 640,650 742,640 C844,650 914,700 924,830 Z', { fill: 'url(#toneL)' });
        f += A.path('M712,640 L712,588 L772,588 L772,640 Z', { fill: '#fff', stroke: '#000', 'stroke-width': 4 });
        f += A.path('M688,590 C672,520 700,470 742,468 C786,470 812,520 796,590 Z', { fill: '#111', stroke: '#000', 'stroke-width': 4 });
        let m = '';
        [[640, 700, 844, 700], [620, 738, 864, 738], [606, 776, 878, 776]].forEach(([a, b, c, d]) => { m += `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${C.rest}" stroke-width="9" stroke-linecap="round"/>`; });
        for (let i = 0; i < 7; i++) {
          const x = 714 + i * 9;
          m += A.path(`M${x},690 C${x - 6},660 ${x + 6},630 ${x - 2 + (i - 3) * 3},${600 - (i % 3) * 6}`, { stroke: C.rest, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' });
        }
        f += A.g(m, { filter: 'url(#glow-rest)' });
        return s + A.g(f, { transform: 'translate(0 40)' });
      },
    };
    const p3 = {
      pts: [[40, 492], [500, 467], [500, 830], [40, 830]],
      draw() {
        let s = `<rect x="0" y="440" width="520" height="400" fill="url(#toneL)"/>`;
        s += A.focus(270, 700, 170, 420, 70);
        s += A.bust({ who: 'kasane', ex: 'cry', x: 270, y: 640, s: 1.45, flip: true, cloth: '#111' });
        return s;
      },
    };
    const p4 = {
      pts: [[40, 852], [960, 852], [960, 960], [40, 960]], bg: '#000',
      draw() {
        // His mouth, close. The word is spoken whole.
        let s = A.path('M120,852 C150,900 210,948 300,960 M300,960 L300,852', { stroke: '#fff', 'stroke-width': 3, fill: 'none' });
        s += A.path('M190,902 C215,890 250,890 272,902 C250,918 214,918 190,902 Z', { fill: '#fff' });
        s += A.g([0, 1, 2, 3, 4].map((i) => A.path(`M${330 + i * 8},${870 + i * 4} C${380 + i * 12},${880 + i * 6} ${410 + i * 9},${930} ${460 + i * 14},${952}`, { stroke: C.rest, 'stroke-width': 2.5, fill: 'none' })).join(''), { filter: 'url(#glow-rest)' });
        s += A.sfx(700, 906, 'REST.', 92, { col: C.rest, stroke: '#000', glow: 'rest', cls: 'f-w', ls: 18 });
        return s;
      },
    };
    const p5 = {
      pts: [[40, 982], [960, 982], [960, 1374], [40, 1374]],
      draw() {
        // What the word looked like: a closed eye as wide as the sky. Everything under it lies down.
        let s = `<rect x="0" y="960" width="1000" height="260" fill="url(#tone)"/>`;
        let eye = A.path('M90,1090 C300,1180 700,1180 910,1090', { stroke: '#fff', 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round' });
        A.reseed(5);
        for (let i = 0; i < 23; i++) {
          const t = i / 22, x = 90 + t * 820, y = 1090 + Math.sin(t * Math.PI) * 66;
          eye += `<line x1="${x}" y1="${y}" x2="${x + (t - 0.5) * 30}" y2="${y + 70 + A.rnd() * 120}" stroke="#fff" stroke-width="${2 + A.rnd() * 3}" stroke-linecap="round" opacity="0.85"/>`;
        }
        s += A.g(eye, { filter: 'url(#glow-rest)' });
        s += `<rect x="40" y="1220" width="920" height="160" fill="#fff"/>`;
        s += `<line x1="40" y1="1228" x2="960" y2="1228" stroke="#000" stroke-width="2"/>`;
        A.reseed(21);
        for (let row = 0; row < 5; row++) for (let i = 0; i < 24; i++) {
          s += A.tiny(70 + i * 37 + (row % 2) * 18 + A.rnd() * 8, 1248 + row * 26, 0.7 + row * 0.12, 'lie');
        }
        for (let i = 0; i < 60; i++) s += `<circle cx="${50 + A.rnd() * 900}" cy="${990 + A.rnd() * 380}" r="${1.5 + A.rnd() * 2.5}" fill="#fff" stroke="#000" stroke-width="0.8"/>`;
        s += A.box(560, 1004, 380, ['The Long War ended', 'in one word.'], { dark: true });
        return s;
      },
    };
    const extra =
      A.bubble(760, 474, 0, 0, ['Kasane.', 'Hold my name.'], { tail: [760, 540], fs: 26 }) +
      A.bubble(215, 560, 0, 0, ["I've got it.", '...Come back.'], { tail: [250, 620], fs: 26 });
    return A.page([p1, p2, p3, p4, p5], extra, '2');
  }

  // ---------- Test page B: chapter 1, page 14 ("Cut to the Chase") ----------
  function cutToTheChase() {
    const p1 = {
      pts: [[500, 40], [960, 40], [960, 470], [500, 470]],
      draw() {
        let s = `<rect x="500" y="40" width="460" height="430" fill="url(#toneL)"/>`;
        s += A.bust({ who: 'kuro', ex: 'smug', x: 760, y: 300, s: 1.3, flip: true, cloth: '#111', look: -3 });
        return s;
      },
    };
    const p2 = {
      pts: [[40, 40], [478, 40], [478, 470], [40, 470]],
      draw() {
        // His forearm: six red lines, the marks of the Ichimonji.
        let s = A.path('M40,356 L360,338 L366,444 L40,466 Z', { fill: '#fff', stroke: '#000', 'stroke-width': 4 });
        s += `<rect x="352" y="318" width="96" height="132" rx="34" fill="#fff" stroke="#000" stroke-width="4"/>`;
        s += A.path('M380,330 L380,372 M408,326 L408,372 M432,334 L430,372 M352,390 C380,384 410,388 446,384', { stroke: '#000', 'stroke-width': 3, fill: 'none' });
        let m = '';
        for (let i = 0; i < 6; i++) m += `<line x1="${84 + i * 44}" y1="${362 - i * 2}" x2="${110 + i * 44}" y2="${452 - i * 2}" stroke="${C.abridge}" stroke-width="6" stroke-linecap="round"/>`;
        s += A.g(m, { filter: 'url(#glow-abridge)' });
        s += A.bubble(262, 246, 0, 0, ['Anything with a', 'beginning and an end,', 'I cut out the middle.'], { fs: 23, tail: [330, 330] });
        return s;
      },
    };
    const p3 = {
      pts: [[40, 492], [960, 492], [960, 800], [40, 800]],
      draw() {
        // What the word does, drawn as what it is: the distance between them is a sentence, and he cuts out the middle.
        let s = `<rect x="40" y="492" width="920" height="308" fill="url(#toneL)"/>`;
        const strip = (x, w, rot = 0, op = 1) => A.g(`<rect x="0" y="-34" width="${w}" height="68" fill="#fff" stroke="#000" stroke-width="4"/>`, { transform: `translate(${x} 650) rotate(${rot})`, opacity: op });
        s += strip(70, 250) + strip(680, 250);
        s += A.text(195, 650, ['there'], 34, 'f-s') + A.text(805, 650, ['here'], 34, 'f-s');
        s += A.g(`<rect x="-150" y="-30" width="300" height="60" fill="#fff" stroke="#000" stroke-width="3" stroke-dasharray="10 8"/>` +
          A.text(0, 0, ['. . . ten meters . . .'], 26, 'f-s', '#777'), { transform: 'translate(500 726) rotate(6)', opacity: 0.8 });
        s += A.g(`<line x1="330" y1="590" x2="340" y2="712" stroke="${C.abridge}" stroke-width="7"/><line x1="670" y1="590" x2="660" y2="712" stroke="${C.abridge}" stroke-width="7"/>`, { filter: 'url(#glow-abridge)' });
        s += A.path('M360,600 L470,600 M450,586 L474,600 L450,614 M640,600 L530,600 M550,586 L526,600 L550,614', { stroke: '#000', 'stroke-width': 4, fill: 'none' });
        s += A.sfx(500, 560, 'SNIP', 60, { col: C.abridge, rot: -6 });
        s += A.box(70, 512, 250, ['From here to', 'there is a sentence.'], { fs: 22 });
        return s;
      },
    };
    const p4 = {
      pts: [[520, 822], [960, 822], [960, 1374], [520, 1374]],
      draw() {
        let s = A.speed(520, 822, 960, 1374, 0, 70, '#000', 3);
        s += `<line x1="520" y1="1180" x2="960" y2="1120" stroke="${C.abridge}" stroke-width="5" filter="url(#glow-abridge)"/>`;
        s += A.sfx(740, 930, 'ABRIDGE:', 52, { cls: 'f-w', ls: 6 });
        s += A.sfx(740, 1030, 'CUT TO', 104, { col: C.abridge, glow: 'abridge', cls: 'f-w', sw: 8 });
        s += A.sfx(740, 1140, 'THE', 70, { col: C.abridge, glow: 'abridge', cls: 'f-w', sw: 8 });
        s += A.sfx(740, 1262, 'CHASE', 120, { col: C.abridge, glow: 'abridge', cls: 'f-w', sw: 9 });
        return s;
      },
    };
    const p5 = {
      pts: [[40, 822], [498, 822], [498, 1374], [40, 1374]],
      draw() {
        // No movement shown: he is simply there. The red seam is where the distance used to be.
        let s = `<rect x="40" y="822" width="460" height="560" fill="url(#tone)"/>`;
        s += A.g(`<path d="M80,860 C120,980 70,1100 110,1230" stroke="${C.abridge}" stroke-width="4" fill="none"/>`, { filter: 'url(#glow-abridge)' });
        s += A.head({ who: 'kuro', ex: 'grin', x: 300, y: 1010, s: 2.1, flip: true, look: -4 });
        s += A.head({ who: 'shion', ex: 'shock', x: 120, y: 1300, s: 1.3, glow: true });
        s += A.bubble(170, 900, 140, 90, ['Boo.'], { fs: 34, tail: [222, 960] });
        s += A.sfx(250, 1290, '!!', 90, { rot: 8 });
        return s;
      },
    };
    const extra =
      A.bubble(735, 108, 0, 0, ['You keep backing', 'up, smudge-face.'], { fs: 26, tail: [760, 190] }) +
      A.bubble(588, 300, 0, 0, ['Let me', 'save us', 'both some', 'time.'], { fs: 25, tail: [680, 300] }) +
      A.bubble(178, 108, 0, 0, ['My word is', 'ABRIDGE.'], { fs: 30, tail: [250, 200] });
    return A.page([p1, p2, p3, p4, p5], extra, '14');
  }

  window.PAGES = [
    { no: 2, title: 'Kagerō Field', note: 'Test page: the cold open. A soldier speaks his word whole.', svg: kageroField },
    { no: 14, title: 'Cut to the Chase', note: 'Test page: a technique shown as name, explanation, picture of the idea, and result.', svg: cutToTheChase },
  ];
})();
