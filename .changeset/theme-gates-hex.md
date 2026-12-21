---
'@fuzdev/fuz_css': minor
---

feat: `check_theme` reads hex colors (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) where a theme authors a gated color stop, role, or overlay, so a value like `border_color: #c0b090` is measured instead of landing in `unchecked`. A translucent hex composites where a gate measures a color over its ground, and is unchecked for its alpha where a gate reads an opaque color, as a translucent `oklch()` is.
