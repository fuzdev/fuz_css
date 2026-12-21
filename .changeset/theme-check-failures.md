---
'@fuzdev/fuz_css': minor
---

feat: `ThemeCheckReport` carries `failures`, the failing entries of the schemes the theme renders, worst first: contrast, then monotonicity, then gamut, and within each by how far the entry misses its threshold. A stanced theme lists its stanced scheme's only, since both schemes resolve the same. The bake's `theme_gate_failed` warning lists from it, so contrast failures lead instead of falling behind the gamut entries into "and N more". Code that builds a `ThemeCheckReport` itself adds the field.
