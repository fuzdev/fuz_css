---
'@fuzdev/fuz_css': minor
---

break: the heading tiers fall back to weight 400 for `h1` to `h3` and 700 for `h4` to `h6` (they were 300, 400, 500, 700, 900, and 600), the two weights Georgia ships, the first choice of the default heading stack, so a heading rendered in Georgia looks as it did; a heading font with more weights, including one the stack falls back to where Georgia is missing, now renders these two. `.heading` reads `--heading_font_weight` with no fallback, so it takes a theme's heading weight and otherwise inherits.
