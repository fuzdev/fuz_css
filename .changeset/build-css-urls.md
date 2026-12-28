---
'@fuzdev/fuz_css': patch
---

fix: a build rewrites each `url()` in the generated CSS as it does in any stylesheet, so `base` applies and a source file ships as an asset

- when Vite fails on one, as it does on `url(HTTP://x.dev/a.png)`, a warning says that every `url()` in the generated CSS ships as written, where the same URL in the app's own CSS fails the build
