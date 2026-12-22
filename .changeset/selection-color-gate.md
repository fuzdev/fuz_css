---
'@fuzdev/fuz_css': minor
---

feat: selected text is easier to read in dark, and `gate_theme` measures it, so a build can print warnings it didn't:

- The dark default of `--selection_color` is the accent's stop 40 at 50% opacity, where it was stop 80 at 40%, so the highlight is a deeper tint and light text stands out on it. The light default is unchanged. To choose your own, set `selection_color` in the theme with a `dark` value.
- Body text is held to 4.5:1 on `selection_color`, the default or the theme's own, as `text_80 on selection_color` (`text_color on selection_color` when the theme sets that role), with a translucent color measured over `shade_00`. The threshold is `GATE_TEXT_SELECTION`. Links and muted text aren't measured on it. A color in a form the gates can't read, such as `color-mix()`, is a `theme_gate_unchecked` warning.
