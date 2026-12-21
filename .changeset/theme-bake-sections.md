---
'@fuzdev/fuz_css': patch
---

fix: a theme baked with the Vite plugin's `theme` option renders on `.dark` and `.light` sections only where the class is in use, as the bundled defaults do. It rendered on both in every build, so an element with a scheme class the build never detected, such as one from a third-party script, took the theme's values for that scheme with none of the section's own ground or text color. To make a section of an element the build can't see, list its class in `additional_classes`.
