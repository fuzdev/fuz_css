---
'@fuzdev/fuz_css': minor
---

break: `variable_data.ts` drops the variant types nothing keys on: `FontFamilyVariant`, `TextVariant`, `TextScaleVariant`, `ShadeVariant`, `ShadeScaleVariant`, `BorderWidthVariant`, `AlphaVariant`, `DarkenLightenVariant`, `ShadowAlphaVariant`, `OutlineWidthVariant`, and `NumericScaleWithExtremesVariant`. Their arrays stay. Use `NumericScaleVariant` where a removed type aliased it (the text, shade, alpha, darken/lighten, and shadow alpha ones), and spell the rest from their array, as `(typeof shade_scale_variants)[number]`.
