---
'@fuzdev/fuz_css': minor
---

break: `aside`, `blockquote`, and `pre` inherit their text color instead of painting `--text_color`, so an `.intent_X` on them or on a wrapper, and a `color` set without `--text_color`, now reach them as they reach a `p`. Setting `--text_color` alone, on one of them or on a wrapper, no longer colors them: set `color`, as the color classes do, which set both and so render as before.
