---
'@fuzdev/fuz_css': patch
---

fix: a checkbox's mark scales with its box at every size

- the mark's font size is `--input_height_compact`, the box's size, so it's a little smaller by default and larger under a `sized_*` class
- `--font_size` no longer sizes the mark. To size it apart from its box, set `font-size` on the checkbox's `::before`
- in forced colors, the mark no longer hides the box's border
