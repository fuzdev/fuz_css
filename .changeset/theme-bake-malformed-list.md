---
'@fuzdev/fuz_css': patch
---

fix: a baked `theme` whose `variables` isn't an array reports the `theme_lint` error for the malformed list, where it reported a `variable_value_uncontained` error for a variable named `""` per character of a string and linted as if the list were empty.
