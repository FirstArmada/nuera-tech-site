// Screenshot helper using the globally-installed Playwright chromium.
const path = require('path');
const root = require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim();
const { chromium } = require(path.join(root, 'playwright'));

(async () => {
  const file = process.argv[2];
  const out = process.argv[3];
  const w = parseInt(process.argv[4] || '0', 10);
  const h = parseInt(process.argv[5] || '0', 10);
  const omit = process.argv[6] === 'omit';
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  if (w && h) await page.setViewportSize({ width: w, height: h });
  await page.goto('file://' + path.resolve(file));
  await page.waitForTimeout(150);
  if (w && h) {
    // exact-size export of a single element with id="export" if present, else full viewport
    const el = await page.$('#export');
    if (el) await el.screenshot({ path: out, omitBackground: omit });
    else await page.screenshot({ path: out, omitBackground: omit, clip: { x:0, y:0, width:w, height:h } });
  } else {
    await page.screenshot({ path: out, fullPage: true });
  }
  await browser.close();
  console.log('wrote', out);
})().catch(e => { console.error(e); process.exit(1); });
