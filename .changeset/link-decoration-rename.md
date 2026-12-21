---
'@fuzdev/fuz_css': minor
---

break: the link decoration variables take the link family's prefix: `--text_decoration` is `--link_decoration` and `--text_decoration_hover` is `--link_decoration_hover`, in `default_variables`, `theme.css`, the knob catalog, and the `prefers-contrast: more` mapping. `--text_decoration_selected` is removed with no replacement, since the current link has no underline at rest in any theme. Rename the two in themes and in styles that set or read them, and drop `--text_decoration_selected`; the old names no longer do anything.
