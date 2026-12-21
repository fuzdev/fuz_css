---
'@fuzdev/fuz_css': patch
---

fix: `hr`'s vertical margin is the section gap, `calc(var(--flow_margin, var(--space_lg)) * 5.31)`, in place of `--space_xl7`, so the size composites and `--flow_margin` scale it with the rest of the rhythm. At the defaults it moves by a fraction of a pixel.
