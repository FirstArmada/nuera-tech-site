#!/usr/bin/env node
'use strict';
/* Accessibility gate — serves the build-less site, renders it in headless Chromium,
 * and runs axe-core (WCAG 2.1 A/AA). Exits non-zero on any violation, so CI enforces
 * the 0-violation baseline that STYLEGUIDE.md documents as a hard requirement.
 *
 * The repo ships no node_modules by design, so this self-resolves the global
 * Playwright + axe-core installs (same trick as the run-* driver).
 *
 *   NODE_PATH="$(npm root -g)" node tests/a11y.cjs
 */
const http = require('http');
const path = require('path');
const fs = require('fs');

function g(mod) {
  try { return require(mod); } catch (_) { /* fall through */ }
  const root = require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim();
  return require(path.join(root, mod));
}
const { chromium } = g('playwright');
const axe = g('axe-core');

const REPO = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8123);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png',
  '.ico': 'image/x-icon', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};
function startServer() {
  const server = http.createServer((req, res) => {
    try {
      let p = decodeURIComponent((req.url || '/').split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(REPO, path.normalize(p));
      if (!file.startsWith(REPO) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    } catch (e) { console.error(e); res.writeHead(500); res.end('server error'); }
  });
  return new Promise((rs, rj) => { server.once('error', rj); server.listen(PORT, '127.0.0.1', () => rs(server)); });
}

// Audited pages × both themes. The brand-concept board ships deliberately-white tiles whose text
// contrast must hold on the dark AND light canvas, so the gate audits both themes.
// brand.html (the Brand Book) is audited too — but with its live contrast-checker DEMO (.bb-contrast)
// excluded, since that widget renders arbitrary pass/fail colour pairs by design (a blanket sweep over
// it produces expected "failures"). Everything else on the Brand Book is held to the same gate.
const ROUTES = ['/', '/brand-concept.html'];
const THEMES = ['dark', 'light'];

const DEMO_EXCLUDE = [['.bb-contrast']]; // the Brand Book's live contrast-checker widget (see note above)
// Resting pages × both themes, plus interactive end-states the resting DOM can't reach:
//  • the device sheet — a native <dialog aria-modal> opened with showModal(); auditing it OPEN proves
//    the modal is clean AND that the natively-inert background never trips aria-hidden-focus (the site
//    uses the top layer for inertness — it never sets aria-hidden on the page, so that rule can't fire).
//  • the mobile nav popovers — display:none until toggled, so only a real click at a mobile viewport
//    surfaces their contrast (light is where low-contrast text bit).
const MOBILE = { width: 390, height: 780 };
const SCENARIOS = [
  ...ROUTES.flatMap((route) => THEMES.map((theme) => ({ route, theme, label: `${route} · ${theme}` }))),
  ...THEMES.map((theme) => ({ route: '/brand.html', theme, exclude: DEMO_EXCLUDE, label: `/brand.html · ${theme}` })),
  ...THEMES.map((theme) => ({ route: '/', theme, openModal: true, label: `/ (device modal open) · ${theme}` })),
  { route: '/brand.html', theme: 'light', navOpen: true, viewport: MOBILE, exclude: DEMO_EXCLUDE, label: '/brand.html (nav open) · light' },
  { route: '/brand-concept.html', theme: 'light', navOpen: true, viewport: MOBILE, label: '/brand-concept.html (nav open) · light' },
];

async function auditPage(browser, { route, theme, openModal, navOpen, exclude, viewport }) {
  // reducedMotion so the site's CSS snaps reveal sections to their settled opacity:1 state —
  // the audit must judge the resting page, never a transient reveal-fade frame.
  const page = await browser.newPage({ viewport: viewport || { width: 1366, height: 900 }, reducedMotion: 'reduce' });
  // Set the persisted theme before any script runs so theme.js boots straight into it.
  await page.addInitScript((t) => { try { localStorage.setItem('nuera-theme', t); } catch (_) {} }, theme);
  await page.goto(`http://127.0.0.1:${PORT}${route}`, { waitUntil: 'domcontentloaded' });
  if (route === '/') await page.waitForSelector('#grid .card', { timeout: 15000 }); // homepage runtime render
  await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
  // Force every deferred/animated region into its fully-rendered, settled state before auditing.
  // Without this the audit is BOTH non-deterministic AND incomplete: content-visibility:auto skips
  // off-screen sections so axe never evaluates them, and the reveal opacity fade can be sampled
  // mid-transition (a bright accent flattens toward the dark bg → a false "color-contrast" failure).
  // Rendering everything settled scans the whole page reliably — this is the accessible end-state
  // every user reaches, and it leaves the colours under test unchanged.
  await page.addStyleTag({ content:
    '*,*::before,*::after{content-visibility:visible !important}'
    + '.reveal,.bc-reveal{opacity:1 !important;transform:none !important}' });
  await page.waitForTimeout(120); // let layout settle after un-deferring content-visibility
  if (openModal) {
    // Open the device sheet exactly as a user does — click the first device card — then wait for the
    // native dialog to enter the top layer before auditing its settled open state.
    await page.click('#grid .card');
    await page.waitForSelector('#detail[open]', { timeout: 5000 });
    await page.waitForTimeout(150); // dialog body renders synchronously; let it settle
  }
  if (navOpen) {
    // The hamburger popover is display:none until toggled and only appears at mobile widths.
    await page.click('#nav-toggle');
    await page.waitForSelector('#mobile-nav:not([hidden])', { timeout: 5000 });
    await page.waitForTimeout(120);
  }
  await page.addScriptTag({ content: axe.source });
  const results = await page.evaluate(async (ex) =>
    await window.axe.run(ex ? { exclude: ex } : document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
      // label-content-name-mismatch maps to WCAG 2.1 A (2.5.3 Label in Name) but axe ships it
      // tagged 'experimental', so the tag filter alone leaves it disabled. Opt in explicitly so
      // this gate covers the full WCAG 2.1 A/AA surface STYLEGUIDE.md promises.
      rules: { 'label-content-name-mismatch': { enabled: true } },
    }), exclude || null);
  await page.close();
  return results;
}

(async () => {
  const server = await startServer();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  let totalViolations = 0, totalPasses = 0;
  try {
    for (const scenario of SCENARIOS) {
      const label = scenario.label;
      const results = await auditPage(browser, scenario);
      const v = results.violations || [];
      totalPasses += results.passes.length;
      if (v.length) {
        totalViolations += v.length;
        console.error(`✗ ${label}: ${v.length} WCAG 2.1 A/AA violation(s)`);
        for (const x of v) {
          console.error(`    [${x.impact}] ${x.id} — ${x.help}`);
          for (const n of x.nodes) console.error(`        ${n.target.join(' ')}`);
        }
      } else {
        console.log(`✓ ${label}: 0 violations · ${results.passes.length} checks passed`);
      }
    }
    if (totalViolations) {
      console.error(`\naxe-core: ${totalViolations} total WCAG 2.1 A/AA violation(s) across ${SCENARIOS.length} scenarios`);
      process.exitCode = 1;
    } else {
      console.log(`\naxe-core: 0 violations (WCAG 2.1 A/AA) across ${SCENARIOS.length} scenarios · ${totalPasses} checks passed`);
    }
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }
})().catch((e) => { console.error('A11Y ERROR:', e); process.exit(2); });
