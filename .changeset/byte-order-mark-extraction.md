---
'@fuzdev/fuz_css': patch
---

fix: a source file that begins with a byte order mark extracts as it does without one. In a Svelte component its `@fuz-classes`, `@fuz-elements`, and `@fuz-variables` comments in a `<script>` were dropped, and the columns reported on line 1 were off by one.
