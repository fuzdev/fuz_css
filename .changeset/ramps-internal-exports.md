---
'@fuzdev/fuz_css': minor
---

break: `ramps.ts`, which is `@internal`, exports less

- `PALETTE_LIGHTNESS_KNOBS`, `SHADE_LIGHTNESS_KNOBS`, and `TEXT_LIGHTNESS_KNOBS` fold into `LIGHTNESS_KNOBS`, which already held them by family - read the same values at `LIGHTNESS_KNOBS.palette`, `.shade`, or `.text`
- `SHADOW_TINTS`, `BORDER_CONTRAST_GAIN`, `SURFACE_TINT_LUMINANCE`, and `SRGB_LINEAR_SEGMENT` are private, read only by the emitters and numeric twins beside them
