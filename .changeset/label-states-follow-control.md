---
'@fuzdev/fuz_css': minor
---

break: a `label` wrapping a disabled control follows it, through `:has()`, which raises the Firefox floor from 118 to 121: a `label` wrapping a disabled `input`, `textarea`, or `select` (`disabled` or `aria-disabled="true"`) takes the disabled color and the default cursor without the `.disabled` class, and a label wrapping a checked radio takes the default cursor, as the radio does. A disabled `option` or `button` inside doesn't dim the label, and a checked checkbox's label keeps the pointer. `.disabled` stays the explicit form, for a label that points at its control with `for` or a group dimmed as a whole; a label wrapping a disabled control that should not dim takes `.unstyled`. An older Firefox keeps the `.disabled` class alone.
