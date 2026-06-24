
## 2024-05-24 - Unescaped URLs in innerHTML Injection
**Vulnerability:** Dynamically constructed URLs using user-controlled search queries (`state.q`) were injected directly into the DOM via `innerHTML` template literals without HTML entity escaping.
**Learning:** Even if `encodeURIComponent` mitigates conventional payload characters inside standard URL params, certain characters (like `'`) remain unencoded. When injecting strings into `innerHTML` (e.g. `href="${waLink(state.q)}"`), any unescaped string logic could theoretically break out of the HTML attributes or lead to edge-case parsing vulnerabilities depending on context or future refactors.
**Prevention:** Apply HTML escaping (`esc()`) to the fully constructed URL right before DOM insertion (e.g., `esc(waLink(...))`), as a strict defense-in-depth measure to neutralize any lingering raw HTML entities or quotation marks.
