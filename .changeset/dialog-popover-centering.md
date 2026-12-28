---
'@fuzdev/fuz_css': patch
---

fix: a modal `<dialog>` and a `[popover]` with no margin of their own open centered, as the browser places them, not at the top left. The rule is `margin: auto` at zero specificity, so any margin you set replaces it. A popover you place with only `top` and `left` also needs `margin: 0`, or `right: auto` and `bottom: auto`
