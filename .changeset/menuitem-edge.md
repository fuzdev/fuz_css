---
'@fuzdev/fuz_css': minor
---

break: `.menuitem` paints its edge with `--border_color` instead of `--border_color_30` at rest, hovered, and pressed, as `.selectable` does. The edge is opaque and follows `--contrast`, hover and press move it as on any button, and on a button the base rules reach it: a focused one takes the outline color, and one with a `.palette_X` or `.intent_X` its tone. Selected and pressed keep `--accent_50`, and `.menuitem.plain` stays borderless. Only a button paints a border, so an anchor or list item with `.menuitem` alone renders as before; with `.selectable` its edge moves the same way.
