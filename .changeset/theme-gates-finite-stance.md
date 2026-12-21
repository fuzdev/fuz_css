---
'@fuzdev/fuz_css': minor
---

fix: a `gate_theme` report's `passed`, `failures`, and `unchecked` agree about what was measured, so a build can print warnings it didn't:

- A knob or color that leaves no finite number to measure, such as `palette_lightness_curve: 0` or `chroma_scale: 1e400`, is one `unchecked` input under the variable the theme sets, so the report isn't `complete`. It was a list of failures measured as `NaN`. The build warning moves from `theme_gate_failed` to `theme_gate_unchecked`, which `theme_waivers` can't accept, so remove a waiver that named one.
- A single-scheme theme reports its own scheme alone, so `entries` no longer repeats each measurement for the other. When a `dark` value the theme sets makes the two schemes measure differently, the report covers both, and `failures` lists the other scheme's too: `passed` was `false` there with `failures` empty and no warning. To render one appearance, move a dark theme's value to `base`, or drop it from a light one.
- A role that references a variable holding no color, like `text_color: var(--hue_a)`, is `unchecked` under the role whether or not the theme sets `hue_a`.
