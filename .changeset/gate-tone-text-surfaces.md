---
'@fuzdev/fuz_css': minor
---

feat: `check_theme` gates colored text at stop 60 on the surfaces just above the page as well as on the page: `code`'s `ink_05`, the `ink_10` of panels, asides, and hovered rows, `shade_10`, and an `ink_10` over either of the last two. A theme that passed before can fail these by setting a stop or a surface directly, and an `ink_NN`, `darken_NN`, or `lighten_NN` the theme sets as anything but an `oklch()` literal now lands in `unchecked`.
