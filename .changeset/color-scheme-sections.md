---
'@fuzdev/fuz_css': minor
---

feat: `.dark` and `.light` work on any element, making it a section in that color scheme whatever the page around it is. The section paints its own ground and text, themes apply inside it, and color knobs set on it (`--hue_neutral`, `--shade_lightness_00`, `--shade_chroma_00`, ...) re-derive its colors, with text held readable on its ground. Bundled CSS grows by about 0.2 to 0.3KB compressed, only where one of the classes is used.

`render_theme_style` and `render_style_variables` render on `.dark` and `.light` sections as well as the root, and a new `sections: false` option limits them to the root.
