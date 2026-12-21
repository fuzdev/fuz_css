---
'@fuzdev/fuz_css': patch
---

fix: a theme whose `variables` isn't an array is one `theme_malformed` issue, `variables: expected array, received string`, the path form the other `theme_malformed` issues use, where `lint_theme` read `invalid variable: expected array, received string` as though one entry were at fault. A baked `theme` reports it as the `theme_lint` error, where it reported a `variable_value_uncontained` error for a variable named `""` per character of a string and linted as if the list were empty.
