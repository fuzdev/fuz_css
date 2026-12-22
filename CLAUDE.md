# fuz_css

> semantic-first CSS framework and design system: styled HTML defaults, themes derived from a few knobs, and utility classes generated from what you use

fuz_css (`@fuzdev/fuz_css`) styles HTML elements by default and integrates
custom properties, themes, and utility classes into a complete system. It
ships two plain CSS files - the base `style.css` and replaceable `theme.css` -
that work with any framework and plain HTML, and its class generator supports
HTML/JS/TS, Svelte, and JSX (React/Preact/Solid). Early alpha with breaking
changes ahead.

For coding conventions, see Skill(fuz-stack). For UI
components (themes, color scheme controls), see [`fuz_ui`](../fuz_ui/CLAUDE.md).

## Gro commands

```bash
gro check     # typecheck, test, format check (run before committing)
gro typecheck # typecheck only (faster iteration)
gro test      # run tests, skipping the example integration tests
FUZ_CSS_EXAMPLE_TESTS=1 node_modules/.bin/gro test # also run them (Node gro: they npm install)
gro gen       # regenerate theme.css and other .gen files
gro build     # build the package for production
```

## Key dependencies

- Svelte 5 - `svelte/compiler` parses CSS and Svelte source in the extractor;
  the component framework also powers the docs site
