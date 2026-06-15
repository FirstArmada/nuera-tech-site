/* Nuera Tech — image carousel (Organism)
 * Progressive enhancement: the markup is a horizontally-scrollable, snap-aligned list of
 * slides that works with zero JS. This module upgrades it to a transform-driven carousel
 * with arrows, dots, keyboard, pointer-swipe, an aria-live status, and optional autoplay.
 *
 * CSP-safe (same-origin module, no inline JS). Motion respects prefers-reduced-motion:
 * autoplay never starts under reduced motion, and the CSS transition is neutralised by the
 * global reduced-motion block, so slide changes are instant + functional.
 */
'use strict';

const reduceMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function initCarousel(root) {
  const track = root.querySelector('.carousel-track');
  const viewport = root.querySelector('.carousel-viewport');
  const slides = Array.from(root.querySelectorAll('.carousel-slide'));
  const prevBtn = root.querySelector('.carousel-prev');
  const nextBtn = root.querySelector('.carousel-next');
  const dots = Array.from(root.querySelectorAll('.carousel-dots button'));
  const status = root.querySelector('.carousel-status');
  const toggle = root.querySelector('.carousel-toggle');
  const n = slides.length;
  if (!track || !n) return;

  let idx = 0;
  let timer = null;
  let playing = false;
  const AUTOPLAY_MS = 5500;

  root.dataset.enhanced = 'true'; // CSS switches from scroll-snap mode to transform mode
  if (reduceMotion() && toggle) toggle.hidden = true; // autoplay disabled → no play/pause control

  function render(focusActiveDot) {
    idx = ((idx % n) + n) % n;
    track.style.setProperty('--idx', String(idx));
    slides.forEach((s, k) => s.setAttribute('aria-hidden', k === idx ? 'false' : 'true'));
    dots.forEach((d, k) => {
      const sel = k === idx;
      d.setAttribute('aria-current', sel ? 'true' : 'false');
      d.tabIndex = sel ? 0 : -1;
      if (sel && focusActiveDot) d.focus();
    });
    if (status) status.textContent = `Slide ${idx + 1} of ${n}: ${slides[idx].dataset.label || ''}`;
  }

  function go(to, focusActiveDot) { idx = to; render(focusActiveDot); }

  // ---- autoplay (off under reduced motion; user can always pause) ----
  function setToggle() {
    if (!toggle) return;
    toggle.setAttribute('aria-pressed', String(playing));
    toggle.setAttribute('aria-label', playing ? 'Pause slideshow' : 'Play slideshow');
    toggle.title = playing ? 'Pause slideshow' : 'Play slideshow';
  }
  function start() {
    if (reduceMotion()) return;
    stop();
    playing = true; setToggle();
    timer = window.setInterval(() => go(idx + 1), AUTOPLAY_MS);
  }
  function stop() {
    if (timer) { window.clearInterval(timer); timer = null; }
    playing = false; setToggle();
  }
  // pause while hovered/focused, resume after (only if currently playing)
  function pauseTemp() { if (timer) { window.clearInterval(timer); timer = null; } }
  function resumeTemp() { if (playing && !timer && !reduceMotion()) timer = window.setInterval(() => go(idx + 1), AUTOPLAY_MS); }

  // ---- wiring ----
  prevBtn && prevBtn.addEventListener('click', () => { stop(); go(idx - 1); });
  nextBtn && nextBtn.addEventListener('click', () => { stop(); go(idx + 1); });
  dots.forEach((d, k) => d.addEventListener('click', () => { stop(); go(k); }));
  toggle && toggle.addEventListener('click', () => { playing ? stop() : start(); });

  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { stop(); go(idx - 1, true); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { stop(); go(idx + 1, true); e.preventDefault(); }
    else if (e.key === 'Home') { stop(); go(0, true); e.preventDefault(); }
    else if (e.key === 'End') { stop(); go(n - 1, true); e.preventDefault(); }
  });

  // pointer swipe (horizontal); vertical scroll preserved via touch-action:pan-y in CSS
  let x0 = null, y0 = null;
  viewport.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  viewport.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) { stop(); go(idx + (dx < 0 ? 1 : -1)); }
    x0 = y0 = null;
  });
  viewport.addEventListener('pointercancel', () => { x0 = y0 = null; });

  root.addEventListener('pointerenter', pauseTemp);
  root.addEventListener('pointerleave', resumeTemp);
  root.addEventListener('focusin', pauseTemp);
  root.addEventListener('focusout', resumeTemp);
  document.addEventListener('visibilitychange', () => { document.hidden ? pauseTemp() : resumeTemp(); });

  render();
  start(); // no-op under reduced motion
}

document.querySelectorAll('.carousel').forEach(initCarousel);
