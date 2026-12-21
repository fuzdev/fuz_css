---
'@fuzdev/fuz_css': minor
---

break: `ThemeKnob.tier` and the `KnobTier` type are removed, replaced by `is_palette_knob(name)` in `knobs.ts`. It is true for the letter hues (`hue_a` to `hue_j`) and their chroma multipliers (`palette_a_chroma_scale` and the rest), the entries that were `tier: 'palette'`. Replace `knob.tier === 'palette'` with `is_palette_knob(knob.name)`, and `knob.tier === 'semantic'` with its negation. It takes any variable name, so checking whether a theme moves the palette needs no lookup in the catalog.
