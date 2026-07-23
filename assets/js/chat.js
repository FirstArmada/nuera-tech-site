/* Nuera Tech — AI assistant widget.
 *
 * A self-contained chat launcher that talks to the Cloud Run proxy. The proxy
 * holds the Vertex AI (Gemini) credentials via ADC — no key ever ships to the
 * browser. Answers are grounded in the same /pricing-data.json the page renders,
 * so quotes here match the on-page prices (Rule 1).
 *
 * The WhatsApp number is NOT hardcoded here: we read it from an existing booking
 * link in the DOM so it stays defined once, in app.js / the static markup (Rule 2).
 *
 * The widget is purely additive: a launcher button in the .fab stack plus a
 * dialog panel that is `hidden` until opened. It never touches the finder/grid/
 * modal state, so the existing UI and its tests are unaffected.
 */
// Cloud Run service URL. Swap for https://chat.nuera.talha-k.com/chat once the
// custom domain is mapped (both are whitelisted in the site CSP).
const CHAT_ENDPOINT = 'https://nuera-chat-proxy-360967029120.us-central1.run.app/chat';
const MAX_TURNS = 12; // trim history to bound proxy cost / prompt size

// Optimization: Pre-allocate replacement map outside the function to reduce memory churn
// and prevent unnecessary object instantiation during high-frequency callbacks.
const _escMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => _escMap[c]);

// Read the shop's WhatsApp number from an existing link so it lives in one place.
function waHref(text) {
  const a = document.querySelector('[data-wa], a[href*="wa.me/"]');
  const m = a && a.getAttribute('href') && a.getAttribute('href').match(/wa\.me\/(\d+)/);
  const num = m ? m[1] : '';
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

// Escape text, then upgrade any wa.me links the assistant returns into buttons.
function renderReply(text) {
  const safe = esc(text).replace(/\n/g, '<br>');
  return safe.replace(/https:\/\/wa\.me\/\d+(?:(?!&quot;|&#39;|&lt;|&gt;|<)[^\s])*/g, (url) =>
    `<a class="nt-chat-wa" href="${url}" target="_blank" rel="noopener">Book on WhatsApp</a>`);
}

// Styled with the site's design tokens (defined on :root in every page) so the widget follows the
// active light/dark theme automatically — no hardcoded canvas/ink colours of its own.
const STYLE = `
.nt-chat-launch{display:grid;place-items:center;width:54px;height:54px;border-radius:50%;border:1px solid var(--color-border-strong);
  background:var(--grad-accent);color:var(--color-on-accent);cursor:pointer;box-shadow:var(--shadow-2)}
.nt-chat-launch svg{width:26px;height:26px}
.nt-chat-launch:focus-visible{outline:2px solid var(--focus-ring-color);outline-offset:3px}
.nt-chat-panel{position:fixed;z-index:80;right:18px;bottom:18px;width:min(380px,calc(100dvw - 28px));height:min(560px,calc(100dvh - 36px));
  display:flex;flex-direction:column;background:var(--color-bg-raised);color:var(--color-text-primary);border:1px solid var(--color-border-strong);
  border-radius:18px;overflow:hidden;box-shadow:var(--shadow-3)}
.nt-chat-panel[hidden]{display:none}
.nt-chat-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--color-border);
  background:linear-gradient(135deg,rgba(139,92,246,.2),rgba(34,211,238,.12))}
.nt-chat-head b{font-size:.98rem}
.nt-chat-head .nt-chat-sub{font-size:.74rem;color:var(--color-text-secondary)}
.nt-chat-x{margin-left:auto;background:none;border:0;color:var(--color-text-primary);font-size:1.4rem;line-height:1;cursor:pointer;padding:4px 8px;border-radius:8px}
.nt-chat-x:hover{background:var(--color-surface-3)}
.nt-chat-log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
.nt-chat-msg{max-width:85%;padding:9px 12px;border-radius:14px;font-size:.9rem;line-height:1.45;white-space:normal;word-wrap:break-word}
.nt-chat-msg.user{align-self:flex-end;background:var(--color-surface-3);border:1px solid var(--color-border-strong)}
.nt-chat-msg.bot{align-self:flex-start;background:var(--color-surface-2);border:1px solid var(--color-border)}
.nt-chat-wa{display:inline-block;margin-top:8px;padding:7px 12px;border-radius:10px;background:var(--grad-wa);color:var(--color-on-success);
  font-weight:700;text-decoration:none;font-size:.82rem}
.nt-chat-form{display:flex;gap:8px;padding:12px;border-top:1px solid var(--color-border)}
.nt-chat-form input{flex:1;min-width:0;padding:10px 12px;border-radius:11px;border:1px solid var(--color-border-strong);
  background:var(--color-surface-2);color:var(--color-text-primary);font:inherit;font-size:.9rem}
.nt-chat-form input::placeholder{color:var(--color-text-tertiary)}
.nt-chat-form input:focus-visible{outline:2px solid var(--focus-ring-color);outline-offset:1px}
.nt-chat-form button{display:grid;place-items:center;width:42px;height:42px;border-radius:11px;border:0;cursor:pointer;
  background:var(--grad-accent);color:var(--color-on-accent)}
.nt-chat-form button:disabled{opacity:.5;cursor:not-allowed}
.nt-chat-form button svg{width:20px;height:20px}
@media (prefers-reduced-motion: no-preference){.nt-chat-dots span{animation:nt-blink 1.2s infinite}}
.nt-chat-dots span:nth-child(2){animation-delay:.2s}.nt-chat-dots span:nth-child(3){animation-delay:.4s}
@keyframes nt-blink{0%,60%,100%{opacity:.25}30%{opacity:1}}
@keyframes nt-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: no-preference){.nt-chat-spinner{animation:nt-spin 1s linear infinite}}
`;

const state = { open: false, busy: false, history: [] };
const SEND_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/></svg>';
const SPINNER_SVG = '<svg class="nt-chat-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10"/></svg>';
let panel, logEl, inputEl, sendEl, launchEl, lastFocus;

function init() {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);
  buildLauncher();
  buildPanel();
}

function buildLauncher() {
  launchEl = document.createElement('button');
  launchEl.type = 'button';
  launchEl.className = 'nt-chat-launch';
  launchEl.setAttribute('aria-label', 'Ask Nuera — repair pricing assistant');
  launchEl.setAttribute('aria-haspopup', 'dialog');
  launchEl.setAttribute('aria-expanded', 'false');
  launchEl.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7a8.5 8.5 0 0 1-.9-3.8A8.38 8.38 0 0 1 12.5 3 8.38 8.38 0 0 1 21 11.5z"/></svg>';
  launchEl.addEventListener('click', openPanel);
  const fab = document.querySelector('.fab');
  if (fab) fab.insertBefore(launchEl, fab.firstChild);
  else document.body.appendChild(launchEl);
}

function buildPanel() {
  panel = document.createElement('div');
  panel.className = 'nt-chat-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-label', 'Nuera repair assistant');
  panel.hidden = true;
  panel.innerHTML = `
    <div class="nt-chat-head">
      <div>
        <b>Nuera assistant</b>
        <div class="nt-chat-sub">Live pricing · same-day repairs · Guelph</div>
      </div>
      <button class="nt-chat-x" type="button" aria-label="Close chat">&times;</button>
    </div>
    <div class="nt-chat-log" id="nt-chat-log" aria-live="polite" aria-atomic="false"></div>
    <form class="nt-chat-form">
      <input type="text" autocomplete="off" maxlength="1000"
        aria-label="Ask about a repair price" placeholder="e.g. iPhone 14 screen price?">
      <button type="submit" aria-label="Send message">
        ${SEND_SVG}
      </button>
    </form>`;
  document.body.appendChild(panel);

  logEl = panel.querySelector('#nt-chat-log');
  inputEl = panel.querySelector('input');
  sendEl = panel.querySelector('button[type="submit"]');
  panel.querySelector('.nt-chat-x').addEventListener('click', closePanel);
  panel.querySelector('form').addEventListener('submit', onSubmit);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.open) closePanel(); });

  addBot("Hi! I'm Nuera's repair assistant. Tell me your device and what's wrong — I'll look up the price and help you book.");
}

