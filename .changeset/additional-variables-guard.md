---
'@fuzdev/fuz_css': minor
---

break: an `additional_variables` entry the theme doesn't define is the `variable_unknown` error, as an `@fuz-variables` hint naming it is, with the message `additional_variables: No theme variable found for "<name>"` and the near name when there is one. A typo was a `variable_misspelled` warning or nothing, so a build that lists a name the theme lacks now fails in CI, where `on_error` throws: add a variable of the app's own to `variables` before listing it. A name already reported as `variable_unknown` is no longer also reported as `variable_misspelled`.
