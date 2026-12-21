---
'@fuzdev/fuz_css': minor
---

break: `ramps.ts`, `theme_resolver.ts`, and `scheme_adaptive_variables.ts` carry a module-level `@internal`, as `variable_registration.ts` does, so the API docs label them unstable. They stay importable and documented. The theme surface to build on is the schemas and default variables, the renderer, the registry and its themes, the stance resolver, the knob and hook catalogs, and `lint_theme`, `gate_theme`, and `compile_theme`. `ramps.ts` also exports less:

- `PALETTE_LIGHTNESS_KNOBS`, `SHADE_LIGHTNESS_KNOBS`, and `TEXT_LIGHTNESS_KNOBS` fold into `LIGHTNESS_KNOBS`, which already held them by family - read the same values at `LIGHTNESS_KNOBS.palette`, `.shade`, or `.text`
- `SHADOW_TINTS`, `BORDER_CONTRAST_GAIN`, `SURFACE_TINT_LUMINANCE`, and `SRGB_LINEAR_SEGMENT` are private, read only by the emitters and numeric twins beside them
