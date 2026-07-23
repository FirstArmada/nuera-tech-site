## 2026-06-25 - Replace text characters with SVG icons for functional UI buttons
**Learning:** Text characters like `×` used as close icons can scale inconsistently across different OS text-rendering engines and may be misread by screen readers (e.g., as "multiply" or "times") even when an `aria-label` is present, due to varying AT heuristics.
**Action:** Always use SVG icons with `aria-hidden="true"` for functional elements like close buttons to ensure visual consistency and robust accessibility.