function openPanel() {
  lastFocus = document.activeElement;
  panel.hidden = false;
  state.open = true;
  launchEl.setAttribute('aria-expanded', 'true');
  // Hide the FAB stack while open so its buttons (back-to-top / this launcher)
  // don't overlap the panel's input. Restored on close.
  toggleFab(false);
  inputEl.focus();
}

function closePanel() {
  panel.hidden = true;
  state.open = false;
  launchEl.setAttribute('aria-expanded', 'false');
  toggleFab(true);
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}

// Show/hide the shared .fab stack the launcher lives in (no-op if the launcher
// was appended straight to <body> because no .fab existed).
function toggleFab(show) {
  const fab = launchEl.closest('.fab');
  if (fab) fab.style.display = show ? '' : 'none';
}

function addMsg(role, html) {
  const el = document.createElement('div');
  el.className = `nt-chat-msg ${role}`;
  el.innerHTML = html;
  logEl.appendChild(el);
  logEl.scrollTop = logEl.scrollHeight;
  return el;
}
const addBot = (text) => addMsg('bot', renderReply(text));

async function onSubmit(e) {
  e.preventDefault();
  const text = inputEl.value.trim();
  if (!text || state.busy) return;
  inputEl.value = '';
  setBusy(true);
  addMsg('user', esc(text));
  state.history.push({ role: 'user', content: text });

  const bot = addMsg('bot', '<span class="nt-chat-dots"><span>•</span><span>•</span><span>•</span></span>');
  let acc = '';
  try {
    await streamChat(state.history.slice(-MAX_TURNS), (delta) => {
      acc += delta;
      bot.innerHTML = renderReply(acc);
      logEl.scrollTop = logEl.scrollHeight;
    });
    if (!acc) throw new Error('empty');
    state.history.push({ role: 'assistant', content: acc });
  } catch (err) {
    bot.innerHTML = renderReply(
      "Sorry — I couldn't reach the assistant just now. You can message us directly and we'll quote you fast:\n"
      + waHref("Hi Nuera Tech! I'd like a repair quote."));
  } finally {
    setBusy(false);
    inputEl.focus();
  }
}

function setBusy(b) {
  state.busy = b;
  sendEl.disabled = b;
  inputEl.disabled = b;
  sendEl.innerHTML = b ? SPINNER_SVG : SEND_SVG;
}

async function streamChat(messages, onDelta) {
  const res = await fetch(CHAT_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  });
  if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 2);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;
      try {
        const obj = JSON.parse(payload);
        if (obj.error) throw new Error(obj.error);
        if (obj.delta) onDelta(obj.delta);
      } catch (_) { /* tolerate keep-alive / partial frames */ }
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
