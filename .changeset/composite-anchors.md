---
'@fuzdev/fuz_css': minor
---

break: an anchor with `.menuitem`, `.chip`, `.selectable`, or `.clickable` never underlines - not on hover, and not at rest in a theme that underlines links. The declaration is on the anchor, so the decoration doesn't reach its content; the `underline` class still underlines one. An override that removed the hover underline from these anchors can go.
