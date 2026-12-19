// Scripted browser run: node tests/flow.js <script.json>
// Steps: {go}, {click: "text=Start"}, {wait: ms}, {shot: "file.png", full?}, {eval: "js"}, {seat: uid}
// Prints console errors and eval results. Fake mic/camera so the studio can open.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const steps = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: steps.width || 1440, height: steps.height || 900 }, deviceScaleFactor: 1 });
  await ctx.grantPermissions(['microphone']);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  page.on('console', m => { if (m.type() === 'error' || (process.env.LOGALL && m.type() !== 'debug')) errors.push(m.type() + ': ' + m.text()); });
  const base = process.env.BASE || 'http://localhost:8780';
  for (const st of steps.steps) {
    try {
      if (st.go) await page.goto(base + st.go, { waitUntil: 'load' });
      if (st.click) await page.click(st.click, { timeout: st.timeout || 4000 });
      if (st.type) await page.fill(st.type[0], st.type[1]);
      if (st.press) await page.keyboard.press(st.press);
      if (st.wait) await page.waitForTimeout(st.wait);
      if (st.eval) console.log('eval:', JSON.stringify(await page.evaluate(st.eval)));
      if (st.shot) await page.screenshot({ path: st.shot, fullPage: !!st.full });
    } catch (e) { errors.push('step failed: ' + JSON.stringify(st) + ' → ' + e.message.split('\n')[0]); }
  }
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
})();
