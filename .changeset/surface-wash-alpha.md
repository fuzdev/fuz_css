---
'@fuzdev/fuz_css': patch
---

fix: the contrast floors derive the `ink_10` wash they hold text against from the overlay's own alpha, so in `theme.css` and the bundled CSS the `--_surface_luminance_raised` and `--_surface_luminance_nested` declarations read `0.941176` for `0.94`, `0.003067` for `0.0031` in light, and `0.058824` for `0.06` in dark, and the `@property` initial values of the floored palette stops, their chroma, the palette bound, and the nested surface move with them. No shipped theme's gates change, alone or with the high-contrast modifier.
