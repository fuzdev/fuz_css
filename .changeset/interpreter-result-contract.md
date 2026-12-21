---
'@fuzdev/fuz_css': minor
---

break: a class interpreter returns a result. `interpret` returns `{ok: true, definition}`, `{ok: false, message, suggestion?, code?}`, or `null` for a class that isn't its own, in place of a bare definition or `null`. A failure is an error for the class and stops the search for it: no later interpreter, and no other reading of the name, is tried, so a rejected `md:grid-cols-99` reports the interpreter's message rather than an unknown property `md`. An implicit class an interpreter rejects this way is an error, as an explicit one was; only the codes the CSS-literal interpreter uses for a class that may belong to another framework (`class_property_unknown`, `class_modifier_unknown`, `class_value_uncontained`) still warn for an implicit class.

The context's `diagnostics` array is replaced by `ctx.warn(message, suggestion?, code?)`. The generator fills in the class name, `code` defaults to `class_interpreter`, and `suggestion` to none. Warnings from an interpreter that returns `null` are dropped. An interpreter returning anything other than the three shapes, such as a bare definition, fails its class with the new `class_interpreter_invalid` error.

The types are renamed: `CssClassDefinitionInterpreter` is `CssClassInterpreter`, and the result is `CssClassInterpretResult`. `CssClassInterpreter` no longer takes `composite` or `late`: set them on the returned definition.
