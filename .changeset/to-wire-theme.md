---
'@fuzdev/fuz_css': minor
---

feat: `variable.ts` exports `to_wire_theme`, which copies a theme's wire fields (`name`, `summary`, `variables`, `scheme`) to a new object and drops anything else riding on it, such as a `scheme_mirror` or an app's UI state, so only what was authored reaches storage. It doesn't validate: pair it with `parse_theme` for data from outside.
