// Demo data: an original five-person cast with seven finished episodes and one coming up.
import { presetAvatar, normalizeAvatar } from '../avatar/schema.js';
import { seeded, pick } from '../lib/util.js';
import { DEFAULT_SHOW, winnersOf } from './rules.js';
import { LETTER_WORDS } from '../games/packs.js';

const DAY = 86400000;

export const DEMO_CAST = [
  { uid: 'pip', name: 'Pip', tagline: 'Invented Letter Clues. Still bitter about the letter Q.',
    avatar: { ...presetAvatar('Rocket'), top: 'spikes', topColor: '#25122F', accessory: 'scarf', accessoryColor: '#FFC83A' } },
  { uid: 'mango', name: 'Mango', tagline: 'Trivia goblin. Knows the capital of everything except their own state.',
    avatar: { ...presetAvatar('Sunny'), top: 'headphones', topColor: '#FF5B3B', accessory: 'mic', accessoryColor: '#C2CAD8', eyes: 'big' } },
  { uid: 'rook', name: 'Rook', tagline: 'Will argue either side. Usually both at once.',
    avatar: { ...presetAvatar('Grumbo'), top: 'tophat', topColor: '#25122F', accessory: 'bowtie', accessoryColor: '#FF73B9' } },
  { uid: 'juno', name: 'Juno', tagline: 'Draws like a toddler, guesses like a psychic.',
    avatar: { ...presetAvatar('Peaches'), bodyColor: '#43B4FF', patternColor: '#FFE66B', top: 'bunny', topColor: '#43B4FF', accessory: 'badge', accessoryColor: '#FFC83A' } },
  { uid: 'biscuit', name: 'Biscuit', tagline: 'Hoards tokens. Has never once bought a Shield.',
    avatar: { ...presetAvatar('Toastie'), top: 'beanie', topColor: '#38D39F', accessory: 'chain', accessoryColor: '#FFC83A' } }
];

// [host, game, title, players, sitOut, scores, secret word, said by (null = nobody, 'burn' = host said it), purchases]
const PAST = [
  ['juno', 'drawing', 'Pilot: Nobody Can Draw', ['pip', 'mango', 'rook'], 'biscuit', { pip: 4, mango: 6, rook: 3 }, 'crayon', 'rook', []],
  ['biscuit', 'trivia', 'Buzzer Beaters', ['pip', 'juno', 'mango'], 'rook', { pip: 5, juno: 4, mango: 7 }, 'genius', 'pip', [['mango', 'steal', 'pip']]],
  ['pip', 'letters', 'The Letter Q Incident', ['mango', 'rook', 'juno'], 'biscuit', { mango: 5, rook: 6, juno: 6 }, 'alphabet', null, []],
  ['mango', 'trivia', 'Capital Punishment', ['rook', 'juno', 'biscuit'], 'pip', { rook: 4, juno: 7, biscuit: 5 }, 'brain', 'biscuit', [['rook', 'double', null]]],
  ['rook', 'debate', 'Is Cereal Soup? (Yes.)', ['pip', 'juno', 'biscuit'], 'mango', { pip: 8, juno: 5, biscuit: 6 }, 'objection', 'juno', []],
  ['juno', 'drawing', 'Masterpiece Theater', ['pip', 'mango', 'biscuit'], 'rook', { pip: 5, mango: 5, biscuit: 8 }, 'masterpiece', 'burn', [['pip', 'steal', 'biscuit']]],
  ['biscuit', 'freestyle', 'Would You Rather Marathon', ['mango', 'rook', 'juno'], 'pip', { mango: 6, rook: 7, juno: 4 }, 'chaos', 'mango', [['juno', 'shield', null], ['juno', 'double', null]]]
];

const COST = { steal: 2, double: 2, shield: 1, reroll: 1, curse: 2 };

