---
'@fuzdev/fuz_css': minor
---

break: the link variables and the current-page link

- the link decoration variables take the link family's prefix: `--text_decoration` is `--link_decoration` and `--text_decoration_hover` is `--link_decoration_hover`, in `default_variables`, `theme.css`, the knob catalog, and the `prefers-contrast: more` mapping. Rename them in themes and in styles that set or read them; the old names no longer do anything
- `--text_decoration_selected` is removed: the current-page link (`a.selected`, or `aria-current` as anything but `false`) has no underline at rest in the default theme, where it had one, or in any other, including the themes that underline links, the high contrast modifier, and `prefers-contrast: more`. Drop the variable where a theme or style sets it
- the current link takes the surrounding font weight instead of the links' bold, so it reads apart from its siblings by color and weight, and where they underline, by its bare text. It keeps `--link_color_selected` and underlines on hover; a component that wants another marker sets it on its own anchor
- `--link_font_weight` (default `700`) sets the weight of links, which read it in place of a literal `700`. It is a knob in the typography axis, so a theme and the theme editor can set it; a link in a heading keeps the heading's weight
