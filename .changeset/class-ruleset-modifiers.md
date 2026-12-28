---
'@fuzdev/fuz_css': patch
---

fix: modified ruleset classes, class order, and a false error

- a modifier works on a `ruleset` class whose name needs CSS escapes, like `hover:w-1/2` or `hover:1`
- a state like `hover:` is left off a ruleset's selector only when the class's own compound selector has it, so `hover:card` applies to `.card .link:hover` and `.card:has(.link:hover)`, and a selector without the class draws no `class_modifier_skipped`
- a pseudo-element modifier is left off a selector that goes on after the class, like `.card .icon`, with a `class_modifier_skipped` warning in place of the invalid CSS
- escaped names and quoted brackets in a ruleset's selectors are read correctly
- more shorthands come before the longhands they set, so the longhand wins: `inset-inline`, `inset-block`, `margin-inline`, `margin-block`, `padding-inline`, `padding-block`, `border-inline` and `border-block` with their `-color`, `-style`, `-width`, `-start`, and `-end`, `scroll-margin-inline`, `scroll-margin-block`, `scroll-padding-inline`, `scroll-padding-block`, `grid-gap`, `grid-row-gap`, `grid-column-gap`, `page-break-*`, `corner-*-start-shape`, `corner-*-end-shape`, and `-webkit-flex-flow`
- a comment at the start of a `declaration` no longer changes where the class is ordered
- a detected class with a colon only in brackets, like `bg-[url(https://x.dev/a.png)]`, warns instead of failing a CI build
- every `class_modifier_skipped` warning says that the rule is included without the modifier
