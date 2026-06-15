# tools/

Build-time helpers for the (otherwise build-less) Nuera Tech site. They use the
globally-installed Playwright Chromium, so run them with the global module path:

```sh
NODE_PATH="$(npm root -g)" node tools/gen-icons.cjs
```

## gen-icons.cjs
Regenerates every raster icon in `assets/icons/` from the SVG sources:

- `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png` — scaled from `assets/icons/icon.svg`.
- `favicon-16.png`, `favicon-32.png` — a simplified ribbon-"N" silhouette inlined in `flatBadge()`.
- `og-image.png` (1200×630) — the social card, inlined in `ogImage()`.

**Keeping the mark in sync:** the canonical mark is the `#nuera-mark` symbol, duplicated
in `index.html`, `brand.html` and `brand-concept.html`, plus `assets/icons/icon.svg`.
`flatBadge()` and `ogImage()` inline their own copy of the ribbon-"N" path — update them
here whenever the canonical mark changes.

## shot.cjs
Generic screenshot helper: `node tools/shot.cjs <input.html> <out.png> [w] [h] [omit]`.
Captures `#export` if present, else the full viewport (or full page when no size is given).
