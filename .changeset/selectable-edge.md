---
'@fuzdev/fuz_css': minor
---

break: `.selectable` paints its edge with `--border_color` instead of `--border_color_30`, and hover changes the fill alone instead of moving the edge to `--border_color_20`. The edge follows `--contrast`, `.plain` hides it at rest and on hover, and on a button the base rules reach it as they reach any button's: a focused one takes the outline color, and one with a `.palette_X` or `.intent_X` its tone. Selected, pressed, and active keep `--accent_50`. An override that hid the hover edge of a `plain selectable` can go.
