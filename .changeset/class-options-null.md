---
'@fuzdev/fuz_css': minor
---

feat: `class_definitions: null` generates no static classes and `class_interpreters: null` runs no interpreters, so no literal classes, as `null` omits the set for `base_css` and `variables`. `ClassDefinitionsOption` and `ClassInterpretersOption` include `null`. Before, `null` fell back to the defaults.
