---
'@fuzdev/fuz_css': minor
---

break: JSX is read in `.tsx` and `.jsx` files with no setup, and the `acorn_plugins` and `cache_salt` options are removed

- drop `acorn_plugins: [jsx()]` from the plugin's options, and `acorn-jsx` from your dependencies
- JSX in any other file, like a `.js` one, is no longer read. Rename the file to `.jsx` or `.tsx`
- a `.ts` file with a generic arrow (`<T>(a: T) => a`) or a `<string>x` cast no longer loses its classes, as it did with `acorn-jsx`, nor does a JSX file with `<T,>(a: T) => a`, `<Select<string> />`, or `{...props.children}`
- a generic arrow with one type parameter in a `.tsx` or `.jsx` file needs a trailing comma, `<T,>(a: T) => a`, or the file gives no classes, with a warning
