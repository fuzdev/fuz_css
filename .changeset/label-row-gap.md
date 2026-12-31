---
'@fuzdev/fuz_css': minor
---

break: a `label.row` or `label.row_wrap` spaces its children with `column-gap`, not a right margin on its checkbox or radio

- a `gap_*` class now replaces that space where it used to add to it, so `label.row.gap_md` around a checkbox is 10px tighter
- a margin class on the checkbox or radio now adds to the space where it used to replace it. Use a `gap_*` class on the label
- a label with other children gets a gap between them
- under `dir="rtl"` the space is between the box and its text, where it was on the box's outer side
