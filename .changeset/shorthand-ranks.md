---
'@fuzdev/fuz_css': patch
---

fix: more shorthands come before the longhands they set, so the longhand wins: `text-spacing`, `vertical-align`, `item-flow`, `line-clamp`, `overflow-clip-margin-inline`, `overflow-clip-margin-block`, `border-inline-clip`, `border-block-clip`, the logical `border-*-radius` and `corner-*` sides, and `glyph-orientation-vertical`
