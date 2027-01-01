---
'@fuzdev/fuz_css': patch
---

fix: the background of wrapped inline `code` no longer runs past the edge of its column where a line ends in a space. `code` is now `white-space: break-spaces` instead of `pre-wrap`, so that space takes up room and a line can wrap a word sooner. In Chromium a wrapped line's padding can still pass the edge by up to its own width
