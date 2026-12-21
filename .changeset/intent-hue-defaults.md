---
'@fuzdev/fuz_css': minor
---

break: the default intent bindings move to the new `intent_hue_defaults` in `variable_data.ts`, which maps each intent and the neutral to the palette letter its `--hue_*` knob defaults to (`accent: 'a'`, `neutral: 'f'`)

- `palette_glosses` maps each letter to its color name (`a: 'blue'`) in place of `{color, binding}` - read `palette_glosses[letter]` for `.color`, and `intent_hue_defaults` for a binding
- `INTENT_HUE_DEFAULT_BINDING` in the `@internal` `theme_resolver.ts` is private - read `intent_hue_defaults`
