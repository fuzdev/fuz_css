---
'@fuzdev/fuz_css': patch
---

fix: a `th` inherits its alignment, replacing the `thead` rule's `text-align: left`, so a row header in a `tbody` sits at the start edge like its cells instead of centering, headers follow `dir="rtl"`, and a table under a centered wrapper centers them. A `th` with a legacy `align` attribute keeps it. A hand-set `text-align: left` on row headers is no longer needed.
