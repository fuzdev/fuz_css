---
'@fuzdev/fuz_css': patch
---

fix: a modifier on a `ruleset` class keeps the at-rules in the ruleset

- a rule in `@media`, `@supports`, `@container`, `@layer`, `@scope`, or `@starting-style` stays in it, where `hover:card` applied the rule always
- `@keyframes`, `@font-face`, and other at-rules that hold no style rules ship whole and once, where they were broken or dropped
- `class_ruleset_single` no longer reports a ruleset that has an at-rule like `@font-face` beside its one rule
