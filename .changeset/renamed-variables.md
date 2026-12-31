---
'@fuzdev/fuz_css': minor
---

break: `--radius_scale` is now `--border_radius_scale`, and `--text_disabled` is now `--text_color_disabled`

- rename them in themes, `var()` references, and any `theme_waivers` entry that names `text_disabled`
- `font_family_variants` in `variable_data.ts` holds `sans`, `serif`, and `mono`, where it held full variable names
