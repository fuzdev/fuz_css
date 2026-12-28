---
'@fuzdev/fuz_css': patch
---

fix: gaps in the theme gates, lint, and bake, so a build can print warnings it didn't

- `gate_theme` and the baked theme read a name a theme repeats slot by slot, as it renders, so a low-contrast color in an earlier entry fails its gate and an earlier `dark` value isn't lost
- `gate_theme` measures a stop the theme authors, such as `palette_a_50`, when its hue or chroma multiplier can't be read
- `gate_theme` and `compile_theme` list a value they read that isn't a string in `unchecked`, in place of throwing, and count a `null` as unset
- `compile_theme` measures the configured value beneath a theme's variable that has neither `base` nor `dark`, in place of the default
- a knob that references an undefined variable, or one left at a default that holds no number, is in `unchecked` under its own name, not the one it references, with a reason that says so
- `lint_theme` checks `accent_on_status_hue` over the configured `variables`, and over each slot of a repeated name
- a `null` in a baked theme's `variables`, or in the configured `variables`, is a `variable_value_uncontained` error, in place of a `TypeError`
- the `unchecked` reason for an overlay color says the text gates are skipped, not only the tone text ones
- `lint_theme` warns, as `value_reference_unknown`, on a `var()` with no fallback whose variable isn't fuz_css's, in the configured `variables`, or in the theme; a build skips one that `base_css` declares
- `gate_theme` measures `text_min` on the selected fills, the label of a hovered selected button that can be unselected
- `lint_theme` warns on a bare `0` for `border_width`, `border_width_1`, `border_width_2`, `outline_width_focus`, and `space_sm` to `space_xl2`, which the styles read in a sum, so write `0px`
- a knob that references a fuz_css variable of another kind, like `var(--text_color)` for a hue, is the one in `unchecked`, not the variable it references
- the `value_out_of_range` message no longer calls a knob's range safe
