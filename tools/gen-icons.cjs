// Regenerate the PNG icon set + OG image from the SVG sources, using the globally-installed
// Playwright Chromium. Run from anywhere:  NODE_PATH="$(npm root -g)" node tools/gen-icons.cjs
//
// Source of truth for the mark is assets/icons/icon.svg (scaled for apple-touch / 192 / 512 /
// maskable). The tiny favicons and the OG card INLINE their own copy of the ribbon-"N" path below —
// if the canonical mark changes (see the sprite in index.html / brand.html / brand-concept.html),
// update flatBadge() and ogImage() here too.
const fs = require('fs');
const path = require('path');
const root = require('child_process').execSync('npm root -g', { encoding: 'utf8' }).trim();
const { chromium } = require(path.join(root, 'playwright'));

const ICONS = path.join(__dirname, '..', 'assets', 'icons');
const FONT = path.join(__dirname, '..', 'assets', 'fonts', 'inter-var-latin.woff2');
const iconSvg = fs.readFileSync(path.join(ICONS, 'icon.svg'), 'utf8');
const scaledIcon = (px) => iconSvg.replace('width="512" height="512"', `width="${px}" height="${px}"`);

const GRADS = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c4b5fd"/><stop offset=".45" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient>`;

// Tiny favicon: simplified ribbon-"N" silhouette (single fill, no fold overlays) for crispness at 16/32px.
const flatBadge = (px) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 40 40" fill="none">
  <defs>${GRADS}</defs>
  <rect width="40" height="40" rx="11" fill="#0f0d18"/>
  <rect x="1" y="1" width="38" height="38" rx="10" fill="none" stroke="#fff" stroke-opacity=".1"/>
  <path d="M9 11H13.5V30H9Z" fill="url(#g)"/>
  <path d="M26.5 11H31V30H26.5Z" fill="url(#g)"/>
  <path d="M9 11H13.5L31 30H26.5Z" fill="url(#g)"/>
</svg>`;

// 1200x630 social card: dark bg + glow blobs, the ribbon-"N" badge, wordmark, headline, subline.
const ogImage = () => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" fill="none">
  <defs>
    ${GRADS}
    <radialGradient id="og-bg" cx="50%" cy="40%" r="90%"><stop offset="0" stop-color="#121019"/><stop offset="1" stop-color="#07070c"/></radialGradient>
    <linearGradient id="og-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4b5fd"/><stop offset=".45" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient>
    <filter id="og-soft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="70"/></filter>
    <filter id="og-glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="1200" height="630" fill="url(#og-bg)"/>
  <circle cx="930" cy="150" r="240" fill="#8b5cf6" opacity=".22" filter="url(#og-soft)"/>
  <circle cx="120" cy="470" r="220" fill="#22d3ee" opacity=".13" filter="url(#og-soft)"/>
  <g transform="translate(96 92)">
    <svg x="0" y="0" width="96" height="96" viewBox="0 0 40 40">
      <rect width="40" height="40" rx="11" fill="#0f0d18"/>
      <rect x="1" y="1" width="38" height="38" rx="10" fill="none" stroke="#fff" stroke-opacity=".1"/>
      <g filter="url(#og-glow)">
        <path d="M9 11H13.5V30H9Z" fill="url(#g)"/>
        <path d="M26.5 11H31V30H26.5Z" fill="url(#g)"/>
        <path d="M9 11H13.5L31 30H26.5Z" fill="url(#g)"/>
        <path d="M13.5 11L31 30L26.5 30Z" fill="#ffffff" fill-opacity=".15"/>
        <path d="M9 11L13.5 11L26.5 30Z" fill="#05010f" fill-opacity=".18"/>
      </g>
    </svg>
    <text x="120" y="64" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="52" letter-spacing="-1" fill="#f4f6ff">Nuera <tspan fill="#22d3ee">Tech</tspan></text>
  </g>
  <text x="96" y="372" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="92" letter-spacing="-3" fill="#f4f6ff">Guelph phone repair,</text>
  <text x="96" y="468" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="92" letter-spacing="-3" fill="url(#og-grad)">always cheaper.</text>
  <text x="96" y="552" font-family="Inter, system-ui, sans-serif" font-weight="500" font-size="38" letter-spacing="0" fill="#9fa9bd">Beat Mobile Klinik · Same-day · 90-day warranty</text>
</svg>`;

const jobs = [
  { name: 'favicon-16.png',       svg: flatBadge(16),   w: 16,   h: 16,   omit: true },
  { name: 'favicon-32.png',       svg: flatBadge(32),   w: 32,   h: 32,   omit: true },
  { name: 'apple-touch-icon.png', svg: scaledIcon(180), w: 180,  h: 180,  omit: false, bg: '#07070c' },
  { name: 'icon-192.png',         svg: scaledIcon(192), w: 192,  h: 192,  omit: true },
  { name: 'icon-512.png',         svg: scaledIcon(512), w: 512,  h: 512,  omit: true },
  { name: 'maskable-512.png',     svg: scaledIcon(512), w: 512,  h: 512,  omit: false, bg: '#050509' },
  { name: 'og-image.png',         svg: ogImage(),       w: 1200, h: 630,  omit: false, bg: '#07070c' },
];

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  for (const j of jobs) {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    await page.setViewportSize({ width: j.w, height: j.h });
    const bg = j.bg ? `background:${j.bg}` : '';
    const fontFace = `@font-face{font-family:'Inter';font-weight:100 900;font-display:block;src:url('file://${FONT}') format('woff2')}`;
    await page.setContent(`<!doctype html><html><head><style>${fontFace}</style></head><body style="margin:0;${bg}">${j.svg}</body></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(ICONS, j.name), omitBackground: j.omit, clip: { x: 0, y: 0, width: j.w, height: j.h } });
    await page.close();
    console.log('wrote', j.name, `${j.w}x${j.h}`);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
