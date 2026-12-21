---
'@fuzdev/fuz_css': minor
---

break: the theme lint and the theme gates take the names the docs and the diagnostic codes already use

- `validate_theme` is `lint_theme`, in `theme_lint.ts` (was `theme_validate.ts`), and `ThemeIssue` is `ThemeLintIssue`
- `check_theme` is `gate_theme`, in `theme_gates.ts` (was `theme_check.ts`), and `ThemeCheckReport` is `ThemeGateReport`
- `compile_theme` returns them as `lint` and `gates`, where it returned `issues` and `report`

Import and read the new names. The rename alone changes nothing about what they do.
