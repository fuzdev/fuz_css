---
'@fuzdev/fuz_css': patch
---

fix: a `div` whose only child element is a `table`, such as one that scrolls it, gets the flow margin that the table loses inside it, unless the `div` is a `:last-child` or `.unstyled`. A `margin-bottom` from a class or a component still wins. In a flex or grid container with a `gap`, which margins add to, drop one of the two
