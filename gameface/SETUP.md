# Setting up the real Gameface site

The demo runs entirely in your browser. To share the site with the other four you
connect it to a free Firebase project (Google's app backend). One person does this
once; it takes about 15 minutes. Nothing here costs money on the free Spark plan.

## 1. Create the Firebase project

1. Go to <https://console.firebase.google.com> and **Add project**. Call it anything
   (for example `gameface-show`). You can turn Google Analytics off.
2. **Build → Authentication → Get started → Sign-in method → Google → Enable.**
   Pick a support email and save.
3. **Build → Firestore Database → Create database.** Choose **production mode** and
   a location near you.
4. **Firestore → Rules:** replace everything with the contents of
   [`firestore.rules`](firestore.rules) and press **Publish**. (The setup page in
   the app has a "Copy the rules" button too.) These rules are what keep the site
   private:
   - only members the admin approved can read anything;
   - only admins can change show settings or approve people;
   - the secret word and game content live in a document only that episode's host can read.

## 2. Put the site online

Pick one.

### Option A: GitHub Pages (simplest if the code already lives on GitHub)

1. In the repository on GitHub: **Settings → Pages → Build and deployment →
   Deploy from a branch**, pick the branch and the `/ (root)` folder, save.
2. After a minute the site is at
   `https://<your-github-name>.github.io/<repo-name>/gameface/`.
3. In Firebase: **Authentication → Settings → Authorized domains → Add domain**:
   `<your-github-name>.github.io`.

The repository can stay private only on paid GitHub plans; on a free plan the code
is public. That's fine, because nothing secret lives in the code (see the note on the
config below). The data stays private because of sign-in and the rules.

### Option B: Firebase Hosting

From this `gameface/` folder (Node.js needed):

```sh
npx firebase-tools login
npx firebase-tools deploy --only hosting,firestore:rules --project <your-project-id>
```

The site goes to `https://<your-project-id>.web.app`. That domain is already
authorized for sign-in. This also publishes the security rules, so you can skip
step 1.4 if you go this way.

## 3. Connect the site to the project

1. In Firebase: **Project settings (gear) → Your apps → `</>` (Web)**. Give it any
   nickname. Leave "Firebase Hosting" unticked (Option B sets that up separately).
   Firebase shows a `firebaseConfig = { ... }` block.
2. Two ways to hand that config to the site:
   - **Easiest:** open the site and go to `#setup` (or press "Set up the real site"
     in the demo). Paste the block and press **Connect & sign in**. This browser is now
     connected. Settings → Members then gives you an **invite link** that connects the
     others' browsers.
   - **Automatic for everyone:** paste the config into [`config.js`](config.js):

     ```js
     window.GAMEFACE_FIREBASE = { apiKey: "…", authDomain: "…", projectId: "…", appId: "…" };
     ```

     Commit and deploy, and every visitor connects without an invite link.

The web config is **not a secret**. Every Firebase web app ships it to the browser.
Access is controlled by Google sign-in and the security rules, not by hiding the config.

## 4. Let everyone in

1. **You sign in first.** The very first account to sign in becomes the admin. The
   site writes a one-time marker, so nobody can claim it later.
2. Send the others the site address (or the invite link). They sign in with Google
   and land on a "waiting for the admin" screen.
3. Open **Settings (gear) → Members** and press **Let them in** for each person.
   Approved members join the end of the hosting order.
4. **Settings → Hosting order:** use the arrows to put the five of you in your real rotation.
5. **Settings → Show:** check the payouts, the purchase cap (2), the season length and
   the currency name. "Tokens" is a placeholder; rename it to whatever you like
   (Chips, Stars, Bucks, Faces…).
6. Everyone opens **their avatar** (the round button top right), picks their podcast
   name and builds their character.

An admin can also make other admins, remove access, adjust wallets by hand, edit the
shop, and back up or restore all the data (Settings → Data).

## 5. Recording day

Everyone: **Chrome or Edge on a computer, wearing headphones.**

