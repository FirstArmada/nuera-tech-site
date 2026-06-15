#!/usr/bin/env node
'use strict';
/* Optimize the brand-concept showcase boards/spreads for the web.
 *
 * The source renders ship at ~14 MB total (board-05 alone is 5.6 MB) — far too heavy for a
 * carousel. This downscales each to a sensible display width and emits a modern WebP plus a
 * compatible JPEG fallback (consumed via <picture> in brand-concept.html). The carousel never
 * SW-precaches these; they are lazy-loaded and served stale-while-revalidate.
 *
 * Build-less + no repo deps by design — resolves the GLOBAL sharp install the same way the
 * test harnesses resolve Playwright/axe-core:
 *
 *   NODE_PATH="$(npm root -g)" node tools/optimize-showcase.cjs
 */
const path = require('path');
const fs = require('fs');

function g(mod) {
  try { return require(mod); } catch (_) { /* fall through to global */ }
  const root = require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim();
  return require(path.join(root, mod));
}
const sharp = g('sharp');

const DIR = path.resolve(__dirname, '..', 'assets', 'showcase');
// Landscape brand boards read fine at 1600px wide; portrait guideline spreads at 1400px wide.
const MAX_W = 1600;
const WEBP_Q = 80;
const JPEG_Q = 82;

async function run() {
  const files = fs.readdirSync(DIR).filter((f) => /\.(png|jpg|jpeg)$/i.test(f) && !/\.min\./.test(f));
  const manifest = [];
  for (const f of files) {
    const src = path.join(DIR, f);
    const base = f.replace(/\.(png|jpg|jpeg)$/i, '');
    const img = sharp(src);
    const meta = await img.metadata();
    const targetW = Math.min(MAX_W, meta.width || MAX_W);
    const pipeline = sharp(src).resize({ width: targetW, withoutEnlargement: true });

    const webpOut = path.join(DIR, `${base}.webp`);
    const jpgOut = path.join(DIR, `${base}.min.jpg`);
    const { width, height } = await pipeline
      .clone()
      .webp({ quality: WEBP_Q, effort: 6 })
      .toFile(webpOut)
      .then(() => sharp(webpOut).metadata());
    await pipeline.clone().jpeg({ quality: JPEG_Q, mozjpeg: true, progressive: true }).toFile(jpgOut);

    const before = fs.statSync(src).size;
    const webpSize = fs.statSync(webpOut).size;
    const jpgSize = fs.statSync(jpgOut).size;
    manifest.push({ base, width, height, before, webp: webpSize, jpg: jpgSize });
    console.log(
      `${base}: ${(before / 1024 / 1024).toFixed(2)}MB → webp ${(webpSize / 1024).toFixed(0)}KB · jpg ${(jpgSize / 1024).toFixed(0)}KB  (${width}×${height})`
    );
  }
  const totalWebp = manifest.reduce((s, m) => s + m.webp, 0);
  const totalJpg = manifest.reduce((s, m) => s + m.jpg, 0);
  console.log(`\nTOTAL webp ${(totalWebp / 1024 / 1024).toFixed(2)}MB · jpg ${(totalJpg / 1024 / 1024).toFixed(2)}MB`);
  fs.writeFileSync(path.join(DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('wrote assets/showcase/manifest.json');
}
run().catch((e) => { console.error(e); process.exit(1); });
