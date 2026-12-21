---
'@fuzdev/fuz_css': patch
---

fix: `lint_theme` reports a `variables` that isn't an array as `variables: expected array, received string`, the path form its other `theme_malformed` issues use, where it read `invalid variable: expected array, received string` as though one entry were at fault.
