---
'@fuzdev/fuz_css': patch
---

fix: a `fieldset` takes the universal reset's `border: 0 solid` like every other element, so giving one a `border-width` draws a border. Without one nothing renders differently.
