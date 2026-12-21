---
'@fuzdev/fuz_css': patch
---

fix: three rules read a role instead of a fixed stop. A hovered range thumb takes `--outline_color`, as the other fields' hover does, so an `outline_*` class and `aria-invalid` reach it; `.selectable` mixes its fills from `--fill`, falling back to `--shade_50`, as buttons do, so a `.palette_X` or `.intent_X` on a `.selectable` button now tints its fill; and `.chevron` paints `currentcolor` instead of `--text_70`, following the text around it.
