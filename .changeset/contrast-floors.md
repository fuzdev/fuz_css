---
'@fuzdev/fuz_css': minor
---

break: hold text readable in the CSS on any theme's ground

Muted text (`text_50` and up) now holds AA on the page and any single surface above it, and colored text (stop 60 and up, links included) holds it there and on a panel inside a panel, in any theme, with `chroma_scale` at or below 1. High contrast raises single surfaces to 7:1 for neutral text and 6:1 for colored text.

- text renders darker in the light scheme and slightly lighter in dark: the `text_lightness_curve` defaults move from 1.19 and 0.87 to 0.83 and 0.78, which takes `text_50` on the base theme's light page from 3.5:1 to 5.4:1 and body text from 10.9:1 to 13.2:1
- colored text, selected fills, and stops past 60 render a little darker in the light scheme
- `--text_disabled` defaults to `text_40` instead of `text_50`
- high contrast underlines links, from the modifier and from `prefers-contrast: more`; a theme that sets `text_decoration` keeps its own under the OS preference
- `check_theme` gates `text_50` as muted text (`GATE_MUTED_TEXT`), and stop 60 on `shade_10` at every contrast and on nested surfaces, with higher thresholds at high contrast (`GATE_MUTED_TEXT_HIGH_CONTRAST`, `GATE_TONE_TEXT_HIGH_CONTRAST`)
- `ramps.ts` adds the floors (`CONTRAST_FLOORS`) with their evaluators and emitters
