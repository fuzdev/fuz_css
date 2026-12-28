---
'@fuzdev/fuz_css': minor
---

break: a `<dialog>` and a `[popover]` get the browser's `margin: auto` back, so one with no placement of its own opens centered, not at the top left

- one placed by only some insets, such as `top` and `left` (`anchor()` included), now centers in the space left. Give it `margin: 0`, or set the opposite insets to `auto`
- the rule has zero specificity, so a margin you set replaces it, on the sides you set
- a dialog opened with `show()` centers horizontally