- SvelteKit - application framework (for docs site only)
- acorn, @sveltejs/acorn-typescript, zimmerframe - AST parsing and walking
  (acorn-jsx is the consumer's, passed in through `acorn_plugins`)
- fuz_schema (@fuzdev/fuz_schema) - the theme schemas, a required peer
- @webref/css - CSS property validation
- fuz_util (@fuzdev/fuz_util) - utility functions, a required peer
- Vite 6+ - required by the Vite plugin only

## Scope

fuz_css is a **semantic-first CSS framework and design system**:

- Semantic HTML styling without classes
- Design tokens as CSS custom properties
- Smart utility class generation (includes only used)

### What fuz_css does NOT include

- UI components (use fuz_ui)
- JavaScript runtime - all output is pure CSS
- Animation utilities (planned)
- Full Tailwind compatibility

## Design decisions

The owning module's TSDoc holds the detail behind each decision here: read it
before changing one.

### Styling philosophy

**Default element styling is the baseline - reach past it only with a
reason.** fuz_css styles semantic HTML out of the box, so most content needs
no classes: headings are tiered, form controls share sizing and focus states,
and block elements (`p`, `ul`, `ol`, `table`, `aside`, `blockquote`, `pre`,
`fieldset`, …) get vertical rhythm automatically from the **flow-margin**
system - each gets `margin-bottom: var(--flow_margin, var(--space_lg))` unless
`:last-child` or `.unstyled` (headings, `section`, and `hr` take multiples of it,
list items in a styled `ul`/`ol` two steps below it - `space_sm` by default,
and a heading opening a padded box - `.panel`, `.pane`, `aside`, `li`, and
the like - drops its top margin), and margins reset to 0 on the direct
children of a `.row`, `.row_wrap`, or `.column` (the flex layout stacks; use
`gap_*` there instead - a `legend` keeps its margin, and `.box` and a plain
`fieldset` are flex columns that keep flow margins). Adding a `mb_*`/`gap_*`/`p_*` class or a `<style>` block
should answer "what specific gap in the defaults does this close?" - the most
common misuse is hand-spacing elements that flow margin already spaces, or
re-declaring typography/color the element already carries. When you do style,
work down the ladder and stop at the first rung that suffices: right semantic
element → built-in class convention (`.selected`, `.intent_negative`) → composite
(`box`, `row`, `panel`) → token or keyword class (`p_md`, `gap_lg`, `flex`)
→ literal (`justify-content:center`) → `<style>` block with design tokens. Never hardcode spacing
or color values.

### Two core concepts

1. **Semantic styles** - The reset stylesheet styles HTML elements (buttons,
   inputs, links, headings, forms, tables) without adding classes. Uses
   low-specificity `:where()` selectors so your styles easily override the
   defaults. Add `class="unstyled"` to opt an element out of opinionated
   styling (colors, borders, decorative properties) while keeping
   normalizations (font inheritance, border-collapse); structural elements
   (tables, `small`) have no opt-out. Focus shows as an outline ring alone,
   on `:focus-visible`; ARIA state attributes style the elements they belong
   to (`aria-pressed`, `aria-current`, `aria-disabled` as disabled but still
   focusable, `aria-invalid`), and forced colors restate the background-only
   states in system colors, never with `forced-color-adjust: none`.
2. **Style variables** - Design tokens as CSS custom properties that enable
   customization and runtime theming. Each variable has a `base` value, which
   applies in both color-schemes, and/or a `dark` value that replaces it in
   the dark scheme.

### 3-layer architecture

1. **Base styles** - Reset stylesheet with semantic defaults
2. **Theme variables** - Style variables as CSS custom properties
3. **Utility classes** - Generated per-project, only includes used classes

In bundled mode (`virtual:fuz.css`), all three layers are combined and only
used content is included. In utility-only mode, import `style.css` and
`theme.css` from the package separately (full content).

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
- **A theme applies at build time or at runtime**: the Vite plugin's `theme`
  option bakes it into the bundled CSS with no JS, and fuz_ui's `ThemeRoot`
  renders one to a `<style>` element. The baked overlay sits in the
  `fuz.theme.baked` sublayer, so a runtime theme outranks it.
- **Colors are derived in pure CSS**: curve knobs → ramp stops → color
  stops. `ramps.ts` holds the fitted constants, the CSS emitters, and the
  numeric twin the gates evaluate.
- **Variable tiers**: the knobs (`knobs.ts`), color stops, role variables,
  and tokens are what a theme sets. Between them sit internal number
  intermediates spelled with a leading underscore, plus one private input,
  `--_contrast_preference`, which only `style.css` sets. A theme can't set
  one (the schema refuses it, the renderer drops it), and each is registered
  with `@property` so it computes once.
- **Derived data stays out of the wire `Theme`**, which is only what was
  authored. What it implies (a stanced theme's `scheme_mirror`) travels
  beside it in a `ResolvedTheme`, from `resolve_theme_stance` or
  `compile_theme`. `render_theme_style` takes one in place of the theme, and
  reads a mirror from nowhere else. The mirror is recomputed where it
  renders, so a persisted theme never carries stale derived values.
- **Theme lint and gates**: `lint_theme` lints a theme, `gate_theme` runs the
  gamut, monotonicity, and contrast gates and reports an input it can't
  evaluate as `unchecked` rather than passing it, and `compile_theme` returns
  both with the mirror. The contrast gates measure what the default styles
  paint, through whatever a theme repoints a role to: links, borders,
  buttons, fills, and text on the page, on the surfaces above it, and on the
  `selection_color`. A `panel_fill` or `input_fill` is a ground once
  authored. A build reports both as diagnostics on the theme it bakes, and
  with no theme the gates alone on configured `variables`. `theme_waivers`
  accepts a gate failure or a lint warning knowingly.

### Utility class generation

The generator is the **Vite plugin** (`vite_plugin_fuz_css.ts`, Vite 6+):
AST-based extraction with per-file caching, exposing the CSS as
`virtual:fuz.css` with HMR and no committed output file. Its module TSDoc
has the mechanics; what a session needs to use and debug it:

- It returns **several plugin objects**, because its build passes and dev
  handshake need different places in the plugin order: pass the array to
  `plugins` as is.
- In dev it **pre-scans** project sources and the root `index.html`
  (`prescan`) so the first served CSS covers them, then extracts the rest as
  the dev server transforms it.
- In build the virtual module is a **placeholder** until every transform has
  run; `renderChunk` restates it with the generated CSS through Vite's CSS
  pipeline, falling back to an unprocessed splice in `generateBundle` with a
  warning.

It renders through a generator core (`css_generator.ts`) over the
`generate_css` pipeline (generate → resolve → bundle), the seam another
integration would plug into.

### Comment hints and blind spots

The AST extractor cannot detect dynamic class names or elements. It does
read string, object, and array `class` attributes (Svelte 5.16+), `class:`
directives, JSX `className`, `clsx`/`cn` calls, and variables with
class-related names; a name assembled at runtime needs a hint. Use comment
hints to include them explicitly:

- `// @fuz-classes box row p_md` - Classes to include
- `// @fuz-elements button input` - Elements to include base styles for
- `// @fuz-variables shade_40 text_50` - CSS variables to include in theme

A class or variable hint produces an **error** if the item can't be
resolved, in every mode: hints are checked against the stylesheet and
variable set in effect (the default ones for a layer imported or off), and
the mode decides only what ships. An element hint includes the base styles
that exist for the element and never errors, since element names are the
platform's and fuz_css knows only the ones it styles. A hinted class
resolves to a class definition or interpreter or to the base rules that name
it (`selected`, `palette_a`), which the hint ships when base styles do. An
implicitly detected class that resolves to nothing is skipped silently,
unless it's shaped like a literal or a modified class (`hover:bg-blue-500`),
which warns, since it may belong to another CSS framework. A literal whose
value could end its declaration warns (an error when hinted or listed), and
one the interpreter finds broken always errors.

**CSS variables** are detected by a regex scan of `var(--name` in source
files (catching props like `size="var(--icon_size_xs)"`), and in CSS files,
so a dependency's stylesheet keeps the variables it reads. Unknown names are
ignored.

### Class types

- **Token classes** map to style variables: `p_md`, `color_a_50`,
  `positive_50`, `gap_lg`. Palette-letter classes are property-first
  (`bg_a_50`, `border_a_50`); a bare intent or neutral scale class applies
  its family's dominant use (`positive_50` sets text color, `shade_50`
  background), with `bg_` twins. `bg_` classes are always opaque: the alpha
  overlays `--ink_*`/`--paper_*` are reached through literals.
- **Composite classes** are multi-property shortcuts
  (`css_class_composites.ts`): `box`, `row`, `column`, `panel`, `pane`, the
  `sized_*` set, and the rest. The flow-aware margins `mb_flow` and
  `mt_flow` live there too, but they are single-purpose and order with the
  token classes.
- **Keyword classes** (`css_class_keywords.ts`): a CSS value keyword that
  names its property alone (`flex` is `display: flex`). The CSS spec is the
  namespace: a keyword shared across properties (`center`, `none`) stays a
  literal. `hidden` mirrors the HTML attribute and orders late. An
  unmodified single-purpose class beats a modified composite, so
  `hidden md:row` stays hidden at every width; the docs teach
  `max-md:hidden row`. Tailwind-only names generate nothing.
- **Literal classes** use CSS `property:value` syntax: `display:flex`.

**A class name earns its place** by exactly one of: the keyword gate,
bundling declarations (`ellipsis`, `row`), being token-backed (`p_md`,
`mb_flow`), or completing a token family's steps (`m_0`, `mx_auto`). A
single non-token declaration never gets a coined name - the literal is the
shorthand (`width:100%`, `flex:1`), so a registry entry that fits none of
these is a bug. `hidden` is the one exception.

All class types take modifiers: responsive (`md:`), state (`hover:`),
color-scheme (`dark:`), pseudo-element (`before:`). **Composites render in
the `fuz.utilities.composites` sublayer** beneath every single-purpose
class, so a token or literal beats a composite's declaration of the same
property; the rest of the order is structural (`generate_classes_css`).

### CSS-literal syntax

- `display:flex` → `display: flex;`
- `hover:opacity:80%` → `:hover { opacity: 80%; }`
- `md:dark:hover:opacity:80%` → media query, color-scheme prefix, and state

Modifier ordering is `[media:][ancestor:][state...:][pseudo-element:]property:value`.
`~` encodes spaces (`margin:0~auto`). Beside the breakpoints (`md:`) come
max-width variants (`max-md:`), media features (`print:`, `motion-safe:`,
`contrast-more:`), and arbitrary breakpoints (`min-width(800px):`,
`max-width(...)`); `modifiers.ts` defines them all.

Custom properties work as literals too: `--flow_margin:0` sets a contextual
hook (`style_hooks.ts`) from markup. **Knobs and the tokens derived from
them resolve on `:root`**, so setting one on an element (`--space_scale:0.8`)
changes nothing below it, though a color knob on a `.dark` or `.light`
section does work. A role or token a rule reads directly (`--border_color`,
`--input_height`) works on an element as a hook does, except where a rule on
the reading element sets it.

## Variable naming

Definitions are in `variables.ts`, variants in `variable_data.ts`.

- Palette hues `a`-`j`, glossed by color and default intent: `a` (blue ·
  accent), `b` (green · positive), `c` (red · negative), `d` (purple), `e`
  (yellow), `f` (brown · neutral), `g` (pink), `h` (orange · caution), `i`
  (cyan · info), `j` (teal).
- Intent knobs alias meaning over the letters: `--hue_accent`,
  `--hue_neutral` (all surfaces, text, and borders; its scales are `shade_*`
  and `text_*`), `--hue_positive`/`_negative`/`_caution`/`_info`. Each
  derives a full stop scale (`--accent_00` to `--accent_100`) with token
  classes. **The intents are a closed set**: another meaning takes a palette
  letter, since a custom intent would have no hue knob.
- Curve knobs drive the color: `--chroma_scale`, per-scheme lightness ramps,
  and a chroma curve, with each palette and intent stop's chroma clamped in
  the CSS to what every hue holds in sRGB, so rotated and monochrome palettes
  stay in gamut unless a chroma multiplier goes above 1. `--neutral_chroma`
  isn't clamped: at the default ramps some hues clip from about 0.08, and
  sooner with more contrast or a moved lightness ramp. `gate_theme` reports
  it for the shade and text stops, not for the more strongly tinted borders,
  which clip first.
- **Contrast floors** in the CSS hold `text_50` and stop 60 of every hue
  readable on a theme's ground, within the limits `CONTRAST_FLOORS` lists.
  **One contrast knob**, `--contrast`, moves the ground toward an end and
  bends the neutral curves; the effective contrast is the larger of it and
  the OS preference (`prefers-contrast: more`), so no theme silences the OS.
  The high-contrast modifier sets the knob, last-wins
  (`themes/high_contrast.ts`).
- Stops run `00` (nearest the background) to `100`. **`_60` is the
  text-safe stop**: links, chip labels, and selected-button fills use it;
  the `.palette_X` button label is `_70`, holding AA on its tinted fills.
  `gate_theme` measures these.
- **Tone classes**: `.palette_a`…`.palette_j` put a hue in effect, and
  `.intent_accent` and the other intents a meaning, as the `--tone_NN`
  stops; each component reads the stops it needs, so the element picks the
  stop (`tone_stops`). A `.palette_X` colors buttons and chips only. An
  `.intent_X` also colors the text of any other element at stop 60, except
  form fields and a disabled label.
- Form and scale knobs (`--radius_scale`, `--space_scale`,
  `--font_size_scale`, `--type_scale_ratio`, ...) derive into token
  defaults, so one move reshapes a family while tokens stay pinnable;
  `knobs.ts` catalogs them.
- `ink_*`/`paper_*` are scheme-aware alpha overlays toward the text and the
  ground; `darken_*`/`lighten_*` don't swap; `text_*` and `shade_*` are
  opaque scales with `_min`/`_max` extremes.

**Size variants:** Core pattern is `xs` → `sm` → `md` → `lg` → `xl`, with
extended ranges varying by family:

- Spaces: `xs5`...`xs` → `sm` → `md` → `lg` → `xl`...`xl15`
- Font sizes: `xs` → `sm` → `md` → `lg` → `xl`...`xl9`
- Icon sizes: `xs` → `sm` → `md` → `lg` → `xl`...`xl3`
- Border radii: `xs3`...`xs` → `sm` → `md` → `lg` → `xl`
- Distances, shadows, line heights: `xs` → `sm` → `md` → `lg` → `xl`

## Usage

### Bundled mode (default)

Generated CSS includes only the theme variables, base styles, and utility classes
your code uses:

**Vite (SvelteKit/Svelte/React/Preact/Solid):**

```ts
// vite.config.ts
import { vite_plugin_fuz_css } from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';
export default defineConfig({ plugins: [vite_plugin_fuz_css()] });

// main.ts (or your SvelteKit root layout)
import 'virtual:fuz.css';
```

For TypeScript consumers, declare the module's type once, in a dedicated
declaration file such as `src/fuz_css.d.ts` (not a SvelteKit `app.d.ts`,
which is a module):

```ts
declare module 'virtual:fuz.css';
```

### Utility-only mode

For projects that import fuz_css's stylesheets themselves, set
`imported: 'all'` in the plugin options, then import package CSS separately
(`@fuzdev/fuz_css/style.css` and `theme.css` include everything);
`imported: 'base'` or `'theme'` imports one and bundles the other. `null`
for `base_css` or `variables` means none of that layer, not an import.

### Customization

The options reached for most: `additional_classes`/`_elements`/`_variables`
(the last two take `'all'`), their `exclude_*` twins, `theme` and its
`theme_waivers`, and the four with a default set, `base_css`, `variables`,
`class_definitions`, and `class_interpreters`, which share one merge rule: a
value adds to the defaults (an appended stylesheet, the app's own variables, a
record merged over the definitions, interpreters run ahead of the literal
one), a callback derives the whole set from a copy, and `null` omits it. Some
combinations that leave an option without effect throw at creation, such as
`base_css` with `imported: 'base'`, or `theme` with `variables: null`. Every
diagnostic carries a `code` from the closed `DiagnosticCode` union
(`diagnostics.ts`), dispatched by `on_error`/`on_warning`.
`src/lib/css_plugin_options.ts` has the full set and their contracts.

## Docs

./src/routes/docs/ has a page per topic; see
[tomes.ts](src/routes/docs/tomes.ts) for structure.

## File organization

### Library - ./src/lib/

Every module ships (wildcard `exports`). The generator pipeline's modules
are module-level `@internal`, except the Vite plugin, its options,
`modifiers.ts`, the diagnostic types, the file filter, and the class
registries consumers spread.

**Variables and themes** (public, but for `ramps.ts`, `theme_resolver.ts`,
`variable_registration.ts`, and `scheme_adaptive_variables.ts`, which are
`@internal`):

- `variables.ts` - `default_variables`, every style variable
- `variable.ts` - the `StyleVariable` and `Theme` schemas
- `variable_data.ts` - variant lists, value tables, tone classes
- `variable_registration.ts` - `@property` rules for the private numbers
- `ramps.ts` - the derived color system and its numeric twin
- `wcag.ts` - WCAG luminance and contrast
- `theme.ts` - theme rendering, cascade layers, `compose_themes`, color
  scheme preferences
- `css_containment.ts` - keeps untrusted theme text inside its declaration
- `theme_stance.ts` - `resolve_theme_stance`, the scheme mirror
- `scheme_adaptive_variables.ts` - generated twin of the dual-slot defaults
- `themes.ts` - `default_themes`, the curated registry, the default first
- `exemplar_themes.ts` - `exemplar_themes`, the shipped themes outside the registry
- `themes/` - one module per theme: each exemplar leads with one channel,
  quiets the rest, and is named for the artifact that already looks that
  way; the `high_contrast_theme` modifier too, composed over any theme with
  `compose_themes` rather than picked
- `shadow_css.ts` - `render_shadow_css`, a leaf for theme shadows
- `knobs.ts` - the theme knob catalog
- `style_hooks.ts` - the contextual hook catalog
- `theme_resolver.ts` - the string→number resolution core
- `theme_lint.ts` - `lint_theme`
- `theme_gates.ts` - `gate_theme`, the accessibility gates
- `theme_compile.ts` - `compile_theme`
- `theme.gen.css.ts`, `scheme_adaptive_variables.gen.ts` - generators

**CSS extraction:**

- `css_class_extractor.ts` - AST-based class extraction
- `file_filter.ts` - `FileFilter` and the default filter
- `diagnostics.ts` - diagnostic types, codes, and dispatch

**CSS generation:**

- `vite_plugin_fuz_css.ts` - the Vite plugin and its dev side
- `vite_plugin_fuz_css_build.ts` - the build passes
- `css_extraction_state.ts` - per-file extraction state
- `css_placeholder_splice.ts` - the build placeholder and fallback splice
- `css_generator.ts` - the generator core
- `generate_css.ts` - the generate → resolve → bundle pipeline
- `bundled_resources.ts` - the style-rule index and variable graph
- `extract_file_cached.ts` - cache-aware single-file extraction
- `css_plugin_options.ts` - the generator options
- `css_cache.ts` - the extraction cache
- `ci.ts` - CI detection
- `css_bundled_resolution.ts` - bundled CSS resolution
- `variable_graph.ts` - variable dependency graph
- `theme_bake.ts` - the theme bake, a build-time theme compiled and overlaid
- `css_variable_utils.ts` - CSS variable extraction helpers
- `style_rule_parser.ts` - base stylesheet index for tree-shaking
- `css_class_generation.ts` - `generate_classes_css`, emission order
- `css_class_definitions.ts` - the class registry and definition types
- `css_classes.ts` - per-file extracted classes
- `css_class_generators.ts` - token class templates
- `css_class_composites.ts` - composite classes
- `css_class_keywords.ts` - keyword classes
- `css_class_resolution.ts` - class resolution and cycle detection
- `css_class_interpreters.ts` - the CSS-literal interpreter
- `css_ruleset_parser.ts` - ruleset parsing and `modify_ruleset`
- `css_literal.ts` - CSS-literal parser and validator
- `modifiers.ts` - modifier definitions
- `deps.ts`, `deps_defaults.ts` - filesystem deps for injection
- `example_class_utilities.ts` - a fixture the example apps import

`style.css` (the reset and element defaults) and `theme.css` (the generated
base theme) ship whole for utility-only mode or direct import.

### Docs site - ./src/routes/

The home page's opening text,
[Introduction.svelte](src/routes/Introduction.svelte), also opens the docs,
and README.md says the same, so change them together. The themes docs page
hosts an inline theme editor (`ThemeEditor.svelte` and
`theme_editor_state.svelte.ts`, marked `TODO upstream to fuz_ui`).
`vite.config.ts` declares the docs site's own generator inputs (a
`docs_classes` list plus `additional_variables: 'all'` and
`additional_elements: 'all'`), which lets the docs build class and variable
names dynamically without `@fuz-classes` hints. It also aliases
`@fuzdev/fuz_css/` onto `src/lib/`, so the installed fuz_ui runs against this
source, and `gro build` fails when it imports an export removed here.

