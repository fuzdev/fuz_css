---
'@fuzdev/fuz_css': minor
---

feat: each `ThemeLintIssue` from `lint_theme` carries a `code` naming the check that found it, typed `ThemeLintCode`, so a tool can tell an unknown name from an out-of-range value without reading the message. Each code has one level. The errors are `theme_malformed` and `variable_malformed`, for whatever the `Theme` schema refuses outside or inside a variable entry, and `variable_unknown`. The warnings are `variable_hook`, `stance_dark_slot`, `endpoint_base_only`, `value_out_of_range`, `value_invalid`, and `accent_on_status_hue`. Code that builds a `ThemeLintIssue` itself adds the field. A baked theme's lint issues report as diagnostics whose own `code` is `theme_lint`.
