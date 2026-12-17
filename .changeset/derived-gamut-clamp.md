---
'@fuzdev/fuz_css': minor
---

break: the palette's gamut clamp follows lightness in CSS, replacing the per-stop chroma caps

Each `--_palette_chroma_NN` is now held to the chroma every hue has in sRGB at that stop's own lightness, so a theme that rotates hues or moves `--palette_lightness_*` stays in gamut wherever it renders, with no compile step. Default colors shift imperceptibly, by at most 0.0035 chroma.

- `compute_theme_caps`, `PALETTE_CHROMA_CAPS`, `compute_worst_hue_chroma_cap`, `CHROMA_STOP_CSS_MATCHER`, `CheckThemeOptions`, and `ThemeResolverOptions` are gone, along with the `caps` field of `ThemeDerived` and `CompiledTheme` and the `caps` options of `render_theme_style`, `check_theme`, and `create_theme_resolver` - delete the argument
- `ramp_chroma` and `ramp_chroma_at_shape` take the stop's lightness in place of a cap, `render_chroma_stop_css` takes only the stop, and `SHADE_GROUND_CHROMA_SLOPES` is renamed `GAMUT_CHROMA_SLOPES`, with `gamut_chroma` evaluating it
- a theme built on one hue no longer gets looser caps when baked: raise `chroma_scale` above 1 to use the room its hue has, and `check_theme` reports where it clips
