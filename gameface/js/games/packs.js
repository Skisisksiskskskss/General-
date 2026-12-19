// Starter content for planning episodes, plus word associations the demo bots use.

export const LETTER_WORDS = [
  'pizza', 'ocean', 'robot', 'dragon', 'birthday', 'volcano', 'rainbow', 'pirate', 'snowman', 'castle', 'guitar', 'rocket',
  'library', 'jungle', 'circus', 'penguin', 'sandwich', 'thunder', 'hospital', 'camera', 'airport', 'vampire', 'garden',
  'mirror', 'treasure', 'hamburger', 'football', 'kitchen', 'unicorn', 'skeleton', 'popcorn', 'dinosaur', 'wizard',
  'blanket', 'island', 'telescope', 'zombie', 'bakery', 'lighthouse', 'carnival', 'snake', 'tornado', 'museum', 'piano',
  'astronaut', 'cactus', 'waterfall', 'detective', 'pajamas', 'fireworks', 'submarine', 'honey', 'magnet', 'parade'
];

// Associations so demo bots can give believable clues for any letter they roll.
export const ASSOC = {
  pizza: 'anchovies basil box cheese crust delivery dough extra friday garlic greasy hot italy italian jalapeno knead large mozzarella napkin oven pepperoni party round slice sauce tomato toppings takeout wedge yum',
  ocean: 'atlantic beach blue coral current deep dolphin endless fish girl huge island jellyfish kelp large marine navy octopus pacific reef salt sand sea shark tide underwater vast waves whale wet yacht zone',
  robot: 'android artificial beep battery bolts circuit computer droid electric factory gears humanoid intelligent jetpack laser machine metal mechanical nuts programmed remote steel tin unit voltage wires',
  dragon: 'ancient beast breath castle claws dungeon egg fire flames fly giant gold hoard huge knight lair legend magic monster mythical princess roar scales smoke tail treasure wings wyvern',
  birthday: 'age balloons bash cake candles celebration confetti decorations everyone friends gifts happy hat icing invitation january kids laughter month older party presents song surprise wishes year',
  volcano: 'ash blast boom crater dangerous eruption explode fire geology hawaii hot island jet krakatoa lava magma molten mountain pompeii rock smoke steam tremor vesuvius vent',
  rainbow: 'arc band beautiful bright colors double end fairy gold green indigo leprechaun light magic orange prism purple rain red spectrum storm sunshine sky violet wet yellow',
  pirate: 'ahoy anchor arr bandana barrel booty buccaneer captain cannon cutlass eyepatch flag gold hook island jolly keelhaul loot map mast matey ocean parrot plank rum sail ship sword treasure',
  snowman: 'buttons carrot coal cold december eyes frosty frozen gloves hat ice january kids melt mittens nose outside pipe round scarf snow snowball sticks white winter yard',
  castle: 'archer armor battle bridge court crown drawbridge dungeon emperor fort gate guard hall king knight lord moat noble palace princess queen royal stone tower throne wall',
  guitar: 'acoustic amplifier bass band chords concert electric fender frets gibson hendrix instrument jam keys lessons metal music neck pick play rock song strings strum tune ukulele',
  rocket: 'astronaut blast booster capsule countdown engine exhaust flight fuel galaxy gravity height ignition jet launch liftoff mars moon nasa orbit planet space speed thrust upward zoom'
};

const FILLER = {
  a: 'amazing', b: 'big', c: 'cool', d: 'definitely', e: 'everything', f: 'fun', g: 'great', h: 'huge', i: 'incredible',
  j: 'jolly', k: 'kinda', l: 'large', m: 'many', n: 'nice', o: 'obviously', p: 'popular', q: 'quite', r: 'really',
  s: 'super', t: 'totally', u: 'usual', v: 'very', w: 'wild', x: 'xtra', y: 'yes', z: 'zesty'
};
export function fillerFor(letter) { return FILLER[String(letter).toLowerCase()] || 'thing'; }

export const WRONG_GUESSES = {
  pizza: ['pasta', 'bread', 'lasagna', 'burger', 'cheese'], ocean: ['lake', 'sea', 'river', 'beach', 'pool'],
  robot: ['computer', 'machine', 'cyborg', 'toaster', 'android'], dragon: ['dinosaur', 'lizard', 'monster', 'phoenix', 'wizard'],
  birthday: ['party', 'wedding', 'christmas', 'cake', 'anniversary'], volcano: ['mountain', 'earthquake', 'fire', 'lava', 'geyser'],
  rainbow: ['sunset', 'prism', 'unicorn', 'sky', 'crayons'], pirate: ['sailor', 'captain', 'ship', 'parrot', 'viking'],
  snowman: ['winter', 'frosty', 'snowball', 'igloo', 'yeti'], castle: ['palace', 'kingdom', 'fortress', 'tower', 'mansion'],
  guitar: ['violin', 'banjo', 'bass', 'ukulele', 'piano'], rocket: ['spaceship', 'airplane', 'missile', 'satellite', 'shuttle']
};

