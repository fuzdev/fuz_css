---
'@fuzdev/fuz_css': minor
---

break: `FONT_SIZES` holds only `xs`, `sm`, and `md`, the fitted sizes the CSS emits, and `SizeVariant` is removed: spell it `(typeof font_size_variants)[number]`. The steps above `md` had numbers the CSS never read, since their defaults derive from `md` by `--type_scale_ratio`. Compute the step `n` above `md` as `FONT_SIZES.md * TYPE_SCALE_RATIO ** n` (the removed entries were that, rounded to two places), or read the rendered `--font_size_*` value. `font_size_variants` still names every step.
