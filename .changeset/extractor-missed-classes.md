---
'@fuzdev/fuz_css': patch
---

fix: the extractor finds classes and elements it missed, so their CSS now ships:

- a variable declared inside an arrow component before the JSX that uses it, like `const X = () => { const foo = 'box'; return <p className={foo} />; }`
- a default in a destructuring pattern or a parameter list, like `const { class: look = 'chip' } = $props()`, `$bindable('chip')` included
- a variable declared in a Svelte template, by `{@const}`, `{const}`, or `{let}`, or a default in a `{#snippet}`, `{#each}`, or `{#await}`
- a class behind type syntax: `'box' as const`, `('box')!`, and `satisfies`
- each `return` of a function given to `$derived.by` or assigned to a class-named variable, inside an `if` or a loop too
- `<BUTTON CLASS="box">` in an HTML file
- a camelCase SVG element like `<linearGradient>`, or one in a `@fuz-elements` hint, whose base rules were left out
- `additional_elements` and `exclude_elements` match a camelCase element too
- an HTML file with more than one top-level `<script>` or `<style>`, or a top-level script of another type, like JSON, or an element left open, which failed to parse
- `btn` in `` `btn${active ? ' active' : ''}` ``, as in the attribute `class="btn{active ? ' active' : ''}"`
- the elements of `<svelte:element this={inline ? 'span' : 'div'}>`
