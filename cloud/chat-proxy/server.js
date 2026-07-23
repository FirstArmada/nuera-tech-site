/* Nuera Tech chat proxy — Cloud Run service.
 * POST /chat  → Server-Sent Events stream of the assistant's reply.
 * GET  /healthz → liveness probe.
 *
 * The browser talks to this service (whitelisted in the site CSP connect-src).
 * Vertex credentials live here via ADC; nothing secret reaches the client.
 */
import express from 'express';
import cors from 'cors';
import { runAssistant } from './lib/vertex.js';
import { createRateLimiter } from './lib/ratelimit.js';

const PORT = process.env.PORT || 8080;
const ALLOWED = new Set((process.env.ALLOWED_ORIGINS || 'https://nuera.talha-k.com')
  .split(',').map((s) => s.trim()).filter(Boolean));
const MAX_MSG_LEN = 1000;
const MAX_TURNS = 12;

const allow = createRateLimiter({ capacity: 20, refillPerSec: 20 / 60 });

const app = express();
// Cloud Run sits behind one Google front-end proxy. Trust exactly that hop so req.ip resolves to
// the real client IP and not a client-controlled X-Forwarded-For prefix — otherwise an attacker
// could spoof XFF to get a fresh rate-limit bucket per request and bypass the limiter entirely.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Defense-in-depth response headers (the proxy only returns JSON / SSE, never HTML, so a strict
// default-src 'none' CSP + nosniff + frame DENY + HSTS cost nothing and harden the public API).
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

app.use(express.json({ limit: '8kb' }));
app.use(cors({
  origin(origin, cb) {
    // Allow same-origin/no-origin (curl, health checks) and whitelisted sites only.
    if (!origin || ALLOWED.has(origin)) return cb(null, true);
    cb(new Error('origin not allowed'));
  },
  methods: ['POST'],
}));

app.get('/healthz', (_req, res) => res.json({ ok: true }));

app.post('/chat', async (req, res) => {
  const ip = req.ip || 'unknown'; // trust-proxy (above) makes this the real client IP, not spoofable XFF[0]
  if (!allow(ip)) return res.status(429).json({ error: 'Too many requests — please slow down.' });

  let messages = Array.isArray(req.body?.messages) ? req.body.messages : null;
  if (!messages || !messages.length) return res.status(400).json({ error: 'messages[] required' });
  messages = messages.slice(-MAX_TURNS)
    .filter((m) => m && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content.slice(0, MAX_MSG_LEN) }));
  if (!messages.length) return res.status(400).json({ error: 'no valid messages' });

  // Stream the reply as SSE.
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
  res.flushHeaders?.();
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  try {
    const { text } = await runAssistant(messages);
    // Emit in small word groups so the widget renders progressively.
    const words = text.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 3) send({ delta: words.slice(i, i + 3).join('') });
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    console.error('[chat] error:', err?.message || err);
    if (!res.headersSent) return res.status(500).json({ error: 'assistant unavailable' });
    send({ error: 'assistant unavailable' });
    res.write('data: [DONE]\n\n');
    res.end();
  }
});

// Catch all middleware errors (e.g. from cors or express.json) to prevent Express from
// leaking stack traces and server file paths in its default HTML error response.
app.use((err, req, res, next) => {
  const status = err.status || (err.message === 'origin not allowed' ? 403 : 500);
  res.status(status).json({ error: status === 403 ? 'Forbidden' : (status === 400 ? 'Bad Request' : 'Internal Server Error') });
});

app.listen(PORT, () => console.log(`nuera-chat-proxy on :${PORT} — ${ALLOWED.size} allowed origin(s)`));
