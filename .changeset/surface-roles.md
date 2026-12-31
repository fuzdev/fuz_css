---
'@fuzdev/fuz_css': minor
---

break: add the role variables `--surface`, `--surface_hover`, `--surface_active`, and `--text_muted`, with `--surface` replacing `--panel_fill`

- rename `panel_fill` to `surface` in themes and `var()` references; it now fills `aside` as well as `.panel`
- a hovered table row, `summary`, and `.menuitem`, and a selected `.menuitem`, read `--surface_hover`, so a theme can set it
- a pressed `summary` or `.menuitem`, and a hovered selected `.menuitem`, read `--surface_active`, `ink_20` by default. Set it with a colored `--surface_hover`
- `--ink_10` or `--ink_20` set on an element no longer restyles an `aside` or those hovers and presses inside it: set the role there
- `--text_muted` is `text_50` by default, for captions and hints
- each has a class: `surface`, `surface_hover`, and `surface_active` set the background, and `text_muted` sets the color. An app's own class with one of those names now gets these styles too
- the contrast gates measure each one a theme sets, and a `theme_waivers` entry naming `panel_fill` names `surface`
