---
'@fuzdev/fuz_css': patch
---

fix: a theme's durations no longer re-enable motion inside a `.dark` or `.light` section when the user prefers reduced motion. A duration your own CSS sets on a section, or on an element around one, is cleared there too, as on the root: set it on the element that animates
