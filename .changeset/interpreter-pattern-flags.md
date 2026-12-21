---
'@fuzdev/fuz_css': patch
---

fix: an interpreter's `pattern` with a `g` or `y` flag matches as it would without them. With `g`, `interpret` received a match with no capture groups, and with `y`, a class could go unmatched because matching started where the previous class's match ended.
