---
'@fuzdev/fuz_css': minor
---

break: a rule in `base_css` that names another element or class beside `*`, `:root`, `html`, or `body`, like `body .x` or `.box > *`, ships only when that name is detected

- before, such a rule always shipped
- a class on the document itself, like `:root.dark`, or on an ancestor of `body` still doesn't decide, and none of the default rules change
- `.dark *` is such a rule too, where `:root.dark *` still ships
- if your app only creates the element or class at runtime, as for a `dark` class that a script sets, name it in `additional_elements` or `additional_classes`, or in a `@fuz-elements` or `@fuz-classes` comment
