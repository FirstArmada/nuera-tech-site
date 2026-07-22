#!/usr/bin/env node
'use strict';
/* Showcase image optimizer — build-less, no image CLI required.
 * Re-encodes assets/showcase/*.{png,jpg} to downscaled WebP via headless Chromium's
 * canvas.toDataURL('image/webp') (the same Playwright the icon/screenshot tooling already uses).
 * Source rasters are inputs only — commit the .webp outputs, not the heavy originals.
 *
 *   NODE_PATH="$(npm root -g)" node tools/optimize-showcase.cjs [maxWidth] [quality]
 */
const fs = require('fs');
const path = require('path');
const root = require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim();
const { chromium } = require(path.join(root, 'playwright'));

const DIR = path.resolve(__dirname, '..', 'assets', 'showcase');
const MAXW = Number(process.argv[2] || 1600);
const Q = Number(process.argv[3] || 0.82);

(async () => {
  const files = fs.readdirSync(DIR).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  let inTotal = 0, outTotal = 0;
  for (const f of files) {
    const src = path.join(DIR, f);
    const inSize = fs.statSync(src).size; inTotal += inSize;
    const b64 = fs.readFileSync(src).toString('base64');
    const mime = /\.png$/i.test(f) ? 'image/png' : 'image/jpeg';
    const dataUrl = await page.evaluate(async ({ b64, mime, MAXW, Q }) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = `data:${mime};base64,${b64}`; });
      const scale = Math.min(1, MAXW / img.naturalWidth);
      const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/webp', Q);
    }, { b64, mime, MAXW, Q });
    const out = path.join(DIR, f.replace(/\.(png|jpe?g)$/i, '.webp'));
    const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
    fs.writeFileSync(out, buf); outTotal += buf.length;
    console.log(`${f.padEnd(28)} ${(inSize/1024/1024).toFixed(2)}MB -> ${path.basename(out).padEnd(26)} ${(buf.length/1024).toFixed(0)}KB`);
  }
  await browser.close();
  console.log(`\nTOTAL  ${(inTotal/1024/1024).toFixed(2)}MB -> ${(outTotal/1024/1024).toFixed(2)}MB  (${files.length} images, maxW ${MAXW}, q ${Q})`);
})().catch((e) => { console.error(e); process.exit(1); });
