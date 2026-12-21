---
'@fuzdev/fuz_css': patch
---

fix: a name repeated in the configured `variables` renders and is gated as its last entry, in the Vite plugin and in `compile_theme` given `variables`. Under a single-scheme `theme`, an earlier entry's dark slot was mirrored into the stance even when a later entry for the same name had none, so the build rendered the earlier value.
