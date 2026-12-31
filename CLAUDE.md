# fuz_css

> semantic-first CSS framework and design system: styled HTML defaults, themes derived from a few knobs, and utility classes generated from what you use

fuz_css (`@fuzdev/fuz_css`) styles HTML elements by default and integrates
custom properties, themes, and utility classes into a complete system. It
ships two plain CSS files - the base `style.css` and replaceable `theme.css` -
that work with any framework and plain HTML, and its class generator supports
HTML/JS/TS, Svelte, and JSX (React/Preact/Solid). Early alpha with breaking
changes ahead.

Conventions and standing rules: the [fuz-stack skill](https://docs.fuz.dev/skills/fuz-stack).

```bash
gro check     # typecheck, test, format check (run before committing)
gro gen       # regenerate theme.css, the JSON test fixtures, and other .gen files
FUZ_CSS_EXAMPLE_TESTS=1 node_modules/.bin/gro test # also run the example builds (Node gro: they npm install)
```

`gro check` also fails when a generated file is stale, so run `gro gen` after
changing a variable, a ramp formula, a class definition, a theme, or a theme
check.

CI runs more than a local `gro check` does:

- **The linter and `gro build`**, which `gro check --lint --build` adds locally
  (CI's command is in `.github/workflows/check.yml`). `vite.config.ts`
  aliases `@fuzdev/fuz_css/` onto `src/lib/`, so the installed fuz_ui runs
  against this source, and `gro build` fails when it imports an export removed
  here.
- **The example builds.** `vite_plugin_examples.test.ts` is opt-in with
  `FUZ_CSS_EXAMPLE_TESTS=1` (CI sets it); it runs `npm install`, so it runs on
  the Node gro. Run it after changing the plugin or `examples/`.
- **`CI=true` flips `on_error` to `throw`**, so a CI run can fail where a local
  one logs.

## Where to look

Modules are in ./src/lib/. The owning module's TSDoc holds the detail behind
each decision here: read it before changing one.

- **An element's default styles, `.unstyled`, ARIA states**: `style.css`, from its header
- **A default variable**: `variables.ts`, with the variants and value tables in `variable_data.ts`; then run `gro gen`
- **How the colors derive**: `ramps.ts`: most formulas exist twice, as CSS and as a numeric twin, so change both
- **What a theme can set, or an element**: `knobs.ts` for a theme, `style_hooks.ts` for an element
- **The `Theme` schema, or rendering a theme**: `variable.ts`, `theme.ts`, and `theme_stance.ts` for a single-scheme theme
- **Untrusted text that ends up in a stylesheet**: `css_containment.ts`
- **Checking a theme**: `theme_lint.ts`, `theme_gates.ts`, and `theme_compile.ts`, which runs both; `theme_bake.ts` for what a build reports
- **What counts as a use in source, `@fuz-*` hints**: `css_class_extractor.ts`, and `css_variable_utils.ts` for `var()` references
- **What a class name renders**: `css_class_definitions.ts` (token classes), `css_class_composites.ts`, `css_class_keywords.ts`, `css_literal.ts`, `modifiers.ts`
- **Which class wins**: `generate_classes_css` in `css_class_generation.ts`
- **What ships in the bundle**: `resolve_css` in `css_bundled_resolution.ts`, which `generate_css.ts` calls; `style_rule_parser.ts` for base rules and `variable_graph.ts` for variables
- **The Vite plugin**: `vite_plugin_fuz_css.ts` for dev, `vite_plugin_fuz_css_build.ts` for a build, `css_generator.ts` for the core under both
- **A plugin option**: `css_plugin_options.ts`
- **A diagnostic**: `DiagnosticCode` in `diagnostics.ts`
- **How a feature is used**: its page in ./src/routes/docs/, listed in [tomes.ts](src/routes/docs/tomes.ts)

For UI components (themes, color scheme controls), see
[`fuz_ui`](../fuz_ui/CLAUDE.md).

Every module ships (wildcard `exports`), so one that isn't API is marked
`@internal` in its module comment. `svelte` is a runtime dependency, not only
the docs site's: the generator parses Svelte, HTML, and CSS with
`svelte/compiler`.

### What fuz_css does NOT include

- UI components (use fuz_ui)
- JS runtime - all output is pure CSS
- Animation utilities (planned)
- Full Tailwind compatibility

## Design decisions

### Element styles

**Default element styling is the baseline - reach past it only with a
reason.** When you do style, work down the ladder and stop at the first rung
that suffices: right semantic element → built-in class convention
(`.selected`, `.intent_negative`) → composite (`box`, `row`, `panel`) → token
or keyword class (`p_md`, `gap_lg`, `flex`) → literal
(`justify-content:center`) → `<style>` block with design tokens. Never
hardcode spacing or color values.

`class="unstyled"` opts an element out of opinionated styling (colors, borders,
decorative properties) while keeping normalizations (font inheritance,
border-collapse); structural elements (tables, `small`) have no opt-out for
their look, though `.unstyled` still drops a table's flow margin.

Focus shows as an outline ring, on `:focus-visible`, and a button's or field's
visible border takes the ring's color unless a class sets its own. Focus adds
no fill. ARIA state attributes style the elements they belong to
(`aria-pressed`, `aria-current`, `aria-disabled` as disabled but still
focusable, `aria-invalid`), and forced colors restate the background-only
states in system colors, never with `forced-color-adjust: none`.

### Themes and style variables

- **Light and dark are color schemes within a theme**, not separate themes.
  A variable's `base` value renders on `:root` and applies in both schemes;
  its `dark` value replaces it under `:root.dark`, and under
  `prefers-color-scheme: dark` for a root naming no scheme, so plain CSS
  follows the OS without JS.
- **`.dark` and `.light` on any other element make a section** in that
  scheme, re-declaring only the scheme-adaptive variables and what depends
  on them, so a hue or chroma scale the page sets inherits. A variable an
  app sets on `:root` in its own CSS doesn't reach a section if it depends on
  the scheme or the theme sets it too, while a theme's does. The
  `dark:`/`light:` modifiers follow the root alone.
- **Cascade layers** (`FUZ_LAYER_ORDER_STATEMENT` in `theme.ts`): `fuz.base`
  (defaults), `fuz.components` (component libraries' overridable defaults;
  fuz_css ships none), `fuz.preferences` (OS preference mappings),
  `fuz.theme`, `fuz.utilities`. Consumers' unlayered styles beat everything
  except two `!important` declarations: the `prefers-reduced-motion` mapping,
  so a theme's durations can't re-enable motion, and `[hidden]`.
- **Variable tiers**: the knobs (`knobs.ts`), color stops, role variables,
  and tokens are what a theme sets. Between them sit internal number
  intermediates spelled with a leading underscore, plus one private input,
  `--_contrast_preference`, which is 0 until `style.css` raises it for
  `prefers-contrast: more`. A theme can't set
  one (the schema refuses it, the renderer drops it), and each is registered
  with `@property` so it computes once.
- **One contrast knob**, `--contrast`, moves the ground toward an end and
  bends the neutral curves; the effective contrast is the larger of it and
  the OS preference (`prefers-contrast: more`, which sets
  `--_contrast_preference`), so no theme silences the OS.
- **Derived data stays out of the wire `Theme`**, which is only what was
  authored. What it implies (a stanced theme's `scheme_mirror`) travels
  beside it in a `ResolvedTheme`, from `resolve_theme_stance` or
  `compile_theme`. `render_theme_style` takes one in place of the theme, and
  reads a mirror from nowhere else. The mirror is recomputed where it
  renders, so a persisted theme never carries stale derived values.
- **A new theme** is a module under `themes/`, listed in `exemplar_themes.ts`,
  or in `themes.ts` if it suits any app's picker. Each exemplar leads with one
  channel, quiets the rest, and is named for the artifact that already looks
  that way.

### Colors

- Stops run `00` (nearest the background) to `100`. **`_60` is the
  text-safe stop**: links, the label of a `.palette_X` or `.intent_X` chip,
  and the selected fill of a button with either use it. Unselected, that
  button's label is `_70`, holding AA on its tinted fills. A selected button
  with neither class fills with `shade_70`.
- A `.palette_X` colors buttons and chips only. An `.intent_X` also colors the
  text of any other element at stop 60, except form fields and a disabled
  label or `.menuitem`.
- **Contrast floors** in the CSS hold `text_50` and stop 60 of every hue
  readable on a theme's ground, within limits (`CONTRAST_FLOORS`).
- The contrast gates measure what the default styles paint, through whatever a
  theme repoints a role to: links, borders, buttons, fills, text on the page
  and on the surfaces above it, and body text alone on the `selection_color`.
  So a color change in `style.css` can need one in `theme_gates.ts`.
- **The intents are a closed set**: another meaning takes a palette letter,
  since a custom intent would have no hue knob.

### Utility classes

- **Token classes** map to style variables: `p_md`, `color_a_50`,
  `positive_50`, `gap_lg`. `bg_` classes are always opaque: the alpha
  overlays are `ink_NN`, `paper_NN`, `darken_NN`, and `lighten_NN`. The role variables have classes
  too: `text_muted`, `surface`, `surface_hover`, and `surface_active`.
- **Composite classes** are multi-property shortcuts: `box`, `row`, `column`,
  `panel`, `pane`, the `sized_*` set, and the rest.
- A **keyword class** is a CSS value keyword that reads as one property on its
  own (`flex` is `display: flex`). The CSS spec is the namespace: a keyword
  with no single reading (`center`, `none`) stays a literal.
- **Literal classes** use CSS `property:value` syntax: `display:flex`.

**A class name earns its place** by exactly one of: the keyword gate,
bundling declarations (`ellipsis`, `row`), being token-backed (`p_md`,
`mb_flow`), or completing a token family's steps (`m_0`, `mx_auto`). A
single non-token declaration never gets a coined name - the literal is the
shorthand (`width:100%`, `flex:1`), so a registry entry that fits none of
these is a bug. `hidden` is the one exception.

**Composites render in the `fuz.utilities.composites` sublayer** beneath every
single-purpose class, so a token or literal beats a composite's declaration of
the same property; the rest of the order is structural
(`generate_classes_css`). An unmodified single-purpose class beats a modified
composite too, so `hidden md:row` stays hidden at every width; the docs teach
`max-md:hidden row`. The flow-aware margins `mb_flow` and `mt_flow` are defined
with the composites, but they are single-purpose and order with the token
classes.

**fuz_css validates the names it owns.** A class or variable hint that can't be
resolved is an **error**, whichever layers the app bundles. Hints are checked
against the stylesheet and variable set in effect, with the defaults standing in
for a layer that isn't bundled (`imported`, or an option set to `null`), so the
choice of layers decides only what ships. An element hint includes the base
styles that exist for the element and never errors, since element names are the
platform's and fuz_css knows only the ones it styles. An implicitly detected
class that resolves to nothing is skipped silently, unless it's shaped like a
literal or a modified class (`hover:bg-blue-500`), which warns, since it may
belong to another CSS framework.

## Docs site and examples

The home page's opening text,
[Introduction.svelte](src/routes/Introduction.svelte), also opens the docs,
and README.md says the same, so change them together. The themes docs page
hosts an inline theme editor (`ThemeEditor.svelte` and
`theme_editor_state.svelte.ts`, marked `TODO upstream to fuz_ui`).
`vite.config.ts` declares the docs site's own generator inputs (a
`docs_classes` list plus `additional_variables: 'all'` and
`additional_elements: 'all'`), so the docs can build any variable name, and
any class in `docs_classes`, at runtime. Another class family built there
needs a `@fuz-classes` hint, except the `.palette_X` a button or chip takes,
whose rules ship with it.

**Important:** All the App files in ./examples/ must be kept in sync. When
updating one, update all others with equivalent changes, and the class list in
`vite_plugin_examples.test.ts`.

## Tests

- The theme suites discover the shipped themes by glob
  (`theme_test_helpers.ts`), so a new module under `themes/` is linted and
  gated without being listed, and one left off both theme lists fails.
- The JSON fixtures in `src/test/fixtures/` are generated, each by its
  `.gen.json.ts` beside it.

## Known limitations

- **Static extraction only** - A class, element, or variable name assembled at
  runtime isn't detected, nor is a bare string set as a class through the DOM
  (`classList.add('box')`, `className = 'box'`) or content created there
  (`document.createElement`, `innerHTML`). Name it in a comment hint
  (`// @fuz-classes box row p_md`, `// @fuz-elements button input`,
  `// @fuz-variables shade_40 text_50`) or in the `additional_classes`,
  `additional_elements`, or `additional_variables` option.
- **A variable computed from others resolves on `:root`**, so a knob that only
  other variables read (`--space_scale`, `--hue_accent`) changes nothing below
  an element it's set on, unless it's a color or shadow knob on a `.dark` or
  `.light` section. There, set `--hue_accent` or `--hue_neutral` rather than the
  palette letter it's bound to, which may not reach it. A variable the styles
  read directly (`--border_color`, `--input_height`) works on an element as a
  hook does, for whatever reads it there or below, except where a rule sets it
  on the reading element or on a section in between. The variables and themes
  docs pages have the detail.
- **`--neutral_chroma` isn't clamped** to sRGB as the palette's and intents'
  chroma is (those stay in gamut unless a chroma multiplier goes above 1): at
  the default ramps some hues clip from about 0.08, and sooner with more
  contrast or a moved lightness ramp. `gate_theme` reports it for the shade and
  text stops, not for the more strongly tinted `--border_color_NN` stops, which
  in light clip at the default for a cyan neutral.
- **Few button variants** - `icon_button` and `plain` vary a button's look, and
  whether to add other variants is undecided (a TODO in
  `css_class_composites.ts`).
- **Browser floor, no fallbacks** - the shipped CSS needs Chrome or Edge
  120 (set by `pow()`), Firefox 121 (set by `:has()`, which the label
  states that follow their control read), or Safari 16.2, and Safari 16.4
  for responsive modifiers, which emit media range syntax. The composites'
  forced-colors rules are nested CSS. A browser without nesting skips them,
  which costs nothing, since no such browser within the floor has a
  forced-colors mode.
- **Unfinished areas are flagged in the docs**, so read a topic's page before
  treating a gap in it as a bug.