### Examples - ./examples/

Vite plugin examples for Svelte, React, Preact, and Solid. Each demonstrates
token, composite, and literal classes with modifiers.

**Important:** All the example App files must be kept in sync. When updating one,
update all others with equivalent changes.

### Tests - ./src/test/

- Tests split by aspect with dot-separated names
  (`css_class_extractor.jsx.test.ts`).
- Component tests (with `*Harness.svelte` context harnesses) and
  `styles.states.test.ts` run in jsdom through a per-file
  `@vitest-environment jsdom` pragma; other suites stay in node.
- The theme suites discover the shipped themes by glob
  (`theme_test_helpers.ts`), so a new module under `themes/` is linted and
  gated without being listed.
- The JSON fixtures in `src/test/fixtures/` are generated, each by its
  `.gen.json.ts` beside it.
- `vite_plugin_examples.test.ts` is opt-in with `FUZ_CSS_EXAMPLE_TESTS=1`
  (CI sets it); it runs `npm install`, so it runs on the Node gro.
- `CI=true` flips `on_error` to `throw`, so a CI run can fail where a local
  one logs.

## Known limitations

- **Static extraction only** - Runtime dynamic classes (`document.createElement`,
  `innerHTML`) won't be detected. Use `additional_classes` option as workaround.
- **No animation utilities** - Animation class generation not yet supported
- **Button composites incomplete** - Some button variant classes are work in
  progress
