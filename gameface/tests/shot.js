// Screenshot helper: node tests/shot.js <url-path> <out.png> [width] [height] [waitMs] [fullPage]
// Prints page console errors so broken modules show up right away.
const { chromium } = require('playwright');
(async () => {
  const [, , p = '/', out = 'shot.png', w = '1280', h = '800', wait = '1200', full = ''] = process.argv;
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']
  });
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const base = process.env.BASE || 'http://localhost:8780';
  await page.goto(base + p, { waitUntil: 'load' });
  await page.waitForTimeout(+wait);
  if (process.env.CLICK) {
    for (const sel of process.env.CLICK.split('||')) {
      try { await page.click(sel, { timeout: 3000 }); await page.waitForTimeout(500); } catch (e) { errors.push('click failed: ' + sel); }
    }
    await page.waitForTimeout(+wait);
  }
  await page.screenshot({ path: out, fullPage: !!full });
  console.log(errors.length ? errors.join('\n') : 'no errors');
  await browser.close();
})();
