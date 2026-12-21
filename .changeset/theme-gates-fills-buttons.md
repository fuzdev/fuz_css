---
'@fuzdev/fuz_css': minor
---

feat: `gate_theme` measures more of what the default styles paint, so a build can print warnings it didn't:

- The neutral button's label, `text_70`, is held to 4.5:1 on its rest, hover, and active fills, as `text_70 on button fill`, `text_70 on active button fill`, `text_70 hovered on hover button fill`, and `text_70 hovered on active button fill`.
- A `panel_fill` that a theme or the configured `variables` set is a ground for body text (7:1), muted text (4.5:1, or 7:1 at high contrast), and the stop 60 of every letter and intent (4.5:1, or 6:1 at high contrast), such as `text_80 on panel_fill`. An `input_fill` is one for body text, as `text_80 on input_fill`. A translucent fill is measured over `shade_00`. A white card needs a `dark` value, since a `base` alone holds in dark too, under light text. A fill in a form the gates can't read, such as `color-mix()`, is a `theme_gate_unchecked` warning.
- `transparent` reads as a color. A role that a gate measures over its ground, like `border_color: transparent`, fails at 1:1 where it was `unchecked`, and `theme_waivers` accepts the failure, which it couldn't as `unchecked`.
