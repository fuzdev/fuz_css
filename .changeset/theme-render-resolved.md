---
'@fuzdev/fuz_css': minor
---

feat: `render_theme_style` also takes a `ResolvedTheme` as its first argument, rendering the theme with the resolved `scheme_mirror` and ignoring `options.scheme_mirror`: `render_theme_style(resolve_theme_stance(theme))`, `render_theme_style(compile_theme(theme))`, or, for a theme composed after resolving, `render_theme_style({...resolved, theme: compose_themes(resolved.theme, overlay)})`. A plain `Theme` with `options.scheme_mirror` renders as before.
