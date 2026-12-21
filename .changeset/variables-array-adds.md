---
'@fuzdev/fuz_css': minor
---

break: a `variables` array adds the app's own variables to the defaults rather than replacing them, so `variables: [{name: 'my_brand', base: '#f60'}]` keeps every fuz_css variable.

An entry named like a fuz_css variable fails generator creation with `variables entry "<name>" is a fuz_css variable: set it in theme, or pass a callback to redefine it`: retune a default through `theme`, which lints and gates it, or redefine or drop defaults with a callback, which receives a copy of them and returns the whole set.

The `variables` option is now resolved when the generator is created, so a refused entry or a callback that doesn't return an array fails there rather than when the generator first loads its stylesheet, and a value that is none of an array, a callback, or `null` fails with `The variables option must be an array, a callback, or null, got <type>`, where a string was read character by character and an object threw `variables is not iterable`. Since the callback's argument is a copy, pushing onto or editing it no longer changes the shared `default_variables`, and a callback returning a non-array fails with `The variables callback must return an array of variables, got <type>`.

A name repeated in the configured variables renders and is gated as its last entry, in the Vite plugin and in `compile_theme` given `variables`, where a single-scheme `theme` could render an earlier entry's dark slot.
