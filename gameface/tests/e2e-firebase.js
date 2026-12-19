// End-to-end test of the real (Firebase) mode against the local emulators:
//   firebase emulators:start --only auth,firestore --project demo-gameface
//   node tests/e2e-firebase.js
// Four fake Google accounts sign in, the first becomes admin and approves the rest,
// the security rules get poked, then a Letter Clues round runs over WebRTC between
// four browser contexts (fake microphones) and the results get saved.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 8781;
const BASE = `http://localhost:${PORT}/?emu`;
const shots = process.env.SHOTS || '';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failures++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitFor(page, fn, arg, ms = 15000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }); return true; } catch { return false; }
}

(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, 'serve.js'), String(PORT)], { stdio: 'ignore' });
  await sleep(600);
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns']
  });
  const people = [['ava', 'Ava Tester'], ['ben', 'Ben Tester'], ['cal', 'Cal Tester'], ['dee', 'Dee Tester']];
  const P = {};
  try {
    for (const [id, name] of people) {
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
      await ctx.grantPermissions(['microphone']);
      const page = await ctx.newPage();
      page.on('pageerror', e => console.log(`[${id}] pageerror: ${e.message}`));
      page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) console.log(`[${id}] console: ${m.text()}`); });
      await page.goto(BASE + '#home');
      P[id] = { page, name };
    }
    const boot = id => P[id].page.evaluate(() => window.__gf && window.__gf.store.state.boot);
    ok(await waitFor(P.ava.page, () => window.__gf && window.__gf.store.state.boot === 'signin'), 'signed-out visitors land on the sign-in screen');
    if (shots) await P.ava.page.screenshot({ path: shots + '/fb-signin.png' });

    // Ava signs in first and becomes the admin.
    await P.ava.page.evaluate(() => window.__gf.backend.auth.signInTest('ava-sub-1', 'Ava Tester', 'ava@example.com'));
    ok(await waitFor(P.ava.page, () => window.__gf.store.state.boot === 'ready'), 'first account gets in');
    const ava = await P.ava.page.evaluate(() => { const s = window.__gf.store.state; const m = s.members.find(x => x.uid === s.user.uid); return { uid: s.user.uid, role: m && m.role, status: m && m.status, rotation: s.show.rotation }; });
    ok(ava.role === 'admin' && ava.status === 'member', 'first account is the admin (' + ava.role + '/' + ava.status + ')');

    // The others sign in and wait.
    const uids = { ava: ava.uid };
    for (const id of ['ben', 'cal', 'dee']) {
      await P[id].page.evaluate(([sub, name, email]) => window.__gf.backend.auth.signInTest(sub, name, email), [id + '-sub-1', P[id].name, id + '@example.com']);
      ok(await waitFor(P[id].page, () => window.__gf.store.state.boot === 'pending'), `${id} waits for approval`);
      uids[id] = await P[id].page.evaluate(() => window.__gf.store.state.user.uid);
    }
    if (shots) await P.ben.page.screenshot({ path: shots + '/fb-pending.png' });

    // A pending account can't read anything.
    const peek = await P.ben.page.evaluate(async () => {
      const fs = await import('/vendor/firebase/firebase-firestore.js');
      const { getApps } = await import('/vendor/firebase/firebase-app.js');
      const db = fs.getFirestore(getApps()[0]);
      try { await fs.getDocs(fs.collection(db, 'episodes')); return 'read'; } catch (e) { return e.code; }
    });
    ok(peek === 'permission-denied', 'pending accounts cannot read episodes (' + peek + ')');
    const selfApprove = await P.ben.page.evaluate(async () => { try { await window.__gf.backend.saveMember(window.__gf.store.state.user.uid, { status: 'member' }); return 'wrote'; } catch (e) { return e.code; } });
    ok(selfApprove === 'permission-denied', 'pending accounts cannot approve themselves (' + selfApprove + ')');

    // Ava approves them from Settings → Members.
    await P.ava.page.goto(BASE + '#admin');
    await P.ava.page.click('button:has-text("Members")');
    for (let i = 0; i < 3; i++) { await P.ava.page.click('button:has-text("Let them in")'); await sleep(700); }
    for (const id of ['ben', 'cal', 'dee']) ok(await waitFor(P[id].page, () => window.__gf.store.state.boot === 'ready'), `${id} gets in after approval`);
    if (shots) await P.ava.page.screenshot({ path: shots + '/fb-members.png', fullPage: true });
    const rot = await P.ava.page.evaluate(() => window.__gf.store.state.show.rotation.length);
    ok(rot === 4, 'approved members join the hosting order (' + rot + ')');

    // Rules: members can't change settings or other people's status.
    const tamper = await P.ben.page.evaluate(async (avaUid) => {
      const out = {};
      try { await window.__gf.backend.saveShow({ winnerPayout: 99 }); out.show = 'wrote'; } catch (e) { out.show = e.code; }
      try { await window.__gf.backend.saveMember(avaUid, { status: 'blocked' }); out.block = 'wrote'; } catch (e) { out.block = e.code; }
      try { await window.__gf.backend.saveMember(window.__gf.store.state.user.uid, { name: 'Benny' }); out.profile = 'wrote'; } catch (e) { out.profile = e.code; }
      return out;
    }, uids.ava);
    ok(tamper.show === 'permission-denied', 'members cannot change show settings');
    ok(tamper.block === 'permission-denied', "members cannot change someone else's status");
    ok(tamper.profile === 'wrote', 'members can edit their own profile');

    // Ava plans an episode with a secret word.
    const epId = await P.ava.page.evaluate(async (u) => {
      const be = window.__gf.backend;
      const id = await be.createEpisode({ number: 1, title: 'Emulator Episode', status: 'ready', date: Date.now(), hostUid: u.ava, playerUids: [u.ben, u.cal, u.dee], sitOutUid: null, game: { type: 'letters', config: {} }, secretSet: true });
      await be.savePrivate(id, { secretWord: 'banana', words: ['pizza', 'ocean', 'robot'] });
      return id;
    }, uids);
    ok(!!epId, 'host creates an episode');
    const privPeek = await P.ben.page.evaluate(async id => JSON.stringify(await window.__gf.backend.getPrivate(id)), epId);
    ok(privPeek === 'null', 'players cannot read the secret word');

    // Everyone enters the studio.
    for (const id of ['ava', 'ben', 'cal', 'dee']) {
      await P[id].page.goto(BASE + '#studio-' + epId);
      await P[id].page.click('button:has-text("Enter the studio")', { timeout: 15000 });
      // Synchronous handle on the live session (waitForFunction does not await async predicates).
      await P[id].page.evaluate(async () => { const m = await import('/js/studio/session.js'); window.__S = () => m.activeSessions()[0] || null; });
    }
    const session = id => P[id].page.evaluate(() => {
      const S = window.__S();
      if (!S) return null;
      return { phase: S.pub && S.pub.phase, peers: S.peers.map(p => p.state + '/' + p.dc), card: S.card, scores: S.pub && S.pub.scores, game: S.pub && S.pub.game && { stage: S.pub.game.stage, turn: S.pub.game.turn, guesser: S.pub.game.guesser, givers: S.pub.game.givers, letters: S.pub.game.letters } };
    });
    const allConnected = await waitFor(P.ava.page, () => {
      const S = window.__S();
      return S && S.peers.filter(p => p.state === 'connected' && p.dc === 'open').length >= 3;
    }, null, 30000);
    ok(allConnected, 'host has voice + data connections to all three players');
    console.log('host peers:', JSON.stringify((await session('ava')).peers));

    // Start the show and the first word.
    await P.ava.page.click('.studio-bar button:has-text("Start episode")');
    await sleep(800);
    await P.ava.page.click('button:has-text("First word")');
    ok(await waitFor(P.ben.page, () => { const S = window.__S(); return S && S.pub && S.pub.game && S.pub.game.stage === 'clue'; }), 'players see the round start');
    const g = (await session('ava')).game;
    const giverId = Object.keys(uids).find(k => uids[k] === g.turn);
    const guesserId = Object.keys(uids).find(k => uids[k] === g.guesser);
    const giverCard = (await session(giverId)).card;
    const guesserCard = (await session(guesserId)).card;
    ok(giverCard && giverCard.word === 'pizza', `the clue-giver (${giverId}) sees the word`);
    ok(guesserCard && guesserCard.role === 'guesser' && !guesserCard.word, `the guesser (${guesserId}) does not`);
    // Once the slot-machine spin settles, every stage shows each giver's real letter over their podium.
    await sleep(2600);
    const want = {}; for (const u of g.givers) want[(await P.ava.page.evaluate(x => window.__gf.store.state.members.find(m => m.uid === x).name, u))] = g.letters[u];
    for (const id of ['ava', 'ben', 'cal', 'dee']) {
      const tiles = await P[id].page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.stage-shell .pod-slot')].map(el => [el.querySelector('.pod-name')?.textContent, el.querySelector('.stage-letter')?.textContent || null]).filter(([, l]) => l)));
      ok(JSON.stringify(tiles, Object.keys(want).sort()) === JSON.stringify(want, Object.keys(want).sort()), `${id}'s stage shows the right letters: ${JSON.stringify(tiles)} vs ${JSON.stringify(want)}`);
    }
    if (shots) await P[giverId].page.screenshot({ path: shots + '/fb-giver.png', fullPage: true });

    // The giver types a valid clue, the guesser gets it.
    const letter = g.letters[g.turn];
    const clue = { a: 'anchovies', b: 'basil', c: 'cheese', d: 'delivery', e: 'extra', f: 'friday', g: 'garlic', h: 'hot', i: 'italy', j: 'jalapeno', k: 'knead', l: 'large', m: 'mozzarella', n: 'napkin', o: 'oven', p: 'pepperoni', r: 'round', s: 'slice', t: 'tomato', u: 'umami', v: 'veggie', w: 'wedge', y: 'yum' }[letter.toLowerCase()] || (letter.toLowerCase() + 'oo');
    await P[giverId].page.fill('input[placeholder]', clue).catch(() => {});
    await P[giverId].page.evaluate(w => window.__S().game({ op: 'clue', word: w }), clue);
    ok(await waitFor(P[guesserId].page, () => { const S = window.__S(); return S.pub.game.stage === 'guess'; }), `the clue (${letter}: ${clue}) reaches everyone`);
    await P[guesserId].page.evaluate(() => window.__S().game({ op: 'guess', word: 'pizza' }));
    ok(await waitFor(P.dee.page, () => { const S = window.__S(); return S.pub.game.stage === 'solved'; }), 'the right guess solves the word for everyone');
    const sc = (await session('ben')).scores;
    ok(sc[uids[giverId]] === 3 && sc[uids[guesserId]] === 3, 'giver and guesser both score 3: ' + JSON.stringify(sc));

    // Someone says the secret word; the host sees the detection.
    const sayer = ['ben', 'cal', 'dee'].find(x => x !== guesserId);
    await P[sayer].page.evaluate(() => {
      const S = window.__S();
      S.live.sendInput({ type: 'transcript', text: 'I could really go for a banana right now', final: true, from: S.me.uid, t: S.t() });
    });
    ok(await waitFor(P.ava.page, () => { const S = window.__S(); return (S.engine.state.priv.detections || []).length > 0; }), 'the secret word is detected on the host');
    await P.ava.page.click('.secret-card button:has-text("Award")');
    ok(await waitFor(P[sayer].page, () => { const S = window.__S(); return S.pub.secret.state === 'found'; }), 'confirming it reveals the word to everyone');
    if (shots) await P.ava.page.screenshot({ path: shots + '/fb-host.png', fullPage: true });

    // Buying: a player buys Double Up, the host allows it.
    await P.ava.page.evaluate(async u => window.__gf.backend.addLedger({ uid: u, amount: 5, kind: 'adjust', note: 'Test money' }), uids.cal);
    await sleep(800);
    await P.cal.page.evaluate(() => window.__S().buy('double', null, 5, ''));
    ok(await waitFor(P.ava.page, () => (window.__S().pub.pending || []).length === 1), 'the purchase request reaches the host');
    await P.ava.page.click('button:text-is("Allow")');
    ok(await waitFor(P.ava.page, () => window.__gf.store.state.ledger.some(l => l.kind === 'purchase')), 'allowing it charges the wallet');
    await sleep(1500);
    const charges = await P.cal.page.evaluate(() => window.__gf.store.state.ledger.filter(l => l.kind === 'purchase').length);
    ok(charges === 1, 'the wallet is charged exactly once (' + charges + ')');

    // A tie goes to sudden death: the host evens two scores, a tied player buzzes in over the
    // live connection, types the answer, the host judges it right and the episode ends.
    const sc0 = await P.ava.page.evaluate(() => window.__S().pub.scores);
    const names = ['ben', 'cal', 'dee'];
    const top = names.reduce((x, y) => ((sc0[uids[y]] || 0) > (sc0[uids[x]] || 0) ? y : x));
    const rival = names.find(x => x !== top);
    const bystander = names.find(x => x !== top && x !== rival);
    const topScore = sc0[uids[top]] || 0;
    await P.ava.page.evaluate(([u, v]) => window.__S().act({ type: 'setScore', uid: u, value: v }), [uids[rival], topScore]);
    await P.ava.page.click('.studio-bar button:has-text("End episode")');
    ok(await waitFor(P.ava.page, () => /tie/i.test(document.querySelector('.modal')?.textContent || '')), 'ending on a tie offers sudden death');
    await P.ava.page.click('.modal button:has-text("Sudden death")');
    ok(await waitFor(P[rival].page, () => !!document.querySelector('.stage .sd-sign')), 'sudden death shows on the players\' stage');
    await P.ava.page.fill('.sd-panel textarea', 'What is six times seven?');
    await P.ava.page.fill('.sd-panel input', '42');
    await P.ava.page.click('.sd-panel button:has-text("Open the buzzers")');
    ok(await waitFor(P[rival].page, () => { const b = document.querySelector('.sd-panel .big-buzz'); return !!b && !b.disabled; }), 'the buzzer opens for a tied player');
    ok(await P[bystander].page.evaluate(() => !document.querySelector('.sd-panel .big-buzz')), 'the player who is not tied gets no buzzer');
    const leak = await P[rival].page.evaluate(() => JSON.stringify(window.__S().pub).includes('"42"'));
    ok(!leak, 'players do not receive the answer');
    await P[rival].page.click('.sd-panel .big-buzz');
    ok(await waitFor(P.ava.page, () => /buzzed!/.test(document.querySelector('.sd-panel')?.textContent || '')), 'the host sees who buzzed');
    await P[rival].page.fill('.sd-panel input', '42');
    await P[rival].page.click('.sd-panel button:has-text("Show")');
    ok(await waitFor(P.ava.page, () => /typed “42”/.test(document.querySelector('.sd-panel')?.textContent || '')), 'the typed answer reaches the host');
    await P.ava.page.click('.sd-panel button:has-text("Correct")');
    ok(await waitFor(P[bystander].page, () => window.__S().pub.phase === 'ended'), 'a right answer ends the episode for everyone');
    const sc1 = await P[bystander].page.evaluate(() => window.__S().pub.scores);
    ok(sc1[uids[rival]] === topScore + 1 && sc1[uids[top]] === topScore, 'the sudden-death winner gets +1: ' + JSON.stringify(sc1));
    ok(await waitFor(P[top].page, () => /Won in sudden death/.test(document.querySelector('.stage')?.textContent || '')), 'the stage says it was won in sudden death');

    // Save.
    await P.ava.page.click('button:has-text("Save results")', { timeout: 10000 });
    const savedOk = await waitFor(P.ava.page, () => !!document.querySelector('.modal .chip.mint') || [...document.querySelectorAll('.toast')].some(t => /Could not save/.test(t.textContent)), null, 20000);
    const hostSaid = await P.ava.page.evaluate(() => [...document.querySelectorAll('.modal .chip.mint, .toast')].map(t => t.textContent.trim()).join(' | '));
    ok(savedOk && /Saved to the show/.test(hostSaid), 'the host saves the results (' + hostSaid + ')');
    if (shots) await P.ava.page.screenshot({ path: shots + '/fb-host-saved.png' });
    ok(await waitFor(P.ben.page, id => window.__gf.store.state.episodes.some(e => e.id === id && e.status === 'done'), epId, 20000), 'saved results reach everyone');
    const payouts = await P.ben.page.evaluate(id => window.__gf.store.state.ledger.filter(l => l.kind === 'payout' && l.episodeId === id).map(l => l.uid), epId);
    ok(payouts.length === 1 && payouts[0] === uids[rival], 'only the sudden-death winner gets paid (' + payouts.length + ' payout)');
    if (shots) await P.ben.page.screenshot({ path: shots + '/fb-after.png', fullPage: true });

    // Each person's take stays in their browser and can be saved again from the episode page.
    await P.ben.page.evaluate(async () => { const m = await import('/js/studio/session.js'); const S = m.activeSessions()[0]; if (S) await S.leave(); });
    await P.ben.page.goto(BASE + '#ep-' + epId);
    ok(await waitFor(P.ben.page, () => [...document.querySelectorAll('.panel-title')].some(e => /Recordings saved in this browser/.test(e.textContent)), null, 10000), 'the episode page lists the recording kept in this browser');
    const takeRow = await P.ben.page.evaluate(() => { const c = [...document.querySelectorAll('.card')].find(e => /Recordings saved in this browser/.test(e.textContent)); return c ? c.textContent.replace(/\s+/g, ' ').replace(/^.*?the parts up\./, '').trim() : ''; });
    ok(/Benny|Ben/.test(takeRow) && /starts at/.test(takeRow), 'it shows whose it is and where it starts (' + takeRow.slice(0, 120) + ')');
  } catch (e) {
    console.log('FAIL exception: ' + (e.stack || e));
    failures++;
    if (shots) for (const id of Object.keys(P)) await P[id].page.screenshot({ path: `${shots}/fb-fail-${id}.png`, fullPage: true }).catch(() => {});
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures ? `${failures} failure(s)` : 'all passed');
  process.exit(failures ? 1 : 0);
})();
