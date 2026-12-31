---
'@fuzdev/fuz_css': patch
---

fix: class resolution, breakpoint order, and false `calc()` warnings

- `composes` adds the semicolon a `declaration` is missing at its end, so it no longer breaks the declarations joined after it
- a `composes` entry with an empty `ruleset` is the error `class_composes_ruleset`, as any ruleset is
- `before:marker:p_md`, two pseudo-elements before a class, generates nothing and reports `class_modifier_conflict`, in place of the invalid `marker: p_md`
- a class named like a member of `Object.prototype`, such as `constructor`, no longer counts as defined
- `min-width(0):` comes before the wider breakpoints
- breakpoints that can't be compared by size, such as two `calc()` ones, no longer order by the machine's locale
- `class_calc_spacing` skips the digits in a name, like `calc(var(--gap-1-2)~*~2)`, and an exponent, like `calc(1e-5px)`
- a class that `composes` reaches twice counts only the last time, as in the cascade, so with `p_b` composing `['p_c', 'p_a']`, `composes: ['p_a', 'p_b']` ends on `p_a`'s padding, where `p_c`'s won
- the `class_composes_redundant` message says that an earlier entry already includes the class, since repeating one can now change which declaration wins
- breakpoints in `in`, `cm`, `mm`, `q`, `pt`, and `pc` order by size with the `px`, `rem`, and `em` ones, and a zero in any unit comes first
- a mistyped class with a modifier, like `hover:p_mdd`, reads `No utility class "p_mdd" for "hover" to modify`, in place of `Unknown CSS property "hover"`
- `class_calc_spacing` also covers `min()`, `max()`, and `clamp()`, so `width:min(100%,50vw-20px)` now warns, and it skips strings and urls
- a class with an empty segment, like `hover::color:red`, is a `class_literal_syntax` diagnostic, where the extra colon was ignored. A name an interpreter claims can hold one, and is offered without its modifiers, like `icon::x` for `hover:icon::x`
- a class with an empty `composes` and no `declaration` draws the `class_declaration_empty` warning
- an interpreter's malformed definition is a `class_interpreter_invalid` error that names the fault. One like `{ declaration: 5 }` failed the render with a bare `TypeError`, and one with a `null` field could render
- `class_ruleset_single` no longer says that a `declaration` adds modifier support, which a `ruleset` has
