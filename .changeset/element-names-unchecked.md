---
'@fuzdev/fuz_css': minor
---

break: element names are no longer validated. An `@fuz-elements` hint or `additional_elements` entry naming an element no base style rule targets is a no-op, where a hint was the `element_unknown` error: fuz_css checks names in the namespaces it owns, classes and variables, while element names are the platform's, and it knows only the ones it styles. `element_unknown` and `element_unstyled` leave `DiagnosticCode`.
