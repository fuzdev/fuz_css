---
'@fuzdev/fuz_css': minor
---

break: a `base_css` string is appended to the default stylesheet rather than replacing it, so `base_css: '.prose { max-width: 65ch; }'` adds a rule beside the defaults. To replace the default stylesheet, pass a callback that ignores it: `base_css: () => my_css`. A parse error, a `base_css_layer` error, and a `base_css_unsupported_at_rule` error in an appended string give the line within that string.
