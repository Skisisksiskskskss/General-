// Demo-mode test of the sudden-death tiebreaker, no Firebase needed:
// node tests/e2e-suddendeath.js [screenshot-dir]
// The host ties two players, ends the episode, picks Sudden death, asks a question,
// a bot buzzes and answers, the host judges it right, and the stage names the winner.
// Then a bot-only show on the watch page explains the rules on stage and must always
// end with one winner.
const { chromium } = require('playwright');
const path = require('path');
const { spawn } = require('child_process');

const PORT = Number(process.env.PORT || 8784);
const BASE = `http://127.0.0.1:${PORT}/?demo`;
const shots = process.argv[2] || '';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failures++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(page, fn, arg, ms = 15000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 200 }); return true; } catch { return false; }
}

(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, 'serve.js'), String(PORT)], { stdio: 'ignore' });
  await sleep(700);
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.grantPermissions(['microphone']);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

    // ----- host path -----
    await page.goto(BASE + '#home');
    await page.click('a:has-text("Open your studio")');
    await page.click('button:has-text("Enter the studio")', { timeout: 10000 });
    await page.click('.studio-bar button:has-text("Start episode")', { timeout: 10000 });
    await page.evaluate(async () => { const m = await import('/js/studio/session.js'); window.__S = () => m.activeSessions()[0] || null; });
    ok(await waitFor(page, () => window.__S()?.pub?.phase === 'live'), 'the episode starts');

    const players = await page.evaluate(() => window.__S().pub.players);
    const [a, b, c] = players;
    await page.evaluate(([a, b, c]) => { const S = window.__S(); S.act({ type: 'setScore', uid: a, value: 5 }); S.act({ type: 'setScore', uid: b, value: 5 }); S.act({ type: 'setScore', uid: c, value: 2 }); }, [a, b, c]);
    await page.click('.studio-bar button:has-text("End episode")');
    ok(await waitFor(page, () => /tie/i.test(document.querySelector('.modal')?.textContent || '')), 'ending on a tie offers a choice');
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.modal button')].map(x => x.textContent.trim()));
    ok(buttons.includes('Sudden death') && buttons.includes('End as a tie') && buttons.includes('Keep playing'), 'the choices are Keep playing, Sudden death and End as a tie: ' + JSON.stringify(buttons));
    await page.click('.modal button:has-text("Sudden death")');
    ok(await waitFor(page, () => !!document.querySelector('.stage .sd-sign')), 'the stage shows SUDDEN DEATH');
    const dim = await page.evaluate(() => document.querySelectorAll('.stage .pod-slot.dim').length);
    ok(dim === 1, 'the player who is not tied is dimmed (' + dim + ')');
    if (shots) { await sleep(2800); await page.locator('.stage-shell').first().screenshot({ path: shots + '/sd-stage-ready.png' }); }
    const tb0 = await page.evaluate(() => window.__S().pub.tiebreak);
    ok(tb0 && tb0.uids.length === 2 && tb0.uids.includes(a) && tb0.uids.includes(b), 'only the two tied players are in it');

    // the game is paused: game inputs are ignored while sudden death runs
    const g0 = await page.evaluate(() => JSON.stringify(window.__S().pub.game));
    await page.evaluate(c => window.__S().engine.input({ type: 'game', op: 'clue', from: c, word: 'test' }), c);
    await page.evaluate(() => window.__S().act({ type: 'game', op: 'next' }));
    await sleep(300);
    ok(await page.evaluate(g0 => JSON.stringify(window.__S().pub.game) === g0, g0), 'the game is paused during sudden death');

    await page.click('.sd-panel button:has-text("Random question")');
    const q = await page.inputValue('.sd-panel textarea');
    const ans = await page.inputValue('.sd-panel input');
    ok(q.length > 5 && ans.length > 0, 'Random question fills a question and its answer');
    if (shots) await page.screenshot({ path: shots + '/sd-host-ask.png' });
    await page.click('.sd-panel button:has-text("Open the buzzers")');
    // the player who is not tied cannot buzz
    await page.evaluate(c => window.__S().engine.input({ type: 'tbuzz', from: c }), c);
    ok(await page.evaluate(() => window.__S().pub.tiebreak.stage === 'open'), 'the player who is not tied cannot buzz');
    ok(await waitFor(page, () => /BUZZERS OPEN/.test(document.querySelector('.stage')?.textContent || '')), 'the stage opens the buzzers');
    const pub1 = await page.evaluate(() => window.__S().pub.tiebreak);
    ok(!JSON.stringify(pub1).includes(JSON.stringify(ans).slice(1, -1)) || ans.length < 3, 'the answer is not in the public state');
    ok(await waitFor(page, () => /VIEWERS ONLY/.test(document.querySelector('.stage')?.textContent || ''), null, 4000), 'viewers see the answer card on stage');
    if (shots) await page.locator('.stage-shell').first().screenshot({ path: shots + '/sd-stage-open.png' });
    ok(await waitFor(page, () => /buzzed!/.test(document.querySelector('.sd-panel')?.textContent || ''), null, 20000), 'a tied bot buzzes in');
    const buzz = await page.evaluate(() => window.__S().pub.tiebreak.buzz);
    ok(buzz === a || buzz === b, 'the buzzer is one of the tied players');
    ok(await page.evaluate(() => !!document.querySelector('.stage .buzz-light')), 'the stage lights up the buzzer');
    await waitFor(page, () => /typed/.test(document.querySelector('.sd-panel')?.textContent || ''), null, 6000);
    if (shots) { await page.screenshot({ path: shots + '/sd-host-buzzed.png' }); await page.locator('.stage-shell').first().screenshot({ path: shots + '/sd-stage-buzzed.png' }); }
    // wrong first: they get locked out and the other tied player can still buzz
    await page.click('.sd-panel button:has-text("Wrong")');
    const tb2 = await page.evaluate(() => window.__S().pub.tiebreak);
    ok(tb2.stage === 'open' && tb2.out.includes(buzz), 'a wrong answer locks that player out and reopens the buzzers');
    ok(await waitFor(page, () => /buzzed!/.test(document.querySelector('.sd-panel')?.textContent || ''), null, 20000), 'the other tied player buzzes');
    const buzz2 = await page.evaluate(() => window.__S().pub.tiebreak.buzz);
    ok(buzz2 && buzz2 !== buzz, 'it is the other player');
    await page.click('.sd-panel button:has-text("Correct")');
    ok(await waitFor(page, () => window.__S().pub.phase === 'ended'), 'a right answer ends the episode');
    const final = await page.evaluate(() => window.__S().pub.scores);
    ok(final[buzz2] === 6 && final[buzz] === 5, 'the winner gets +1: ' + JSON.stringify(final));
    ok(await waitFor(page, () => /WINNER!/.test(document.querySelector('.stage')?.textContent || '') && /Won in sudden death/.test(document.querySelector('.stage')?.textContent || '')), 'the stage names one winner, won in sudden death');
    await sleep(1200);
    if (shots) await page.screenshot({ path: shots + '/sd-host-end.png' });

    // ----- a bot-only show must not end in a tie -----
    const watch = await ctx.newPage();
    watch.on('pageerror', e => errors.push('watch pageerror: ' + e.message));
    watch.on('console', m => { if (m.type() === 'error') errors.push('watch console: ' + m.text()); });
    await watch.goto(BASE + '#watch-letters');
    await watch.click('.watch-cover button.primary', { timeout: 15000 });
    ok(await waitFor(watch, () => /Letter Clues/.test(document.querySelector('.stage .howto-card')?.innerText || ''), null, 15000),
      'the bot host explains the rules on stage first');
    ok(await waitFor(watch, () => !document.querySelector('.stage .howto-card'), null, 25000), 'the rules card makes way for the game');
    const ended = await waitFor(watch, () => document.body.innerText.includes('Watch another?'), null, 240000);
    ok(ended, 'the bot show reaches the end');
    const endText = await watch.evaluate(() => document.querySelector('.stage')?.innerText.replace(/\s+/g, ' ') || '');
    ok(/WINNER!/.test(endText) && !/TIE/.test(endText), 'it ends with one winner: ' + endText.slice(0, 90));
    if (shots) await watch.screenshot({ path: shots + '/sd-watch-end.png' });
    ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  } catch (e) {
    console.log('FAIL exception: ' + (e.stack || e));
    failures++;
  } finally {
    await browser.close();
    server.kill();
    console.log(failures ? `${failures} failed` : 'all passed');
    process.exit(failures ? 1 : 0);
  }
})();
