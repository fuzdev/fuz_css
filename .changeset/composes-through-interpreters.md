---
'@fuzdev/fuz_css': minor
---

break: a `composes` entry resolves the way a class in markup does, through `class_definitions` and then the configured interpreters, so it can name a class a custom interpreter matches. A CSS literal in `composes` now needs the CSS-literal interpreter configured, as the default interpreters are; with a `class_interpreters` callback or `null` leaving it out, it is an unknown class. An entry that resolves with modifiers or to a `ruleset` is refused as before, an interpreter's failure fails the class with the interpreter's error, and an entry that fails to parse gets the same error it would in markup (`hovr:box` reports the unknown property `hovr`). Nesting is capped at 16 levels, past which the class fails with the new `class_composes_depth` error naming the chain, since an interpreter composing the next class it interprets would otherwise never end.
