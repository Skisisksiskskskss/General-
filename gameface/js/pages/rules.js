// The rulebook. Numbers come from the show settings, so it never goes out of date.
import { html } from '../lib/html.js';
import { useStore } from '../store.js';
import { Icon } from '../ui/icons.js';
import { toast } from '../ui/kit.js';
import { withDefaults, GAME_NAMES } from '../data/rules.js';
import { PageHead } from './common.js';
import { copyText } from '../lib/util.js';

function sections(show) {
  const C = show.currency, c1 = show.currencyOne || C;
  return [
    ['format', 'The format', 'cast', [
      'Five of us, four per episode: one host and three players. The fifth sits out.',
      'Hosting goes around in a fixed order (set in Settings). Winning never changes who hosts next.',
      'The host picks who sits out when planning the episode. The site suggests whoever sat out least recently.',
      `A season is ${show.seasonLength} episodes. Episode ${show.seasonLength} of each season is the finale.`
    ]],
    ['winning', 'Points & winning', 'trophy', [
      'Each game hands out points its own way (below). The host can also add or take away points by hand.',
      'Most points at the end wins the episode.',
      'Tied for first at the end? The host can call sudden death: they read a question, the tied players buzz in, a wrong answer locks you out of that question, and the first right answer gets +1 and the win. The shop is closed until it is over.',
      show.tiePolicy === 'split' ? `Or the host can end it as a tie: tied winners share the win and split the payout, rounded down.` : 'Or the host can end it as a tie: tied winners share the win and each gets the full payout.',
      `The winner gets ${show.winnerPayout} ${C}${show.runnerUpPayout ? `, second place gets ${show.runnerUpPayout}` : ''}.`,
      'The standings rank by wins, then points, then secret words, and start over each season.'
    ]],
    ['wallet', `${C} & the shop`, 'coin', [
      `${C} carry over forever, seasons included. Nothing resets.`,
      `Spend them during a live episode from the studio's Shop panel. Max ${show.purchaseCap} purchases per person per episode.`,
      show.autoApprove ? 'Purchases go through instantly.' : 'The host approves each purchase (one click). They can say no if it would break their game.',
      'Every episode has the standard shop plus one special item the host invents for that episode.',
      ...show.shop.map(i => `${i.name} (${i.cost} ${i.cost === 1 ? c1 : C}): ${i.desc}`)
    ]],
    ['secret', 'The secret word', 'lock', [
      "Before the episode, the host locks in a secret word related to their game. Only the host's computer ever sees it.",
      `The first player to say it during the episode gets +${show.secretBonus}. The site listens for it and shows the host who said it and when, with a replay clip.`,
      'The host checks the replay and confirms. Detector false alarms get dismissed, misses can be awarded by hand.',
      'If the host says it, the word is burned: nobody can get it.',
      'No fishing: rattling off lists of words to hit it on purpose doesn\'t count. The host decides what counts as fishing.',
      'If nobody says it, it gets revealed at the end.'
    ]],
    ['letters', 'Letter Clues', 'type', [
      'Two clue-givers each get a random letter. Both see the secret target word; the guesser doesn\'t.',
      'Clue-givers take turns saying ONE word that starts with their letter. No saying the target word, no repeats.',
      'The guesser must guess after every clue.',
      'Letters swap every 3 rounds (a round = both givers clue once).',
      'The word is worth 3 points with the first letters, 2 after the first swap, 1 after the second. After that it\'s burned.',
      'When the guesser gets it, the clue-giver whose clue cracked it AND the guesser both score the current value.',
      'The guesser role rotates every word, so everyone gets to guess.',
      'Q, X and Z never come up by chance. They only show up through a Curse. Reroll swaps your own letter.',
      'Original rules are one click away in the planner: same guesser all game, 1 point to the last clue-giver, guessing optional.'
    ]],
    ['trivia', 'Buzzer Trivia', 'question', [
      'The host reads the question, then opens the buzzers. First buzz answers.',
      'Right answers score (usually 1 point). Wrong answers lock you out of that question; the others can buzz again.',
      'Buzzes are timed on each person\'s own computer, so a laggy connection doesn\'t cost you the buzz.'
    ]],
    ['drawing', 'Doodle Dash', 'brush', [
      'One player draws the prompt on screen, everyone else guesses by typing or saying it.',
      'Each correct guesser scores, and the drawer scores when the first person gets it.',
      'The drawer rotates every round. No letters or numbers in the drawing.'
    ]],
    ['debate', 'Hot Takes', 'ballot', [
      'The host drops a hot take with two sides. Everyone argues their case before the timer runs out.',
      'Then everyone votes, secretly, for the best argument. You can\'t vote for yourself.',
      'Most votes wins the points. Or the host judges, if they set it up that way.'
    ]],
    ['freestyle', 'Freestyle', 'wand', [
      'The host runs their own format with the toolbox: reveal cards, timers, random pickers, a buzzer for everyone and manual scoring.'
    ]],
    ['studio', 'Studio etiquette', 'headphones', [
      'Wear headphones. It keeps the recording clean and stops echo.',
      'Join from Chrome or Edge on a computer. Keep the studio tab open the whole time.',
      'Everyone records their own mic locally. When the episode ends, save your file and send it to whoever edits.',
      'Talking is how your avatar moves on stage, so the viewers see who is speaking.',
      'Mute (M) when you cough, sneeze or eat. Unmute before you buzz.'
    ]]
  ];
}

export function RulesPage() {
  const s = useStore();
  const show = withDefaults(s.show);
  const list = sections(show);
  function copyAll() {
    const text = `${show.name} rules\n\n` + list.map(([, title, , items]) => `${title.toUpperCase()}\n${items.map(i => '- ' + i).join('\n')}`).join('\n\n');
    copyText(text).then(() => toast('Rules copied as text', 'good'), () => toast('Copy failed', 'bad'));
  }
  return html`<${PageHead} title="Rules" color="sun" icon="book" sub=${`How ${show.name} works. Hosts can change the details of their own game, but these are the defaults.`}>
      <button class="btn lg" onClick=${copyAll}><${Icon} name="copy"/>Copy as text</button>
    </${PageHead}>
  <div class="wrap section rules-layout">
    <nav class="rules-toc card pad" aria-label="Rule sections">
      ${list.map(([id, title, icon]) => html`<a href=${'#rules'} onClick=${e => { e.preventDefault(); document.getElementById('r-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} key=${id}><${Icon} name=${icon} size=${18}/>${title}</a>`)}
    </nav>
    <div class="stack loose">
      ${list.map(([id, title, icon, items], i) => html`<section class="card pad-lg rule-card" id=${'r-' + id} key=${id}>
        <div class="row" style="margin-bottom:8px"><span class=${'rule-ic c' + (i % 5)}><${Icon} name=${icon} size=${26}/></span><h2 style="margin:0">${title}</h2>
          ${GAME_NAMES[id] ? html`<span class="chip tiny" style="margin-left:auto">Game</span>` : null}</div>
        <ul class="rule-list">${items.map((t, j) => html`<li key=${j}>${t}</li>`)}</ul>
      </section>`)}
    </div>
  </div>`;
}
