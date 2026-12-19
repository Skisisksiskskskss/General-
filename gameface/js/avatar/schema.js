// Every choice the avatar builder offers. Original characters: big round heads,
// simple bean bodies, bold outlines — in the spirit of the style the user likes,
// without copying any existing character.
import { pick, seeded } from '../lib/util.js';

export const PALETTE = [
  '#FF5B3B', '#FF8A2A', '#FFC83A', '#FFE66B', '#B6E43F', '#38D39F', '#2EC4C4', '#43B4FF',
  '#5B7CFF', '#9B6BFF', '#D36BFF', '#FF73B9', '#FFA9CF', '#C98A5B', '#7B5236', '#F4EFE6',
  '#C2CAD8', '#7D889C', '#3B4050', '#25122F'
];

export const OPTIONS = {
  headShape: [
    ['round', 'Round'], ['wide', 'Wide'], ['tall', 'Tall'], ['boxy', 'Boxy'], ['drop', 'Drop']
  ],
  bodyShape: [
    ['bean', 'Bean'], ['pill', 'Pill'], ['block', 'Block'], ['bell', 'Bell'], ['pear', 'Pear'], ['tiny', 'Tiny']
  ],
  pattern: [
    ['none', 'None'], ['belly', 'Belly'], ['stripes', 'Stripes'], ['spots', 'Spots'], ['split', 'Split'],
    ['zigzag', 'Zigzag'], ['stars', 'Stars'], ['check', 'Checks']
  ],
  marking: [
    ['none', 'None'], ['muzzle', 'Muzzle'], ['mask', 'Mask'], ['patch', 'Eye patch'], ['stripe', 'Forehead stripe'], ['cap', 'Two-tone']
  ],
  eyes: [
    ['ovals', 'Ovals'], ['dots', 'Dots'], ['big', 'Big'], ['beans', 'Beans'], ['sleepy', 'Sleepy'], ['sparkle', 'Sparkle'],
    ['angry', 'Grumpy'], ['cyclops', 'Cyclops'], ['visor', 'Visor'], ['shades', 'Shades'], ['happy', 'Happy']
  ],
  brows: [
    ['none', 'None'], ['flat', 'Flat'], ['arched', 'Arched'], ['angry', 'Angry'], ['worried', 'Worried'], ['bushy', 'Bushy']
  ],
  mouth: [
    ['smile', 'Smile'], ['grin', 'Grin'], ['open', 'Open'], ['flat', 'Flat'], ['smirk', 'Smirk'], ['fangs', 'Fangs'],
    ['buck', 'Buck teeth'], ['cat', 'Cat'], ['o', 'Ooh'], ['tongue', 'Tongue'], ['wobbly', 'Wobbly']
  ],
  cheeks: [
    ['none', 'None'], ['blush', 'Blush'], ['freckles', 'Freckles'], ['whiskers', 'Whiskers'], ['paint', 'Face paint']
  ],
  top: [
    ['none', 'None'], ['tuft', 'Tuft'], ['spikes', 'Spikes'], ['swoop', 'Swoop'], ['bob', 'Bob'], ['mohawk', 'Mohawk'],
    ['curls', 'Curls'], ['flame', 'Flame'], ['antenna', 'Antennae'], ['catears', 'Cat ears'], ['bunny', 'Bunny ears'],
    ['bear', 'Bear ears'], ['horns', 'Horns'], ['sprout', 'Sprout'], ['beanie', 'Beanie'], ['cap', 'Cap'],
    ['tophat', 'Top hat'], ['crown', 'Crown'], ['party', 'Party hat'], ['wizard', 'Wizard hat'],
    ['headphones', 'Headphones'], ['bow', 'Bow'], ['halo', 'Halo']
  ],
  accessory: [
    ['none', 'None'], ['bowtie', 'Bow tie'], ['tie', 'Tie'], ['scarf', 'Scarf'], ['chain', 'Chain'],
    ['collar', 'Collar'], ['badge', 'Star badge'], ['mic', 'Microphone'], ['cape', 'Cape']
  ],
  arms: [['nubs', 'Nubs'], ['noodle', 'Noodles'], ['mitts', 'Mitts'], ['none', 'None']],
  legs: [['stubs', 'Stubs'], ['feet', 'Feet'], ['none', 'None']],
  outline: [['bold', 'Bold'], ['thin', 'Thin'], ['none', 'None']],
  idle: [['bob', 'Bob'], ['sway', 'Sway'], ['bounce', 'Bounce'], ['float', 'Float'], ['still', 'Still']],
  talk: [['chomp', 'Chomp'], ['wobble', 'Wobble'], ['pop', 'Pop']]
};

