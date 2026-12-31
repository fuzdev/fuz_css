---
'@fuzdev/fuz_css': minor
---

break: tint `--ink_05`, `--ink_10`, and `--ink_20` with the neutral hue, so a panel over the page comes close to `--shade_10` at the default contrast

- they no longer read `--darken_NN` and `--lighten_NN`, so a theme that retunes those sets the ink steps itself
- over a dark or strongly colored fill the light scheme's tint can vanish or lighten, so use `--darken_NN` or `--lighten_NN` there
- `--ink_30` and up are unchanged
- links, colored text from stop 60, and muted text shift slightly in many themes, and colored text on a panel inside a panel gains contrast
