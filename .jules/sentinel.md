
## 2026-06-17 - Prevent Express from Leaking Stack Traces on Middleware Errors
**Vulnerability:** The Express.js backend (`cloud/chat-proxy/server.js`) lacked a global error handler. If middleware threw an error (e.g., `cors` rejecting an origin, or `express.json` encountering malformed JSON), Express's default error handler took over, returning a 500 HTML response that exposed the full server stack trace and absolute file paths.
**Learning:** Default error handlers in web frameworks like Express often leak sensitive internals to clients when an unhandled exception occurs. It's critical to ensure *all* errors, even from third-party middlewares, are caught and sanitized.
**Prevention:** Always implement a global error-handling middleware (`app.use((err, req, res, next) => {...})`) at the end of the Express application to intercept unhandled exceptions and return safe, standardized JSON responses.
