## 2025-02-28 - [waLink innerHTML Interpolation Safety]
**Vulnerability:** A dynamically constructed URL (`waLink`) incorporating user input was being interpolated into an HTML `href` attribute inside `innerHTML` without final HTML entity escaping.
**Learning:** Although `encodeURIComponent()` correctly escapes URL query parameters, any unescaped characters within the resulting URL could still be mishandled if placed directly into an `innerHTML` string, potentially leading to attribute breakout or literal HTML entity injection.
**Prevention:** Apply HTML escaping (`esc()`) strictly to the final constructed URL *right before* DOM insertion (e.g., `href="${esc(waLink(...))}"`), adhering to the memory bank rule.
