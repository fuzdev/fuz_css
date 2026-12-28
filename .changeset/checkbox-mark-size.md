---
'@fuzdev/fuz_css': minor
---

break: a checkbox's mark scales with its box at every size

- the mark's font size is `--input_height_compact`, the box's size, so it's a little smaller by default and larger under a `sized_*` class
- `--font_size` no longer sizes the mark. To size it apart from its box, set `font-size` on the checkbox's `::before`
- a radio with a `sized_*` class on itself shows a round dot, where the class's padding squeezed it to a line
- in forced colors, the mark no longer hides the box's border
