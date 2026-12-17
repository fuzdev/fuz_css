---
'@fuzdev/fuz_css': minor
---

feat: add the intent classes `.intent_accent`, `.intent_positive`, `.intent_negative`, `.intent_caution`, and `.intent_info`, which say what an element means rather than which hue it takes. On a `button` or a `.chip` one looks the way a `.palette_X` class does, from the intent's own scale, so a theme that moves the meaning to another hue moves them too. On any other element it colors the text at stop 60, which holds AA on the page, so `<p class="intent_negative">` replaces picking a stop like `color_c_50`; `input`, `textarea`, `select`, and a disabled label ignore it, and a computed intent name needs a `@fuz-classes` hint there.

`.palette_X` and `.intent_X` are the tone classes: each puts its scale in effect as the public `--tone_10`, `--tone_60`, and `--tone_70` hooks, and the button rule and the `chip` composite read the stops they need. Palette buttons and chips render as before, and both ship the rules for every tone class, so a class name built at runtime colors them. `variable_data.ts` exports `ToneClassName`, `tone_class_names`, `tone_class_scale`, and `tone_stops`.