1. **Before the episode**, the host opens **Plan** for their episode (Home →
   "Edit plan"): picks the game, who sits out, the host special, the game content
   (words, questions, prompts or topics) and **locks in the secret word**. Only
   the host's account can ever read the word.
2. At recording time everyone opens the episode and presses **Open your studio**.
   The preflight checks the mic and the browser, then **Enter the studio**.
3. The host presses **Start episode**. That starts the episode clock and everyone's
   local recording.
4. During the show:
   - The host runs the game from the panel under the stage; the toolbox handles
     scores, cards, timers, random pickers and sound effects.
   - Players use their own panel (clues, guesses, buzzers, drawing, votes) and the
     **Shop** panel. The host allows each purchase with one click.
   - Every player's browser listens for the secret word on their own mic and sends a
     transcript to the host only. When it hears the word, the host gets a card saying
     who said it and when, with a **replay** of the moment. **Award** if it's right,
     **Not it** if the detector misheard. If it missed one, there's "the detector
     missed it" for awarding by hand.
5. The host presses **End episode**, then **Save results & pay out**. The scores,
   the timeline and the wallet payouts are saved for everyone.
6. **Everyone presses Save on their own track** in the wrap-up box, and sends it to
   whoever edits. The file name says where it starts on the episode clock, for
   example `Gameface-ep8-Pip-starts-at-0.18s.webm`. The host also gets a "Backup mix"
   of everyone (lower quality, in case a track is lost) and a sound-effects track.

Recordings are written to the browser's storage every two seconds. If a tab crashes
or closes mid-episode, the part before the crash is safe: when you open the studio
again, the preflight lists it under "Recordings from earlier in this episode" with a
Save button. The file name says where it starts on the clock. The episode page also
lists every recording that computer made for that episode.

### The video (avatar stage)

Press **Stage window** in the studio to open the stage on its own in a new window.
Put it on a spare screen or full screen (F). Then either:

- press **Record stage** in that window (Chrome asks which tab to capture; pick the
  stage). The download's start time is shown so it lines up with the audio; or
- capture the window with OBS or any screen recorder.

The avatars' mouths move with each person's voice, and points, items, the secret-word
mascot and the winner all animate on stage.

### Editing

Each episode page has an **Editor kit**:

- Audacity labels (every point, item and secret-word moment);
- YouTube chapters;
- a CSV of markers;
- episode notes.

All of them are timed from when the host pressed Start, so they line up with the
tracks once each track is shifted to its "starts at" time.

## Voice troubleshooting

Voice goes straight between your computers (WebRTC), so it is free and private. If
one person can never hear the others, their network probably blocks direct
connections (some school, work or mobile networks do). Add a TURN relay under
**Settings → Voice** (several providers have free tiers); everyone rejoins the
studio after that.

## Speech detection notes

The secret-word detector uses the speech recognition built into Chrome and Edge,
which sends the audio to the browser maker's speech service to turn it into text.
It only listens while you're in the studio, and the text only goes to that episode's
host. Anyone who'd rather not use it can switch off **Listen for the secret word** in
the studio's React panel (remembered per computer). The host can still award the
secret word by hand.

## How much of the free plan this uses

The live game runs over the same peer-to-peer connections as the voice. Firestore
only carries connection setup, presence and a state backup every few seconds, so a
one-hour episode uses a couple of thousand writes. That's well inside the Spark
plan's daily free quota.

## Testing it locally (optional, for whoever maintains the code)

```sh
node tests/serve.js 8780             # then open http://localhost:8780/?demo
```

End-to-end test against the Firebase emulators (Java 11+). It covers four accounts,
approval, the rules, WebRTC between four browsers, a Letter Clues round, the secret
word, purchases and saving:

```sh
npx firebase-tools@13 emulators:start --only auth,firestore --project demo-gameface
node tests/e2e-firebase.js           # in another terminal
```

`?emu` on any URL points the site at the local emulators.
