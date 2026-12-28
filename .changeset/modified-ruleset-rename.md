---
'@fuzdev/fuz_css': minor
---

break: a modifier on a `ruleset` class applies to the last element in a selector that has the class, which is the one being styled

For `.card + .card`, `hover:card` styles a hovered card that follows another. Before, hovering a card styled the next one:

```css
/* before */
.hover\:card:hover + .card {}
/* after */
.hover\:card + .hover\:card:hover {}
```

- the class is renamed at every occurrence, nested rules included, though not in an `@scope (.card)` prelude or in an `@scope` nested in a rule. Before, only the first was, so the selector above needed both classes to match
- nested rules are written out in full, so `.card { & + .card {} }` gives the same result. Each selector of a parent list then has its own specificity, not the list's highest
- a modifier that a nested selector can't take, like `before:card` on `.card { .icon {} }`, is left off with a `class_modifier_skipped` warning
- a class only in a function that also matches without it, like `:is(.card, .x)`, takes the state there, and a pseudo-element modifier is left off with a `class_modifier_skipped` warning
- `class_ruleset_unselected` no longer reports a class that only a nested rule selects
- with `dark:` or `light:`, a nested selector that names a class on the root element, like `:root.big &` or `.big &`, no longer matches, as was already so for `:root.big .card`