export const TRIVIA = [
  ['What is the largest planet in our solar system?', 'Jupiter'],
  ['How many legs does a spider have?', '8'],
  ['Mix blue and yellow paint. What color do you get?', 'Green'],
  ['What is the capital of Japan?', 'Tokyo'],
  ['Which planet is called the Red Planet?', 'Mars'],
  ['How many sides does a hexagon have?', '6'],
  ['What is the tallest animal on land?', 'Giraffe'],
  ['Which gas do plants take in from the air?', 'Carbon dioxide'],
  ['In what year did people first walk on the Moon?', '1969'],
  ['What is the largest ocean on Earth?', 'Pacific'],
  ['How many players does a soccer team have on the field?', '11'],
  ['What is the chemical symbol for gold?', 'Au'],
  ['Which instrument usually has 88 keys?', 'Piano'],
  ['At how many degrees Fahrenheit does water freeze?', '32'],
  ['What is the smallest prime number?', '2'],
  ['The Sahara Desert is on which continent?', 'Africa'],
  ['How many minutes are in one day?', '1,440'],
  ['What fruit is the main ingredient in guacamole?', 'Avocado'],
  ['What is the longest bone in the human body?', 'Femur'],
  ['How many hearts does an octopus have?', '3'],
  ['Which planet is best known for its rings?', 'Saturn'],
  ['Which country gave the Statue of Liberty to the United States?', 'France'],
  ['What is the capital of Australia?', 'Canberra'],
  ['How many continents are there?', '7'],
  ['What do caterpillars turn into?', 'Butterflies or moths'],
  ['Which is the only mammal that can truly fly?', 'Bat'],
  ['What is the hottest planet in our solar system?', 'Venus'],
  ['How many strings does a standard guitar have?', '6'],
  ['What is frozen water called?', 'Ice'],
  ['Which ocean lies between Africa and Australia?', 'Indian Ocean']
];

export const DOODLES = [
  'sun', 'house', 'fish', 'cat', 'tree', 'rocket', 'pizza', 'snowman', 'ice cream', 'robot', 'castle', 'dragon',
  'bicycle', 'cactus', 'octopus', 'guitar', 'volcano', 'ghost', 'crown', 'umbrella', 'rainbow', 'spider', 'sandwich',
  'tornado', 'alien', 'penguin', 'hot dog', 'dinosaur', 'lighthouse', 'campfire', 'mushroom', 'snail', 'balloon',
  'whale', 'rollercoaster', 'toaster', 'unicorn', 'skateboard', 'kite', 'haunted house'
];

export const DEBATES = [
  ['Is a hot dog a sandwich?', 'Yes', 'No'],
  ['Is cereal a soup?', 'Yes', 'No'],
  ['Pineapple on pizza?', 'Delicious', 'A crime'],
  ['Fight one horse-sized duck or a hundred duck-sized horses?', 'One big duck', '100 tiny horses'],
  ['Is water wet?', 'Wet', 'Not wet'],
  ['Cats or dogs?', 'Cats', 'Dogs'],
  ['Fly or be invisible?', 'Fly', 'Invisible'],
  ['Does a straw have one hole or two?', 'One', 'Two'],
  ['Toilet paper: over or under?', 'Over', 'Under'],
  ['Time travel or teleporting?', 'Time travel', 'Teleporting'],
  ['Is a taco a sandwich?', 'Yes', 'No'],
  ['Lose all music or all movies forever?', 'No music', 'No movies'],
  ['Socks with sandals?', 'Allowed', 'Banned'],
  ['GIF: hard G or soft G?', 'Hard G', 'Soft G'],
  ['Explore space or the deep ocean?', 'Space', 'Deep ocean'],
  ['Clap when the plane lands?', 'Clap', 'Never'],
  ['Always 10 minutes late or always 20 minutes early?', 'Late', 'Early'],
  ['Breakfast for dinner?', 'Elite', 'Overrated'],
  ['Talk to animals or speak every language?', 'Animals', 'Every language'],
  ['Is a pop tart a ravioli?', 'Ravioli', 'Not ravioli'],
  ['Should you shower in the morning or at night?', 'Morning', 'Night'],
  ['Is a bird a robot?', 'Robot', 'Bird']
];

export const SECRET_IDEAS = {
  letters: ['alphabet', 'vowel', 'spelling', 'dictionary', 'syllable'],
  trivia: ['genius', 'encyclopedia', 'brain', 'smarty', 'quiz'],
  drawing: ['masterpiece', 'crayon', 'picasso', 'doodle', 'sketchy'],
  debate: ['objection', 'verdict', 'technically', 'debate', 'logic'],
  freestyle: ['chaos', 'banana', 'legendary', 'spicy', 'vibes']
};
