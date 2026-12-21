---
'@fuzdev/fuz_css': minor
---

break: `--accent_chroma_scale`, `--positive_chroma_scale`, `--negative_chroma_scale`, `--caution_chroma_scale`, and `--info_chroma_scale` are removed, and so are their knobs in `theme_knobs`. An intent's stops render at the palette's chroma under `--chroma_scale`, as they did at the removed variables' default of 1, and an intent bound to a letter shares only its hue angle. The per-letter `--palette_X_chroma_scale` multipliers stay, and the theme lint no longer warns when an intent binds a letter whose multiplier differs from its own.

A theme setting one of the five now gets the lint's unknown variable error, and its value does nothing. Drop the variable. To keep an intent muted, pick a letter to carry it, set that letter's `hue_X` to the intent's hue and its `palette_X_chroma_scale` to the multiplier, and point every stop of the intent at the letter's, as in `accent_60: var(--palette_f_60)`. The letter changes everywhere it's used, so pick one you don't use otherwise. `--selection_color` derives from the accent hue on its own, so set it too if it should follow.
