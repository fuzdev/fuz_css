---
'@fuzdev/fuz_css': patch
---

fix: a definition with an empty `composes` is no longer a composite by default, so `{declaration, composes: []}` renders with the single-purpose classes like `{declaration}`. A `ruleset` or a non-empty `composes` still makes a composite, and an explicit `composite` still wins.
