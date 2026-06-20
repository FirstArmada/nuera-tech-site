## 2024-06-20 - XSS Vulnerability in dynamically constructed URLs
**Vulnerability:** Interpolating dynamically constructed URLs (e.g. `waLink`) into `innerHTML` without HTML escaping could result in an XSS.
**Learning:** `encodeURIComponent` escapes quotes but it's not a substitute for `HTML entity escaping`. Not escaping constructed URLs correctly could inject literal HTML entities or break attributes.
**Prevention:** Always apply HTML escaping (like `esc()`) to the final constructed URL right before DOM insertion into `innerHTML`.