export function makeSeed(now = Date.now()) {
  const r = seeded(20261219);
  const members = {};
  DEMO_CAST.forEach((c, i) => {
    members[c.uid] = {
      uid: c.uid, name: c.name, tagline: c.tagline, avatar: normalizeAvatar(c.avatar),
      status: 'member', role: i === 0 ? 'admin' : 'member', joinedAt: now - 60 * DAY
    };
  });
  const show = { ...DEFAULT_SHOW, rotation: DEMO_CAST.map(c => c.uid), createdAt: now - 60 * DAY, admins: ['pip'] };
  const episodes = {}, ledger = {}, priv = {};
  let lid = 0;
  const addL = (row, at) => { const id = 'l' + (++lid); ledger[id] = { id, at, by: 'demo', ...row }; };

  PAST.forEach((p, i) => {
    const [host, game, title, players, sit, scores, word, saidBy, buys] = p;
    const n = i + 1, id = 'ep' + n;
    const date = now - (PAST.length - i) * 7 * DAY - 2 * 3600000;
    const dur = (38 + Math.floor(r() * 20)) * 60000;
    const timeline = [{ t: 0, kind: 'start', text: 'Episode started' }];
    if (game === 'letters') timeline.push({ t: 45000, kind: 'game', text: 'Letters rolled: T and M' });
    // Spread each player's points across the runtime.
    const pts = [];
    for (const u of players) for (let k = 0; k < (scores[u] || 0); k++) pts.push(u);
    const secretT = Math.floor(dur * (0.15 + r() * 0.6));
    const secretBy = saidBy && saidBy !== 'burn' ? saidBy : null;
    let skipped = false;
    for (const u of pts) {
      if (u === secretBy && !skipped) { skipped = true; continue; }
      timeline.push({ t: Math.floor(60000 + r() * (dur - 120000)), kind: 'point', uid: u, n: 1, text: pick(POINT_LINES[game], r) });
    }
    let secret = { word, byUid: null, t: null, burned: false };
    if (secretBy) {
      secret = { word, byUid: secretBy, t: secretT, burned: false, quote: quoteFor(word, r) };
      timeline.push({ t: secretT, kind: 'secret', uid: secretBy, n: 1, text: `Said the secret word “${word}”` });
    } else if (saidBy === 'burn') {
      secret = { word, byUid: null, t: secretT, burned: true, hostSaid: true };
      timeline.push({ t: secretT, kind: 'burn', uid: host, text: `Host said “${word}” — word burned` });
    }
    const purchases = [];
    buys.forEach(([u, item, target], k) => {
      const t = Math.floor(dur * (0.3 + 0.2 * k + r() * 0.1));
      purchases.push({ uid: u, item, target, cost: COST[item], t });
      timeline.push({ t, kind: 'item', uid: u, text: itemLine(item, target) });
      addL({ uid: u, amount: -COST[item], kind: 'purchase', episodeId: id, item, note: itemLine(item, target) }, date + t);
    });
    timeline.push({ t: dur, kind: 'end', text: 'Episode ended' });
    timeline.sort((a, b) => a.t - b.t);
    const ep = {
      id, number: n, title, date, status: 'done', hostUid: host, playerUids: players, sitOutUid: sit,
      game: { type: game, config: {} }, special: null, scores, secret, timeline, purchases,
      startedAt: date, endedAt: date + dur, duration: dur, createdAt: date - 3 * DAY
    };
    ep.winners = winnersOf(ep);
    episodes[id] = ep;
    for (const w of ep.winners) addL({ uid: w, amount: 3, kind: 'payout', episodeId: id, note: ep.winners.length > 1 ? 'Tied for the win' : 'Won the episode' }, date + dur + 60000);
  });

  // Episode 8: Pip hosts Letter Clues. Ready to go.
  const next = new Date(now + 3 * DAY);
  next.setHours(19, 0, 0, 0);
  episodes.ep8 = {
    id: 'ep8', number: 8, title: 'Letter Clues: Refined', date: next.getTime(), status: 'ready',
    hostUid: 'pip', playerUids: ['mango', 'rook', 'biscuit'], sitOutUid: 'juno',
    game: { type: 'letters', config: { preset: 'refined', ladder: [3, 2, 1], swapEvery: 3, rotateGuesser: true, guesserScores: true, noHard: true, timer: 0 } },
    special: { name: 'Golden Letter', cost: 3, desc: 'At the next letter swap, you choose your own letter.' },
    scores: {}, secret: null, secretSet: true, timeline: [], purchases: [], createdAt: now - DAY
  };
  priv.ep8 = { secretWord: 'alphabet', words: LETTER_WORDS.slice(0, 12) };

  return { v: 1, show, members, episodes, ledger, priv, seededAt: now };
}

const POINT_LINES = {
  letters: ['Clue landed', 'Guessed it', 'Nailed the word'],
  trivia: ['Buzzed in first', 'Correct answer', 'Stole the question'],
  drawing: ['Guessed the doodle', 'Drawing got guessed', 'Speed guess'],
  debate: ['Won the vote', 'Best argument', 'Crowd favourite'],
  freestyle: ['Point from the host', 'Won the round', 'Bonus point']
};

function itemLine(item, target) {
  const names = { steal: 'Steal', double: 'Double Up', shield: 'Shield', reroll: 'Reroll', curse: 'Curse' };
  return 'Used ' + names[item] + (target ? ' on ' + DEMO_CAST.find(c => c.uid === target)?.name : '');
}

function quoteFor(word, r) {
  const q = [
    `wait, is that ${word}? no way`, `okay that is pure ${word} energy`, `honestly ${word} is the answer`,
    `you can't just say ${word} like that`
  ];
  return pick(q, r);
}
