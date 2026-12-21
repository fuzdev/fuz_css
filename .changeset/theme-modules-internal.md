---
'@fuzdev/fuz_css': minor
---

break: `ramps.ts`, `theme_resolver.ts`, and `scheme_adaptive_variables.ts` carry a module-level `@internal`, as `variable_registration.ts` does, so the API docs label them unstable. They stay importable and documented. The theme surface to build on is the schemas and default variables, the renderer, the registry and its themes, the stance resolver, the knob and hook catalogs, and `lint_theme`, `gate_theme`, and `compile_theme`.
