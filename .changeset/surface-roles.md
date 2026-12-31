---
'@fuzdev/fuz_css': minor
---

break: add the role variables `--surface`, `--surface_hover`, and `--text_muted`, with `--surface` replacing `--panel_fill`

- rename `panel_fill` to `surface` in themes and `var()` references; it now fills `aside` as well as `.panel`
- a hovered table row, `summary`, and `.menuitem` read `--surface_hover`, so a theme can set it
- `--ink_10` set on an element no longer restyles an `aside` or those hovers inside it: set `--surface` or `--surface_hover` there
- `--text_muted` is `text_50` by default, for captions and hints
- the contrast gates measure each one a theme sets, and a `theme_waivers` entry naming `panel_fill` names `surface`
