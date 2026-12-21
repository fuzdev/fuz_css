---
'@fuzdev/fuz_css': minor
---

break: `ThemeScheme` is `'light' | 'dark'`. A theme with both color schemes has no `scheme` field, so drop a `scheme: 'dual'` where a theme carries one. A stored theme carrying `'dual'` no longer parses: `parse_theme` returns `null` for it, and `lint_theme` reports it as a `theme_malformed` error. A Vite plugin `theme` carrying `scheme: 'dual'` reports that refusal as a `theme_lint` error, which fails a build that throws on errors, as a CI build does; remove the field.