export const DEFAULT_AVATAR = {
  v: 1,
  headShape: 'round', headSize: 1, headColor: '#43B4FF', headLinked: true,
  bodyShape: 'bean', bodyWidth: 1, bodyHeight: 1, bodyColor: '#43B4FF',
  pattern: 'belly', patternColor: '#FFE66B',
  marking: 'none', markingColor: '#F4EFE6',
  eyes: 'ovals', eyeSize: 1, eyeSpacing: 1, eyeColor: '#25122F',
  brows: 'none',
  mouth: 'smile', mouthColor: '#7A1F3D',
  cheeks: 'blush', cheekColor: '#FF73B9',
  top: 'tuft', topColor: '#25122F',
  accessory: 'none', accessoryColor: '#FF5B3B',
  arms: 'nubs', legs: 'stubs',
  outline: 'bold', outlineColor: '#25122F',
  idle: 'bob', talk: 'chomp'
};

export function normalizeAvatar(a) {
  const out = { ...DEFAULT_AVATAR, ...(a || {}) };
  for (const [k, list] of Object.entries(OPTIONS)) {
    if (!list.some(([v]) => v === out[k])) out[k] = DEFAULT_AVATAR[k];
  }
  for (const k of ['headSize', 'bodyWidth', 'bodyHeight', 'eyeSize', 'eyeSpacing']) {
    const n = Number(out[k]);
    out[k] = Number.isFinite(n) ? Math.min(1.25, Math.max(0.8, n)) : 1;
  }
  for (const k of Object.keys(out)) {
    if (/Color$/.test(k) && !/^#[0-9a-f]{6}$/i.test(String(out[k]))) out[k] = DEFAULT_AVATAR[k] || '#43B4FF';
  }
  if (out.headLinked) out.headColor = out.bodyColor;
  return out;
}

// HSL helpers for harmonious random colours.
function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const x = v => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + x(f(0)) + x(f(8)) + x(f(4));
}

export function randomAvatar(r = Math.random) {
  const hue = Math.floor(r() * 360);
  const body = hsl(hue, 70 + r() * 25, 52 + r() * 14);
  const accent = hsl((hue + 140 + r() * 80) % 360, 85, 62);
  const light = hsl(hue, 85, 84);
  const p = k => pick(OPTIONS[k], r)[0];
  const top = p('top');
  return normalizeAvatar({
    headShape: p('headShape'), headSize: 0.9 + r() * 0.3,
    bodyShape: p('bodyShape'), bodyWidth: 0.88 + r() * 0.26, bodyHeight: 0.88 + r() * 0.22,
    bodyColor: body, headLinked: r() < 0.8, headColor: r() < 0.5 ? light : body,
    pattern: p('pattern'), patternColor: r() < 0.5 ? light : accent,
    marking: r() < 0.65 ? 'none' : p('marking'), markingColor: light,
    eyes: p('eyes'), eyeSize: 0.9 + r() * 0.25, eyeSpacing: 0.85 + r() * 0.3,
    eyeColor: r() < 0.75 ? '#25122F' : hsl((hue + 180) % 360, 70, 35),
    brows: r() < 0.5 ? 'none' : p('brows'),
    mouth: p('mouth'), mouthColor: '#7A1F3D',
    cheeks: p('cheeks'), cheekColor: '#FF73B9',
    top, topColor: r() < 0.5 ? accent : hsl((hue + 30) % 360, 60, 28),
    accessory: r() < 0.4 ? 'none' : p('accessory'), accessoryColor: accent,
    arms: p('arms'), legs: p('legs'),
    outline: r() < 0.85 ? 'bold' : 'thin', outlineColor: '#25122F',
    idle: p('idle'), talk: p('talk')
  });
}

