---
'@fuzdev/fuz_css': patch
---

fix: a disabled `.menuitem` (`aria-disabled="true"` or `:disabled`) takes the `--text_color_disabled` color, and `GrayText` in forced colors, where only its cursor showed it. Its content follows through `currentcolor` and `--text_color`. A button that keeps its default styles still dims by its opacity alone
