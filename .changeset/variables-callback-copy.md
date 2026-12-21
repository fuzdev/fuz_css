---
'@fuzdev/fuz_css': patch
---

fix: the `variables` callback receives a copy of the defaults, as the TSDoc says, so a callback that pushes onto or edits its argument no longer changes the shared `default_variables` for everything else that imports them. A callback that returns something other than an array fails with `The variables callback must return an array of variables, got <type>`, where a string was read character by character into a run of nameless `variable_value_uncontained` errors and `null` threw `variables is not iterable`.
