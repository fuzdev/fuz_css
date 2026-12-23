---
'@fuzdev/fuz_css': patch
---

fix: gaps in theme composition, the bake, class extraction, and ruleset modifiers

- `compose_themes` keeps both slots of a name that the base or an overlay repeats, as `render_theme_style` does
- a baked theme's entry with neither `base` nor `dark`, like `{ name: 'hue_accent', value: '20' }`, is a `theme_lint` error, in place of being dropped silently
- `gate_theme` folds an intent into a letter whose hue is a whole turn away, like `360` and `0`, so a gamut failure isn't listed twice
- the extractor finds `CLASS="p_md"` on an element in a Svelte file, the classes on `<svelte:self>`, and the element of `<svelte:element this="div">`
- a modifier on a `ruleset` class no longer renames the class inside a quoted string or a comment, like `[x=".card"] .card`, and an apostrophe in a selector's comment no longer hides the commas after it
- a `ruleset` that has its class only inside a quoted string or a comment draws the `class_ruleset_unselected` warning
- the plugin leaves file watching off for an app that sets `server.watch: null`
