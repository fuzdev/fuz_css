---
'@fuzdev/fuz_css': minor
---

break: the durations are named by size, `--duration_xs` to `--duration_xl2`

- `duration_1` is now `duration_xs`, then `sm`, `md`, `lg`, `xl`, and `xl2`, with the same values
- a theme must set the new names. The numbered ones follow them, and still work in `var()` until a later release removes them
- `duration_variants` and the keys of `DURATIONS` are the sizes
