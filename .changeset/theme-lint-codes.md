---
'@fuzdev/fuz_css': minor
---

feat: each `ThemeLintIssue` from `lint_theme` carries a `code` naming the check that found it, typed `ThemeLintCode`, so a tool can tell an unknown name from an out-of-range value without reading the message. Each code has one level. The errors are `theme_malformed` and `variable_malformed`, for whatever the `Theme` schema refuses outside or inside a variable entry, and `variable_unknown`. The warnings are `variable_hook`, `stance_dark_slot`, `value_out_of_range`, `value_invalid`, `accent_on_status_hue`, and `binding_chroma_unpaired`. Code that builds a `ThemeLintIssue` itself adds the field. A baked theme's lint issues report as `theme_lint` diagnostics, which don't carry the lint code.
