---
'@fuzdev/fuz_css': minor
---

break: `CssClassDefinition` is the union of the static forms (a `composes`, a `declaration`, or a `ruleset`), and `CssClassDefinitionStatic` is removed. An interpreter never ran from the class registry, so a `class_definitions` entry with a `pattern` now fails generator creation with an error naming the entry; pass interpreters through `class_interpreters`. The `class_composes_interpreter` diagnostic code is removed with the state it reported.
