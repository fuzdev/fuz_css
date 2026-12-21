---
'@fuzdev/fuz_css': minor
---

break: the link decoration variables take the link family's prefix: `--text_decoration` is `--link_decoration`, `--text_decoration_hover` is `--link_decoration_hover`, and `--text_decoration_selected` is `--link_decoration_selected`, in `default_variables`, `theme.css`, the knob catalog, and the `prefers-contrast: more` mapping. Rename them in themes and in styles that set or read them; the old names no longer do anything.
