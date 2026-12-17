---
'@fuzdev/fuz_css': minor
---

feat: `check_theme` gates colored text at stop 60 on the surfaces just above the page as well as on the page: `code`'s `ink_05`, the `ink_10` of panels, asides, and hovered rows, and `shade_10` (that last one only below `HIGH_CONTRAST`). A theme that passed before can fail these, and an `ink_NN`, `darken_NN`, or `lighten_NN` the theme sets as anything but an `oklch()` literal now lands in `unchecked`. guestbook's light scheme falls short on these surfaces for now.
