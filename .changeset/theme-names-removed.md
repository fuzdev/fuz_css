---
'@fuzdev/fuz_css': minor
---

break: the superseded theme names are removed, and `render_theme_style` reads a stance mirror only from a resolved theme, which fuz_ui 0.245.0 and later are ready for:

- `color_schemes` in `theme.ts` - use `color_scheme_preferences`, the same array
- `DEFAULT_THEME` in `themes.ts` - use `default_themes[0]`, or `base_theme` from `themes/base.ts` for the theme of the shipped defaults
- `contrast_modifiers` and its type `ContrastModifiers` in `themes.ts` - use `high_contrast_theme` from `themes/high_contrast.ts`, in place of `contrast_modifiers.high`
- `RenderThemeStyleOptions` in `theme.ts` - use `RenderStyleVariablesOptions`, which both render functions take
- the `scheme_mirror` option of `render_theme_style`, now ignored, so a single-scheme theme passed with one renders without its mirror - pass the resolved theme first: `render_theme_style(resolved)`, or `render_theme_style({...resolved, theme: composed})` for a theme composed after resolving, where it was `render_theme_style(theme, resolved)`
