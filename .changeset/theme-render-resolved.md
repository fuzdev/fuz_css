---
'@fuzdev/fuz_css': minor
---

feat: `render_theme_style` takes a `ResolvedTheme` as its one argument, rendering the theme with its own `scheme_mirror`: `render_theme_style(resolve_theme_stance(theme))`, or `render_theme_style(compile_theme(theme))`. Passed a plain `Theme`, it takes the mirror from the options' `scheme_mirror`.
