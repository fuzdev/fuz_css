---
'@fuzdev/fuz_css': minor
---

feat: `render_theme_style` takes a `ResolvedTheme` as its one argument, rendering the theme with its own `scheme_mirror` and ignoring the options' one: `render_theme_style(resolve_theme_stance(theme))`, `render_theme_style(compile_theme(theme))`, or, for a theme composed after resolving, `render_theme_style({...resolved, theme: compose_themes(resolved.theme, overlay)})`.
