# @fuzdev/fuz_css

## 0.89.0

### Minor Changes

- Update dependencies (BREAKING CHANGES) ([77e33a2](https://github.com/fuzdev/fuz_css/commit/77e33a2))
  
  Breaking dependency changes:
  - @fuzdev/fuz_util: 0.87.0 → 0.89.0 (minor)
- feat: selected text is easier to read in dark, and `gate_theme` measures it, so a build can print warnings it didn't: ([f909eea](https://github.com/fuzdev/fuz_css/commit/f909eea))
  
  - The dark default of `--selection_color` is the accent's stop 40 at 50% opacity, where it was stop 80 at 40%, so the highlight is a deeper tint and light text stands out on it. The light default is unchanged. To choose your own, set `selection_color` in the theme with a `dark` value.
  - Body text is held to 4.5:1 on `selection_color`, the default or the theme's own, as `text_80 on selection_color` (`text_color on selection_color` when the theme sets that role), with a translucent color measured over `shade_00`. The threshold is `GATE_TEXT_SELECTION`. Links and muted text aren't measured on it. A color in a form the gates can't read, such as `color-mix()`, is a `theme_gate_unchecked` warning.
- feat: `gate_theme` measures more of what the default styles paint, so a build can print warnings it didn't: ([a73b456](https://github.com/fuzdev/fuz_css/commit/a73b456))
  
  - The neutral button's label, `text_70`, is held to 4.5:1 on its rest, hover, and active fills, as `text_70 on button fill`, `text_70 on active button fill`, `text_70 hovered on hover button fill`, and `text_70 hovered on active button fill`.
  - A `panel_fill` that a theme or the configured `variables` set is a ground for body text (7:1), muted text (4.5:1, or 7:1 at high contrast), and the stop 60 of every letter and intent (4.5:1, or 6:1 at high contrast), such as `text_80 on panel_fill`. An `input_fill` is one for body text, as `text_80 on input_fill`. A translucent fill is measured over `shade_00`. A white card needs a `dark` value, since a `base` alone holds in dark too, under light text. A fill in a form the gates can't read, such as `color-mix()`, is a `theme_gate_unchecked` warning.
  - `transparent` reads as a color. A role that a gate measures over its ground, like `border_color: transparent`, fails at 1:1 where it was `unchecked`, and `theme_waivers` accepts the failure, which it couldn't as `unchecked`.
- fix: a `gate_theme` report's `passed`, `failures`, and `unchecked` agree about what was measured, so a build can print warnings it didn't: ([2624c1d](https://github.com/fuzdev/fuz_css/commit/2624c1d))
  
  - A knob or color that leaves no finite number to measure, such as `palette_lightness_curve: 0` or `chroma_scale: 1e400`, is one `unchecked` input under the variable the theme sets, so the report isn't `complete`. It was a list of failures measured as `NaN`. The build warning moves from `theme_gate_failed` to `theme_gate_unchecked`, which `theme_waivers` can't accept, so remove a waiver that named one.
  - A single-scheme theme reports its own scheme alone, so `entries` no longer repeats each measurement for the other. When a `dark` value the theme sets makes the two schemes measure differently, the report covers both, and `failures` lists the other scheme's too: `passed` was `false` there with `failures` empty and no warning. To render one appearance, move a dark theme's value to `base`, or drop it from a light one.
  - A role that references a variable holding no color, like `text_color: var(--hue_a)`, is `unchecked` under the role whether or not the theme sets `hue_a`.
- break: the superseded theme names are removed, and `render_theme_style` reads a stance mirror only from a resolved theme, which fuz_ui 0.245.0 and later are ready for: ([ed9e26e](https://github.com/fuzdev/fuz_css/commit/ed9e26e))
  
  - `color_schemes` in `theme.ts` - use `color_scheme_preferences`, the same array
  - `DEFAULT_THEME` in `themes.ts` - use `default_themes[0]`, or `base_theme` from `themes/base.ts` for the theme of the shipped defaults
  - `contrast_modifiers` and its type `ContrastModifiers` in `themes.ts` - use `high_contrast_theme` from `themes/high_contrast.ts`, in place of `contrast_modifiers.high`
  - `RenderThemeStyleOptions` in `theme.ts` - use `RenderStyleVariablesOptions`, which both render functions take
  - the `scheme_mirror` option of `render_theme_style`, now ignored, so a single-scheme theme passed with one renders without its mirror - pass the resolved theme first: `render_theme_style(resolved)`, or `render_theme_style({...resolved, theme: composed})` for a theme composed after resolving, where it was `render_theme_style(theme, resolved)`

### Patch Changes

- fix: a theme's durations no longer re-enable motion inside a `.dark` or `.light` section when the user prefers reduced motion. A duration your own CSS sets on a section, or on an element around one, is cleared there too, as on the root: set it on the element that animates ([d2479df](https://github.com/fuzdev/fuz_css/commit/d2479df))

## 0.88.0

### Minor Changes

- break: an `additional_variables` entry the theme doesn't define is the `variable_unknown` error, as an `@fuz-variables` hint naming it is, with the message `additional_variables: No theme variable found for "<name>"` and the near name when there is one. A typo was a `variable_misspelled` warning or nothing, so a build that lists a name the theme lacks now fails in CI, where `on_error` throws: add a variable of the app's own to `variables` before listing it. A name already reported as `variable_unknown` is no longer also reported as `variable_misspelled`. ([ceb8ae4](https://github.com/fuzdev/fuz_css/commit/ceb8ae4))
- break: `base_css: null` means no base styles at all, so the bundled theme carries only the variables the utility classes and the source read, where it still carried the ones the default rules for detected elements read. An app that imports `style.css` beside `base_css: null` must move to `imported: 'base'`, or its theme loses the variables those rules read. With a theme in effect there, bundled or imported (`imported: 'theme'`), the output still carries the default stylesheet's root-level OS preference mappings, the `prefers-reduced-motion` and `prefers-contrast` rules on `:root`, so the theme follows the OS; the forced-colors restatements of element rules ship only with bundled base styles. ([e5e3f70](https://github.com/fuzdev/fuz_css/commit/e5e3f70))
- break: a `base_css` string is appended to the default stylesheet rather than replacing it, so `base_css: '.prose { max-width: 65ch; }'` adds a rule beside the defaults. To replace the default stylesheet, pass a callback that ignores it: `base_css: () => my_css`. A parse error, a `base_css_layer` error, and a `base_css_unsupported_at_rule` error in an appended string give the line within that string. ([bb2694a](https://github.com/fuzdev/fuz_css/commit/bb2694a))
- break: `CssClassDefinition` is the union of the static forms (a `composes`, a `declaration`, or a `ruleset`), and `CssClassDefinitionStatic` is removed. An interpreter never ran from the class registry, so a `class_definitions` entry with a `pattern` now fails generator creation with an error naming the entry; pass interpreters through `class_interpreters`. The `class_composes_interpreter` diagnostic code is removed with the state it reported. ([c3cd273](https://github.com/fuzdev/fuz_css/commit/c3cd273))
- break: a `class_interpreters` array runs ahead of the default interpreters rather than replacing them, so `class_interpreters: [grid_cols_interpreter]` keeps CSS-literal classes, and an interpreter of your own sees a colon-shaped name before the CSS-literal interpreter's failure for it stops the search. To use only your own interpreters, pass a callback that ignores the defaults: `class_interpreters: () => [grid_cols_interpreter]`. ([bb2694a](https://github.com/fuzdev/fuz_css/commit/bb2694a))
- feat: `class_definitions: null` generates no static classes and `class_interpreters: null` runs no interpreters, so no literal classes, as `null` omits the set for `base_css` and `variables`. `ClassDefinitionsOption` and `ClassInterpretersOption` include `null`. Before, `null` fell back to the defaults. ([bb2694a](https://github.com/fuzdev/fuz_css/commit/bb2694a))
- feat: `theme.ts` exports `color_scheme_preferences`, the color scheme settings in picker order, and `parse_color_scheme_preference`, which returns a stored or submitted value when it is one of them and `null` otherwise. `color_schemes` remains, the same array. ([6c4ef2a](https://github.com/fuzdev/fuz_css/commit/6c4ef2a))
- break: a `composes` entry resolves the way a class in markup does, through `class_definitions` and then the configured interpreters, so it can name a class a custom interpreter matches. A CSS literal in `composes` now needs the CSS-literal interpreter configured, as the default interpreters are; with a `class_interpreters` callback or `null` leaving it out, it is an unknown class. An entry that resolves with modifiers or to a `ruleset` is refused as before, an interpreter's failure fails the class with the interpreter's error, and an entry that fails to parse gets the same error it would in markup (`hovr:box` reports the unknown property `hovr`). Nesting is capped at 16 levels, past which the class fails with the new `class_composes_depth` error naming the chain, since an interpreter composing the next class it interprets would otherwise never end. ([427c281](https://github.com/fuzdev/fuz_css/commit/427c281))
- break: an anchor with `.menuitem`, `.chip`, `.selectable`, or `.clickable` never underlines - not on hover, and not at rest in a theme that underlines links. The declaration is on the anchor, so the decoration doesn't reach its content; the `underline` class still underlines one. An override that removed the hover underline from these anchors can go. ([50cbbbb](https://github.com/fuzdev/fuz_css/commit/50cbbbb))
- break: element names are no longer validated. An `@fuz-elements` hint or `additional_elements` entry naming an element no base style rule targets is a no-op, where a hint was the `element_unknown` error: fuz_css checks names in the namespaces it owns, classes and variables, while element names are the platform's, and it knows only the ones it styles. `element_unknown` and `element_unstyled` leave `DiagnosticCode`. ([ceb8ae4](https://github.com/fuzdev/fuz_css/commit/ceb8ae4))
- feat: `exemplar_themes` in `exemplar_themes.ts` lists the shipped themes outside `default_themes`: zine, pebble, parchment, phosphor, guestbook, marquee, and signage. A picker or gallery can offer every shipped theme with `[...default_themes, ...exemplar_themes]` instead of importing each module. Phosphor and marquee are single-scheme, so a runtime renderer needs `resolve_theme_stance` for them. `default_themes` is unchanged. ([4b633c5](https://github.com/fuzdev/fuz_css/commit/4b633c5))
- break: `FONT_SIZES` holds only `xs`, `sm`, and `md`, the fitted sizes the CSS emits, and `SizeVariant` is removed: spell it `(typeof font_size_variants)[number]`. The steps above `md` had numbers the CSS never read, since their defaults derive from `md` by `--type_scale_ratio`. Compute the step `n` above `md` as `FONT_SIZES.md * TYPE_SCALE_RATIO ** n` (the removed entries were that, rounded to two places), or read the rendered `--font_size_*` value. `font_size_variants` still names every step. ([c8e0f33](https://github.com/fuzdev/fuz_css/commit/c8e0f33))
- break: the heading tiers fall back to weight 400 for `h1` to `h3` and 700 for `h4` to `h6` (they were 300, 400, 500, 700, 900, and 600), the two weights Georgia ships, the first choice of the default heading stack, so a heading rendered in Georgia looks as it did; a heading font with more weights, including one the stack falls back to where Georgia is missing, now renders these two. `.heading` reads `--heading_font_weight` with no fallback, so it takes a theme's heading weight and otherwise inherits. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- break: `@fuz-classes` and `@fuz-variables` hints are checked the same way in every mode, against the stylesheet and variable set in effect: the configured ones for a bundled layer, the defaults for one imported or off. A hinted or listed class only the base styles define, like `selected` or `palette_a`, resolves under `imported` (utility-only mode included) and `base_css: null`, shipping nothing there, where it was a `class_unresolved` error; and variable hints are checked in utility-only mode too, where they were skipped, so a typo there is now an error that fails a CI build. ([e5e3f70](https://github.com/fuzdev/fuz_css/commit/e5e3f70))
- fix: classes named in an HTML page's inline scripts are extracted from the page, `@fuz-*` comments included. In a full document, classic scripts were never read, and module ones were missing from the first CSS the dev server served. Scripts that aren't JavaScript, like JSON and import maps, are skipped, including a fragment's top-level one, which was read whatever its type. ([9934bc2](https://github.com/fuzdev/fuz_css/commit/9934bc2))
  
  The generated CSS may gain classes, and a page may log diagnostics it didn't before: a warning for an inline script that doesn't parse, which fails a build under `on_warning: 'throw'`, or an error for a hint that names no class, which fails one under `on_error: 'throw'`, the default on CI. A diagnostic in a module script can be logged twice, at its place in the page and again at its place in the module Vite makes of the script. SvelteKit's `src/app.html` is read only in dev, so classes named only in its scripts need `additional_classes` to reach a build.
- feat: the Vite plugin's `imported` option, typed `ImportedOption`, says the app imports fuz_css's own `style.css` (`'base'`), `theme.css` (`'theme'`), or both (`'all'`) itself (any other value fails generator creation), so the generator ships no output for that layer while still knowing it is there. With `'base'`, the theme carries the variables the default rules for detected elements and classes read, and `additional_elements` and `exclude_elements` steer which; with `'theme'`, bundled base styles take every default variable as defined. Utility-only mode is now `imported: 'all'`, where it was `base_css: null` with `variables: null`, and bundled base styles over an imported `theme.css` are `imported: 'theme'`, where they were `variables: null` with every default name in `exclude_variables`. With `variables: null`, the `base_css_variables_undefined` error reads `theme output is off (variables: null)` and suggests `imported: 'theme'` for an imported `theme.css`. ([e5e3f70](https://github.com/fuzdev/fuz_css/commit/e5e3f70))
- break: `--accent_chroma_scale`, `--positive_chroma_scale`, `--negative_chroma_scale`, `--caution_chroma_scale`, and `--info_chroma_scale` are removed, and so are their knobs in `theme_knobs`. An intent's stops render at the palette's chroma under `--chroma_scale`, as they did at the removed variables' default of 1, and an intent bound to a letter shares only its hue angle. The per-letter `--palette_X_chroma_scale` multipliers stay, and the theme lint no longer warns when an intent binds a letter whose multiplier differs from its own. ([e687f8c](https://github.com/fuzdev/fuz_css/commit/e687f8c))
  
  A theme setting one of the five now gets the lint's unknown variable error, and its value does nothing. Drop the variable. To keep an intent muted, pick a letter to carry it, set that letter's `hue_X` to the intent's hue and its `palette_X_chroma_scale` to the multiplier, and point every stop of the intent at the letter's, as in `accent_60: var(--palette_f_60)`. The letter changes everywhere it's used, so pick one you don't use otherwise. `--selection_color` derives from the accent hue on its own, so set it too if it should follow.
- break: the default intent bindings move to the new `intent_hue_defaults` in `variable_data.ts`, which maps each intent and the neutral to the palette letter its `--hue_*` knob defaults to (`accent: 'a'`, `neutral: 'f'`) ([ee65b21](https://github.com/fuzdev/fuz_css/commit/ee65b21))
  
  - `palette_glosses` maps each letter to its color name (`a: 'blue'`) in place of `{color, binding}` - read `palette_glosses[letter]` for `.color`, and `intent_hue_defaults` for a binding
  - `INTENT_HUE_DEFAULT_BINDING` in `theme_resolver.ts` is private - read `intent_hue_defaults`
- break: a class interpreter returns a result. `interpret` returns `{ok: true, definition}`, `{ok: false, message, suggestion?, code?}`, or `null` for a class that isn't its own, in place of a bare definition or `null`. A failure is an error for the class and stops the search for it: no later interpreter, and no other reading of the name, is tried, so a rejected `md:grid-cols-99` reports the interpreter's message rather than an unknown property `md`. An implicit class an interpreter rejects this way is an error, as an explicit one was; only the codes the CSS-literal interpreter uses for a class that may belong to another framework (`class_property_unknown`, `class_modifier_unknown`, `class_value_uncontained`) still warn for an implicit class. ([c3cd273](https://github.com/fuzdev/fuz_css/commit/c3cd273))
  
  The context's `diagnostics` array is replaced by `ctx.warn(message, suggestion?, code?)`. The generator fills in the class name, `code` defaults to `class_interpreter`, and `suggestion` to none. Warnings from an interpreter that returns `null` are dropped. An interpreter returning anything other than the three shapes, such as a bare definition, fails its class with the new `class_interpreter_invalid` error.
  
  The types are renamed: `CssClassDefinitionInterpreter` is `CssClassInterpreter`, and the result is `CssClassInterpretResult`. `CssClassInterpreter` no longer takes `composite` or `late`: set them on the returned definition.
- break: `label.selected` and `label.disabled` set the label's `color` instead of `--text_color`, so the controls inside keep their own colors: text typed into a field in a selected label is no longer accent, a control in a disabled label no longer takes the disabled color under its own disabled opacity, and a checkbox or radio mark keeps its color. A `code` inside either label keeps the body color, as it does under an intent. A selected label with an `.intent_X` takes the intent's color, and a disabled one stays disabled. Styles that read `--text_color` inside these labels to follow their state read `currentcolor` instead. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- break: a `label` wrapping a disabled control follows it, through `:has()`, which raises the Firefox floor from 118 to 121: a `label` wrapping a disabled `input`, `textarea`, or `select` (`disabled` or `aria-disabled="true"`) takes the disabled color and the default cursor without the `.disabled` class, and a label wrapping a checked radio takes the default cursor, as the radio does. A disabled `option` or `button` inside doesn't dim the label, and a checked checkbox's label keeps the pointer. `.disabled` stays the explicit form, for a label that points at its control with `for` or a group dimmed as a whole; a label wrapping a disabled control that should not dim takes `.unstyled`. An older Firefox keeps the `.disabled` class alone. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- break: the link variables and the current-page link ([bf9db00](https://github.com/fuzdev/fuz_css/commit/bf9db00))
  
  - the link decoration variables take the link family's prefix: `--text_decoration` is `--link_decoration` and `--text_decoration_hover` is `--link_decoration_hover`, in `default_variables`, `theme.css`, the knob catalog, and the `prefers-contrast: more` mapping. Rename them in themes and in styles that set or read them; the old names no longer do anything
  - `--text_decoration_selected` is removed: the current-page link (`a.selected`, or `aria-current` as anything but `false`) has no underline at rest in the default theme, where it had one, or in any other, including the themes that underline links, the high contrast modifier, and `prefers-contrast: more`. Drop the variable where a theme or style sets it
  - the current link takes the surrounding font weight instead of the links' bold, so it reads apart from its siblings by color and weight, and where they underline, by its bare text. It keeps `--link_color_selected` and underlines on hover; a component that wants another marker sets it on its own anchor
  - `--link_font_weight` (default `700`) sets the weight of links, which read it in place of a literal `700`. It is a knob in the typography axis, so a theme and the theme editor can set it; a link in a heading keeps the heading's weight
- break: `.menuitem` paints its edge with `--border_color` instead of `--border_color_30` at rest, hovered, and pressed, as `.selectable` does. The edge is opaque and follows `--contrast`, hover and press move it as on any button, and on a button the base rules reach it: a focused one takes the outline color, and one with a `.palette_X` or `.intent_X` its tone. Selected and pressed keep `--accent_50`, and `.menuitem.plain` stays borderless. Only a button paints a border, so an anchor or list item with `.menuitem` alone renders as before; with `.selectable` its edge moves the same way. ([50cbbbb](https://github.com/fuzdev/fuz_css/commit/50cbbbb))
- break: an option that another one leaves without effect fails generator creation, with an error like `base_css has no effect with imported: 'base' - the app imports style.css itself`. That covers an option for a layer `imported` names (`base_css` for `'base'`, `variables` for `'theme'`, `base_css: null` and `variables: null` included), `theme` and `additional_variables` with no theme output (`variables: null`, or an imported theme), `exclude_variables` with an imported theme or with neither a bundled theme nor bundled base styles, and `additional_elements` and `exclude_elements` with no base styles in effect (`base_css: null`, `imported: 'all'`) or with nothing for them to steer (`imported: 'base'` with `variables: null`). `exclude_variables` with `variables: null` over bundled base styles stays allowed, naming variables something else defines. The `theme_discarded` warning, which a `theme` with `variables: null` raised, leaves `DiagnosticCode`. ([e5e3f70](https://github.com/fuzdev/fuz_css/commit/e5e3f70))
- break: `OVERLAY_ALPHAS` maps each stop to its hex alpha byte (`'10': '0f'`) in place of `{hex, percent}`. Read `OVERLAY_ALPHAS[stop]` where you read `.hex`. `percent` is gone: the alpha is the byte over 255, which the `darken_*`/`lighten_*` variables' summaries show rounded to a whole percent. ([c8e0f33](https://github.com/fuzdev/fuz_css/commit/c8e0f33))
- break: `ThemeKnob.tier` and the `KnobTier` type are removed, replaced by `is_palette_knob(name)` in `knobs.ts`. It is true for the letter hues (`hue_a` to `hue_j`) and their chroma multipliers (`palette_a_chroma_scale` and the rest), the entries that were `tier: 'palette'`. Replace `knob.tier === 'palette'` with `is_palette_knob(knob.name)`, and `knob.tier === 'semantic'` with its negation. It takes any variable name, so checking whether a theme moves the palette needs no lookup in the catalog. ([c996b0a](https://github.com/fuzdev/fuz_css/commit/c996b0a))
- break: `aside`, `blockquote`, and `pre` inherit their text color instead of painting `--text_color`, so an `.intent_X` on them or on a wrapper, and a `color` set without `--text_color`, now reach them as they reach a `p`. Setting `--text_color` alone, on one of them or on a wrapper, no longer colors them: set `color`, as the color classes do, which set both and so render as before. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- break: `.selectable` paints its edge with `--border_color` instead of `--border_color_30`, and hover changes the fill alone instead of moving the edge to `--border_color_20`. The edge follows `--contrast`, `.plain` hides it at rest and on hover, and on a button the base rules reach it as they reach any button's: a focused one takes the outline color, and one with a `.palette_X` or `.intent_X` its tone. Selected, pressed, and active keep `--accent_50`. An override that hid the hover edge of a `plain selectable` can go. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- feat: a table row's bottom border reads `--border_width` and `--border_style` (it was `1px solid`), so a theme's border knobs reach tables: under guestbook, parchment, signage, and zine the rows draw that theme's border. The color stays `--border_color_10`. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- break: `bake_theme` and `apply_theme_variables` move from `variable_graph.ts` to `theme_bake.ts`, also `@internal`. Code that deep-imports them changes the import path; what they do is unchanged. ([6c4ef2a](https://github.com/fuzdev/fuz_css/commit/6c4ef2a))
- feat: `ThemeGateReport` carries `failures`, the failing entries of the schemes the theme renders, worst first: contrast, then monotonicity, then gamut, and within each by how far the entry misses its threshold. A stanced theme lists its stanced scheme's only, since both schemes resolve the same. The bake's `theme_gate_failed` warning lists from it, so contrast failures lead instead of falling behind the gamut entries into "and N more". Code that builds a `ThemeGateReport` itself adds the field. ([593ff96](https://github.com/fuzdev/fuz_css/commit/593ff96))
- break: two of `theme_gates.ts`'s gate constants change ([593ff96](https://github.com/fuzdev/fuz_css/commit/593ff96))
  
  - `GATE_SUBTLE_TEXT` is renamed `GATE_DISABLED_TEXT`, for the disabled text it gates - import the new name, the threshold is the same
  - `GATE_GAMUT_TOLERANCE` is private - read a gamut entry's `threshold` for the tolerance it was measured against
- feat: `gate_theme` reads hex colors (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) where a theme authors a gated color stop, role, or overlay, so a value like `border_color: #c0b090` is measured instead of landing in `unchecked`. A translucent hex composites where a gate measures a color over its ground, and is unchecked for its alpha where a gate reads an opaque color, as a translucent `oklch()` is. ([593ff96](https://github.com/fuzdev/fuz_css/commit/593ff96))
- feat: `gate_theme` follows a gated color's exact `var()` reference to a variable the theme authors that the gates have no formula for, such as `border_color: var(--brand_line)`, and reads its value - a literal, or a further reference. An unreadable value is reported once in `unchecked`, under the variable that holds it. An `ink_NN` overlay follows a reference too, so `ink_10` authored as its own default measures as the default does. A role that points at an overlay (`darken_NN`, `lighten_NN`, `paper_NN`) or at a default that aliases one, such as `panel_fill`, is measured at it too. ([593ff96](https://github.com/fuzdev/fuz_css/commit/593ff96))
- feat: each `ThemeLintIssue` from `lint_theme` carries a `code` naming the check that found it, typed `ThemeLintCode`, so a tool can tell an unknown name from an out-of-range value without reading the message. Each code has one level. The errors are `theme_malformed` and `variable_malformed`, for whatever the `Theme` schema refuses outside or inside a variable entry, and `variable_unknown`. The warnings are `variable_hook`, `stance_dark_slot`, `endpoint_base_only`, `value_out_of_range`, `value_invalid`, and `accent_on_status_hue`. Code that builds a `ThemeLintIssue` itself adds the field. A baked theme's lint issues report as diagnostics whose own `code` is `theme_lint`. ([6c4ef2a](https://github.com/fuzdev/fuz_css/commit/6c4ef2a))
- feat: `lint_theme(theme, options?)` takes `LintThemeOptions` with `variables`, a configured variable set whose names a theme may set beside the shipped ones, and `compile_theme` passes its `variables` through. So the Vite plugin's `theme` bake knows the build's `variables`, and a theme setting a variable of the build's own is no longer the `theme_lint` error `unknown variable`, which failed a CI build. An unknown variable's message names the nearest known name when one is close, as in `unknown variable "shade_lightnes_00" - did you mean "shade_lightness_00"?`, and otherwise says which names a theme sets, as in ``unknown variable "brand_red" - a theme sets fuz_css's variables and those the build configures in `variables` ``. ([5b61d05](https://github.com/fuzdev/fuz_css/commit/5b61d05))
- feat: `lint_theme` warns, with the code `endpoint_base_only`, when a theme with both color schemes sets an end of a lightness ramp (`shade_lightness_00`, `text_lightness_100`, and the other palette, shade, and text ends) with a `base` value and no `dark` one. A base value applies in dark too, where that end sits at the opposite extreme, so one light ground breaks the whole dark scheme. The message names the default's dark value to copy. A build that bakes the theme reports it as a `theme_lint` warning. A theme with a `scheme` renders one appearance and isn't warned, nor is a base that references a variable with a value per scheme. ([4b633c5](https://github.com/fuzdev/fuz_css/commit/4b633c5))
- break: the theme lint and the theme gates take the names the docs and the diagnostic codes already use ([ea9f845](https://github.com/fuzdev/fuz_css/commit/ea9f845))
  
  - `validate_theme` is `lint_theme`, in `theme_lint.ts` (was `theme_validate.ts`), and `ThemeIssue` is `ThemeLintIssue`
  - `check_theme` is `gate_theme`, in `theme_gates.ts` (was `theme_check.ts`), and `ThemeCheckReport` is `ThemeGateReport`
  - `compile_theme` returns them as `lint` and `gates`, where it returned `issues` and `report`
  
  Import and read the new names. The rename alone changes nothing about what they do.
- break: `ramps.ts`, `theme_resolver.ts`, and `scheme_adaptive_variables.ts` carry a module-level `@internal`, as `variable_registration.ts` does, so the API docs label them unstable. They stay importable and documented. The theme surface to build on is the schemas and default variables, the renderer, the registry and its themes, the stance resolver, the knob and hook catalogs, and `lint_theme`, `gate_theme`, and `compile_theme`. `ramps.ts` also exports less: ([ea9f845](https://github.com/fuzdev/fuz_css/commit/ea9f845))
  
  - `PALETTE_LIGHTNESS_KNOBS`, `SHADE_LIGHTNESS_KNOBS`, and `TEXT_LIGHTNESS_KNOBS` fold into `LIGHTNESS_KNOBS`, which already held them by family - read the same values at `LIGHTNESS_KNOBS.palette`, `.shade`, or `.text`
  - `SHADOW_TINTS`, `BORDER_CONTRAST_GAIN`, `SURFACE_TINT_LUMINANCE`, and `SRGB_LINEAR_SEGMENT` are private, read only by the emitters and numeric twins beside them
- break: `render_theme_style` and `render_style_variables` lose the `id` option, and `escape_css_identifier` is removed from `css_containment.ts`. Only literal-valued variables ever took effect in an `#id` scope, since the derived color stops resolve on `:root`, so render the theme to `:root`, the default, and set a variable an element's styles read on that element instead. ([6c4ef2a](https://github.com/fuzdev/fuz_css/commit/6c4ef2a))
- feat: `render_theme_style` also takes a `ResolvedTheme` as its first argument, rendering the theme with the resolved `scheme_mirror` and ignoring `options.scheme_mirror`: `render_theme_style(resolve_theme_stance(theme))`, `render_theme_style(compile_theme(theme))`, or, for a theme composed after resolving, `render_theme_style({...resolved, theme: compose_themes(resolved.theme, overlay)})`. A plain `Theme` with `options.scheme_mirror` renders as before. ([6c4ef2a](https://github.com/fuzdev/fuz_css/commit/6c4ef2a))
- break: `ThemeScheme` is `'light' | 'dark'`. A theme with both color schemes has no `scheme` field, so drop a `scheme: 'dual'` where a theme carries one. A stored theme carrying `'dual'` no longer parses: `parse_theme` returns `null` for it, and `lint_theme` reports it as a `theme_malformed` error. A Vite plugin `theme` carrying `scheme: 'dual'` reports that refusal as a `theme_lint` error, which fails a build that throws on errors, as a CI build does; remove the field. ([6c4ef2a](https://github.com/fuzdev/fuz_css/commit/6c4ef2a))
- feat: the Vite plugin's `theme_waivers` option lists the gate failures and lint warnings a build accepts knowingly, so `theme_gate_failed` and `theme_lint` stop reporting those and still report the rest. A gate failure is written as its warning prints it without the numbers in parentheses, and a lint warning as its `ThemeLintCode`: `theme_waivers: ['contrast light border_color vs shade_00', 'accent_on_status_hue']`. Each matches exactly, a code accepts every warning with it, and the option applies to `variables` gated with no `theme` too. With neither to gate, it fails generator creation. Lint errors and unchecked gate inputs can't be waived. An entry that matches nothing is the new `theme_waiver_unused` warning, so a typo or a waiver for a failure since fixed shows. The suggestion on a `theme_gate_failed` or `theme_lint` warning says how to accept it. ([eebfba5](https://github.com/fuzdev/fuz_css/commit/eebfba5))
- feat: `variable.ts` exports `to_wire_theme`, which copies a theme's wire fields (`name`, `summary`, `variables`, `scheme`) to a new object and drops anything else riding on it, such as a `scheme_mirror` or an app's UI state, so only what was authored reaches storage. It doesn't validate: pair it with `parse_theme` for data from outside. ([6c4ef2a](https://github.com/fuzdev/fuz_css/commit/6c4ef2a))
- break: `variable_data.ts` drops the variant types nothing keys on: `FontFamilyVariant`, `TextVariant`, `TextScaleVariant`, `ShadeVariant`, `ShadeScaleVariant`, `BorderWidthVariant`, `AlphaVariant`, `DarkenLightenVariant`, `ShadowAlphaVariant`, `OutlineWidthVariant`, and `NumericScaleWithExtremesVariant`. Their arrays stay. Use `NumericScaleVariant` where a removed type aliased it (the text, shade, alpha, darken/lighten, and shadow alpha ones), and spell the rest from their array, as `(typeof shade_scale_variants)[number]`. ([c8e0f33](https://github.com/fuzdev/fuz_css/commit/c8e0f33))
- break: a `variables` array adds the app's own variables to the defaults rather than replacing them, so `variables: [{name: 'my_brand', base: '#f60'}]` keeps every fuz_css variable. ([bb2694a](https://github.com/fuzdev/fuz_css/commit/bb2694a))
  
  An entry named like a fuz_css variable fails generator creation with `variables entry "<name>" is a fuz_css variable: set it in theme, or pass a callback to redefine it`: retune a default through `theme`, which lints and gates it, or redefine or drop defaults with a callback, which receives a copy of them and returns the whole set.
  
  The `variables` option is now resolved when the generator is created, so a refused entry or a callback that doesn't return an array fails there rather than when the generator first loads its stylesheet, and a value that is none of an array, a callback, or `null` fails with `The variables option must be an array, a callback, or null, got <type>`, where a string was read character by character and an object threw `variables is not iterable`. Since the callback's argument is a copy, pushing onto or editing it no longer changes the shared `default_variables`, and a callback returning a non-array fails with `The variables callback must return an array of variables, got <type>`.
  
  A name repeated in the configured variables renders and is gated as its last entry, in the Vite plugin and in `compile_theme` given `variables`, where a single-scheme `theme` could render an earlier entry's dark slot.
- feat: the Vite plugin's `theme` bake, and `compile_theme` given `variables`, gate what the build renders: every configured variable that differs from its default or adds one is folded in beneath the theme, not only the knobs. A build that retunes a role (`text_color`), a color stop (`shade_00`), or points a role at a variable of its own is gated at that value, and a configured variable no gate reads leaves the report as it was. ([5b61d05](https://github.com/fuzdev/fuz_css/commit/5b61d05))
  
  A build that configures `variables` (an array or a callback) with no `theme` is gated as a baked theme is, since a retune through a `variables` callback renders like the same retune in a theme.
  
  A failure is the `theme_gate_failed` warning with the subject `variables`, reading `Configured variables fail accessibility gates: ...`, which `theme_waivers` can accept. With a `theme` or without, a retuned gated color the gates can't read, such as a `color-mix()` role or a stop restated as a CSS formula, is `theme_gate_unchecked`. So a build that retunes a gated color can see new warnings, which fail it only under `on_warning: 'throw'`. A set that only adds variables no role points at reports nothing, and a build with a `theme` keeps reporting the theme's gates.

### Patch Changes

- fix: a source file that begins with a byte order mark extracts as it does without one. In a Svelte component its `@fuz-classes`, `@fuz-elements`, and `@fuz-variables` comments in a `<script>` were dropped, and the columns reported on line 1 were off by one. ([6a50743](https://github.com/fuzdev/fuz_css/commit/6a50743))
- fix: a definition with an empty `composes` is no longer a composite by default, so `{declaration, composes: []}` renders with the single-purpose classes like `{declaration}`. A `ruleset` or a non-empty `composes` still makes a composite, and an explicit `composite` still wins. ([b214363](https://github.com/fuzdev/fuz_css/commit/b214363))
- fix: a disabled `.selectable`, `.menuitem`, or `.clickable` (`:disabled` or `aria-disabled="true"`) no longer reacts to hover - no fill or tint change, no scale - and takes the default cursor instead of the composite's pointer, which outranked the base disabled cursor. ([50cbbbb](https://github.com/fuzdev/fuz_css/commit/50cbbbb))
- fix: `exclude_elements` now applies under `additional_elements: 'all'`, which shipped every base style rule and ignored the exclude list: a rule is left out when every element it targets is excluded and it targets no class, as a detected element set leaves it out, and the theme variables only those rules read drop with them. ([79b530e](https://github.com/fuzdev/fuz_css/commit/79b530e))
- fix: a `fieldset` takes the universal reset's `border: 0 solid` like every other element, so giving one a `border-width` draws a border. Without one nothing renders differently. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- fix: `hr`'s vertical margin is the section gap, `calc(var(--flow_margin, var(--space_lg)) * 5.31)`, in place of `--space_xl7`, so the size composites and `--flow_margin` scale it with the rest of the rhythm. At the defaults it moves by a fraction of a pixel. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- fix: an interpreter's `pattern` with a `g` or `y` flag matches as it would without them. With `g`, `interpret` received a match with no capture groups, and with `y`, a class could go unmatched because matching started where the previous class's match ended. ([b214363](https://github.com/fuzdev/fuz_css/commit/b214363))
- fix: an interpreter that throws no longer stops the render. The class it was interpreting fails with a `class_interpreter_threw` error naming the interpreter's pattern and the thrown message, no later interpreter is tried for that class, and every other class renders. The error fails a build where `on_error` is `'throw'`, as it is on CI. ([b214363](https://github.com/fuzdev/fuz_css/commit/b214363))
- fix: a `.plain` button shows no edge when hovered or pressed. The base button mixes those edges from `--border_color` toward `--shade_max`, which turned `.plain`'s transparent edge into a faint dark one. ([50cbbbb](https://github.com/fuzdev/fuz_css/commit/50cbbbb))
- fix: three rules read a role instead of a fixed stop. A hovered range thumb takes `--outline_color`, as the other fields' hover does, so an `outline_*` class and `aria-invalid` reach it; `.selectable` mixes its fills from `--fill`, falling back to `--shade_50`, as buttons do, so a `.palette_X` or `.intent_X` on a `.selectable` button now tints its fill; and `.chevron` paints `currentcolor` instead of `--text_70`, following the text around it. ([50cbbbb](https://github.com/fuzdev/fuz_css/commit/50cbbbb))
- fix: the contrast floors derive the `ink_10` wash they hold text against from the overlay's own alpha, so in `theme.css` and the bundled CSS the `--_surface_luminance_raised` and `--_surface_luminance_nested` declarations read `0.941176` for `0.94`, `0.003067` for `0.0031` in light, and `0.058824` for `0.06` in dark, and the `@property` initial values of the floored palette stops, their chroma, the palette bound, and the nested surface move with them. No shipped theme's gates change, alone or with the high-contrast modifier. ([593ff96](https://github.com/fuzdev/fuz_css/commit/593ff96))
- fix: a `th` inherits its alignment, replacing the `thead` rule's `text-align: left`, so a row header in a `tbody` sits at the start edge like its cells instead of centering, headers follow `dir="rtl"`, and a table under a centered wrapper centers them. A `th` with a legacy `align` attribute keeps it. A hand-set `text-align: left` on row headers is no longer needed. ([6e3cc49](https://github.com/fuzdev/fuz_css/commit/6e3cc49))
- fix: a theme baked with the Vite plugin's `theme` option renders on `.dark` and `.light` sections only where the class is in use, as the bundled defaults do. It rendered on both in every build, so an element with a scheme class the build never detected, such as one from a third-party script, took the theme's values for that scheme with none of the section's own ground or text color. To make a section of an element the build can't see, list its class in `additional_classes`. ([3af10b6](https://github.com/fuzdev/fuz_css/commit/3af10b6))
- fix: a theme whose `variables` isn't an array is one `theme_malformed` issue, `variables: expected array, received string`, the path form the other `theme_malformed` issues use, where `lint_theme` read `invalid variable: expected array, received string` as though one entry were at fault. A baked `theme` reports it as the `theme_lint` error, where it reported a `variable_value_uncontained` error for a variable named `""` per character of a string and linted as if the list were empty. ([bf9db00](https://github.com/fuzdev/fuz_css/commit/bf9db00))
- fix: every shipped theme's `summary` opens with who or what the theme is for, then says what it looks like, so a picker's entries read alike. Signage's no longer promises heavier body text, since its body weight of 500 renders medium only where the system font has that weight. ([9a6eafe](https://github.com/fuzdev/fuz_css/commit/9a6eafe))

## 0.87.0

### Minor Changes

- feat: `.dark` and `.light` work on any element, making it a section in that color scheme whatever the page around it is. The section paints its own ground and text, themes apply inside it, and color knobs set on it (`--hue_neutral`, `--shade_lightness_00`, `--shade_chroma_00`, ...) re-derive its colors, with text held readable on its ground. Bundled CSS grows by about 0.2 to 0.3KB compressed, only where one of the classes is used. ([0fb744b](https://github.com/fuzdev/fuz_css/commit/0fb744b))
  
  `render_theme_style` and `render_style_variables` render on `.dark` and `.light` sections as well as the root, and a new `sections: false` option limits them to the root.
- break: hold text readable in the CSS on any theme's ground ([abbe075](https://github.com/fuzdev/fuz_css/commit/abbe075))
  
  Muted text (`text_50` and up) now holds AA on the page and any single surface above it, and colored text (stop 60 and up, links included) holds it there and on a panel inside a panel, in any theme, with `chroma_scale` at or below 1. High contrast raises single surfaces to 7:1 for neutral text and 6:1 for colored text.
  
  - text renders darker in the light scheme and slightly lighter in dark: the `text_lightness_curve` defaults move from 1.19 and 0.87 to 0.83 and 0.78, which takes `text_50` on the base theme's light page from 3.5:1 to 5.4:1 and body text from 10.9:1 to 13.2:1
  - colored text, selected fills, and stops past 60 render a little darker in the light scheme
  - `--text_disabled` defaults to `text_40` instead of `text_50`
  - high contrast underlines links, from the modifier and from `prefers-contrast: more`; a theme that sets `text_decoration` keeps its own under the OS preference
  - `check_theme` gates `text_50` as muted text (`GATE_MUTED_TEXT`), and stop 60 on `shade_10` at every contrast and on nested surfaces, with higher thresholds at high contrast (`GATE_MUTED_TEXT_HIGH_CONTRAST`, `GATE_TONE_TEXT_HIGH_CONTRAST`)
  - `ramps.ts` adds the floors (`CONTRAST_FLOORS`) with their evaluators and emitters
- break: the palette's gamut clamp follows lightness in CSS, replacing the per-stop chroma caps ([1a3f7d9](https://github.com/fuzdev/fuz_css/commit/1a3f7d9))
  
  Each `--_palette_chroma_NN` is now held to the chroma every hue has in sRGB at that stop's own lightness, so a theme that rotates hues or moves `--palette_lightness_*` stays in gamut wherever it renders, with no compile step. Default colors shift imperceptibly, by at most 0.0035 chroma.
  
  - `compute_theme_caps`, `PALETTE_CHROMA_CAPS`, `compute_worst_hue_chroma_cap`, `CHROMA_STOP_CSS_MATCHER`, `CheckThemeOptions`, and `ThemeResolverOptions` are gone, along with the `caps` field of `ThemeDerived` and `CompiledTheme` and the `caps` options of `render_theme_style`, `check_theme`, and `create_theme_resolver` - delete the argument
  - `ramp_chroma` and `ramp_chroma_at_shape` take the stop's lightness in place of a cap, `render_chroma_stop_css` takes only the stop, and `SHADE_GROUND_CHROMA_SLOPES` is renamed `GAMUT_CHROMA_SLOPES`, with `gamut_chroma` evaluating it
  - a theme built on one hue no longer gets looser caps when baked: raise `chroma_scale` above 1 to use the room its hue has, and `check_theme` reports where it clips
- feat: `check_theme` gates colored text at stop 60 on the surfaces just above the page as well as on the page: `code`'s `ink_05`, the `ink_10` of panels, asides, and hovered rows, `shade_10`, and an `ink_10` over either of the last two. A theme that passed before can fail these by setting a stop or a surface directly, and an `ink_NN`, `darken_NN`, or `lighten_NN` the theme sets as anything but an `oklch()` literal now lands in `unchecked`. ([c62ee69](https://github.com/fuzdev/fuz_css/commit/c62ee69))
- break: rename `check_theme`'s `GATE_PALETTE_TEXT` to `GATE_TONE_TEXT`, which now gates the intents' colored text, chip labels, and button labels as it does the palette letters' ([a356bcd](https://github.com/fuzdev/fuz_css/commit/a356bcd))
- feat: add the intent classes `.intent_accent`, `.intent_positive`, `.intent_negative`, `.intent_caution`, and `.intent_info`, which say what an element means rather than which hue it takes. On a `button` or a `.chip` one looks the way a `.palette_X` class does, from the intent's own scale, so a theme that moves the meaning to another hue moves them too. On any other element it colors the text at stop 60, which holds AA on the page, so `<p class="intent_negative">` replaces picking a stop like `color_c_50`; `input`, `textarea`, `select`, and a disabled label ignore it, and a computed intent name needs a `@fuz-classes` hint there. ([a356bcd](https://github.com/fuzdev/fuz_css/commit/a356bcd))
  
  `.palette_X` and `.intent_X` are the tone classes: each puts its scale in effect as the public `--tone_10`, `--tone_60`, and `--tone_70` hooks, and the button rule and the `chip` composite read the stops they need. Palette buttons and chips render as before, and both ship the rules for every tone class, so a class name built at runtime colors them. `variable_data.ts` exports `ToneClassName`, `tone_class_names`, `tone_class_scale`, and `tone_stops`.
- perf: register the private ramp numbers with `@property`, so the browser computes each one once instead of once per color that reads it - about a fifth off the first style calculation of a bundled page, for about 0.25KB more compressed CSS. Browsers without `@property` render the same colors as before. ([abbe075](https://github.com/fuzdev/fuz_css/commit/abbe075))

### Patch Changes

- fix: gaps in the element styles - a focused `contenteditable` no longer rings the links and controls inside it, `summary` takes the theme's focus ring, a lone `code` in a `pre` is one scrolling box instead of a background per line, `dl` and `figure` get a flow margin, links in headings keep the heading's weight, `small` scales in headings and is never larger than the text around it, a selected `.menuitem` keeps its accent edge on hover, and text in a shadow root using `style.css` no longer renders at 62.5% ([8c36c82](https://github.com/fuzdev/fuz_css/commit/8c36c82))
- fix: darken guestbook's light palette and its muted text, so both read on the gray page and its panels ([1a3f7d9](https://github.com/fuzdev/fuz_css/commit/1a3f7d9))

## 0.86.0

### Minor Changes

- deps: peer on `@fuzdev/fuz_schema` `>=0.8.0`, whose `literals` (renamed from `one_of`) `variable.ts` builds its schemas with ([1269c28](https://github.com/fuzdev/fuz_css/commit/1269c28))

## 0.85.0

### Minor Changes

- Update dependencies (BREAKING CHANGES) ([f7a552d](https://github.com/fuzdev/fuz_css/commit/f7a552d))
  
  Breaking dependency changes:
  - @fuzdev/fuz_util: 0.83.0 → 0.87.0 (minor)

## 0.84.0

### Minor Changes

- break: add a `fuz.components` cascade layer, making the order `fuz.base, fuz.components, fuz.preferences, fuz.theme, fuz.utilities`: a slot for a component library's defaults that a utility class should override, below the OS preference mappings so a component can't erase a forced-colors focus ring; fuz_css ships nothing in it. A stylesheet that uses it starts with the full order statement. A project declaring fuz's layers itself adds `fuz.components` to its statement, and a `base_css` still carrying the old four-layer statement is now a `base_css_layer` error ([789e28b](https://github.com/fuzdev/fuz_css/commit/789e28b))

### Patch Changes

- fix: the Vite plugin doesn't write the extraction cache in Vite's `test` mode ([7d067fe](https://github.com/fuzdev/fuz_css/commit/7d067fe))
  
  The plugin trusts a cache entry whose content hash matches without re-checking its payload, so the cache is build input. In Vite's `test` mode (Vitest's default) the plugin still reads `cache_dir` but never writes an entry or deletes one, so a sandbox that denies the test runner the directory's writes costs a test run nothing. Not writing doesn't keep test code out of the cache - only such a denial does. Vitest run in another mode (`--mode`, or a project's `mode` or `test.mode`) writes the cache as before.

## 0.83.0

### Minor Changes

- Update dependencies (BREAKING CHANGES) ([8f1d3d7](https://github.com/fuzdev/fuz_css/commit/8f1d3d7))
  
  Breaking dependency changes:
  - @fuzdev/fuz_util: 0.81.0 → 0.83.0 (minor)

## 0.82.0

### Minor Changes

- feat: `.column` resets the flow margins of its direct children, as `.row` and `.row_wrap` do ([e491591](https://github.com/fuzdev/fuz_css/commit/e491591))
  
  Breaking:
  
  - a `.column` no longer spaces flow children (`p`, `ul`, `label`, headings, `section`, list items) by their margins. A `gap_*` class on it is now its whole spacing, where it was added to each child's flow margin; a `.column` with no gap that relied on those margins needs a `gap_*` class, or loses `column` where it needs no flex layout. A margin class on a child (`mb_lg`) still applies, and `.box` and a plain `fieldset` keep flow margins.
  
  Fixed:
  
  - a `legend` keeps its bottom margin in a `fieldset` with `.row`, `.row_wrap`, or `.column`: a legend is never a flex item, so no gap spaced it from the fields below.
  - the reset rule ships only when one of its classes is used; it was always included.

### Patch Changes

- fix: declaration maps resolve to the shipped source, so go-to-definition lands in `src/lib` ([acc1234](https://github.com/fuzdev/fuz_css/commit/acc1234))
- deps: peer '@fuzdev/fuz_schema' `>=0.5.7`, admitting 0.6: the floor is the version whose named schema types (`ObjectSchema`, `StringSchema`, …) this package's declarations print when built against it, and 0.6.0's type changes compile here unchanged ([a00c7b0](https://github.com/fuzdev/fuz_css/commit/a00c7b0))

## 0.81.0

### Minor Changes

- Update dependencies (BREAKING CHANGES) ([fd496c6](https://github.com/fuzdev/fuz_css/commit/fd496c6))
  
  Breaking dependency changes:
  - @fuzdev/fuz_util: 0.80.0 → 0.81.0 (minor)

## 0.80.0

### Minor Changes

- own the filesystem error type and file search instead of importing them from fuz_util ([78bbb22](https://github.com/fuzdev/fuz_css/commit/78bbb22)) ([refactor](https://github.com/fuzdev/fuz_css/commit/refactor))
  
  Breaking:
  
  - the Vite plugin's `deps` option is now `FsDeps & FsSearchDeps`: a custom `deps` passed to the plugin must also provide `search_files`, the dev pre-scan's file search. `FsDeps` itself is unchanged.
  
  Added:
  
  - fuz_css defines its own `FsError` and `fs_classify_error` rather than importing them from `@fuzdev/fuz_util/fs.ts`.

## 0.79.0

### Minor Changes

- Update dependencies (BREAKING CHANGES) ([6e57230](https://github.com/fuzdev/fuz_css/commit/6e57230))
  
  Breaking dependency changes:
  - @fuzdev/fuz_util: 0.79.0 → 0.80.0 (minor)

## 0.78.0

### Minor Changes

- feat: give the default control border its weight back at no contrast ([36c5a1b](https://github.com/fuzdev/fuz_css/commit/36c5a1b))
  
  The default `--border_color` now mixes `shade_30` a quarter of the way toward `shade_50` at no contrast (`BORDER_CONTRAST_REST_SHARE`), about 2:1 against the ground in both schemes - where control borders sat before the steeper shade curve pulled `shade_30` toward the page - and still reaches `shade_50` exactly at `HIGH_CONTRAST`. Surfaces, text, and the gate thresholds are unchanged; a theme that authors `border_color` keeps its own color.
  
  Breaking:
  
  - `border_contrast_share(0)` returns `BORDER_CONTRAST_REST_SHARE` (0.25), not 0.
  - `BORDER_CONTRAST_GAIN` is derived from the rest share and `HIGH_CONTRAST` (1.5) rather than set by hand.

## 0.77.0

### Minor Changes

- break: hold raised surfaces near the ground and strengthen control borders under contrast ([f0c5658](https://github.com/fuzdev/fuz_css/commit/f0c5658))
  
  The shade lightness curve is steeper (`SHADE_LIGHTNESS_KNOBS` curve 1.09 → 1.25 in light, 1.05 → 1.2 in dark), so the near-ground stops like `shade_10` sit closer to the page in both schemes. `shade_30` moves toward the ground with them, so default borders are slightly softer at no contrast while staying above the border gate's floor. The neutral `.selected` button fill moves from `shade_60` to `shade_70`, a step heavier in both schemes, so its inverse `text_00` label still holds AA.
  
  Contrast now bends the shade curve less than the text curve (0.33 vs 0.66), so raised surfaces mostly stay put under contrast and body text on them gains contrast with the text curve, except where a ground is already at its contrast end (zine's white light ground), where the surface still bends slightly toward the text.
  
  The default `--border_color` is now `shade_30` mixed in oklab toward `shade_50` as the effective contrast rises (`BORDER_CONTRAST_STOPS`, `BORDER_CONTRAST_GAIN`, `border_contrast_share`, `render_border_color_css`). It is exactly `shade_30` at no contrast and exactly `shade_50` from `HIGH_CONTRAST` up, so control borders clear 3:1 against the ground, and against `shade_10`, under the high contrast modifier and `prefers-contrast: more`. A theme that authors `border_color` keeps its own color, which doesn't follow `--contrast`.
  
  Breaking:
  
  - `CONTRAST_CURVE_BEND` is a per-ramp record, `{shade: 0.33, text: 0.66}`, instead of one number for both ramps.
  - `contrast_lightness_curve` takes the ramp family first: `contrast_lightness_curve(family, curve, contrast)`.
  - `check_theme` entry subjects are renamed: `shade_30 vs shade_00` → `border_color vs shade_00` (the default border is derived, so its entry names the role), and `text_00 on shade_60` → `text_00 on shade_70`.
  - `check_theme` raises the control-border floor from 1.5 to 3:1 (`GATE_BORDER_HIGH_CONTRAST`) at an effective contrast of `HIGH_CONTRAST` (0.5) and above, so a theme authoring `contrast` at 0.5 or more, or composed with the high contrast modifier, must keep its border, authored or default, at 3:1 against the ground and against `shade_10` (a new `border_color vs shade_10` entry, reported only at that contrast).

## 0.76.2

### Patch Changes

- fix: space a nested list one item gap below its item's content, and give `menu` items the list item gap ([18dbd5d](https://github.com/fuzdev/fuz_css/commit/18dbd5d))
  
  A styled `ul`, `ol`, or `menu` nested in a styled list's `li` now gets a top margin of the item gap (`flow_margin` × 0.62, `sm` at the default density), so it no longer sits flush against the item's text. A preceding block's larger margin, such as a `p`, collapses over it. A styled `menu`'s items now take the same item gap as `ul` and `ol`, matching the padding and flow margin `menu` already shared with them.

## 0.76.1

### Patch Changes

- fix: cap the `contrast` knob's safe range at 0.75 ([c2c6823](https://github.com/fuzdev/fuz_css/commit/c2c6823))

  The knob's domain stays 0 to 1, but past 0.75 `text_80` on `shade_10` fails on shipped themes, and 1 is a white or near-black ground. `validate_theme` now warns on a `contrast` above 0.75 (a warning, knowingly exceedable, like every knob's range), and the theme editor's slider stops there. A test holds every base theme's gates at the range top.

## 0.76.0

### Minor Changes

- break: replace the contrast modifiers' knob overrides with a single `--contrast` knob ([f22408a](https://github.com/fuzdev/fuz_css/commit/f22408a))

  `--contrast` is a new theme knob, 0 to 1, default 0: the fraction of the way the shade ground moves from the theme's own `--shade_lightness_00` toward a per-scheme end (1 in light, 0.1 in dark, clamped to the ground so a ground already past it stays put), with the shade and text lightness curves bending with it. The neutral stops read private intermediates (`--_shade_lightness_00`, `--_shade_lightness_curve`, `--_text_lightness_curve`) in place of those knobs, so the knobs keep their meaning and the palette is untouched. At the default every color renders exactly as before.

  - `high_contrast_theme` now sets only `contrast`, to `HIGH_CONTRAST` (0.5, exported from `ramps.ts`). It no longer sets `shade_lightness_00`, `text_lightness_curve`, `border_color`, `link_color`, or `panel_shadow`: a theme keeps its own ground, cast, borders, links, and panel shadow under it, strengthened rather than replaced. Picking it sets `contrast` to 0.5, as picking a theme sets its knobs, so it replaces a theme's own `contrast`, a higher one included. The modifier no longer forces a white ground: the ground moves halfway toward its scheme's end, so a tinted ground such as parchment's keeps part of its tint, and the control borders reach 3:1 against the ground through the bent shade curve, body text 12:1, on every shipped theme in both schemes.
  - `low_contrast_theme` and `contrast_modifiers.low` are removed, and `ContrastModifiers` is `{high}`.
  - The `prefers-contrast: more` mapping in `style.css` sets `--_contrast_preference: 0.5` instead of the five variables it restated from the modifier. The effective contrast is the larger of `--contrast` and that preference, so the OS preference and the modifier render the same derivation, a theme can author its own `contrast` baseline, no theme can silence the preference, and stanced themes respond to it too.

### Patch Changes

- fix: hold the ground tint to sRGB at the ground's lightness ([79b338d](https://github.com/fuzdev/fuz_css/commit/79b338d))

  `--shade_chroma_00` is now the tint requested: the ground and the near-ground shade stops render it through a private `--_shade_ground_chroma`, clamped to what the ground's lightness can carry at every hue, at both the light and dark ends. A tint past that no longer clips - a light ground near white holds little, so at the default light ground the knob does nothing past about 0.014. `check_theme`'s gamut gate measures the clamped tint, and the theme resolver reports it as `_shade_ground_chroma`.

  Parchment composed with high contrast, or under the OS preference, keeps its light ground's tint held to what the ground can carry (about half of it), rather than a tint the browser clipped. Marquee's ground tint moves imperceptibly.

## 0.75.0

### Minor Changes

- fix: wrap inline code with the text instead of jumping lines ([3daedbe](https://github.com/fuzdev/fuz_css/commit/3daedbe))

  `code` inside a `p` was `display: inline-block`, so a long span jumped whole to the next line, leaving a ragged gap, or overflowed. It's now plain inline, as it already was in a `li` or heading: it wraps with the text, each line's fragment keeps its own padding and rounded background (`box-decoration-break: clone`), and a token too long for any line breaks rather than overflowing (`overflow-wrap: break-word`, which also breaks a long token in block code that wraps, like a bare `pre > code`, rather than scrolling it). `code.inline` stays an unsplit `inline-block` for a span that should hold together.

- **breaking** fix: display buttons `inline-flex` so siblings sit side by side ([2bb546e](https://github.com/fuzdev/fuz_css/commit/2bb546e))

  A styled `button` was `display: flex`, so each one took its own line in a block. It's now `inline-flex`, like the native inline button: sibling buttons in a block sit on one line with a space between them and wrap like text, and a lone button follows its parent's `text-align` and sits on the text baseline. Inside a flex or grid parent (`.row`, `.row_wrap`, `.column`, `.box`, a `display:flex` toolbar) a button is blockified as before, so nothing there changes, and `.menuitem` sets its own `display: flex`.

  Breaking:

  - a styled `button` in a block no longer takes its own line - wrap buttons that should stack in a `.column`

### Patch Changes

- fix: give a pressed disabled control no feedback ([a8d745a](https://github.com/fuzdev/fuz_css/commit/a8d745a))

  Pressing a disabled `button`, `input`, `textarea`, `select`, or `label.disabled` flashed its text and border in the negative color (and a selected button's fill, and a range's thumb). A disabled control now shows no change when pressed, as an `aria-disabled` one already did. The press states of a disabled `.selectable`, `.menuitem`, and `.clickable`, and the active outline of an `aria-disabled` form control or settled `.selected` button, are skipped too.

## 0.74.0

### Minor Changes

- **breaking** feat: split the theme check report into `passed` and `complete` ([a3f4c39](https://github.com/fuzdev/fuz_css/commit/a3f4c39))

  A theme can pass every gate the checker could read and still leave inputs unread, so `ThemeCheckReport` answers the two apart: `passed` is true when every evaluated entry passes, `complete` when nothing is unchecked.

  Breaking:

  - `ThemeCheckReport.ok` is removed - `ok` was `passed && complete`

- **breaking** feat: delete `circular` and the space-scale width, height, and positional classes ([7d58888](https://github.com/fuzdev/fuz_css/commit/7d58888))

  A single non-token declaration gets no coined class name - the literal is the shorthand.

  Breaking:

  - `circular` is removed - use `border-radius:50%`
  - the space-scale `width_*` and `height_*` classes (`width_md`, ...) are removed - use `width:var(--space_md)`; the distance families (`width_atmost_*`, `width_atleast_*`, `height_atmost_*`, `height_atleast_*`) stay
  - the space-scale `top_*`, `right_*`, `bottom_*`, `left_*`, and `inset_*` classes are removed - use `top:var(--space_md)`

- **breaking** feat: `ColorScheme` is the rendered scheme, `ColorSchemePreference` the setting ([0fb1edf](https://github.com/fuzdev/fuz_css/commit/0fb1edf))

  `ColorScheme` names the two schemes a page renders in - what a stance, the gates, the mirror, and the `dark:`/`light:` modifiers deal in - and `ColorSchemePreference` the three-valued setting a picker offers, which can follow the OS.

  Breaking:

  - `ColorScheme` is `'light' | 'dark'` and lives in `variable_data.ts` - import it from `@fuzdev/fuz_css/variable_data.ts`; the old three-valued type is `ColorSchemePreference` in `theme.ts`
  - `color_schemes` is `Array<ColorSchemePreference>`
  - `ColorSchemeVariant` is removed - use `ColorScheme`

- feat: compile a theme over a configured variable set with `compile_theme(theme, {variables})` ([52b2962](https://github.com/fuzdev/fuz_css/commit/52b2962))

  Given `variables`, `compile_theme` measures the theme as a build that configures them renders it: the stance mirror re-slots the given set, and each knob-tier value it changes from the default folds in beneath the theme's own for the caps and the gates. The build-time bake now compiles this way, so `compile_theme(theme, {variables})` reports what a build with those `variables` bakes - before, `compile_theme` always measured against the defaults. Without `variables` it compiles as before, and the bake's output and gate results are unchanged.

  - `CompileThemeOptions` is new
  - `contain_variable` is exported from `css_containment.ts`

- **breaking** feat: give every diagnostic a code ([a1aa36d](https://github.com/fuzdev/fuz_css/commit/a1aa36d))

  Each diagnostic carries a `code` from the closed `DiagnosticCode` union, naming what went wrong (`class_unresolved`, `class_property_unknown`, `element_unknown`, `variable_misspelled`, `theme_gate_failed`, ...), and a generation diagnostic's `identifier` is always its subject. Formatted diagnostics read `[code] subject: message`.

  Breaking:

  - `code` is required on `ExtractionDiagnostic`, `GenerationDiagnostic`, and `InterpreterDiagnostic` - a custom interpreter pushing a diagnostic sets one, `class_interpreter` when no other code fits
  - the codes that rode `identifier` move to `code`, and `identifier` names the subject instead: the variable for `variable_value_uncontained` and `variable_cycle`, the theme's name for `theme_discarded`, `theme_lint`, `theme_gate_failed`, and `theme_gate_unchecked`, the at-rule (`@layer mine`, `@import "x.css"`) for `base_css_layer` and `base_css_unsupported_at_rule`, and `base_css` for `base_css_variables_undefined` - match on `code` instead
  - three of those codes are renamed to lead with their subject's family: `undefined_theme_variables` is `base_css_variables_undefined`, `uncontained_theme_value` is `variable_value_uncontained`, and `variable_resolution` is `variable_cycle`
  - the `variable_misspelled` warning's `identifier` is the bare variable name (`color_primry`), not `var(--color_primry)`
  - `format_diagnostic` output, and so the logged lines and `CssGenerationError` message, include the code
  - `ResolveVariablesResult.warnings` is replaced by `cycles`, the names of the variables found on a dependency cycle

- **breaking** refactor: take the class include and exclude options in `GenerateCssOptions` ([bdf7d9a](https://github.com/fuzdev/fuz_css/commit/bdf7d9a))

  `generate_css` applies all six include and exclude options itself - `additional_classes` and `exclude_classes` beside the element and variable pairs - so an integration over the pipeline passes them in one place. The generated CSS and diagnostics are unchanged. These modules are internal, so this touches only code that drives the pipeline directly.

  Breaking:

  - `GenerateCssOptions` takes `additional_classes` and `exclude_classes`
  - `CssClasses` takes no constructor arguments, and its `get_all()` returns the extracted classes unfiltered, without `additional_classes` and with every location an array

- **breaking** chore: trim the generator API ([831dac6](https://github.com/fuzdev/fuz_css/commit/831dac6))

  Breaking:

  - class definitions and interpreters no longer take `comment`, and generated CSS no longer carries the composites' doc comments
  - the unused `log` option is removed from `GenerateCssOptions`, `GenerateClassesCssOptions`, `CssRenderInput`, and `CssClassInterpreterContext`
  - `CssClasses.get()` and `get_with_locations()` are removed - use `get_all()`
  - `parse_ci_value` and `is_ci` moved from `css_cache.ts` to `ci.ts`
  - `deps.ts` no longer re-exports `FsError` - import it from `@fuzdev/fuz_util/fs.ts`
  - `format_spacing_value` handles `0`, `auto`, and the space variants only - `100` and `px` values are no longer special-cased
  - `ClassTemplateFn` is a single three-parameter function type instead of a union of one-, two-, and three-parameter functions

- **breaking** refactor: mark the generator pipeline modules `@internal` and make the custom-class authoring surface public ([1470bf5](https://github.com/fuzdev/fuz_css/commit/1470bf5))

  The modules beneath the Vite plugin - extraction, class resolution and generation, the token class generators, the CSS-literal parser, the bundled-CSS pipeline, the cache, and the filesystem deps - carry a module-level `@internal`, so the API docs label them unstable. They stay importable and documented; the public surface is the Vite plugin and its options, the theme system, the variables, the diagnostics and file filter, the modifiers, and the custom-class authoring surface: the class registries a project spreads (`css_class_definitions.ts`, `css_class_composites.ts`, `css_class_keywords.ts`, `css_class_interpreters.ts`) and the types the `class_definitions`, `class_interpreters`, and `acorn_plugins` options take. `css_extraction_state.ts` and `vite_plugin_fuz_css_build.ts`, previously hidden from the docs, are now listed as internal.

  Breaking:

  - `CssClassDefinition` and its forms (`CssClassDefinitionBase`, `CssClassDefinitionComposition`, `CssClassDefinitionDeclaration`, `CssClassDefinitionRuleset`, `CssClassDefinitionStatic`), `CssClassDefinitionInterpreter`, and `CssClassInterpreterContext` move from `css_class_generation.ts` to `css_class_definitions.ts`
  - `AcornPlugin` moves from `css_class_extractor.ts` to `css_plugin_options.ts`

- **breaking** feat: name `menuitem`'s children `menuitem_content`, `menuitem_icon`, and `menuitem_title` ([baed64a](https://github.com/fuzdev/fuz_css/commit/baed64a))

  They're classes of their own now, each resolving and shipping on its own name, in place of the generic `.content`, `.icon`, and `.title` under a `.menuitem`.

  Breaking:

  - `.menuitem .content` is `.menuitem_content`, `.menuitem .icon` is `.menuitem_icon`, and `.menuitem .title` is `.menuitem_title` - rename the classes on a menu item's children
  - the children's rules drop from `.menuitem .x` specificity to a single class, still in the composites sublayer
  - fuz_ui's contextmenu components take the new names in its next release; until then their menu items render without the child styles

- **breaking** refactor: the API naming pass - `render_*` emitters, `compute_scheme_mirror`, `FsDeps`, and a `contrast_modifiers` record ([e592ebe](https://github.com/fuzdev/fuz_css/commit/e592ebe))

  A pure function returning CSS text is a `render_*`, beside `render_theme_style`; `generate_css` and `generate_classes_css` keep the pipeline verb.

  Breaking:

  - `generate_theme_css` is `render_theme_css`, `generate_base_css_by_layer` is `render_base_css_by_layer`, `generate_bundled_css` is `render_bundled_css`, and `generate_declaration` is `render_declaration`
  - `scheme_stance_variables` is `compute_scheme_mirror`
  - `check_theme` takes the new `CheckThemeOptions` (`{caps?}`) in place of `ThemeResolverOptions`, which stays the resolver's
  - `CacheDeps` is `FsDeps` and `default_cache_deps` is `default_fs_deps` - the deps cover the default `style.css` load as well as the cache
  - `format_variable_name` is `to_class_segment`
  - `contrast_modifiers` is a `{low, high}` record (the new `ContrastModifiers`) instead of an array - read `contrast_modifiers.low` and `.high`, or `Object.values(contrast_modifiers)` for both

- **breaking** feat: rename `outline_color_NN` to `outline_shade_NN` ([3794358](https://github.com/fuzdev/fuz_css/commit/3794358))

  The suffix names the variable family it reads (`--shade_NN`), beside the letterless `border_color_NN` alpha ramp.

  Breaking:

  - `outline_color_00` through `outline_color_100` are renamed `outline_shade_00` through `outline_shade_100`

- **breaking** feat: make `pixelated` a keyword class ([cbe87da](https://github.com/fuzdev/fuz_css/commit/cbe87da))

  `pixelated` moves into the keyword classes and sets one declaration, `image-rendering: pixelated`. It already ordered with the token classes, so its ordering is unchanged.

  Breaking:

  - `pixelated` drops the vendor values and the trailing `image-rendering: crisp-edges`, which a browser supporting `crisp-edges` applied in place of `pixelated` - `crisp-edges` needn't scale nearest-neighbor, so pixel art may render differently than before

- feat: add the `row_wrap` and `sr_only` composites ([c2b6bf7](https://github.com/fuzdev/fuz_css/commit/c2b6bf7))

  - `row_wrap` is a `row` that wraps (`flex-wrap: wrap`), replacing `row flex-wrap:wrap`; its direct children get the same flow-margin reset as a `row`'s, and `label.row_wrap` takes the `label.row` styles
  - `sr_only` hides an element visually while assistive technology still reads it, with `clip-path: inset(50%)` in place of the legacy `clip`

- **breaking** feat: narrow the `theme` option to `Theme` ([eaf77c2](https://github.com/fuzdev/fuz_css/commit/eaf77c2))

  The bake derives a theme's mirror and caps from the configured variables itself, so the option takes the authored theme alone.

  Breaking:

  - the `theme` option of `vite_plugin_fuz_css` (and `GenerateCssOptions`, `CreateBundledResourcesOptions`, `build_variable_graph_from_options`, and `bake_theme`) no longer accepts a `ResolvedTheme` - pass `resolved.theme`

- feat: complete the token families ([812c363](https://github.com/fuzdev/fuz_css/commit/812c363))

  - `gap_0`, `column_gap_0`, and `row_gap_0` join `p_0` and `m_0`
  - `border_radius_0` and the corner twins (`border_top_left_radius_0`, ...) set a radius of `0`
  - the intents take the palette letters' border, outline, and shadow families: `border_{intent}_NN` and `outline_{intent}_NN` set the color and its contextual variable, and `shadow_{intent}_NN` sets `--shadow_color` (`border_positive_50`, `outline_accent_60`, `shadow_negative_40`)
  - `icon_size_*` also sets `--icon_size`, so what reads it, like a menu item's icon column, follows the class

### Patch Changes

- fix: collect `additional_elements`, `exclude_elements`, `additional_variables`, and `exclude_variables` once, so an option given as a one-shot iterable serves every render, as the class options already did ([2aae1bb](https://github.com/fuzdev/fuz_css/commit/2aae1bb))
- fix: keep a colon inside a quoted literal value, so `content:"a:b"`, `content:'a:b'`, and `before:content:"a:b"` generate CSS instead of failing as an unknown modifier ([1858f77](https://github.com/fuzdev/fuz_css/commit/1858f77))
- fix: order `disabled:` and `enabled:` after the interaction states, so `disabled:opacity:50%` beats `hover:opacity:80%` on a hovered disabled element; the other states (`checked:`, `invalid:`, `odd:`, `nth-child(...)`, ...) keep yielding to hover, focus, and active ([85bfa81](https://github.com/fuzdev/fuz_css/commit/85bfa81))

## 0.73.0

### Minor Changes

- feat: space list items in styled `ul`/`ol` by `space_sm` (two steps below the flow margin) ([acffb7e](https://github.com/fuzdev/fuz_css/commit/acffb7e))

## 0.72.0

### Minor Changes

- Update dependencies (BREAKING CHANGES) ([192572d](https://github.com/fuzdev/fuz_css/commit/192572d))

  Breaking dependency changes:

  - @fuzdev/fuz_util: 0.78.0 → 0.79.0 (minor)

- chore: upgrade fuz_util 0.78.0 ([d2f961c](https://github.com/fuzdev/fuz_css/commit/d2f961c))

## 0.71.1

### Patch Changes

- fix: key the extraction cache's configuration fingerprint and external-file names with a 64-bit SHA-256 prefix instead of a 32-bit hash, so distinct plugin configs or files outside the root don't collide; existing keyed and `_external/` entries miss once and are rewritten ([488688c](https://github.com/fuzdev/fuz_css/commit/488688c))

## 0.71.0

### Minor Changes

- feat: the ground tint (`--shade_chroma_00`) fades over the near-ground shade stops instead of stopping at `shade_00`, so raised surfaces keep a tinted page's cast; themes that set it (parchment, marquee, custom) carry more of the ground's tint across `shade_05`–`shade_40` ([bd2e688](https://github.com/fuzdev/fuz_css/commit/bd2e688))

  feat: add `--panel_fill`, the `.panel` fill (`--ink_10` by default)

## 0.70.0

### Minor Changes

- chore: upgrade fuz_util 0.77.0 ([623c2db](https://github.com/fuzdev/fuz_css/commit/623c2db))
- **breaking** chore: peer '@fuzdev/fuz_schema' `^0.5.0`, which caps a parse at a hundred issues (a `SchemaError` lists the first ten and `and N more`), labels every issue beneath a `message`, and refuses a `pipe` action narrower than the step before it ([6176a57](https://github.com/fuzdev/fuz_css/commit/6176a57))

### Patch Changes

- fix: widen the gap below an open `details` summary from `space_sm` to `space_md` ([cc5321d](https://github.com/fuzdev/fuz_css/commit/cc5321d))

## 0.69.0

### Minor Changes

- **breaking** feat: the build-time theme bake runs `validate_theme`, reporting each issue as a `theme_lint` diagnostic at its own level, so an unknown theme variable or a malformed theme is an error that fails a build throwing on errors (the CI default) ([c20a0a3](https://github.com/fuzdev/fuz_css/commit/c20a0a3))

## 0.68.0

### Minor Changes

- **breaking** feat: move the theme schemas from zod to fuz_schema ([dcbcc7f](https://github.com/fuzdev/fuz_css/commit/dcbcc7f))

  `Theme`, `StyleVariable`, `ThemeScheme`, and `StyleVariableName` in `variable.ts` are now `@fuzdev/fuz_schema` schemas, with the same names, the same verdicts, and types of the same shape:

  - `Theme.safeParse(x)` becomes `s.parse(Theme, x)` with `import * as s from '@fuzdev/fuz_schema/schema.ts'`, returning `{ok: true, value}` or `{ok: false, issues}`, and `Theme.parse(x)` becomes `s.parse_or_throw(Theme, x)`. `parse_theme` and `validate_theme` keep their signatures. `Theme` is no longer a zod schema, so it can't be nested in one.
  - `zod` is no longer a peer dependency, and `@fuzdev/fuz_schema` `^0.4.0` is a required one, with the `@fuzdev/fuz_util` peer raised to `>=0.76.0`, the first on that fuz_schema. The `Theme` and `StyleVariable` types no longer fall back to `any` where zod isn't installed.
  - `parse_theme` and `s.parse(Theme, x)` return a valid input as the same object, where zod returned a copy, so clone it before mutating a theme you don't own.
  - The descriptions on `summary` and `scheme` move to fuz_schema's `meta`, read with `get_meta` from `@fuzdev/fuz_schema/meta.ts`.
  - An issue on a variable whose `base` and `dark` are equal is at the path `variables.N.dark` as before. The cross-field rules (at least one of `base` or `dark`, the two differing) now run only once a variable's fields and keys are all valid, where zod also ran them past a failed name or slot check or an unknown key.

  `validate_theme` keeps fuz_css's own messages. The ones zod used to word read differently:

  - an unknown key: `Unrecognized key: "oops"` is now `unknown key "oops"`, one issue per key where zod listed several in one (`invalid variable "x": unknown key "light"` on a variable)
  - a wrong or missing value: `Invalid input: expected string, received undefined` is now `expected string, received undefined`, and likewise for `object` and `array`
  - a variable with an invalid field or an unknown key no longer also reports `must have at least one of base or dark` or `base and dark must differ when both specified`

## 0.67.0

### Minor Changes

- feat: focus-visible rings, ARIA state styles, and forced-colors support ([a46f55e](https://github.com/fuzdev/fuz_css/commit/a46f55e))

  Base styles render differently for these:

  - **Focus** - links, buttons, form controls, and `.clickable` show focus on `:focus-visible` instead of `:focus`, and a focused button no longer takes the hover fill, border, and shadow - the outline ring is the only focus signal. Keyboard focus and a click into a text field or select look as before; a link, button, or checkbox clicked with the mouse no longer holds the ring or the hover look, and `.clickable` no longer holds its focus scale after a click. A popover trigger that wants a held look while open can style its own `[aria-expanded='true']` state.
  - **ARIA states** - `button[aria-pressed='true']` takes the `.selected` fill but stays clickable like `.deselectable`, and `.selectable` and `.menuitem` map `aria-pressed='true'` to their selected tint on any element, forced colors included, labeling the item in the text color and keeping the pointer cursor; `.plain` keeps a pressed button's fill, edge, and shadow, as it does a selected one's; `a[aria-current]` (any value but `false`) takes the selected link look; `aria-disabled='true'` on a button, input, textarea, or select takes the disabled look (dashed border, `--disabled_opacity`, default cursor, no hover or active states) but keeps its outline and pointer events, and `:not(:disabled)` hover and checked states, in the base styles and in `.selectable` and `.menuitem`, now skip it too - a form that sets `aria-disabled` while submitting now looks disabled, and `aria-disabled='true'` on a `.deselectable` `.menuitem` or `.selectable` drops its pointer cursor; `aria-invalid='true'` on an input, textarea, or select sets `--border_color` and `--outline_color` to `--negative_50`.
  - **Forced colors** (Windows High Contrast) - a checked radio's dot, range thumbs and tracks, selected and pressed buttons, `.menuitem.selected`, `.selectable.selected`, and the edges of `.panel` and `.pane` vanished; they now render in system colors, and selects restore their native arrow. Selection shows as a `Highlight` border with an outline just inside it, which becomes a double `Highlight` ring when focused, while a focus ring alone takes `CanvasText`; the colors stay forced, so labels and colored text keep the system's text color, as do icons drawn in `currentColor`. `aria-disabled` takes `GrayText`, and the radio dot, range, and panel and pane edges `CanvasText`.
  - **Select arrow** - single selects draw a chevron in the text color, with right padding for it; `multiple` and list-box selects have none.
  - **First heading in a container** - an `h2`-`h6` that is the first child of `.panel`, `.pane`, `aside`, `blockquote`, `fieldset`, `dialog`, `li`, `td`, or `th` drops its top margin, sitting on the container's padding.
  - **Text size adjustment** - `text-size-adjust` is `100%` instead of `none`, so mobile browsers still skip automatic text inflation without the setting also reaching the reader's own text scaling.
  - **Disabled controls** - disabled checkboxes, radios, and other inputs take the default cursor; a `label` wrapping one still shows the pointer.

  The forced-colors rules ship in `fuz.preferences`, one block per element, so bundled output carries each only when its element is used; the composites' rules nest inside their own rules.

- **breaking** fix: run the Vite plugin's generated build CSS through Vite's CSS pipeline ([93ea01e](https://github.com/fuzdev/fuz_css/commit/93ea01e))

  The generated CSS was spliced into the bundled stylesheet after Vite processed it, so production builds shipped it unminified and untouched by PostCSS or lightningcss. The build now processes it with `preprocessCSS` and hands it to Vite before the stylesheet renders, so it's minified and post-processed like the rest of the stylesheet, in code-split and single-stylesheet builds alike, and an error from the project's own CSS pipeline fails the build. CSS that Vite inlines into JS (an `iife` output) now carries it too instead of failing the build. Splicing remains as a fallback, with a warning, for a Vite whose internals don't allow the handoff.

  Breaking: `to_hashed_css_placeholder` and `parse_css_placeholder_hash` are removed from `css_placeholder_splice.ts`.

- **breaking** fix: invalidate the extraction cache on upgrade, and read `CI=false` as not CI ([906890f](https://github.com/fuzdev/fuz_css/commit/906890f))

  The extraction cache now keys its entries by the installed versions of fuz_css, `svelte`, `acorn`, and `@sveltejs/acorn-typescript`, so upgrading any of them re-extracts every file instead of possibly serving extractions from the previous version. `CSS_CACHE_VERSION` is removed, since nothing needs to bump it.

  Breaking: `CSS_CACHE_VERSION` is removed, and `CachedExtraction.v` is now the `to_cache_version` string rather than a number.

  `CI` set to `false` or `0` (in any case), or empty, no longer counts as CI, so it keeps the extraction cache and the `on_error: 'log'` default instead of skipping the cache and throwing on errors. Any other value still counts.

- feat: follow the OS color scheme without JS ([76bd9e5](https://github.com/fuzdev/fuz_css/commit/76bd9e5))

  The dark scheme's variables render under `:root.dark` and again under `@media (prefers-color-scheme: dark)` for a root that has neither `.dark` nor `.light`, so a page using the stylesheets without fuz_ui's theme script follows the OS preference. A page that never names a scheme now renders dark on a dark OS - add `class="light"` to its root to keep it light - and its own unlayered `:root` variable overrides, which outrank both schemes, now apply over the dark one too. An explicit `.light` or `.dark` class still wins - so a page that toggles only `.dark` for its own scheme switch must also set `.light` for an explicit light choice on a dark OS (fuz_ui's theme state always sets one or the other). The same applies to `render_theme_style`, the bundled theme, the `prefers-contrast: more` dark mapping, and the `dark:`/`light:` modifier classes, which also no longer add specificity (`:where(:root.dark)`), so a `hover:` class wins while hovering in dark mode. A theme scoped with `render_theme_style`'s `id` option now renders light when its scope element has `.light`, even under `:root.dark`. The modifiers no longer emit nested CSS, dropping the Safari 16.5 requirement. `render_color_scheme_rules` in `theme.ts`, with the `COLOR_SCHEME_ROOTS` selectors, renders a scheme's rules both ways.

- **breaking** feat: keep derived theme data out of the `Theme` wire shape ([a812860](https://github.com/fuzdev/fuz_css/commit/a812860))

  A `Theme` is now only what was authored - `name`, `summary`, `scheme`, and `variables` - and what a theme implies travels beside it instead of inside it. A persisted or shared theme can no longer carry a stale copy of derived values, which are recomputed wherever the theme renders.

  - `Theme.scheme_mirror` is removed, so `parse_theme` and the `Theme` schema refuse a theme carrying one. `validate_theme` drops its missing-mirror and stale-mirror warnings, since a stance no longer needs anything stored beside it.
  - `theme.ts` adds `ThemeDerived` (`scheme_mirror` and `caps`, never persisted or validated) and `ResolvedTheme` (`{theme, ...ThemeDerived}`, wrapping the theme so serializing it can't leak the derived data). `RenderThemeStyleOptions` extends `ThemeDerived`, so a resolved theme renders as `render_theme_style(resolved.theme, resolved)`: the mirror (under a stance only, skipping any name the theme or the caps set), then the theme's variables, then the caps. The renderer drops an internal `_` name from `theme.variables`, is total over junk options as it is over a junk theme, and falls back to the `fuz.theme` layer for a `layer` that isn't a dotted layer name.
  - `render_style_variables(variables, options)` renders a variable set that isn't a theme, internal names included - how `theme.css` renders the full defaults, and the way to restore the defaults at runtime over a baked theme (`render_style_variables(default_variables)`).
  - `resolve_theme_stance(theme)` returns a `ResolvedTheme` instead of a theme carrying its mirror. The mirror depends on the stance alone: `scheme_stance_variables(stance, variables?)` re-slots the dual-slot entries of a variable set, the scheme-adaptive defaults unless one is passed, and no longer takes the theme's variables to exclude. `scheme_mirrors_equal` is removed.
  - `compile_theme` and `CompiledTheme` move to `theme_compile.ts`, and `compile_theme` returns a `CompiledTheme` (`ResolvedTheme` plus `report` and `issues`): the input theme as the same reference, its `scheme_mirror`, and the recomputed `_palette_chroma_NN` `caps` beside it, where they used to be appended to `variables`. Render it with `render_theme_style(compiled.theme, compiled)`. The input never carries caps now, so compiling is idempotent by construction. The cap recomputation alone is `compute_theme_caps` in `theme_check.ts`, which stays free of zod. `check_theme(theme, {caps})` and `create_theme_resolver(theme, {caps})` take the caps beside the theme, and a cap that isn't the compiled form lands in `unchecked`.
  - `phosphor_theme` and `marquee_theme` export the authored theme rather than resolving at module scope, so importing one no longer pulls the mirror data. Resolve where they render.
  - The build-time `theme` option accepts a `Theme` or a `ResolvedTheme` and derives the theme's data itself, recomputing any it's handed. A stanced theme's mirror now re-slots the configured `variables` rather than the defaults, so a customized scheme-adaptive variable keeps its own value under the stance. Its caps are recomputed, so a theme whose hues or lightness moved off the baked table bakes them last - the generated CSS changes for such themes - and its gates run with them, reporting as warnings: `theme_gate_failed` and `theme_gate_unchecked`. The caps and gates fold in the knob-tier values the configured `variables` change from the defaults, so a build that retunes a ramp knob is capped and gated at what it renders. The lint doesn't run at build time, since it needs zod, an optional peer. `bake_theme` in `variable_graph.ts` does the derivation, `apply_theme_variables` takes the baked `ResolvedTheme`, and `VariableDependencyGraph` carries it as `theme`.

  Breaking: render a stanced theme through `resolve_theme_stance` and pass the result as the options; code reading `theme.scheme_mirror` reads `resolved.scheme_mirror`, and code reading compiled caps from `compiled.theme.variables` reads `compiled.caps`. A theme saved with a `scheme_mirror` no longer parses - drop the field, or re-pick the theme. fuz_ui's `ThemeRoot` renders the bare theme until it takes a resolver, so a stanced theme rendered through it loses its mirror - upgrade fuz_ui alongside, or render the resolved theme yourself.

- feat: catalog the contextual hooks the base styles read ([9129b60](https://github.com/fuzdev/fuz_css/commit/9129b60))

  The custom properties `style.css` and the class definitions read without declaring them as variables - `--flow_margin`, `--font_size`, `--border_radius`, `--icon_size`, `--fill`, the `--button_*`, `--menuitem_*`, `--checkbox_content*`, `--thumb_*`, and `--clickable_*` hooks, `--chip_padding_x`, `--select_arrow_size`, `--shadow`, `--shadow_color`, `--shadow_alpha`, and `--overflow` - are cataloged in the new `style_hooks.ts` as the stable contextual surface. Each `StyleHook` entry names what reads it and the `var()` fallbacks that render where nothing sets it, or marks it `local` when the reading rule declares it itself, so a value reaches it only from a rule on the same element. Hooks still have no `:root` defaults. The variables docs page lists them.

  `validate_theme` reports a hook a theme sets as a warning instead of an unknown variable: a theme's root value retunes every element reading an inherited hook and never reaches a local one, so hooks belong on elements and themes turn the knobs. `known_theme_variable_names` still leaves them out.

  `.clickable` reads `--clickable_transform_origin` and `--clickable_transition_duration` with fallbacks now, `center` and `0s`, which render as before where they're unset.

- **breaking** feat: rename the adaptive alpha overlays `--fg_NN`/`--bg_NN` to `--ink_NN`/`--paper_NN` ([610cbf1](https://github.com/fuzdev/fuz_css/commit/610cbf1))

  The color-scheme-adaptive alpha overlays are now named for what they wash toward: `--ink_NN` toward the text color (darkening in light mode, lightening in dark mode), and `--paper_NN` toward the ground (the reverse). The opaque `bg_*` background classes (`bg_a_50`, `bg_positive_50`) no longer share a prefix with them and are unchanged, as are `--darken_NN`/`--lighten_NN`. Values are unchanged, and the `input_fill` default now reads `var(--paper_80)`.

  Breaking: rename every reference - `var()` reads in CSS and markup, `@fuz-variables` hints, and theme variables that set an overlay by name:

  - `--fg_NN` → `--ink_NN`
  - `--bg_NN` → `--paper_NN`

  As a GNU sed over your sources (it relies on `\b`; `NN` is a numeric stop, `00` through `100`, so `--bg_color`, `bg_a_50`, and other names are left alone):

  ```sh
  sed -i -E 's/\bfg_([0-9]{2,3})\b/ink_\1/g; s/\bbg_([0-9]{2,3})\b/paper_\1/g' FILES
  ```

  It doesn't catch names built at runtime (`'fg_' + n`, `` `bg_${n}` ``), so grep for `fg_`/`bg_` string fragments too.

- feat: add keyword classes, bare CSS keywords like `flex` and `sticky` ([6514ef3](https://github.com/fuzdev/fuz_css/commit/6514ef3))

  A CSS value keyword that names its property on its own is now a class setting that one declaration, with modifiers like any class (`md:flex`, `hover:underline`):

  - **display** — `flex`, `inline-flex`, `grid`, `inline-grid`, `inline-block`, `block`, `flow-root`
  - **position** — `relative`, `absolute`, `fixed`, `sticky`
  - **typography** — `uppercase`, `lowercase`, `capitalize`, `italic`, `oblique`, `bold`, `bolder`, `lighter`, and `underline`, `overline`, `line-through` (setting the `text-decoration-line` longhand)
  - **`hidden`** — `display: none`, mirroring the HTML attribute, for `max-md:hidden` and `print:hidden`; the `[hidden]` attribute still beats every class

  `hidden` orders after the display classes it ties with, a `display:*` literal included, so `class={['display:flex', {hidden: !open}]}` hides, while a media query still outranks it (`hidden md:flex` shows from `md` up). `row`, `column`, and `box` are unchanged composites, so `hidden md:row` stays hidden at every width - write `max-md:hidden row`. A class definition or interpreter can take the same order with the new `late` flag on `CssClassDefinitionBase`.

  These names are found implicitly like any class, so a project with its own classes named like them, or extracting a dependency that uses them, now gets their styles. A Tailwind project's `flex` or `hidden` now resolves to the same CSS Tailwind ships, while Tailwind's own names (`items-center`, `justify-between`) still generate nothing, silently.

- **breaking** feat: take a callback over the defaults for class definitions and interpreters ([7e6eea0](https://github.com/fuzdev/fuz_css/commit/7e6eea0))

  `class_definitions` and `class_interpreters` take a callback over the built-in defaults, as `base_css` and `variables` already do. The callback receives a copy of the defaults and returns the set to use, and one that returns the wrong shape fails generator creation. The plain forms are unchanged: a `class_definitions` record merges over the defaults, and a `class_interpreters` array replaces them.

  ```ts
  vite_plugin_fuz_css({
    class_interpreters: (defaults) => [grid_cols_interpreter, ...defaults],
  });
  ```

  Breaking:

  - `include_default_classes` is removed. Replace `include_default_classes: false, class_definitions: mine` with `class_definitions: () => mine`.
  - `merge_class_definitions` is replaced by `resolve_class_definitions(option)`, which takes the `class_definitions` option in any form; `resolve_class_interpreters(option)` is its interpreter twin.
  - `generate_bundled_css` no longer takes `include_utilities` - pass an empty `utility_css` to leave the utility classes out.
  - The `deps` option is marked `@internal`: it is a test seam for the extraction cache's filesystem access, not stable API.

- feat: label `.palette_X` buttons at stop 70 so they hold AA in every state ([61297da](https://github.com/fuzdev/fuz_css/commit/61297da))

  A `.palette_X` button's label moves from `--palette_X_60` to `--palette_X_70` at rest, hovered, and pressed, so it holds AA contrast on its own tinted fill as the tint deepens; at stop 60 a keyboard press (no hover) dropped it as low as 3.3:1 on light grounds. The label darkens in light schemes and lightens in dark ones (about 0.09 and 0.07 in OKLCH lightness); the border, focus ring, fill tint, and selected fill stay at stop 60, as do links, colored text, and chip labels. The `low contrast` modifier and the `guestbook` theme now clear every contrast gate.

  `check_theme` gates the label on each of the button's fills: rest (8%), hover (16%, with the hovered label's 10% mix toward `shade_max`), and pressed (24%), for a mouse press (hovered label) and a keyboard press (plain label). The rest entry is now `palette_X_70 on palette_X button fill`, joined by `palette_X_70 on palette_X active fill`, `palette_X_70 hovered on palette_X hover fill`, and `palette_X_70 hovered on palette_X active fill`, and `shade_max` is now a gate input, so a theme that pins it in a form the gates don't read reports it as `unchecked`.

- **breaking** feat: give the ramp intermediates a private spelling that themes can't set ([34deea5](https://github.com/fuzdev/fuz_css/commit/34deea5))

  The derived ramp stops between the knobs and the color stops are internal now, spelled with a leading underscore, and a theme can no longer pin one. Themes steer the ramps through their knobs (`--palette_lightness_00`/`_100`/`_curve` and the `shade_`/`text_` twins, `--palette_chroma_min`/`_max`, `--chroma_curve`) and can still pin a color stop like `--palette_a_50` directly. Rendered values are unchanged.

  - `--palette_lightness_NN`, `--shade_lightness_NN`, `--text_lightness_NN` (stops `05` through `95`) → `--_palette_lightness_NN`, `--_shade_lightness_NN`, `--_text_lightness_NN`; the `00`/`100` endpoints are the knobs and keep their names
  - `--chroma_shape_NN` → `--_chroma_shape_NN`
  - `--palette_chroma_NN` → `--_palette_chroma_NN`

  `STYLE_VARIABLE_NAME_MATCHER` rejects the leading underscore, so `parse_theme` and the `Theme` schema refuse a theme that sets an intermediate, and `validate_theme` reports it as an internal ramp variable. A theme still naming one by its old spelling gets an unknown-variable error that points at the knobs. `known_theme_variable_names` leaves the intermediates out, and `INTERNAL_VARIABLE_NAME_MATCHER` in `variable.ts` matches the private spelling.

  `check_theme` and `compile_theme` derive every intermediate from the knobs, so a theme's caps follow the lightness its endpoint and curve knobs give each stop. A theme that carries an intermediate anyway, skipping the schema, has it dropped the same way: `render_theme_style` doesn't render it, and the gates measure the derived value the page renders. The `ramps.ts` helpers `to_lightness_stop_name`, `to_chroma_shape_name`, and `to_palette_chroma_name` build the names, and `CSS_NUMBER_PATTERN` moves from `theme_resolver.ts` to `ramps.ts`.

  Breaking: a theme that pinned an intermediate loses the pin - move the endpoint or curve knobs instead, or pin the color stops it was shaping. A `var()` read of an intermediate in your own CSS needs the new spelling, and is unsupported: the intermediates can change shape between releases.

- **breaking** feat: remove the Gro generator ([faabe02](https://github.com/fuzdev/fuz_css/commit/faabe02))

  The Vite plugin is now the one way to generate bundled CSS. `gen_fuz_css.ts` is deleted, with `gen_fuz_css` and `GenFuzCssOptions` and its Gro-only options (`include_stats`, `project_root`, `concurrency`, `cache_io_concurrency`), and `@fuzdev/gro` is no longer an optional peer.

  To migrate a `fuz.gen.css.ts`, delete it and its generated `fuz.css`, add `vite_plugin_fuz_css()` to `plugins` in `vite.config.ts` with the same options, and import `virtual:fuz.css` where you imported `./fuz.css`. A SvelteKit app takes the plugin directly, beside `sveltekit()`.

  Breaking for code calling the pipeline directly: `resolve_css` and `generate_css` no longer take `include_stats`, and the `resolve_css` result has no `stats`, so `CssResolutionStats` is gone. `included_elements`, `included_rule_indices`, and `resolved_variables` on the result carry the same counts, and `style_rule_index.rules.length` the total rule count.

- feat: order utility classes by structure, with composites in their own sublayer ([8ae17b7](https://github.com/fuzdev/fuz_css/commit/8ae17b7))

  Generated classes now cascade in a declared order instead of an alphabetical one. Breakpoint classes apply in width order (`min-width` ascending, `max-width` descending, then feature queries like `print:`), an unprefixed class comes before its modified forms, shorthands and axis pairs come before longhands (`p_md` and `px_md` before `pl_lg`), and states follow link-visited-focus-hover-active order. Previously `md:padding:1rem` was emitted before `padding:0`, so the unprefixed class won at every width, and `lg:` rules could lose to `sm:` ones.

  Composites (`box`, `row`, `panel`, `sized_*`, ...) render in a `fuz.utilities.composites` sublayer, so a token or literal class always wins over a composite it overlaps. The single-property shortcuts (`circular`, `pixelated`, `mb_flow`, `mt_flow`) order with the token classes instead, and lose a same-property tie to a token or literal. Markup that combined a composite with a class setting the same property can render differently:

  - a modified composite now loses to a plain class: `display:none md:row` used to be flex at `md` and up, and is now hidden at every width. This is the Tailwind `hidden md:flex` habit - write `display:none md:display:flex` instead. `md:panel shadow_md` likewise takes `shadow_md` at every width
  - a composite's state, compound, and descendant rules now lose to tokens by layer, where they used to win by specificity: `menuitem selected shade_00` and `selectable selected shade_00` lose the selected background, `chip palette_a color_b_50` takes `color_b_50`, and `plain shadow_sm` shows the shadow at rest
  - custom `ruleset` and `composes` definitions render in the composites sublayer by default, so a token or literal class now beats them on the same property; set `composite: false` to keep one with the single-purpose classes

  `generate_classes_css` now returns its CSS wrapped in the `fuz.utilities` layer. A class definition can set `composite: true` (the default for `ruleset` and `composes` definitions, while a `declaration` alone defaults to single-purpose).

  Modifiers are stripped by the generator before a class resolves, so they apply to classes from custom interpreters too. Breaking for custom interpreters: `interpret` returns a definition (`{declaration}`, `{ruleset}`, or `{composes}`) instead of a CSS string, and `modified_class_interpreter` is removed - `css_class_interpreters` holds only `css_literal_interpreter`. Also removed: `extract_primary_property`, `generate_modified_ruleset` (replaced by `modify_ruleset`), and the literal output helpers `interpret_css_literal`, `generate_css_literal_simple`, `generate_selector`, `CssLiteralOutput`, and `InterpretCssLiteralResult`. Media modifier definitions carry the bare condition (`(width >= 48rem)`) plus a `width` bound, ancestor modifiers name their color scheme, and `parse_arbitrary_breakpoint` returns a width bound. Arbitrary breakpoints now decode `~` to a space, so `min-width(calc(100vw~-~20px)):` emits valid CSS.

- **breaking** feat: rename the `StyleVariable` `light` slot to `base` ([b3bb289](https://github.com/fuzdev/fuz_css/commit/b3bb289))

  The slot a variable renders on `:root` was called `light`, but it applies in both color schemes, with `dark` replacing it in the dark scheme only - `{name: 'chroma_scale', light: '1.25'}` was never light-only. It's now `base`: `{name: 'chroma_scale', base: '1.25'}`. Rendering is unchanged.

  Every API that reads or writes a slot follows: the `StyleVariable` and `Theme` schemas, `default_variables` and `scheme_adaptive_variables`, the shipped themes, `pick_stance_slot`, `overlay_style_variable`, `compose_themes`, the stance mirror from `resolve_theme_stance`, the cap overrides `compile_theme` emits, and `validate_theme`'s knob warnings, which name the slot as `base` (`chroma_scale base 5 is outside the safe range ...`). The schema refines read `must have at least one of base or dark` and `base and dark must differ when both specified`. In `variable_graph.ts`, `StyleVariableInfo`'s `light_deps`, `light_css`, and `dark_css` are now `base_deps`, `base_value`, and `dark_value` (they hold values, not CSS), and `generate_theme_css` returns `{root_css, dark_css}`, `root_css` being the `:root` block it renders.

  Breaking: rename `light:` to `base:` in every theme and variable you author, including the `variables` callback and `theme` option of the Vite plugin. A theme saved as JSON with `light` keys no longer renders its base values: the strict schemas reject the unknown key, so `parse_theme` returns `null`, and `render_theme_style` skips it, rendering only the `dark` slots. fuz_ui's `ThemeRoot` is where a stored theme hits this: it restores the theme it saved to `localStorage` under `fuz:theme` without parsing it, so a theme saved before this release renders only its `dark` slots. Rename the key in stored themes, or re-pick the theme so it's saved again.

### Patch Changes

- docs: lead the package description with the theming and plugin story, and point the stylesheet headers at the new setup docs ([1d5c99d](https://github.com/fuzdev/fuz_css/commit/1d5c99d))
- fix: install the generator's parser stack as dependencies so the Vite plugin loads on a fresh install ([029d240](https://github.com/fuzdev/fuz_css/commit/029d240))

  `svelte`, `acorn`, `@sveltejs/acorn-typescript`, `zimmerframe`, and `@webref/css` move from optional peers (`acorn` was undeclared) to `dependencies`; `vite` is declared as an optional peer (`>=6`). The plugin hashes with `node:crypto` instead of `@fuzdev/blake3-wasm`, which is no longer a peer. `acorn-jsx` is no longer a peer either - JSX projects still install it themselves and pass it through `acorn_plugins`.

- fix: reject literal classes that could end their declaration or rule ([c0334c2](https://github.com/fuzdev/fuz_css/commit/c0334c2))

  A literal class whose value could end its declaration or rule (an unclosed quote or bracket, a top-level `;`, a brace, comment, or escape outside a string, a `!` other than a trailing `!important`, or an unquoted `url(` holding what needs quotes) no longer generates CSS, nor does one whose custom-property name or modifier argument (`nth-child(...)`, `min-width(...)`) could: a class found in source logs a warning, and a hinted or listed one is an error. Quote such values or set them in a stylesheet.

  Modifier arguments must also be valid where they render: `nth-*(...)` takes An+B (`odd`, `2n+1`, `-n+3`), and a breakpoint takes a length or a `calc()`, `clamp()`, `min()`, or `max()` of lengths, so a unitless `min-width(800)`, a percentage, or `env()` no longer generates. `2xl:` classes, and any class name starting with a digit, now apply - their selector was invalid before. A class name containing a space, listed by hand, now renders as one selector.

- fix: label selected `.menuitem` and `.selectable` buttons in the text color ([23e465f](https://github.com/fuzdev/fuz_css/commit/23e465f))

  A selected button labels in the inverse text color for its solid fill, but `.menuitem.selected` and `.selectable.selected` paint a light tint instead, so their button labels were nearly invisible (about 1.1:1 to 1.4:1). `button.menuitem.selected` and `button.selectable.selected` now label in `--text_color` (the palette color with `.palette_X`), hovered, pressed, and focused alike. Other elements with these classes, which never took the inverse, are unchanged.

## 0.66.2

### Patch Changes

- fix: soften the dark shade ramp curve from 0.92 to 1.05 so the near-dark surface stops (`shade_05`, `shade_10`, `shade_20`) sit darker, closer to the pre-oklch look; the ramp endpoints are unchanged ([ea69e75](https://github.com/fuzdev/fuz_css/commit/ea69e75))
- fix: a dev change invalidates the served CSS in every Vite environment, not just `client` and `ssr`, and the plugin uses the per-environment module graphs and hot channel instead of the mixed `server.moduleGraph` and `server.hot`, so it runs clean under Vite's `future.removeServerModuleGraph`/`removeServerHot` flags ([928bc7e](https://github.com/fuzdev/fuz_css/commit/928bc7e))

## 0.66.1

### Patch Changes

- fix: keep the Vite dev server from watching the extraction cache ([8980e72](https://github.com/fuzdev/fuz_css/commit/8980e72))

## 0.66.0

### Minor Changes

- **breaking** refactor: the `oklch.ts` module moves to `@fuzdev/fuz_util/oklch.ts` — import `Oklch`, `RgbUnit`, `oklch_to_srgb`, `oklch_max_srgb_chroma`, and the rest from there; the `@fuzdev/fuz_util` peer dependency is now `>=0.72.0` ([b7f1deb](https://github.com/fuzdev/fuz_css/commit/b7f1deb))

### Patch Changes

- fix: zine's dark ground is near-black (`0.15`), not pure black, so high contrast deepens it and panels stay visible ([8fa1650](https://github.com/fuzdev/fuz_css/commit/8fa1650))

## 0.65.3

### Patch Changes

- fix: bundled mode includes theme variables referenced by imported CSS files, including dependencies' - `filter_file_default` accepts `.css` files, scanned for `var()` references only ([b1246fe](https://github.com/fuzdev/fuz_css/commit/b1246fe))

## 0.65.2

### Patch Changes

- fix: the `body` min-height is `100svh` (was `100vh`), so a short page no longer scrolls by the toolbar's height on mobile browsers ([f6dfce8](https://github.com/fuzdev/fuz_css/commit/f6dfce8))

## 0.65.1

### Patch Changes

- fix: a `@fuz-classes` hint or `additional_classes` entry naming a class only base styles define (like `selected`, `palette_a`, or a class in a custom `base_css`) no longer errors when base styles are bundled, since the hint ships the rules that target it ([f9b194b](https://github.com/fuzdev/fuz_css/commit/f9b194b))
- fix: a `chip` keeps its element's own font size (`small`, `sub`, `sup`, `legend`) when no size composite, `font_size_*` class, or heading sets a size context, instead of inheriting its parent's ([f2c25c9](https://github.com/fuzdev/fuz_css/commit/f2c25c9))
- fix: `button.unstyled` inherits its font (family, size, and line height) like `input`, `textarea`, and `select` do, instead of the browser's button font ([a5fde51](https://github.com/fuzdev/fuz_css/commit/a5fde51))

## 0.65.0

### Minor Changes

- feat: rework base styles - cascade layers, interaction states, surface variables, stop-60 labels ([4cea28a](https://github.com/fuzdev/fuz_css/commit/4cea28a))

  Breaking:

  - Shipped CSS is layered: `style.css` and the default variables in
    `fuz.base` < OS preference mappings in `fuz.preferences` < themes in
    `fuz.theme` < generated utilities in `fuz.utilities`. Unlayered styles
    beat all of it, utility classes included, except `[hidden]` and the
    `prefers-reduced-motion` duration reset, now `!important` in
    `fuz.preferences` so a theme or `:root` rule can't re-enable motion; set
    a duration on the element that needs one.
  - `body` reads `--font_family` (default `var(--font_family_sans)`) instead
    of `--font_family_sans`; set `--font_family` for a serif body. `body`
    also declares `font-weight: var(--font_weight)` and headings
    `letter-spacing: var(--heading_letter_spacing)`, so an ancestor's
    `font-weight` or `letter-spacing` no longer inherits into them.
  - Buttons read `--button_border_style` (default `var(--border_style)`) and
    `--button_border_style_active` while pressed, and disabled buttons set
    `--button_border_style: solid dashed`. A contextual `--border_style` on
    an ancestor no longer reaches buttons - set the button knobs there too.
  - Colored labels move to stop 60, the text-safe stop links use, so they
    meet AA at rest: `.palette_X` buttons use `palette_X_60` for the label,
    fill, border, and outline (was stop 50, fill 40), `.chip.palette_X`
    labels use `palette_X_60` (and set `--text_color`, so nested code
    inherits it), and `label.selected` uses `--accent_60`.
  - Selected buttons use `--text_00` for inverse text (was `--text_05`) on a
    `--shade_60` fill (was `--shade_50`); the border stays `--border_color`,
    matching the fill only on `.palette_X` buttons.
  - A focused button, input, textarea, or select takes `--outline_color` as
    its border color (was `--color_a_50`), and hovering an input, textarea,
    or select previews it (was `--border_color_20`; disabled ones no longer
    react). A focused `.palette_X` button or an element with an `outline_*`
    class keeps its own color - `outline_color_NN` now sets `--outline_color`
    too, like `outline_X_NN`.
  - `.plain` strips the fill, border, and shadow from unselected elements
    only, so a `.plain.selected` button keeps the selected style (was a
    transparent fill under the inverse text until hover).
  - A selected link's focus and pressed outline keeps the default
    `--outline_color` (`.selected` repointed it to `--border_color`).
  - `section` bottom margin is a `--flow_margin` multiple (same default),
    scaled by size composites; `.unstyled` opts out.
  - The checkbox checkmark drops `position: relative` and the `--left`/`--top`
    position hooks.
  - `--button_shadow*` and `--pane_shadow` are declared defaults that name
    their shadow color, so a `:root` `--shadow_color` no longer tints them,
    nor does a shadow color class on a `.pane`; set the variable, or add a
    shape class (`shadow_md`). `.panel` sets `box-shadow:
var(--panel_shadow)` (default `none`), which resets the shadow of a
    `.pane` or `button` it's combined with.
  - New defaults change an unthemed page, each through a themable variable:
    focus outlines sit `--outline_offset` (`1px`) out, `:root` sets
    `scrollbar-color` from `--scrollbar_thumb_color` (`var(--shade_40)`) and
    `--scrollbar_track_color` (transparent), inputs, textareas, and selects
    set `caret-color` from `--caret_color` (`var(--accent_50)`), and
    `dialog::backdrop` dims with `--backdrop_color` (`var(--darken_60)`; was
    the browser's default).

  New:

  - `@media (prefers-contrast: more)` maps onto the curve knobs and steps
    `--border_color` up to `--shade_50` in the `fuz.preferences` layer; theme
    overrides beat it.

- feat: dev-server prescan, content-hashed build CSS, and a stated `base_css` contract ([4cea28a](https://github.com/fuzdev/fuz_css/commit/4cea28a))

  Breaking:

  - `vite_plugin_fuz_css()` returns an array of plugin objects instead of
    one. Passing it to `plugins` works as before; list it after any plugin
    that rewrites CSS in its `transform` hook. The Vite plugin requires Vite
    6 or later.
  - New errors, which fail a CI build (where `on_error` defaults to
    `'throw'`):
    - `undefined_theme_variables`: emitted base styles reference, with no
      fallback, a default variable that `variables` (`null`, `[]`, or a
      partial set) leaves undefined. Names declared in the same rule or a
      top-level `:root`/`:host`/`html`/`body`/`*` rule, and names in
      `exclude_variables`, are skipped. Define them, set `base_css: null` for
      utility-only mode, or pair with a separately imported `theme.css`
      through `exclude_variables: default_variables.map((v) => v.name)`.
      It replaces the `theme_variables_disabled` warning, which covered only
      `variables: null`.
    - `uncontained_theme_value`: a `variables` or `theme` value that could
      escape its declaration, or is blank, is left out (a theme's keeps the
      value beneath it), as is a variable whose name isn't a plain
      identifier. `variables` values were written into the stylesheet as is.
    - `base_css_layer` for an `@layer` rule in `base_css`, and
      `base_css_unsupported_at_rule` for `@import` and `@namespace`. Each
      names the rule and its line, and the CSS ships as written (a layer as
      a sublayer of `fuz.base`). Top-level `@layer fuz.base` and
      `@layer fuz.preferences` blocks are unwrapped as `style.css` uses them.
  - A `base_css` the parser rejects, or a callback that doesn't return a
    string, fails with an error naming `base_css` (was the CSS parser's bare
    error).
  - `style_rule_parser.ts`: `resolve_base_css_option` is removed;
    `parse_style_css(css)` drops its `content_hash` parameter and
    `StyleRuleIndex` trades `content_hash` for `diagnostics`;
    `generate_base_css` → `generate_base_css_by_layer`, returning one string
    per `RuleLayer`; `StyleRuleBase` gains the required `layer`,
    `variables_required`, and `variables_defined`; `CoreReason` loses
    `media_query` and `font_face` and gains `conditional_core`, `at_rule`,
    and `untargetable`. `load_style_rule_index` and `load_default_style_css`
    drop the `style_css_path` parameter.
  - `variable_graph.ts`: `build_variable_graph(variables)` drops its
    `content_hash` parameter and `VariableDependencyGraph` trades its
    `content_hash` field for `diagnostics`; `resolve_variables_transitive`
    takes the excluded names and reports the ones it reached in
    `ResolveVariablesResult.excluded`; `build_variable_graph_from_options`
    takes a theme, applied by the new `apply_theme_variables`.
  - The `theme_specificity` option is removed, along with the specificity
    parameter of `generate_css`, `resolve_css`, and `generate_theme_css` -
    layer order does that job. `CssResolutionResult` gains
    `preferences_css`, `generate_bundled_css` takes `theme_overlay_css`, and
    `generate_css` takes `theme` and filters `detected_css_variables` itself
    (pass the source's `var()` names unfiltered).
  - `class_variable_index.ts` is removed: the variables generated classes
    reference come from the CSS they generate, which covers composite and
    literal classes too. `BundledCssResources` and `resolve_css`'s options
    lose `class_variable_index`, and `create_bundled_resources` trades
    `class_definitions` for `theme`.
  - `splice_css_at_placeholder` moves from `vite_plugin_fuz_css.ts` to
    `css_placeholder_splice.ts`.
  - `css_variable_utils.ts` gains `extract_required_css_variables`,
    `extract_declared_css_variables`, and `strip_css_comments`, and loses
    `has_css_variables`.
  - Removed as unused: `extract_css_comment` (`css_ruleset_parser.ts`),
    `format_dimension_value`, `CSS_DIRECTIONS`, and `CssDirection`
    (`css_class_generators.ts`), and `has_variable` (`variable_graph.ts`);
    `resolve_variables_option` is no longer exported.
  - `FileFilter` takes the project root as a second argument
    (`(path, root) => boolean`); a one-argument filter still works.

  New:

  - The Vite plugin pre-scans sources at dev-server startup so the first
    page load has complete utility CSS. New `prescan` option: `true`
    (default, `src` under the Vite root), `false`, or an array of
    directories. The Vite root's `index.html` is scanned too, so its classes
    are styled in dev as they are in build, and edits to pre-scanned files
    are picked up whether or not a module imports them.
  - The built stylesheet's filename hash covers the generated CSS, so a
    change in the classes, elements, or variables used renames it (and the
    chunks that load it) instead of shipping different CSS under a cached
    filename.
  - `build.cssCodeSplit: false` and `build.lib` builds that import
    `virtual:fuz.css` are supported; they failed with "no CSS asset exists".
  - Custom `base_css` is any CSS the parser accepts, placed in `fuz.base`,
    callback additions included. Top-level style rules and `@media`,
    `@supports`, and `@container` groups, nested groups included, are
    tree-shaken by the elements and classes they target; every other at-rule
    ships as written except a top-level `@charset`. `@keyframes`,
    `@property`, `@scope`, `@page`, and `@layer` statements were dropped, and
    so was a group holding only a nested group.
  - `cache_salt` option, folded into the extraction cache key - change it
    when only an acorn plugin's options change.

  Fixes:

  - In dev, node_modules dependencies are extracted on the client path, not
    only when SSR transforms them: a dependency served as its own files, and
    a pre-bundled one through the sources its sourcemap lists, so classes
    used only by a dependency are styled in a client-rendered app.
  - In dev, CSS that changes while a page is still loading (a dependency or
    a file outside the pre-scan extracted for the first time) reaches that
    page without a reload.
  - In dev, an edit that fails the render under `on_error: 'throw'` surfaces
    on the next request as Vite's error, instead of the last good CSS being
    served as if nothing changed.
  - Each build environment's CSS comes from the modules in its own graph: a
    client build no longer carries the classes of SSR-only modules (or the
    reverse), and a watch rebuild drops the classes of a file that was
    deleted or is no longer imported.
  - A diagnostic is logged once while it persists, not on every re-render.
  - Base rules that detection can't match always ship. Bundled output
    dropped a rule naming no element or class (`::selection`, `[hidden]`)
    and a conditional group of such rules, including a `:root` block in any
    media query but `prefers-reduced-motion`. A rule also always ships when
    one selector in its list is unmatchable (`button, [role='button']`), can
    match through a branch naming nothing (`:is(input, [contenteditable])`),
    or has an escaped or non-ASCII name (`.md\:flex`). The `::placeholder`
    and `::file-selector-button` styles ship with `input`/`textarea`.
  - Names inside `:not()` no longer decide whether a base rule ships (using
    `.unstyled` anywhere shipped every `:not(.unstyled)` rule).
  - Base selectors are read from the parsed selector tree, so a name inside
    an attribute selector no longer counts as an element or class
    (`[aria-label="Close dialog"]` shipped only with `<dialog>`,
    `a[href$=".pdf"]` only with a `.pdf` class), and `[href*="x"]` is no
    longer taken for the universal selector.
  - Every `var()` in base CSS that ships pulls in its theme variable at any
    nesting depth, not only one level into a conditional group.
  - `exclude_variables` holds against dependencies: an excluded variable that
    a shipped variable depends on stays out, with a warning, along with the
    variables only it needs.
  - A brace or semicolon inside a comment, string, or `url()` ahead of
    `virtual:fuz.css`'s position in an unminified build no longer swallows
    the generated CSS.
  - The default `style.css` loads from a package path holding a space or a
    Windows drive (the URL's encoded path was read as a file path).
  - The default file filter judges test directories inside the project or
    the dependency's package, so a project checked out under a `test/`
    directory no longer has every file filtered out.
  - The extraction cache key covers `acorn_plugins`, so adding or removing
    one (`acorn-jsx`) re-extracts files cached without it; the cache version
    bumps, so every file re-extracts once.

- feat: derived OKLCH color system with semantic intents ([4cea28a](https://github.com/fuzdev/fuz_css/commit/4cea28a))

  Breaking:

  - `--color_X_NN` → `--palette_X_NN` (10 letters × 13 stops);
    `ColorVariant`/`color_variants` → `PaletteVariant`/`palette_variants`.
  - Class renames: `border_color_X_NN` → `border_X_NN`,
    `outline_color_X_NN` → `outline_X_NN`, `shadow_color_X_NN` →
    `shadow_X_NN`, `.color_a`-`.color_j` → `.palette_a`-`.palette_j`.
    `.color_X_NN`, `bg_X_NN`, `border_color_NN`, and the semantic
    `shadow_color_umbra`/`_highlight`/`_glow`/`_shroud` keep their names.
  - Classes removed: `.fg_NN`/`.bg_NN` (use
    `background-color:var(--fg_10)`; `bg_` is now the opaque prefix),
    `.hue_a`-`.hue_j` and `--hue`, and every `_light`/`_dark` variable and
    class.
  - `--hue_a`…`--hue_j` are OKLCH angles (blue `250`, was `210`); replace
    `hsl(var(--hue_x) …)` with `oklch(<l> <c> var(--hue_x))` or a stop.
  - `--tint_hue`/`--tint_saturation` → `--hue_neutral` + `--neutral_chroma`.
  - Default colors change: surfaces, text, borders, and the palette are
    derived in OKLCH from the curve knobs instead of authored per stop in
    HSL, so an unthemed page shifts.
  - Shipped `color-mix()` calls (button fills, shadows, borders) interpolate
    `in oklab` (was `in hsl`).
  - The browser floor rises to Chrome and Edge 120 (was 111) and Firefox 118
    (was 113) for `pow()`, with no fallback; Safari stays at 16.2 (16.4 for
    responsive modifier classes, 16.5 for `dark:`/`light:` ones).
  - `variables.ts` exports only `default_variables`; read a variable with
    `default_variables.find((v) => v.name === 'space_md')`. In
    `variable_data.ts`, `icon_sizes` → `ICON_SIZES`, keyed by variant with
    unitless values (`ICON_SIZES.xs === 18`, was
    `icon_sizes.icon_size_xs === '18px'`), and `Z_INDEX_MAX` is removed
    (inline `2147483647`).

  New:

  - Curve knobs: `--chroma_scale`, `--palette_lightness_00/_100/_curve` (and
    `shade_`/`text_`), `--palette_chroma_min/_max`, `--chroma_curve`, with
    pinnable derived stops `--palette_lightness_NN`, `--palette_chroma_NN`,
    `--chroma_shape_NN`.
  - Intent knobs `--hue_accent`/`_positive`/`_negative`/`_caution`/`_info`,
    each with a 13-stop scale (`--accent_00`…`--accent_100`), token classes
    (`.positive_50`, `.bg_caution_10`), `--selection_color`,
    `intent_variants`/`IntentVariant`, and `palette_glosses`/
    `format_palette_gloss`. Base styles that read `--color_a_*` or
    `--color_c_*` - links, focus, selection, `accent-color`, checked inputs,
    range thumbs, `.selectable` and `.menuitem` selection, and disabled-active
    feedback - read the accent or negative intent instead.
  - Per-slot chroma multipliers `--palette_X_chroma_scale` and
    `--<intent>_chroma_scale` (default `1`; brown `f` ships at `0.55`).
  - `--border_color_lightness`/`--border_color_chroma` derive the
    `border_color_*` alpha ramp through the neutral intent.
  - Value tables in `variable_data.ts`: `FONT_SIZES`, `SPACE_SIZES`,
    `BORDER_RADII`, `DISTANCES`, `LINE_HEIGHTS`, `DURATIONS`
    (+ `duration_variants`), `SHADOW_GEOMETRY`, `SHADOW_ALPHAS`,
    `OVERLAY_ALPHAS`.
  - Design-time modules `ramps.ts`, `oklch.ts`, `wcag.ts`.

- feat: rename the size composite classes to `sized_*` ([e9c6450](https://github.com/fuzdev/fuz_css/commit/e9c6450))

  Breaking:

  - The size composite classes take a `sized_` prefix, so they no longer
    share names with the breakpoint modifiers and the size-suffixed tokens:
    - `xs` → `sized_xs`
    - `sm` → `sized_sm`
    - `md` → `sized_md`
    - `lg` → `sized_lg`
    - `xl` → `sized_xl`
  - The old names no longer resolve. To migrate, search class attributes,
    `class:` directives, clsx/class arrays, and `@fuz-classes` hints for the
    bare names and add the prefix (`md:sm` becomes `md:sized_sm`). An old name
    in a `@fuz-classes` hint or `additional_classes` now errors. In markup, a
    bare old name like `sm` is silently skipped and generates no CSS, while a
    modified one like `md:sm` logs an unknown CSS property warning (`"md"`).
    A plain search for `sm` also matches breakpoint modifiers (`sm:`) and
    size-suffixed tokens (`gap_sm`), so check each hit.

- feat: themes as validated knob-sets, with exemplars and a build-time `theme` option ([4cea28a](https://github.com/fuzdev/fuz_css/commit/4cea28a))

  Breaking:

  - `Theme` moves to `variable.ts` as a strict zod schema:
    `import type {Theme} from '@fuzdev/fuz_css/variable.ts'` (was
    `theme.ts`). `Theme` and `StyleVariable` reject unknown properties (a
    misspelled slot is an error), and a theme's `name` must be non-empty.
  - `RenderThemeStyleOptions.empty_default_theme` removed: a theme named
    `base` renders its own variables like any other (it rendered nothing,
    or the defaults with `empty_default_theme: false`). Render the defaults
    as `theme.css` does with `render_theme_style({name: 'base', variables:
default_variables}, {layer: 'fuz.base'})`.
  - `theme.ts` drops `render_theme_variable`, and `render_theme_style`
    trades `specificity` for `layer?: string | null` (default
    `'fuz.theme'`). Summary comments render only with `comments: true` (the
    light block always rendered them). With `id`, dark slots render for
    `#id.dark` and `:root.dark #id` (was `#id#id.dark`), so a scoped theme
    follows the page's scheme, and the id is escaped into the selector
    (`escape_css_identifier`), so any string matches the element with that
    `id` and none can end the rule.
  - A style variable's `light`/`dark` must be a non-blank CSS value that
    can't end its own declaration, and its `summary` must not close a
    comment or hold `</style`. `parse_theme` and `validate_theme` reject a
    value with a top-level `;`, braces, a `!`, a comment, an escape
    or a quote outside a string, unbalanced quotes or brackets, `</style`,
    or an unquoted `url()` holding what only a quoted one may - quote a URL
    that needs those characters.
  - `render_theme_style` drops what the schema rejects, and takes any JSON
    value without throwing, for a theme that skipped the schema: a
    `variables` that isn't an array, an entry that isn't an object, a name
    that isn't a plain identifier (`[\w-]+`), and a slot or summary that
    isn't a contained string are left out.
  - The `default_variables` spaces, border radii, and shadow alphas are
    `calc()` expressions over the new knobs `--space_scale`,
    `--radius_scale`, and `--shadow_alpha_scale` (default `1`), the border
    radii floored by `--border_radius_min` (default `0rem`), and every font
    size over `--font_size_scale` (default `1`), with the sizes above `md`
    (`--font_size_lg` to `--font_size_xl9`) also over `--type_scale_ratio`
    (default `1.272`, also `TYPE_SCALE_RATIO` in `variable_data.ts`),
    instead of literals. Computed values match the old ones (font sizes to
    two decimal places of a rem). The `sized_lg`/`sized_xl` composites read the
    font sizes, so they follow the ratio.
  - `body` reads `--font_size_md` (was a fixed `1.6rem`), so
    `--font_size_scale` moves body text.
  - Buttons and form fields take their corner radius from
    `--control_radius` (default `var(--border_radius_sm)`, was the
    `--border_radius_sm` token directly), so a contextual
    `--border_radius_sm` no longer reaches them; the per-element
    `--border_radius` hook still does. Checkboxes keep `--border_radius_xs`.
  - `default_themes` is base and ledger. Low/high contrast are
    `contrast_modifiers`, composed over a theme with
    `compose_themes(base, ...overlays)`.

  New:

  - `parse_theme(value)` (`variable.ts`) returns a theme-or-`null`, for
    untrusted input.
  - `Theme.scheme?: 'dual' | 'light' | 'dark'` (`ThemeScheme`). Author a
    single-scheme theme single-slot and pass it through
    `resolve_theme_stance` (`theme_stance.ts`), which fills `scheme_mirror`
    (idempotent; recomputes a stale mirror); the renderer pins
    `color-scheme`. `validate_theme` warns when a stanced theme's mirror is
    missing or no longer matches the defaults.
  - `Theme.summary?: string`, a sentence for theme pickers to show beside
    the name (never rendered into CSS), leading with who the theme is for.
    Every shipped theme except the contrast modifiers carries one, and
    `compose_themes` keeps the base's.
  - Themes under `themes/`, one export per module (`base_theme`,
    `ledger_theme`, `zine_theme`, ...): ledger (registered), the exemplars
    zine, pebble, parchment, phosphor (dark-only), guestbook, marquee
    (dark-only), signage, and the contrast modifiers `low_contrast_theme`
    and `high_contrast_theme`.
  - Composition helpers: `compose_themes`, `overlay_style_variable` (the
    slot merge it shares with the build-time overlay), `pick_stance_slot`,
    and `to_theme_stance` in `theme.ts`; `scheme_stance_variables` and
    `scheme_mirrors_equal` in `theme_stance.ts`.
  - `css_containment.ts`: `css_value_is_contained`, `css_comment_is_contained`,
    and `css_custom_property_name_is_contained`, the checks the schema and
    the renderer share, and `escape_css_identifier`.
  - Knobs `--font_weight`, `--heading_font_weight` (hook; setting it
    flattens the heading ladder), `--heading_font_family`,
    `--heading_letter_spacing` (headings read it, default `normal`),
    `--background_image`, `--font_size_scale`, `--border_radius_min`,
    `--control_radius`, and `--shade_chroma_00` (the page ground's chroma,
    default `0`: the neutral's chroma shape is 0 at the ground, so
    `--neutral_chroma` alone tints surfaces but never the page).
  - `shadow_css.ts`: `render_shadow_css(shape, size, color, alpha)` builds one
    `box-shadow` layer from the shadow tokens, for authoring
    `--button_shadow`, `--pane_shadow`, and `--panel_shadow`; `ShadowShape`.
  - `knobs.ts`: the typed knob catalog (`theme_knobs`, `theme_knob_by_name`,
    `theme_knob_axes`, `theme_knob_hook_names`).
  - Theme checks over one resolution core (`create_theme_resolver`,
    `theme_resolver.ts`): `validate_theme(unknown)` (`theme_validate.ts`,
    with `known_theme_variable_names`) lints the shape and warns when the
    accent sits within `ACCENT_STATUS_HUE_SEPARATION` (20) degrees of a
    status hue; `check_theme` (`theme_check.ts`) runs gamut, monotonicity, and
    contrast gates at the `GATE_*` thresholds over the role variables the
    default styles paint through (`theme_gate_role_names`), reporting what
    it can't evaluate as `unchecked` - `ok` is true only when nothing fails
    or is unchecked; `compile_theme` emits per-theme chroma caps at each
    stop's resolved lightness.
  - Generators take `theme`, baked into the output and tree-shaken:
    `vite_plugin_fuz_css({theme: phosphor_theme})`. It renders into the
    `fuz.theme.baked` sublayer (`FUZ_BAKED_THEME_LAYER`, with the layer
    order in `FUZ_LAYER_ORDER_STATEMENT`), so fuz_ui's `ThemeRoot` still
    wins at runtime. With `variables: null` the theme isn't emitted, and the
    warning `theme_discarded` says so.
  - `theme.ts` no longer imports `variables.ts`, so mounting a theme costs
    ~1.3KB minified (was ~38KB).

## 0.64.0

### Minor Changes

- **breaking** chore: the optional peer dep `@fuzdev/blake3_wasm` is renamed to `@fuzdev/blake3-wasm` (`^0.2.0`) — swap the dependency and any `optimizeDeps.exclude` entry ([d865cdc](https://github.com/fuzdev/fuz_css/commit/d865cdc))

## 0.63.3

### Patch Changes

- fix: splice the generated CSS at the build-mode placeholder's position instead of appending it, so stylesheets imported after `virtual:fuz.css` cascade over fuz_css in production builds like they do in dev ([572d001](https://github.com/fuzdev/fuz_css/commit/572d001))

## 0.63.2

### Patch Changes

- fix: dev theme `var()` references left undefined in `virtual:fuz.css` ([5a794ba](https://github.com/fuzdev/fuz_css/commit/5a794ba))

  Two dev-only fixes:

  - Variable detection no longer depends on the bundled theme graph being loaded.
    The graph loads lazily on the first `load()`, but SvelteKit resolves (and thus
    transforms) route modules during SSR _before_ that first `load()` — so a theme
    `var()` used only in a route (e.g. a `+page.svelte`) was silently dropped, and
    the cached content hash meant it never re-scanned until the file was edited.
    References are now recorded unfiltered and narrowed to theme variables at render
    time, when the graph is always available.
  - HMR now invalidates every served virtual-module variant, not just the bare id.
    SvelteKit's dev FOUC-inlining reads the separately-cached `?inline` variant,
    which was never refreshed — so SSR reloads kept serving stale inlined `<head>`
    CSS after a mid-session edit.

## 0.63.1

### Patch Changes

- fix: invalidate dev SSR-inlined CSS variants on HMR ([0bbc764](https://github.com/fuzdev/fuz_css/commit/0bbc764))

## 0.63.0

### Minor Changes

- feat: warn on bundled-CSS configs that leave dangling `var()` references ([d89d3da](https://github.com/fuzdev/fuz_css/commit/d89d3da))
- fix: remove z-index from `menuitem` ([6622420](https://github.com/fuzdev/fuz_css/commit/6622420))

## 0.62.0

### Minor Changes

- chore: fix peer deps ([727ed77](https://github.com/fuzdev/fuz_css/commit/727ed77))
- bump peer deps ([79447f8](https://github.com/fuzdev/fuz_css/commit/79447f8))
- fix: vite plugin FOUC in dev ([#87](https://github.com/fuzdev/fuz_css/pull/87))

## 0.61.1

### Patch Changes

- fix: vite plugin emission ([a3dda84](https://github.com/fuzdev/fuz_css/commit/a3dda84))

## 0.61.0

### Minor Changes

- feat: migrate to `svelte-docinfo` ([218140a](https://github.com/fuzdev/fuz_css/commit/218140a))

## 0.60.0

### Minor Changes

- feat: `.xs`–`.xl` size composites classes ([#85](https://github.com/fuzdev/fuz_css/pull/85))
- bump node@24.14 ([#85](https://github.com/fuzdev/fuz_css/pull/85))
- share the CSS generation pipeline between the Gro generator and Vite plugin ([ab4e857](https://github.com/fuzdev/fuz_css/commit/ab4e857)) ([refactor](https://github.com/fuzdev/fuz_css/commit/refactor))

  - add `generate_css` (generate → resolve → bundle), called by both `gen_fuz_css` and `vite_plugin_fuz_css`
  - add `create_bundled_resources` and `extract_file_cached`, shared by both generators
  - fix the Vite transform resurrecting a file deleted during its in-flight cache read

- feat: better default fonts ([651a82a](https://github.com/fuzdev/fuz_css/commit/651a82a))

## 0.59.0

### Minor Changes

- upgrade fuz_util ([#86](https://github.com/fuzdev/fuz_css/pull/86))

### Patch Changes

- fix: trim whitespace before `!important` ([349322d](https://github.com/fuzdev/fuz_css/commit/349322d))

## 0.58.0

### Minor Changes

- fix: make `label` blocks by default ([498a930](https://github.com/fuzdev/fuz_css/commit/498a930))

## 0.57.0

### Minor Changes

- feat: replace `.compact` with `.sm` and add `.xs-.xl` ([#84](https://github.com/fuzdev/fuz_css/pull/84))

### Patch Changes

- fix: bug with interpreter disallowing class names matching modifiers ([#84](https://github.com/fuzdev/fuz_css/pull/84))

## 0.56.0

### Minor Changes

- rename `menuitem` from `menu_item` ([48f9f70](https://github.com/fuzdev/fuz_css/commit/48f9f70))

## 0.55.0

### Minor Changes

- switch to blake3 hashing, add optional peer dep `@fuzdev/blake3-wasm` ([#83](https://github.com/fuzdev/fuz_css/pull/83))

## 0.54.0

### Minor Changes

- migrate to "deps" pattern from "ops" ([607d04b](https://github.com/fuzdev/fuz_css/commit/607d04b))

## 0.53.1

### Patch Changes

- improve generated style sorting ([#82](https://github.com/fuzdev/fuz_css/pull/82))

## 0.53.0

### Minor Changes

- upgrade `fuz_util` and `gro` ([#81](https://github.com/fuzdev/fuz_css/pull/81))

## 0.52.0

### Minor Changes

- remove bg from `blockquote` ([#78](https://github.com/fuzdev/fuz_css/pull/78))
- space out line heights ([#78](https://github.com/fuzdev/fuz_css/pull/78))

### Patch Changes

- add `.compact` composite class for tighter sizing by overriding variables, cascading to children ([#78](https://github.com/fuzdev/fuz_css/pull/78))
  - update `.chip`, `.pane`, and `.panel` to use `var(--border_radius, var(--border_radius_xs))` fallback pattern so container overrides cascade
  - add `font-size: var(--font_size, inherit)` to `.chip` so font-size overrides cascade
  - add `var(--flow_margin, var(--space_lg))` to flow elements and headings so compact can tighten vertical spacing
  - add `.mb_flow` and `.mt_flow` composite classes for flow-aware spacing on non-flow elements
  - move `legend` into the flow elements selector
  - add compact demos to buttons, chips, forms, typography, and classes docs pages

## 0.51.0

### Minor Changes

- refactor extraction pipeline APIs and diagnostics ([#80](https://github.com/fuzdev/fuz_css/pull/80))

  - replace positional parameters with `ExtractionData` object in `CssClasses.add()` and `save_cached_extraction()`
  - rename `GenerationDiagnostic.class_name` and `InterpreterDiagnostic.class_name` to `identifier`
  - deduplicate three identical `parse_fuz_*_comment` functions into `create_fuz_comment_parser` factory
  - vite plugin warning/error logs now use `format_diagnostic()` with location info and suggestions

- add `@fuz-variables` comment hints for explicitly bundling theme variables ([#79](https://github.com/fuzdev/fuz_css/pull/79))

## 0.50.0

### Minor Changes

- revert zeroing of margin-bottom for .box and .column ([07ec817](https://github.com/fuzdev/fuz_css/commit/07ec817))
- upgrade @fuzdev/fuz_util ([07ec817](https://github.com/fuzdev/fuz_css/commit/07ec817))

## 0.49.1

### Patch Changes

- remove @ryanatkn/gro from deps to finish migration to @fuzdev/gro ([d4a14cc](https://github.com/fuzdev/fuz_css/commit/d4a14cc))

## 0.49.0

### Minor Changes

- upgrade gro after fuzdev transfer ([1174e4a](https://github.com/fuzdev/fuz_css/commit/1174e4a))

## 0.48.0

### Minor Changes

- remove margin from the children of semantic flex containers ([#77](https://github.com/fuzdev/fuz_css/pull/77))

## 0.47.0

### Minor Changes

- simplify CSS variable detection with regex-based scanning ([#76](https://github.com/fuzdev/fuz_css/pull/76))

  **Breaking changes:**

  - remove `include_all_base_css` option - use `additional_elements: 'all'` instead
  - remove `include_all_variables` option - use `additional_variables: 'all'` instead
  - remove `@fuz-variables` comment support - variables are now detected automatically via regex

  **Improvements:**

  - CSS variables are now detected via simple regex scan of `var(--name` patterns in all source files
  - this catches usage in component props like `size="var(--icon_size_xs)"` that AST-based extraction missed
  - unknown variables (not in theme) are silently ignored

## 0.46.0

### Minor Changes

- bundle theme variables and base styles into generated `fuz.css` output ([#75](https://github.com/fuzdev/fuz_css/pull/75))
- rename treeshake*\* to include_all*\*, add exclude_elements/exclude_variables, move additional_classes/exclude_classes to CssOutputOptions ([#75](https://github.com/fuzdev/fuz_css/pull/75))

## 0.45.0

### Minor Changes

- add optional zod peer dep ([d7bc9a3](https://github.com/fuzdev/fuz_css/commit/d7bc9a3))
- rework shading and color systems ([#74](https://github.com/fuzdev/fuz_css/pull/74))

## 0.44.1

### Patch Changes

- bump peer deps ([1a623e6](https://github.com/fuzdev/fuz_css/commit/1a623e6))

## 0.44.0

### Minor Changes

- implement CSS literal classes ([#73](https://github.com/fuzdev/fuz_css/pull/73))

## 0.43.0

### Minor Changes

- improve the reset styles ([7a46704](https://github.com/fuzdev/fuz_css/commit/7a46704))

### Patch Changes

- support `.unstyled` for more elements in `style.css` ([c543b0f](https://github.com/fuzdev/fuz_css/commit/c543b0f))

## 0.42.1

### Patch Changes

- tweak teal to be slightly less green ([#71](https://github.com/fuzdev/fuz_css/pull/71))

## 0.42.0

### Minor Changes

- rename `gen_fuz_css` from `gen_moss_css` ([7562ced](https://github.com/fuzdev/fuz_css/commit/7562ced))

## 0.41.0

### Minor Changes

- migrate to fuzdev and rename to fuz_css from moss ([#70](https://github.com/fuzdev/fuz_css/pull/70))

### Patch Changes

- fix: add fuz_util as optional peer dep ([#70](https://github.com/fuzdev/fuz_css/pull/70))

## 0.40.0

### Minor Changes

- move to fuzdev and rename to fuz_css from moss ([29efeba](https://github.com/ryanatkn/moss/commit/29efeba))

## 0.39.0

### Minor Changes

- rename `PascalCase` from `Upper_Snake_Case` (lol) ([#69](https://github.com/ryanatkn/moss/pull/69))

## 0.38.0

### Minor Changes

- improve code element styles and remove `.pre` ([#68](https://github.com/ryanatkn/moss/pull/68))

## 0.37.0

### Minor Changes

- improve code element styles and remove `.pre` ([#67](https://github.com/ryanatkn/moss/pull/67))

### Patch Changes

- tweak teal hue to be greener and further from cyan ([9b288f3](https://github.com/ryanatkn/moss/commit/9b288f3))

## 0.36.3

### Patch Changes

- reduce `legend` text soze to lg from xl ([a86caed](https://github.com/ryanatkn/moss/commit/a86caed))

## 0.36.2

### Patch Changes

- fix class sort order ([ff438fd](https://github.com/ryanatkn/moss/commit/ff438fd))

## 0.36.1

### Patch Changes

- remove default fieldset border ([48ec114](https://github.com/ryanatkn/moss/commit/48ec114))
- fix a type import ([88ec26e](https://github.com/ryanatkn/moss/commit/88ec26e))

## 0.36.0

### Minor Changes

- rename utility classes for consistency with CSS declarations ([#66](https://github.com/ryanatkn/moss/pull/66))

  - rename `flex_wrap_wrap` from `flex_wrap`
  - rename `flex_wrap_wrap_reverse` from `flex_wrap_reverse`
  - rename `flex_wrap_nowrap` from `flex_nowrap`
  - rename `flex_direction_row` from `flex_row`
  - rename `flex_direction_row_reverse` from `flex_row_reverse`
  - rename `flex_direction_column` from `flex_column`
  - rename `flex_direction_column_reverse` from `flex_column_reverse`
  - rename `top_N` from `t_N`
  - rename `right_N` from `r_N`
  - rename `bottom_N` from `b_N`
  - rename `left_N` from `l_N`
  - rename `flex_shrink_1` from `shrink`
  - rename `flex_shrink_0` from `shrink_0`
  - rename `flex_grow_1` from `grow`
  - rename `flex_grow_0` from `grow_0`

- expand `generate_classes_css` with support for interpreters ([#66](https://github.com/ryanatkn/moss/pull/66))

## 0.35.0

### Minor Changes

- fix gen CSS watch ([#65](https://github.com/ryanatkn/moss/pull/65))

## 0.34.1

### Patch Changes

- add color j ([#64](https://github.com/ryanatkn/moss/pull/64))

## 0.34.0

### Minor Changes

- default `include_stats` to false in `gen_moss_css` ([#63](https://github.com/ryanatkn/moss/pull/63))

## 0.33.0

### Minor Changes

- remove gro plugin and switch to a gen file for CSS, see `$lib/gen_moss_css.ts` and `$routes/moss.gen.css.ts` ([#62](https://github.com/ryanatkn/moss/pull/62))

## 0.32.0

### Minor Changes

- upgrade deps ([#60](https://github.com/ryanatkn/moss/pull/60))

## 0.31.0

### Minor Changes

- change some classes to be more aligned with the platform ([#58](https://github.com/ryanatkn/moss/pull/58))
  - add `position_` prefix
  - fill out `float_` classes

## 0.30.0

### Minor Changes

- remove `fade_` variables and replace with `opacity_` utility classes and hardcoded values ([#57](https://github.com/ryanatkn/moss/pull/57))

### Patch Changes

- add more CSS utilities aligning with the platform ([#57](https://github.com/ryanatkn/moss/pull/57))

## 0.29.0

### Minor Changes

- bump node@22.15 from 22.11 ([commit](https://github.com/ryanatkn/moss/commit/3c8154b49adfd6bd8295964d22b76c0521b92045)) ([f950917](https://github.com/ryanatkn/moss/commit/f950917))

## 0.28.0

### Minor Changes

- rework some utility classes ([#55](https://github.com/ryanatkn/moss/pull/55))
  - rename `border_$STYLE` variants to `border_style_$STYLE`
  - rename `radius_` variants to `border_radius_`
  - add top/right/bottom/left border radius variants, e.g. `border_top_left_radius`
  - support `.unstyled` on more base elements
  - prefix `font_sans`, `font_serif`, and `font_mono` with `font_family_`
  - prefix display classes with `display_` and
    remove classes `inline|inline_block|inline_flex|inline_grid|block|flex|grid`

## 0.27.0

### Minor Changes

- rework some styles and classes ([#49](https://github.com/ryanatkn/moss/pull/49))
  - rename `--distance_` vars from `--width_`
  - add `border_width_7-9` and change them to default to 1px increments
  - replace `outline_width_1` with `outline_width_0` and remove its variable,
    replace `outline_width_2` with `outline_width_focus`,
    and `outline_width_3` with `outline_width_active`

### Patch Changes

- add basic table styles ([#49](https://github.com/ryanatkn/moss/pull/49))

## 0.26.0

### Minor Changes

- change some base styles to be entirely wrapped in `:where`, reducing specificity, breaking by causing potentially unintended overrides in existing code ([#54](https://github.com/ryanatkn/moss/pull/54))
- remove deprecated `get_sorted_array` in `css_class_helpers.ts` ([#54](https://github.com/ryanatkn/moss/pull/54))

## 0.25.0

### Minor Changes

- bump node@22.11 ([4eec6d6](https://github.com/ryanatkn/moss/commit/4eec6d6))

## 0.24.3

### Patch Changes

- fix CSS class generation sort order ([#51](https://github.com/ryanatkn/moss/pull/51))

## 0.24.2

### Patch Changes

- add cursor styles to `.menuitem` ([c1e71ea](https://github.com/ryanatkn/moss/commit/c1e71ea))

## 0.24.1

### Patch Changes

- add `.menuitem` styles ([455199c](https://github.com/ryanatkn/moss/commit/455199c))

## 0.24.0

### Minor Changes

- break: change `.unstyled` lists to have no `margin-bottom` ([c27315e](https://github.com/ryanatkn/moss/commit/c27315e))

## 0.23.2

### Patch Changes

- add scrollbar-width and scrollbar-gutter css classes ([9d6866d](https://github.com/ryanatkn/moss/commit/9d6866d))

## 0.23.1

### Patch Changes

- add `user-select` css classes ([cc4865b](https://github.com/ryanatkn/moss/commit/cc4865b))

## 0.23.0

### Minor Changes

- add `font_serif` and make it the default for headings ([#50](https://github.com/ryanatkn/moss/pull/50))

### Patch Changes

- add `--size` for `.size_*` classes and `--font_weight` for `.font_weight_*` classes ([#50](https://github.com/ryanatkn/moss/pull/50))
- add `.heading` for h1-6-like behavior ([#50](https://github.com/ryanatkn/moss/pull/50))

## 0.22.5

### Patch Changes

- set border color variable instead of property on `.plain` ([e6efe3e](https://github.com/ryanatkn/moss/commit/e6efe3e))

## 0.22.4

### Patch Changes

- make active state behave the same as hover for plain borders ([7f6cda1](https://github.com/ryanatkn/moss/commit/7f6cda1))

## 0.22.3

### Patch Changes

- make `.plain` have a transparent border on hover ([04f711a](https://github.com/ryanatkn/moss/commit/04f711a))

## 0.22.2

### Patch Changes

- add line-height 1 to `.icon_button` ([caf4e3e](https://github.com/ryanatkn/moss/commit/caf4e3e))

## 0.22.1

### Patch Changes

- add `width_xl`, `width_lg`, and `width_xs` classes ([#48](https://github.com/ryanatkn/moss/pull/48))
- add `min_width` class variants ([#48](https://github.com/ryanatkn/moss/pull/48))

## 0.22.0

### Minor Changes

- fix css class order, giving simpler utility classes higher priority ([#46](https://github.com/ryanatkn/moss/pull/46))

### Patch Changes

- add word_break classes ([#47](https://github.com/ryanatkn/moss/pull/47))
- fix `shadow_xs` CSS class ([#47](https://github.com/ryanatkn/moss/pull/47))

## 0.21.1

### Patch Changes

- update description ([35c0195](https://github.com/ryanatkn/moss/commit/35c0195))

## 0.21.0

### Minor Changes

- fix border colors in dark mode ([bb8e522](https://github.com/ryanatkn/moss/commit/bb8e522))

## 0.20.2

### Patch Changes

- fix `.pre` with `.inline` ([96c90bd](https://github.com/ryanatkn/moss/commit/96c90bd))

## 0.20.1

### Patch Changes

- add `.pre` utility class ([b901812](https://github.com/ryanatkn/moss/commit/b901812))

## 0.20.0

### Minor Changes

- move some css class helpers ([470472b](https://github.com/ryanatkn/moss/commit/470472b))

## 0.19.0

### Minor Changes

- move gro plugin to gro ([#45](https://github.com/ryanatkn/moss/pull/45))

## 0.18.2

### Patch Changes

- fix `gro_plugin_moss` banner ([044430c](https://github.com/ryanatkn/moss/commit/044430c))

## 0.18.1

### Patch Changes

- add `banner` option to `gro_plugin_moss` ([55cab52](https://github.com/ryanatkn/moss/commit/55cab52))

## 0.18.0

### Minor Changes

- upgrade gro ([99f61de](https://github.com/ryanatkn/moss/commit/99f61de))

## 0.17.0

### Minor Changes

- add `gro_plugin_moss` ([#43](https://github.com/ryanatkn/moss/pull/43))

## 0.16.1

### Patch Changes

- fix pane shadow ([#42](https://github.com/ryanatkn/moss/pull/42))

## 0.16.0

### Minor Changes

- bump required node version to `20.17` ([0bce067](https://github.com/ryanatkn/moss/commit/0bce067))

## 0.15.0

### Minor Changes

- rework shadows ([738f4dd](https://github.com/ryanatkn/moss/commit/738f4dd))
  - rename `shadow_color_a-i` from `shadow_a-i_color`
  - rename `shadow_color_highlight` from `highlight_color`
  - rename `shadow_color_glow` from `glow_color`
  - rename `shadow_color_shroud` from `shroud_color`
  - rename `shadow_inset_bottom_` variables from `shadow_outset_`
  - rename `shadow_inset_top_` variables from `shadow_inset_`
    and add `shadow_inset_` variants with no y offset
  - remove shadow color variable variants `shadow_color_1-5`
    along with `highlight`/`glow`/`shroud` and colors `a-i` -
    alpha must now be applied manually with `color-mix` or relative colors,
    though maybe we'll add these back when we efficiently build only what's used

## 0.14.1

### Patch Changes

- add more layout classes ([#39](https://github.com/ryanatkn/moss/pull/39))

## 0.14.0

### Minor Changes

- improve shadows ([#37](https://github.com/ryanatkn/moss/pull/37))
  - add `inner` and `outer` shadow variants
  - remove `x` offset from all shadows

## 0.13.4

### Patch Changes

- change `input`, `select`, and `textarea` to be blocks by default ([07274c8](https://github.com/ryanatkn/moss/commit/07274c8))

## 0.13.3

### Patch Changes

- add utility classes for `overflow-wrap` ([#35](https://github.com/ryanatkn/moss/pull/35))

## 0.13.2

### Patch Changes

- fix summary margin ([d65d160](https://github.com/ryanatkn/moss/commit/d65d160))

## 0.13.1

### Patch Changes

- add some flex utility classes ([#34](https://github.com/ryanatkn/moss/pull/34))
  - add variants for `.align|justify_items|content|self_`
  - add `.grow`, `.grow_0`, `.shrink`, and `.shrink_1`
  - add `.column`

## 0.13.0

### Minor Changes

- rename shadow color variables to numbered weights ([#33](https://github.com/ryanatkn/moss/pull/33))

### Patch Changes

- add `flex_nowrap` class ([#33](https://github.com/ryanatkn/moss/pull/33))

## 0.12.2

### Patch Changes

- add flex direction classes ([fb99dd8](https://github.com/ryanatkn/moss/commit/fb99dd8))

## 0.12.1

### Patch Changes

- add margin auto variants ([f684712](https://github.com/ryanatkn/moss/commit/f684712))

## 0.12.0

### Minor Changes

- rename `text_color_0-10` from `text_1-5` ([#32](https://github.com/ryanatkn/moss/pull/32))

## 0.11.1

### Patch Changes

- fix `.selectable` styles ([c55e4dd](https://github.com/ryanatkn/moss/commit/c55e4dd))

## 0.11.0

### Minor Changes

- change colors back to including `hsl()` ([#30](https://github.com/ryanatkn/moss/pull/30))
- move `StyleVariable` to `variables.ts` ([#29](https://github.com/ryanatkn/moss/pull/29))

### Patch Changes

- rework styles ([#31](https://github.com/ryanatkn/moss/pull/31))
  - rework button styles
  - reduce input border radius
  - rework shadow styles, reducing variable count by separating shadow position/blue/spread and color

## 0.10.1

### Patch Changes

- refactor some variables ([#28](https://github.com/ryanatkn/moss/pull/28))

  - add `button_shadow`, `button_shadow_hover`, and `button_shadow_active`

- soften xs and sm shadows ([d309880](https://github.com/ryanatkn/moss/commit/d309880))

## 0.10.0

### Minor Changes

- swap styles for colored buttons and selected variants ([#27](https://github.com/ryanatkn/moss/pull/27))

## 0.9.0

### Minor Changes

- add colors `h` and `i` ([#26](https://github.com/ryanatkn/moss/pull/26))

## 0.8.0

### Minor Changes

- remove the `hsl_` variables and change the `--color_` variables to require being wrapped in `hsl()` ([#24](https://github.com/ryanatkn/moss/pull/24))

## 0.7.1

### Patch Changes

- publish src files ([d4289dc](https://github.com/ryanatkn/moss/commit/d4289dc))
- enable tsconfig `declaration` and `declarationMap` ([fe60a19](https://github.com/ryanatkn/moss/commit/fe60a19))
- add tsconfig `sourceRoot` ([039be68](https://github.com/ryanatkn/moss/commit/039be68))

## 0.7.0

### Minor Changes

- update some theme-related styles ([#22](https://github.com/ryanatkn/moss/pull/22))
  - remove `.themed` styles
  - support `light` inside `.dark`, but as the fallback
  - add explicit `color-scheme: light dark` to `:root`

## 0.6.3

### Patch Changes

- add `sideEffects` to `package.json` ([9285817](https://github.com/ryanatkn/moss/commit/9285817))
- add vertical_align and missing text_align utility classes ([d5891ea](https://github.com/ryanatkn/moss/commit/d5891ea))

## 0.6.2

### Patch Changes

- fix input styles to not use `:where` for pseudo-elements ([#18](https://github.com/ryanatkn/moss/pull/18))

## 0.6.1

### Patch Changes

- upgrade gro with correctly formatted exports ([3b4f1cf](https://github.com/ryanatkn/moss/commit/3b4f1cf))

## 0.6.0

### Minor Changes

- support `node@20.12` and later ([108a2a7](https://github.com/ryanatkn/moss/commit/108a2a7))

## 0.5.0

### Minor Changes

- upgrade `node@22.3` ([#16](https://github.com/ryanatkn/moss/pull/16))

## 0.4.0

### Minor Changes

- extract composable shadow variables and remove the create shadow helpers ([#14](https://github.com/ryanatkn/moss/pull/14))

### Patch Changes

- extract hsl color variables ([#15](https://github.com/ryanatkn/moss/pull/15))

## 0.3.2

### Patch Changes

- remove `:where` from style components ([a9199e0](https://github.com/ryanatkn/moss/commit/a9199e0))

## 0.3.1

### Patch Changes

- tweak shadows ([#13](https://github.com/ryanatkn/moss/pull/13))

## 0.3.0

### Minor Changes

- upstream Svelte-specific theme helpers ([#9](https://github.com/ryanatkn/moss/pull/9))
- rename some variables ([#8](https://github.com/ryanatkn/moss/pull/8))

  - `button_fill` from `button_bg`
  - `button_fill_hover` from `button_bg_hover`
  - `button_fill_active` from `button_bg_active`
  - `input_fill` from `input_bg`

- use `:where` everywhere in the reset to fix specificity issues ([#3](https://github.com/ryanatkn/moss/pull/3))

### Patch Changes

- add fill color variables ([#7](https://github.com/ryanatkn/moss/pull/7))
- add `button_fill_selected` ([#6](https://github.com/ryanatkn/moss/pull/6))
- add colorful border variants ([#6](https://github.com/ryanatkn/moss/pull/6))
- add colorful shadow variants ([#3](https://github.com/ryanatkn/moss/pull/3))

## 0.2.0

### Minor Changes

- break: rename `shadow_inset_bottom_md` from `shadow_inset_md` and `shadow_inset_md` from `shadow_inset_inverse_md` ([#2](https://github.com/ryanatkn/moss/pull/2))

### Patch Changes

- feat: add variables shadow_inset|outset_xs-xl including utility classes ([#2](https://github.com/ryanatkn/moss/pull/2))

## 0.1.0

### Minor Changes

- extract from @ryanatkn/fuz - ([#1](https://github.com/ryanatkn/moss/pull/1))
  [github.com/ryanatkn/fuz/pull/20](https://github.com/ryanatkn/fuz/pull/20)
