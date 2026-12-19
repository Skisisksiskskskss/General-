# Gameface

A private clubhouse site for the Gameface podcast: five members, a rotating host, games
with points, a currency to spend mid-game, and a secret word in every episode. It
replaces "record on Google Meet and keep score in our heads" with one place for:

- **Episodes**: plan the next one (game, sit-out, content, host special, secret word),
  see every past episode with results, a timeline and an editor kit.
- **Thumbnail maker**: every finished episode can draw its own 1280×720 YouTube
  thumbnail from the cast's avatars: Winner, Lineup or Versus layouts, your headline
  and sticker, eight backgrounds, and a spoiler-free "All gasping" option. Before an
  episode is played, the same card makes a teaser starring the host.
- **Studio**: built-in voice chat for the five of you, the host's game controls and
  toolbox, players' panels, the shop, and everyone's local recording.
- **Secret-word detector**: each player's browser listens on their own mic; the host
  sees who said the word and when, replays the moment, and awards it or throws it out.
- **Stage**: an animated, Saturday-morning-cartoon avatar gameshow stage for watchers.
  Mouths move with each voice; points, items, letters, drawings, votes and the
  winner all play out on stage. Open it in its own window and record it for the video.
  One switch puts a "How to play" card on stage, written from the episode's own game
  settings, so new viewers can follow along.
- **Avatars**: everyone builds a simple round-headed character (heads, eyes, mouths,
  hair, hats, outfits, colours) and picks their podcast name.
- **Standings, wallets and the shop**: season table and records; wallets that never
  reset; the standard shop plus one host special per episode; at most 2 purchases per
  person per episode.
- **Sudden death**: if players are tied for first when the host ends the episode, the
  host can run a buzz-off instead of a shared win. One question at a time, tied players
  buzz in, a wrong answer locks you out, the first right answer gets +1 and the win.
- **Rules**: the show's rules as a page, generated from the current settings.

Games built in:

- **Letter Clues**: the refined version, with a rotating guesser, 3/2/1 values that
  drop at each letter swap, and no Q/X/Z by chance. The original rules are one
  switch away.
- **Buzzer Trivia**.
- **Doodle Dash**: drawing.
- **Hot Takes**: debate and vote.
- **Freestyle**: cards, timers, pickers and manual scoring for anything else.

## Try it

- **Demo:** open `index.html?demo` (any static server; see below). Everything runs in
  your browser with five pretend members. Use the DEMO button to switch seats.
- **Watch a bot show:** `?demo#watch`. Bots play a full episode on the real engine and
  stage, voices included.
- **The real thing:** see [SETUP.md](SETUP.md). You need a free Firebase project, and
  one person spends about 15 minutes on it.

```sh
node tests/serve.js 8780   # then open http://localhost:8780/?demo
```

Works best in Chrome or Edge on a computer. The hub pages also work on phones.

## How it's built

- Plain ES modules, no build step: [Preact](https://preactjs.com) + [htm](https://github.com/developit/htm),
  vendored in `vendor/` along with the Firebase JS SDK (licences in `vendor/LICENSES.txt`).
- Data:
  - **demo**: `localStorage` + `BroadcastChannel`;
  - **real**: Firebase Auth (Google sign-in) + Firestore, with the security rules in
    `firestore.rules`.
- Live play: the host's browser runs the game engine, and its state goes to everyone
  over WebRTC data channels on the same peer-to-peer mesh as the voice. Firestore
  carries signalling, presence and a backup.
- Recording: `MediaRecorder` per person, written to IndexedDB every 2 s (crash-safe).
  The host also records a backup mix and a sound-effects track.

```
index.html, config.js      entry point; optional Firebase config for automatic connection
js/data/                   backends (local demo, Firebase), show rules, seed data
js/avatar/                 avatar schema, renderer, animation
js/pages/                  hub pages (home, episodes, plan, cast, standings, shop, rules, settings, access)
js/studio/                 session, host engine, speech listener, exports, recovery
js/games/                  Letter Clues, Trivia, Doodle Dash, Hot Takes, Freestyle
js/stage/                  watcher stage and sound effects
js/voice/                  WebRTC mesh, levels, recorder, replay ring buffer
js/demo/                   demo bots, doodles, watch page
tests/                     static server, screenshot flows, Firebase emulator end-to-end test
```

## Tests

- `node tests/e2e-firebase.js` runs against the Firebase emulators (see SETUP.md). It
  covers:
  - four accounts, first-admin and approval;
  - the security rules;
  - WebRTC between four browsers;
  - a Letter Clues round over data channels;
  - the secret word, purchases, a sudden-death buzz-off, saving results and payouts;
  - recording recovery.
- `node tests/e2e-suddendeath.js` runs in demo mode, no Firebase needed: the tie choice,
  the buzz-off with bots (wrong answer, lockout, right answer) and a bot-only show that
  explains the rules on stage and must end with one winner.
- `node tests/e2e-thumbnail.js` runs in demo mode: each thumbnail layout and option
  redraws the 1280×720 picture, a tie gets its own sticker, Download saves a PNG, and
  an unplayed episode gets the host teaser instead.
- `node tests/flow.js script.json` runs scripted browser steps with screenshots.
