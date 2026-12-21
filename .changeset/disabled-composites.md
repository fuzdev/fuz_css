---
'@fuzdev/fuz_css': patch
---

fix: a disabled `.selectable`, `.menuitem`, or `.clickable` (`:disabled` or `aria-disabled="true"`) no longer reacts to hover - no fill or tint change, no scale - and takes the default cursor instead of the composite's pointer, which outranked the base disabled cursor.
