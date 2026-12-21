---
'@fuzdev/fuz_css': patch
---

fix: a `.plain` button shows no edge when hovered or pressed. The base button mixes those edges from `--border_color` toward `--shade_max`, which turned `.plain`'s transparent edge into a faint dark one.
