---
'@fuzdev/fuz_css': minor
---

feat: the Vite plugin's `theme_waivers` option lists the gate failures and lint warnings a build accepts knowingly, so `theme_gate_failed` and `theme_lint` stop reporting those and still report the rest. A gate failure is written as its warning prints it without the numbers in parentheses, and a lint warning as its `ThemeLintCode`: `theme_waivers: ['contrast light border_color vs shade_00', 'accent_on_status_hue']`. Each matches exactly, a code accepts every warning with it, and the option applies to `variables` gated with no `theme` too. With neither to gate, it fails generator creation. Lint errors and unchecked gate inputs can't be waived. An entry that matches nothing is the new `theme_waiver_unused` warning, so a typo or a waiver for a failure since fixed shows. The suggestion on a `theme_gate_failed` or `theme_lint` warning says how to accept it.
