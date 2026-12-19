// Demo-mode test of the thumbnail maker on a finished episode, no Firebase needed:
// node tests/e2e-thumbnail.js [screenshot-dir]
// Draws each layout, checks the picture is 1280×720 and changes with the options,
// that Download saves a PNG, and that an unplayed episode gets a teaser instead.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = Number(process.env.PORT || 8786);
const BASE = `http://127.0.0.1:${PORT}/?demo`;
const shots = process.argv[2] || '';
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failures++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, 'serve.js'), String(PORT)], { stdio: 'ignore' });
  await sleep(700);
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

    const img = '.thumb-card img.thumb-img';
    const src = () => page.$eval(img, i => i.src).catch(() => '');
    const size = () => page.$eval(img, i => [i.naturalWidth, i.naturalHeight]);
    async function changes(what, act) {
      const before = await src();
      await act();
      try {
        await page.waitForFunction(b => { const i = document.querySelector('.thumb-card img.thumb-img'); return i && i.src !== b && i.complete && i.naturalWidth > 0; }, before, { timeout: 10000 });
        ok(true, what);
      } catch { ok(false, what); }
    }

    // Episode 6 has one winner; episode 3 ended in a tie.
    await page.goto(BASE + '#ep-ep6');
    await page.waitForSelector(img, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('.thumb-card img.thumb-img')?.naturalWidth > 0, null, { timeout: 10000 });
    ok(JSON.stringify(await size()) === '[1280,720]', 'the thumbnail is 1280×720');
    ok(await page.$eval('.thumb-card input[maxlength="24"]', i => i.value) === 'WINNER!', 'the Winner layout gets a WINNER! sticker');
    ok((await page.$eval('.thumb-card input[maxlength="60"]', i => i.value)) === 'MASTERPIECE THEATER', 'the headline starts as the episode title');
    if (shots) await page.locator('.thumb-card').screenshot({ path: path.join(shots, 'thumb-card.png') });

    await changes('the Lineup layout draws a new picture', () => page.click('.thumb-card .tabs >> nth=0 >> button:has-text("Lineup")'));
    ok(await page.$eval('.thumb-card input[maxlength="24"]', i => i.value) === 'DOODLE DASH', 'Lineup’s sticker names the game');
    await changes('the Versus layout draws a new picture', () => page.click('.thumb-card .tabs >> nth=0 >> button:has-text("Versus")'));
    await changes('“All gasping” redraws the faces', () => page.click('.thumb-card .tabs >> nth=1 >> button:has-text("All gasping")'));
    await changes('a new background colour redraws it', () => page.click('.thumb-card .swatch >> nth=7'));
    await changes('editing the headline redraws it', () => page.fill('.thumb-card input[maxlength="60"]', 'NOBODY CAN DRAW A HORSE'));
    await changes('clearing the sticker redraws it', () => page.fill('.thumb-card input[maxlength="24"]', ''));
    await changes('Remix redraws it', () => page.click('.thumb-card button:has-text("Remix")'));
    ok(JSON.stringify(await size()) === '[1280,720]', 'it is still 1280×720 after the changes');

    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.click('.thumb-card button:has-text("Download PNG")')
    ]);
    const name = dl.suggestedFilename();
    const file = await dl.path();
    const bytes = file ? fs.readFileSync(file) : Buffer.alloc(0);
    ok(/ep6-thumbnail\.png$/i.test(name), 'Download names the file after the episode (' + name + ')');
    ok(bytes.length > 50000 && bytes.slice(1, 4).toString() === 'PNG', 'Download saves a real PNG (' + bytes.length + ' bytes)');

    await page.goto(BASE + '#ep-ep3');
    await page.waitForSelector(img, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('.thumb-card img.thumb-img')?.naturalWidth > 0, null, { timeout: 10000 });
    ok(await page.$eval('.thumb-card input[maxlength="24"]', i => i.value) === 'TIE!', 'a tied episode gets a TIE! sticker');
    if (shots) await page.locator('.thumb-card').screenshot({ path: path.join(shots, 'thumb-tie.png') });

    // Episode 8 hasn't been played: it gets a teaser starring its host instead.
    await page.goto(BASE + '#ep-ep8');
    await page.waitForSelector(img, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('.thumb-card img.thumb-img')?.naturalWidth > 0, null, { timeout: 10000 });
    ok((await page.textContent('.thumb-card h3')) === 'Teaser maker', 'an upcoming episode gets a teaser maker');
    ok(await page.$eval('.thumb-card input[maxlength="24"]', i => i.value) === 'HOSTED BY PIP', 'the teaser’s sticker names the host');
    const layoutTabs = await page.$eval('.thumb-card .tabs', t => [...t.querySelectorAll('button')].map(b => b.textContent.trim()));
    ok(JSON.stringify(layoutTabs) === '["Host","Lineup"]', 'the teaser offers Host and Lineup, no Winner or Versus (' + layoutTabs.join(', ') + ')');
    await changes('the teaser’s Lineup draws a new picture', () => page.click('.thumb-card .tabs >> nth=0 >> button:has-text("Lineup")'));
    ok(await page.$eval('.thumb-card input[maxlength="24"]', i => i.value) === 'NEXT EPISODE!', 'the teaser’s Lineup sticker says NEXT EPISODE!');
    ok(JSON.stringify(await size()) === '[1280,720]', 'the teaser is 1280×720 too');
    if (shots) await page.locator('.thumb-card').screenshot({ path: path.join(shots, 'thumb-teaser.png') });
  } catch (e) {
    ok(false, 'unexpected: ' + (e.stack || e));
  } finally {
    ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    await browser.close();
    server.kill();
    console.log(failures ? `${failures} FAILED` : 'all passed');
    process.exit(failures ? 1 : 0);
  }
})();
