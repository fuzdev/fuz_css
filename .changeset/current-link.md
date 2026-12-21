---
'@fuzdev/fuz_css': minor
---

break: the current-page link (`a.selected`, or `aria-current` as anything but `false`) takes the surrounding font weight instead of `--link_font_weight`, and has no underline at rest in any theme, including the themes that underline links, the high contrast modifier, and the `prefers-contrast: more` mapping. Its color still comes from `--link_color_selected`, and it underlines on hover like any link. Where the other links underline, the current one now reads apart by its bare text; a component that wants a different marker sets it on its own anchor.
