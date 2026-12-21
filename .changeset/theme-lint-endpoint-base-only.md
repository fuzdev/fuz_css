---
'@fuzdev/fuz_css': minor
---

feat: `lint_theme` warns, with the code `endpoint_base_only`, when a theme with both color schemes sets an end of a lightness ramp (`shade_lightness_00`, `text_lightness_100`, and the other palette, shade, and text ends) with a `base` value and no `dark` one. A base value applies in dark too, where that end sits at the opposite extreme, so one light ground breaks the whole dark scheme. The message names the default's dark value to copy. A build that bakes the theme reports it as a `theme_lint` warning. A theme with a `scheme` renders one appearance and isn't warned, nor is a base that references a variable with a value per scheme.
