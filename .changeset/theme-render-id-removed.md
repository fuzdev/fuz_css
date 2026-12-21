---
'@fuzdev/fuz_css': minor
---

break: `render_theme_style` and `render_style_variables` lose the `id` option, and `escape_css_identifier` is removed from `css_containment.ts`. Only literal-valued variables ever took effect in an `#id` scope, since the derived color stops resolve on `:root`, so render the theme to `:root`, the default, and set a variable an element's styles read on that element instead.
