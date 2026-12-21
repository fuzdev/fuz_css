---
'@fuzdev/fuz_css': minor
---

feat: `exemplar_themes` in `exemplar_themes.ts` lists the shipped themes outside `default_themes`: zine, pebble, parchment, phosphor, guestbook, marquee, and signage. A picker or gallery can offer every shipped theme with `[...default_themes, ...exemplar_themes]` instead of importing each module. Phosphor and marquee are single-scheme, so a runtime renderer needs `resolve_theme_stance` for them. `default_themes` is unchanged.
