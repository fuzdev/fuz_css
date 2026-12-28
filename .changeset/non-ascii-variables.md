---
'@fuzdev/fuz_css': patch
---

fix: a referenced variable ships when its name has non-ASCII characters or starts with a digit or a hyphen, like `--Δx` and `--1x`