- **Browser floor, no fallbacks** - the shipped CSS needs Chrome or Edge
  120 (set by `pow()`), Firefox 121 (set by `:has()`, which the label
  states that follow their control read), or Safari 16.2, and Safari 16.4
  for responsive modifiers, which emit media range syntax. The composites'
  forced-colors rules are nested CSS, which a browser without nesting
  skips - none of those has a forced-colors mode
- **Unfinished areas flagged in the docs** - forms (checkboxes
  will likely become toggles), table cell padding that doesn't yet respond to
  size composites, size composites leaving prose and headings unscaled, the
  shadows system, opaque border classes, and variable names that may still
  change; the elements page also notes table styles are still basic

## Project standards

- TypeScript strict mode
- Svelte 5 with runes API (for docs site)
- tsv (`gro format`) with tabs, 100 char width
- Node >= 24.14
- Tests in `src/test/` (not co-located)

## Related projects

- [`fuz_ui`](../fuz_ui/CLAUDE.md) - UI components built on fuz_css
- [`fuz_util`](../fuz_util/CLAUDE.md) - utility functions (no CSS dependency)
- [`fuz_template`](../fuz_template/CLAUDE.md) - starter template using fuz_css
- [`fuz_blog`](../fuz_blog/CLAUDE.md) - blog template using fuz_css