// Starter characters for the builder and the demo cast. All original.
export const PRESETS = [
  { name: 'Sunny', a: { headShape: 'round', bodyShape: 'bean', bodyColor: '#FFC83A', pattern: 'belly', patternColor: '#FFF4C2', eyes: 'ovals', mouth: 'grin', cheeks: 'blush', top: 'tuft', topColor: '#FF8A2A', accessory: 'bowtie', accessoryColor: '#FF5B3B', arms: 'nubs', legs: 'stubs', idle: 'bounce' } },
  { name: 'Bloop', a: { headShape: 'wide', headSize: 1.1, bodyShape: 'tiny', bodyColor: '#43B4FF', pattern: 'spots', patternColor: '#A9DBFF', eyes: 'big', mouth: 'open', cheeks: 'none', top: 'antenna', topColor: '#FFE66B', arms: 'noodle', legs: 'feet', idle: 'float' } },
  { name: 'Grumbo', a: { headShape: 'boxy', bodyShape: 'block', bodyColor: '#9B6BFF', pattern: 'stripes', patternColor: '#C9B2FF', eyes: 'angry', brows: 'angry', mouth: 'flat', cheeks: 'none', top: 'horns', topColor: '#F4EFE6', accessory: 'chain', accessoryColor: '#FFC83A', arms: 'mitts', legs: 'stubs', idle: 'sway', talk: 'wobble' } },
  { name: 'Peaches', a: { headShape: 'round', bodyShape: 'pear', bodyColor: '#FF73B9', pattern: 'stars', patternColor: '#FFE66B', eyes: 'sparkle', mouth: 'cat', cheeks: 'blush', cheekColor: '#FF5B3B', top: 'bow', topColor: '#FF5B3B', accessory: 'collar', accessoryColor: '#F4EFE6', arms: 'nubs', legs: 'feet', idle: 'bob' } },
  { name: 'Rocket', a: { headShape: 'drop', bodyShape: 'pill', bodyColor: '#FF5B3B', pattern: 'zigzag', patternColor: '#FFC83A', eyes: 'visor', eyeColor: '#2EC4C4', mouth: 'smirk', cheeks: 'paint', cheekColor: '#FFE66B', top: 'flame', topColor: '#FF8A2A', accessory: 'scarf', accessoryColor: '#43B4FF', arms: 'noodle', legs: 'stubs', idle: 'bounce', talk: 'pop' } },
  { name: 'Moss', a: { headShape: 'tall', bodyShape: 'bell', bodyColor: '#38D39F', pattern: 'belly', patternColor: '#D7F7EA', eyes: 'sleepy', mouth: 'smile', cheeks: 'freckles', cheekColor: '#7B5236', top: 'sprout', topColor: '#B6E43F', accessory: 'none', arms: 'nubs', legs: 'feet', idle: 'sway' } },
  { name: 'Velvet', a: { headShape: 'round', headSize: 1.08, bodyShape: 'bean', bodyColor: '#3B4050', pattern: 'split', patternColor: '#7D889C', marking: 'mask', markingColor: '#C2CAD8', eyes: 'beans', mouth: 'fangs', cheeks: 'whiskers', top: 'catears', topColor: '#3B4050', accessory: 'cape', accessoryColor: '#FF5B3B', arms: 'nubs', legs: 'stubs', idle: 'bob', talk: 'chomp' } },
  { name: 'Toastie', a: { headShape: 'boxy', bodyShape: 'pill', bodyColor: '#C98A5B', pattern: 'check', patternColor: '#E9B98F', marking: 'muzzle', markingColor: '#F4EFE6', eyes: 'dots', mouth: 'buck', cheeks: 'blush', top: 'bear', topColor: '#7B5236', accessory: 'tie', accessoryColor: '#43B4FF', arms: 'mitts', legs: 'feet', idle: 'bob' } },
  { name: 'Zap', a: { headShape: 'wide', bodyShape: 'bell', bodyColor: '#2EC4C4', pattern: 'stripes', patternColor: '#FFE66B', eyes: 'shades', mouth: 'grin', cheeks: 'none', top: 'headphones', topColor: '#25122F', accessory: 'mic', accessoryColor: '#C2CAD8', arms: 'noodle', legs: 'stubs', idle: 'bounce', talk: 'pop' } },
  { name: 'Wiz', a: { headShape: 'round', bodyShape: 'bell', bodyColor: '#5B7CFF', pattern: 'stars', patternColor: '#FFE66B', eyes: 'cyclops', mouth: 'o', cheeks: 'none', top: 'wizard', topColor: '#9B6BFF', accessory: 'cape', accessoryColor: '#25122F', arms: 'mitts', legs: 'none', idle: 'float' } }
].map(p => ({ name: p.name, avatar: normalizeAvatar({ ...p.a, headLinked: !p.a.headColor }) }));

export function presetAvatar(name) {
  return (PRESETS.find(p => p.name === name) || PRESETS[0]).avatar;
}

export function seededAvatar(seed) { return randomAvatar(seeded(seed)); }
