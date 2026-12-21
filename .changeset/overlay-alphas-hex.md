---
'@fuzdev/fuz_css': minor
---

break: `OVERLAY_ALPHAS` maps each stop to its hex alpha byte (`'10': '0f'`) in place of `{hex, percent}`. Read `OVERLAY_ALPHAS[stop]` where you read `.hex`. `percent` is gone: the alpha is the byte over 255, which the `darken_*`/`lighten_*` variables' summaries show rounded to a whole percent.
