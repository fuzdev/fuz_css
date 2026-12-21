---
'@fuzdev/fuz_css': minor
---

feat: `check_theme` follows a gated color's exact `var()` reference to a variable the theme authors that the gates have no formula for, such as `border_color: var(--brand_piedra)`, and reads its value - a literal, or a further reference. An unreadable value is reported once in `unchecked`, under the variable that holds it. An `ink_NN` overlay follows a reference too, so `ink_10` authored as its own default measures as the default does. A role that points at an overlay (`darken_NN`, `lighten_NN`, `paper_NN`) or at a default that aliases one, such as `panel_fill`, is measured at it too.
