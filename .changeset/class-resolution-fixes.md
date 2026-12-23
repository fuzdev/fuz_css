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
