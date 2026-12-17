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
- fuz_util (@fuzdev/fuz_util) - utility functions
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

### Styling philosophy

**Default element styling is the baseline - reach past it only with a
reason.** fuz_css styles semantic HTML out of the box, so most content needs
no classes: headings are tiered, form controls share sizing and focus states,
and block elements (`p`, `ul`, `ol`, `table`, `aside`, `blockquote`, `pre`,
`fieldset`, …) get vertical rhythm automatically from the **flow-margin**
system - each gets `margin-bottom: var(--flow_margin, var(--space_lg))` unless
`:last-child` or `.unstyled` (headings and `section` take multiples of it,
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
   (tables, `small`) have no opt-out. Focus shows as an
   outline ring alone, on `:focus-visible`; ARIA state attributes style the
   elements they belong to (`button[aria-pressed]` as selected, `a[aria-current]`
   as the selected link, `aria-disabled` as disabled but still focusable,
   `aria-invalid` on controls as negative), and forced colors restate the
   background-only states in system colors - selection as a `Highlight` border
   and inner outline, a double `Highlight` ring when focused, a focus ring
   alone in `CanvasText` (links, controls, the composites), never
   `forced-color-adjust: none` - the composites inside their own rules, as
   nested `@media`.
2. **Style variables** - Design tokens as CSS custom properties that enable
   customization and runtime theming. Each variable has a `base` value, which
   applies in both color-schemes, and/or a `dark` value that replaces it in
   the dark scheme.

### 3-layer architecture

1. **Base styles** - Reset stylesheet with semantic defaults
2. **Theme variables** - Style variables as CSS custom properties
3. **Utility classes** - Generated per-project, only includes used classes

In bundled mode (`virtual:fuz.css`), all three layers are
combined and only used content is included. In utility-only mode, import
`style.css` and `theme.css` from the package separately (full content).

### Style variables as source of truth

- TypeScript objects in [variables.ts](src/lib/variables.ts) define all design
  tokens
- Each variable can have `base` and/or `dark` values - `base` renders on
  `:root` and applies in both schemes, `dark` replaces it in the dark scheme
- Light/dark are color-schemes _within_ a theme, not separate themes. The
  dark scheme renders under `:root.dark` and again under
  `prefers-color-scheme: dark` for a root naming no scheme, so plain CSS
  follows the OS without JS
- `.dark` and `.light` on any other element make a section in that scheme
  (`COLOR_SCHEME_SECTIONS` in `theme.ts`): `render_scheme_section_css` in
  `variable_graph.ts` declares the scheme-adaptive variables on it again with
  everything that depends on them, and a `style.css` rule restates the ground,
  text, and the rest of what `:root` paints. Only those are declared, so a hue or
  chroma scale a page sets inherits, and setting one on the section re-derives
  its colors and contrast floors. A variable an app sets on `:root` in its own
  CSS doesn't reach a section if it depends on the scheme or the theme sets it
  too, while a theme's does, since
  `render_theme_style` renders on sections too (its `sections` option, which
  `theme.css` turns off for the defaults). The bundled CSS carries a scheme's
  section block only when that class is detected or every base style is
  included. The `dark:`/`light:` modifiers follow the root alone
- [`render_theme_style()`](src/lib/theme.ts) generates CSS into the
  `fuz.theme` cascade layer (defaults live in `fuz.base`, component
  libraries' overridable defaults in `fuz.components` above them (fuz_css
  ships none), OS user-preference mappings like `prefers-contrast` and
  `forced-colors` in `fuz.preferences` above those, generated utility
  classes in `fuz.utilities`; consumers' unlayered styles beat
  everything except the two `!important` declarations in layers - the
  `prefers-reduced-motion` mapping, so a theme's durations can't re-enable
  motion, and `[hidden]`)
- A theme applies either at build time (the Vite plugin's `theme` option, baked
  into the bundled CSS, no JS shipped) or at runtime (fuz_ui's `ThemeRoot`
  renders it to a `<style>` element). They compose - the baked theme's
  overlay renders into the `fuz.theme.baked` sublayer, which a runtime
  theme's direct `fuz.theme` styles outrank whatever the specificity
- Color values are derived: curve knobs → ramp stops → color stops, computed
  in pure CSS (`calc()`/`pow()`/`oklch()`); the fitted knob constants and CSS
  emitters live in [ramps.ts](src/lib/ramps.ts) with design-time gamut and
  contrast gates on `@fuzdev/fuz_util/oklch.ts` and [wcag.ts](src/lib/wcag.ts)
- The variable tiers: the knob catalog, color stops, role variables, and
  tokens are what a theme sets; between them sit internal intermediates
  spelled with a leading underscore - the ramp stops
  (`--_palette_lightness_30`, `--_chroma_shape_50`, `--_palette_chroma_50`,
  from the `to_*_name` helpers in `ramps.ts`), the clamped ground tint
  `--_shade_ground_chroma`, the contrast intermediates (`--_contrast`,
  `--_contrast_ground_end`, `--_shade_lightness_00`,
  `--_shade_lightness_curve`, `--_text_lightness_curve`), and the floor
  intermediates (`--_surface_luminance_raised`/`_nested`,
  `--_text_lightness_bound`, `--_palette_lightness_bound`) - plus one private
  input, `--_contrast_preference`, which only `style.css`'s
  `prefers-contrast` mapping sets. `STYLE_VARIABLE_NAME_MATCHER`
  rejects the spelling, so `parse_theme`/`validate_theme` refuse a theme that
  sets one, `render_theme_style` drops one from a theme's variables, and the
  resolver ignores one there; `default_variables` declares them without
  passing through the schema. They're all numbers, and the generated CSS and
  `theme.css` register each with `@property`
  ([variable_registration.ts](src/lib/variable_registration.ts)), so one
  computes once instead of substituting its whole `calc()` into every color
  that reads it
- Derived data stays out of the wire `Theme`: a theme is only what was
  authored (`name`, `summary`, `scheme`, `variables`), and what it implies
  travels beside it as `ThemeDerived` (`theme.ts`) - the stance's
  `scheme_mirror` from `resolve_theme_stance`, which may carry internal
  names. `ResolvedTheme` wraps a theme with its derived data, and
  `render_theme_style(r.theme, r)` renders mirror → variables, the mirror
  only under a stance and minus any name the theme sets. Persisted or shared
  themes therefore never carry stale derived values - they're recomputed
  where the theme renders
- [theme_check.ts](src/lib/theme_check.ts) turns those design-time gates into
  a theme API: `validate_theme` ([theme_validate.ts](src/lib/theme_validate.ts))
  lints a theme's shape, `check_theme` runs the
  gamut/monotonicity/contrast gates against an arbitrary theme (resolving its
  bindings back to numbers, following the role variables the default styles
  paint through - `text_color`, `link_color`, `border_color`, and the rest of
  `theme_gate_role_names` - and reporting any gate input it can't evaluate as
  `unchecked` rather than passing it unread - its report's `passed` and
  `complete` answer the two apart), and `compile_theme`
  ([theme_compile.ts](src/lib/theme_compile.ts)) returns a `CompiledTheme`
  (the input theme, its mirror, the gate report, and the lint) - all three
  over the string→number resolution core in
  [theme_resolver.ts](src/lib/theme_resolver.ts)

### Smart utility class generation

The generator is the **Vite plugin**,
[vite_plugin_fuz_css.ts](src/lib/vite_plugin_fuz_css.ts), which uses
AST-based extraction and per-file caching and exposes the generated CSS as
`virtual:fuz.css` with HMR. It works across
SvelteKit/Svelte/React/Preact/Solid and needs no committed output file.
In dev it pre-scans project sources and the root `index.html` at server
startup (see `prescan`) so the first served CSS is complete, keeps those
files current from the watcher, and extracts everything else as the dev
server transforms it - keyed by file path with Vite's `?v=`/`?t=`
cache-busters dropped, and a pre-bundled dependency through the source
files its sourcemap lists (or as its bundled chunk when those can't be
read). A client can't take a hot update before the
virtual module has evaluated, so CSS that changes while a page is loading
is delivered by a handshake: each client reports the module code it
evaluated, and the server pushes that client an update when a refetch
would give it different code, once per reported code (no report is
added when `server.ws` or `server.hmr` is off). A change invalidates
each served variant in every dev environment's module graph - the
`?inline` one SvelteKit inlines into SSR'd `<head>` lives in a server
environment - while the push and the handshake ride the client
environment's hot channel. In build the virtual module is a
placeholder rule until every transform has run: `renderChunk` runs the
generated CSS through Vite's CSS pipeline (`preprocessCSS`) and restates
the module's text with it before Vite renders the stylesheet, so the
generated CSS is minified and post-processed like the rest, the
stylesheet is named from its content, and it sits where import order put
the module - for code-split and single-stylesheet builds alike. If that
restatement can't run, `generateBundle` splices the CSS in at the
placeholder's position instead, unprocessed, with a warning. Each
build environment's CSS comes from the modules in its own graph, so a
client build never carries an SSR-only class, and a watch rebuild drops
a deleted file's. The build's passes and the dev handshake need
different places in the plugin order, so `vite_plugin_fuz_css()` returns
several plugin objects (pass the array to `plugins` as is), and the
plugin needs Vite 6 or later.

It renders through a generator core (`css_generator.ts`: option defaults,
resources, and a diagnostic dispatch that logs a persisting diagnostic once
rather than on every re-render) over the `generate_css` pipeline (generate →
resolve → bundle), the seam another integration would plug into, and outputs
only CSS for classes actually used. Supports Svelte 5.16+
class syntax, JSX `className`, clsx/cn calls, and `// @fuz-classes` comment
hints.

**Comment hints for static extraction:** The AST extractor cannot detect dynamic
class names or elements. Use comment hints to explicitly include them:

- `// @fuz-classes box row p_md` - Classes to include
- `// @fuz-elements button input` - Elements to include base styles for
- `// @fuz-variables shade_40 text_50` - CSS variables to include in theme

Each produces an **error** if the specified item can't be resolved, helping catch
typos early. A hinted class resolves to a class definition or interpreter
or, when base styles are bundled, to the top-level base rules that name it
outside `:not()` (`selected`, `palette_a`, a custom `base_css` class), which
the hint then ships; in utility-only mode a base-only class errors, since the generator emits no base
styles for it. Implicitly detected classes that can't be resolved don't fail
on their shape: a plain name nothing defines is skipped silently, and one
shaped like a literal or a modified class (`hover:bg-blue-500`, `md:flex`) logs
a warning, since it may belong to another CSS framework - as does a literal
whose value could end its declaration (an unclosed quote or bracket), which
is an error when the class is hinted or listed. A literal the interpreter
finds broken (an unclosed `max-width(` breakpoint) is still an error.

**CSS variable detection:** Variables are detected via simple regex scan of
`var(--name` patterns in source files. Only theme variables are included;
unknown variables are silently ignored. This catches usage in component props
like `size="var(--icon_size_xs)"` that AST-based extraction would miss.
CSS files pass the default filter too, for their variable references only
(no class or element extraction, no cache entry) - so a dependency's
stylesheet, like a syntax theme reading palette variables, keeps them in
bundled mode. The plugin skips its own output, the virtual module.

See the `VitePluginFuzCssOptions` type for configuration.

### Four class types

- **Token classes** - Map to style variables: `p_md`, `color_a_50`,
  `positive_50`, `gap_lg`. Palette-letter classes are property-first and the
  letter alone implies the palette: `color_a_50`, `bg_a_50`, `border_a_50`,
  and `outline_a_50` apply the `--palette_a_NN` stops to their named property
  and `shadow_a_50` sets the contextual `--shadow_color` (`border_color_50` is
  the letterless alpha ramp, `outline_shade_50` the opaque shade one). A bare
  intent or neutral scale class applies its family's dominant use
  (`positive_50`/`text_70` set text color, `shade_50` sets background) with
  `bg_` twins (`bg_positive_50`), and the intents mirror the palette's
  other families too (`border_positive_50`, `outline_accent_60`,
  `shadow_negative_40`). The adaptive alpha overlays
  (`--ink_*`, a wash toward the text color, and `--paper_*`, toward the
  ground) are variables only, reached via literals
  (`background-color:var(--ink_10)`) - `bg_` classes are always opaque
- **Composite classes** - Multi-property shortcuts: `box`, `column`, `row`,
  `row_wrap` (a `row` that wraps), `ellipsis`, `sr_only` (visually hidden,
  still read by assistive technology), `selectable`, `clickable`, `pane`,
  `panel`, the size composites `sized_xs`/`sized_sm`/`sized_md`/`sized_lg`/
  `sized_xl` (uniform step offsets from the `sized_md` default; `sized_md`
  doubles as a cascade reset; they scale controls and spacing via
  `--flow_margin` - headings and prose keep their font sizes, while a bare
  `.heading` reads the current `--font_size`, so a composite or a
  `--font_size` literal tiers it),
  `mb_flow`/`mt_flow` (flow-aware margins), `icon_button`, `plain`,
  `menuitem` (its children are `menuitem_content`, `menuitem_icon`, and
  `menuitem_title`, classes of their own), `chevron`, `chip`. The
  single-property shortcuts among them (`mb_flow`, `mt_flow`) order with
  the token classes, outside the composites sublayer
- **Keyword classes** - [css_class_keywords.ts](src/lib/css_class_keywords.ts):
  a CSS value keyword that names its property alone, as a bare class setting
  that one declaration (`flex` is `display: flex`). "The CSS spec is the
  namespace": a keyword shared across properties (`center`, `none`) stays a
  literal, and hyphens mean CSS's own words (`inline-flex`) while multi-word
  names fuz_css coins join with underscores. The slate: display `flex`, `inline-flex`, `grid`,
  `inline-grid`, `inline-block`, `block`, `flow-root`; position `relative`,
  `absolute`, `fixed`, `sticky`; `uppercase`, `lowercase`, `capitalize`;
  `italic`, `oblique`; `bold`, `bolder`, `lighter`; the
  `text-decoration-line` longhand's `underline`, `overline`, `line-through`;
  and image-rendering `pixelated` (not `crisp-edges`, which needn't be
  nearest-neighbor).
  Plus `hidden` (`display: none`, mirroring the attribute, for
  `max-md:hidden`/`print:hidden` - the `[hidden]` attribute still beats every
  class), the one definition flagged `late`. `row`/`column`/`box` stay
  composites, so `hidden md:row` stays hidden at every width (an unmodified
  single-purpose class beats a modified composite) - the docs teach
  `max-md:hidden row`. Tailwind-only names (`items-center`) still generate
  nothing, silently
- **Literal classes** - CSS `property:value` syntax: `display:flex`, `opacity:50%`

**A class name earns its place** by exactly one of: the keyword gate (a
spec-unique value keyword - `flex`, `sticky`), bundling declarations
(`ellipsis`, `row`), being token-backed (`p_md`, `mb_flow`), or completing a
token family's steps (`m_0`, `mx_auto`). A single non-token declaration never
gets a coined name - the literal is the shorthand (`width:100%`,
`text-align:center`, `flex:1`, `white-space:nowrap`), so a registry entry
that fits none of the four is a bug. The one fuz-coined name outside them is
`hidden`, which mirrors the HTML attribute so modifiers can reach it
(`max-md:hidden`).

All class types support modifiers: responsive (`md:`), state (`hover:`),
color-scheme (`dark:`), pseudo-element (`before:`). The generator strips them
from a class name before resolving the base - a static definition or what an
interpreter returns - so interpreted classes get them too.

### Emission order

`generate_classes_css` resolves each class to a structured rule (definition +
modifiers) and derives the order from that structure rather than from what
the names say (the code-unit name is only the last tie-break, deciding between
interpreted classes of equal rank): composites render in the
`fuz.utilities.composites` sublayer beneath every single-purpose class
(`composite: true`, the default for rulesets and `composes`), and within
each tier rules sort by color scheme, then media
query (`min-width` ascending, `max-width` descending, feature queries last),
then property rank (shorthands before longhands, `to_property_rank`;
definition order for composites), then state order (LVFHA, then
`disabled`/`enabled` after `target`; every other state sorts with `link`,
so hover, focus, and active still show on it), then the
`late` flag (`CssClassDefinitionBase.late`: a flagged single-purpose class
sorts after the rules it ties with, literals included - `hidden`, so
`display:flex hidden` hides while `hidden md:flex` still shows at `md`),
then registry order (literals and other interpreted classes after static
ones, so a token or literal wins a tie with `mb_flow`). Rules sharing a media query render
in one block. `dark:`/`light:` wrap the root selector in
`:where()`, adding no specificity, and render twice - under the root class
and under `prefers-color-scheme` for a root naming no scheme
(`render_color_scheme_rules` in `theme.ts`, which the theme and variable
renderers share).

### CSS-literal syntax

Literal classes use `property:value` syntax that maps 1:1 to CSS:

- `display:flex` → `display: flex;`
- `hover:opacity:80%` → `:hover { opacity: 80%; }`
- `md:dark:hover:opacity:80%` → media query, color-scheme prefix, and state

Modifier ordering is `[media:][ancestor:][state...:][pseudo-element:]property:value`.
Space encoding uses `~` for multi-value properties (`margin:0~auto`). Arbitrary
breakpoints via `min-width(800px):` and `max-width(600px):` take a length or a
`calc()`/`clamp()`/`min()`/`max()` of lengths, and `nth-child(...)` and its
siblings take An+B - any other argument isn't a modifier. Built-in max-width
variants (`max-sm:`, `max-md:`, etc.) and media feature queries (`print:`,
`motion-safe:`, `contrast-more:`, etc.) are also available.

Custom properties work as literals too - `--flow_margin:0`, `--button_shadow:none`
set the property on the element straight from markup, which is how a consumer
reaches a contextual base hook (cataloged in `style_hooks.ts`) without a
dedicated token class. The knobs and the tokens derived from them resolve on
`:root`, so setting one on an element (`--space_scale:0.8`) changes nothing
below it - knobs belong in a theme, hooks on elements. The exception is a
color knob on a `.dark` or `.light` section, which re-derives there.

## Variable naming

See [variables.ts](src/lib/variables.ts) for definitions,
[variable_data.ts](src/lib/variable_data.ts) for size/palette/intent variants.

**Colors (OKLCH, derived):**

- Palette hues `a`-`j`, glossed by color + default intent binding
  (`palette_glosses` in `variable_data.ts`): `a` (blue · accent), `b`
  (green · positive), `c` (red · negative), `d` (purple), `e` (yellow), `f`
  (brown · neutral), `g` (pink), `h` (orange · caution), `i` (cyan · info),
  `j` (teal)
- Semantic intent knobs alias meaning over the letters: `--hue_accent`
  (links/focus/selection/selected), `--hue_neutral` + `--neutral_chroma`
  (all surfaces/text/borders/shadows - the neutral is an intent whose scales
  are `shade_*`/`text_*`; the chroma shape is 0 at the ends, so the page
  ground `shade_00` is untinted unless `--shade_chroma_00` tints it, and that
  tint fades over the near-ground shade stops - whole at 00, gone by 50 - so the
  surfaces raised off a tinted page keep its cast; the stops read it through
  the private `--_shade_ground_chroma`, held to sRGB at the ground's
  lightness at both ends, worst hue, so a tint the ground can't carry clamps
  rather than clips),
  `--hue_positive`/`--hue_negative`/
  `--hue_caution`/`--hue_info`; each intent derives the full stop scale
  through the shared ramps (`--accent_00`–`--accent_100`, same for the
  others) with matching text/background token classes (`.positive_50`,
  `.bg_caution_10`)
- Curve knobs drive everything: `--chroma_scale` (0 collapses the palette
  to grayscale → >1 vivid; the neutral scales ride `--neutral_chroma`
  instead), per-scheme lightness
  ramps (`--palette_lightness_00`/`_100`/`_curve`, same trio for `shade_`
  and `text_`), and the chroma curve (`--chroma_curve`, shared with the
  neutral scales, over the palette's `--palette_chroma_min`/`_max`) clamped
  in the CSS itself to the chroma every hue holds in sRGB at the stop's own
  lightness, `min(request, 0.46 * (1 - L), 0.169 * L)` (`gamut_chroma`,
  `GAMUT_CHROMA_SLOPES`, shared with the ground tint). So rotated,
  monochrome, and lightness-moved themes stay in gamut with nothing
  recomputed, baked or at runtime; only a chroma multiplier above 1 leaves
  it, which is also how a one-hue theme takes the headroom its hue has
- Contrast floors hold text readable in the CSS on any ground
  (`CONTRAST_FLOORS` in `ramps.ts`): `text_50` at 4.5:1 on the hardest single
  surface (of `shade_10` and an `ink_10` wash over the page), rising to 7 at
  `HIGH_CONTRAST`, and stop 60 of every hue at 4.5 there, rising to 6, plus
  4.5 on a surface inside a surface. The floored stop is the stronger of its
  ramp and a bound solved from the surface's luminance, and the stops past it
  rescale to the far end. The bound is proven over hues rather than tuned:
  luminance is `lightness^3` times a factor the gamut clamp keeps within
  `HUE_LUMINANCE`. Colored text stops at 6 because the ratio costs the chroma
  that tells hues apart. Outside the promise, so still gated: a chroma
  multiplier above 1, a stop a theme sets directly, and its own `panel_fill`.
  The default text curves clear the floor on the base theme's ground, so the
  floor only moves other themes
- One contrast knob over the neutral ramps: `--contrast` (0 to 1, default 0)
  moves the shade ground that fraction of the way from its
  `--shade_lightness_00` toward a per-scheme end (1 in light, 0.1 in dark,
  clamped to the ground, so a ground already past it stays put) and bends
  the shade and text curves (`curve * (1 - bend * c)`, `CONTRAST_CURVE_BEND`:
  0.66 for text, 0.33 for shade so raised surfaces stay near the ground),
  through the private
  `--_shade_lightness_00`/`--_shade_lightness_curve`/`--_text_lightness_curve`
  the stops read in place of the knobs; the palette's knobs and the text endpoints
  stay the theme's, and the contrast floors rise. The control border role's default is the one derived
  role: `shade_30` mixed in oklab toward `shade_50` by
  `min(1, 0.25 + 1.5 * --_contrast)` (`BORDER_CONTRAST_STOPS`,
  `BORDER_CONTRAST_REST_SHARE`, `BORDER_CONTRAST_GAIN`, the gain derived so
  the share reaches 1 at `HIGH_CONTRAST`): a quarter of the way at no
  contrast, about 2:1 against the ground, and exactly `shade_50` from
  `HIGH_CONTRAST` up, so control borders clear 3:1 at high contrast, on the
  ground and on `shade_10`, while the surfaces stay calm; the other roles
  stay plain aliases. The effective contrast `--_contrast` is
  the larger of the knob and `--_contrast_preference`, which
  `prefers-contrast: more` sets in `fuz.preferences` to `HIGH_CONTRAST`
  (0.5, the value the high-contrast modifier gives the knob) - so the OS and
  the modifier agree, a theme can author a baseline the OS only raises, and
  no theme silences the OS, stanced themes included. Picking the modifier
  sets the knob, last-wins, replacing a theme's own `contrast`, a higher one
  included. The knob's safe range (`knobs.ts`) stops at 0.75: the gates
  hold past it in every theme but marquee, whose tinted text stops leave sRGB
  just above, but past 0.75 the ground is within a step of white or near-black, so the sunken
  input fill stops reading, a tinted ground loses its cast in light, and
  every theme's surfaces converge, for little more text contrast
- Per-slot chroma character: `--palette_a_chroma_scale`…`_j_` and intent
  twins (`--accent_chroma_scale`, …) multiply one slot's chroma under
  `--chroma_scale`; the brown slot `f` ships muted at 0.55 (brown is
  low-chroma orange). A hue binding shares only the angle - `validate_theme`
  warns when a bound letter's multiplier differs from the intent's twin
- Intensity stops: `palette_a_00` (nearest the background) through
  `palette_a_100`, with `_50` as the base (steps: 00, 05, 10, 20, 30, 40,
  50, 60, 70, 80, 90, 95, 100). `_60` is the text-safe stop: links, chip
  labels, and selected-button fills use it, along with the `.palette_X`
  button's border, ring, and fill tint. The `.palette_X` button label is
  `_70`, a step further, so it holds AA on each of its own tinted fills.
  `check_theme` gates the text among these at AA (`GATE_TONE_TEXT`), for
  the letters and the intents alike - the button label against
  its rest (8% alpha over `shade_00`), hover (16%, with the hovered label's
  10% mix toward `shade_max`), and active (24%) fills, a press by mouse
  (hovered label) and by keyboard (plain label) alike, and stop 60 on the
  surfaces text sits on above the page: `code`'s `ink_05`, the `ink_10` of
  panels, asides, and hovered rows, `shade_10`, and an `ink_10` over either
  of the last two. `text_50` is gated on the single ones. What an exemplar or composition knowingly gives up is
  declared as an exception in the theme_check tests. The intents are a closed
  set: a meaning fuz_css doesn't name takes a palette letter, since a custom
  intent would have no hue knob
- Tone classes: `.palette_a`…`.palette_j` put a hue in effect with no
  meaning, and `.intent_accent`/`_positive`/`_negative`/`_caution`/`_info`
  a meaning. Each puts its scale in effect as a tone, the `--tone_NN` stops,
  and each component reads the stops it needs, so the element picks the
  stop: a button 60 (fill, border, ring) and 70 (label) through one rule in
  `style.css`, a chip 10 and 60 in the `chip` composite, and an intent's text
  60 on any other element (`tone_class_names`, `tone_class_scale`,
  `tone_stops` in `variable_data.ts`; a drift test in `styles.test.ts`).
  Each component's tone rules set only its stops and ship with it: the
  button rules name `button`, and the chip composite sets its own, so a
  tone class built at runtime colors either and neither reads an ancestor's
  tones. A `.palette_X` colors buttons and chips only; an `.intent_X` also
  sets `color` (not `--text_color`, so fields and controls inside keep
  theirs) on any element but `input`, `textarea`, `select`, and a disabled
  label, which a computed intent name reaches only with a `@fuz-classes`
  hint. `check_theme` gates both kinds' text at `GATE_TONE_TEXT`
- Form/scale knobs derive into token defaults so one move reshapes a family
  while tokens stay pinnable: `--radius_scale` (border radii, floored at
  `--border_radius_min`; controls read `--control_radius`, the `sm` tier
  by default, so a theme rounds controls apart from panels), `--space_scale`
  (spaces), `--shadow_alpha_scale` (shadow alphas incl. button shadows),
  `--font_size_scale` (every font size, body text included - `body` reads
  `--font_size_md`), `--type_scale_ratio` (the font sizes above `md`, as
  `md * ratio^n`, so the knob moves the heading hierarchy without moving
  body text; the `sized_lg`/`sized_xl` composites step up the same ladder,
  so their font size follows it while `sized_xs`/`sized_sm` stay put), plus
  `--font_weight`, `--heading_font_weight` (a hook with per-tier fallbacks -
  setting it flattens the heading ladder), `--heading_font_family`,
  `--heading_letter_spacing` (heading tracking, `normal` by default, best
  set in em), and the `--background_image` decoration hook on `:root`
- Surface shadows are declared variables a theme can retarget:
  `--button_shadow`/`_hover`/`_active`, `--pane_shadow` (the floating
  `.pane`), and `--panel_shadow` (the embedded `.panel`, `none` by default);
  the `.panel` fill is `--panel_fill` (`--ink_10` by default).
  The composed defaults name their shadow colors outright, since a value
  declared on `:root` can't see a contextual `--shadow_color`, so a shadow
  color or alpha class alone doesn't tint them; a shadow shape class
  (`shadow_md`) on the element wins, because composites render in the
  `fuz.utilities.composites` sublayer beneath single-purpose classes. `.panel`
  declares `box-shadow`, so it resets the shadow of an element it is
  combined with (a `.pane`, a `button`)
- `--font_family` is the body font (default `var(--font_family_sans)`), kept
  apart from the three stacks (`--font_family_sans`/`_serif`/`_mono`) so
  retargeting the body doesn't make one of them mean something it isn't;
  headings still take `--heading_font_family`, so "one family everywhere" is
  two knobs by design
- `--border_style` is global, but buttons read `--button_border_style`
  (default `var(--border_style)`) and swap to `--button_border_style_active`
  while pressed - the raised/pressed pair `outset`/`inset` needs, and the
  only element with that affordance. A theme's contextual `--border_style`
  override doesn't reach buttons, since the derived default resolves at
  `:root`
- Micro-surface variables declared in `default_variables`: `--caret_color`
  (defaults to the accent), `--scrollbar_thumb_color`/
  `--scrollbar_track_color` (the thumb defaults into the shade scale, the
  track to transparent), `--backdrop_color`
  (the `dialog::backdrop` dim), `--outline_offset` (the border-to-focus-ring
  gap, default 1px); `--heading_font_weight` is the lone `var()`-fallback
  hook among the knobs (per-tier fallbacks, so no single default exists)
- [knobs.ts](src/lib/knobs.ts) is the typed knob catalog (`kind`, `axis`,
  `leverage`, `tier`, ranges) powering the themes docs page's inline editor
- `ink_*`/`paper_*` - color-scheme-aware alpha overlays toward the text color
  and the ground (swap in dark mode, use alpha for stacking)
- `darken_*`/`lighten_*` - color-scheme-agnostic (don't swap)
- `text_*` - opaque text colors (`text_00`–`text_100`, alpha avoided for
  performance). `text_min`/`text_max` for untinted extremes (pure black/white).
- `shade_*` - shade scale (`shade_00`–`shade_100`), plus `shade_min`/`shade_max`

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

The Vite plugin supports HMR - changes to source files automatically trigger
CSS regeneration during development. For TypeScript consumers, declare the
module's type once, in a dedicated declaration file such as
`src/fuz_css.d.ts` (not a SvelteKit `app.d.ts`, which is a module):

```ts
declare module 'virtual:fuz.css';
```

### Utility-only mode

For projects managing their own theme/base styles, set `base_css: null` and
`variables: null` in the plugin options, then import package CSS separately
(`@fuzdev/fuz_css/style.css` and `theme.css` include everything).

### Customization

Use `VitePluginFuzCssOptions` to customize:

- `base_css` - Custom base styles (a string) or callback to modify defaults.
  The contract is pass-through with shallow tree-shaking: any CSS the parser
  accepts (`parseCss` from `svelte/compiler`), which the generator places in
  `fuz.base`, a callback's additions included (so they sit below themes and
  utilities). Top-level style rules and top-level
  `@media`/`@supports`/`@container` rules tree-shake by the elements and
  classes they target (a conditional rule ships whole or not at all, and a
  rule with a selector the index can't match - one that can match an
  element carrying none of its names (names inside `:not()` don't count),
  or an escaped or non-ASCII name - always ships); every other at-rule ships as
  written; every `var()` in what ships is tracked at any nesting depth. The
  generator owns layering - only top-level `@layer fuz.base`/`fuz.preferences`
  blocks and the shipped order statement are recognized, as `style.css` uses
  them. A top-level `@charset` is the one construct left out
- `variables` - Custom theme variables (an array replacing the defaults) or
  callback to modify defaults; the set is the whole theme
- `theme` - A `Theme` baked into the generated CSS, overlaid onto
  `variables` last-wins by name. The static counterpart to fuz_ui's
  `ThemeRoot`: no runtime theme rendering, and the output stays tree-shaken
  because the overlay happens before the dependency graph is built. The
  bake derives the theme's data itself (`bake_theme` in
  `variable_graph.ts`, compiling with `compile_theme(theme, {variables})`) -
  from a `ResolvedTheme`, pass its `theme`. A stanced theme's mirror re-slots
  the configured `variables` rather than the defaults, the configured
  knob-tier values fold in beneath the theme for the gates, which report as
  warnings (`theme_gate_failed`, `theme_gate_unchecked`). `validate_theme`
  lints the contained theme, each issue a `theme_lint` diagnostic at its own
  level - an unknown variable or a malformed theme is an error
- `additional_classes` - Classes to always include (for dynamic names)
- `additional_elements` - Elements to always include, or `'all'` for all base styles
- `additional_variables` - Variables to always include, or `'all'` for all theme vars
- `exclude_classes` - Classes to exclude from output
- `exclude_elements` - Elements to exclude from base CSS
- `exclude_variables` - Variables to exclude from theme
- `class_definitions` / `class_interpreters` - Custom classes merged over the
  defaults (a record) and interpreters replacing them (an array). Both also
  take a callback over the defaults, as `base_css` and `variables` do, so
  `class_definitions: () => mine` uses only your own definitions
- `on_error` (`'log' | 'throw'`) / `on_warning` (`'log' | 'throw' | 'ignore'`) -
  diagnostic handling. Every diagnostic carries a `code` from the closed
  `DiagnosticCode` union (`diagnostics.ts`, one TSDoc line per code), named
  by what went wrong and led by its subject's family (`class_unresolved`,
  `class_property_unknown`, `element_unknown`, `variable_misspelled`,
  `theme_lint`, ...), and a generation diagnostic's `identifier` is its
  subject - a class, element, variable (bare, without `--`), or theme name,
  or the base-CSS construct; the formatted line reads `[code] subject:
  message`. Errors from the base stylesheet: `base_css_layer` (an
  `@layer` rule of the consumer's own, at any depth) and
  `base_css_unsupported_at_rule` (`@import`/`@namespace`, invalid inside a
  layer) name the construct and its line and never remove CSS - it ships as
  written - and `base_css_variables_undefined` fires when emitted base styles
  reference, with no fallback, a variable the defaults define that nothing
  defines: the configured `variables` lack it (`null`, `[]`, or a partial
  set), the referencing rule doesn't declare it, and no shipped
  top-level rule with a selector that is exactly `:root`, `:host`, `html`,
  `body`, or `*` does. A variable-free base and the
  consumer's own property names stay silent, as does a name listed in
  `exclude_variables` (`default_variables.map((v) => v.name)` pairs bundled
  base styles with a separately imported `theme.css`). Set both options to
  `null` for utility-only mode, or `additional_variables: 'all'` to bundle
  the full theme. Warnings flag excluding a variable that shipped styles
  still reference (`variable_excluded_referenced`), a cycle among theme
  variables' references (`variable_cycle`), a `var()` name close to a
  theme variable's (`variable_misspelled`), and a `theme` configured with
  `variables: null` (`theme_discarded`). The parse diagnostics ride the
  `StyleRuleIndex` (built once per generator) and `resolve_css` forwards
  them on every render, so they dispatch like any other; a `base_css` the
  parser rejects, or a callback returning a non-string, throws from
  `create_bundled_resources` with an error naming `base_css`
- `filter_file` - which files get extracted, called with the file id and
  the project root (the default filter includes node_modules deps and CSS
  files without a query, and judges test directories inside the project or
  the dependency's package)
- `cache_salt` - folded into the extraction cache key, for a change to an
  acorn plugin's options (the key already covers content, the plugins'
  source, and the installed fuz_css and parser versions)
- `prescan` (Vite plugin only) - dev-only eager source scan at server
  startup so the first served CSS is complete (`true` = `src` under the
  Vite root, `false` disables, or an array of directories; the root
  `index.html` is scanned whichever directories are given). Its TSDoc lists
  where dev and build extraction differ
- `cache_dir` - extraction cache location (default `.fuz/cache/css`),
  unused on CI, and read but not written in Vite's `test` mode (Vitest's
  default)

These are the common options - see
[css_plugin_options.ts](src/lib/css_plugin_options.ts) for the full set
(acorn plugins, and `deps`, an `@internal` test seam).

## Docs

./src/routes/docs/ has pages for: introduction, setup, api, examples,
semantic, themes, variables, classes, colors, shading, buttons, chips,
elements, forms, typography, borders, shadows, layout. See
[tomes.ts](src/routes/docs/tomes.ts) for structure.

## File organization

### Library - ./src/lib/

Every module ships (wildcard `exports`); the generator pipeline's modules
carry a module-level `@internal` - documented, importable, not stable API.

**Variables & themes:** all public.

- [variables.ts](src/lib/variables.ts) - All style variable definitions, as a
  single `default_variables` export; uniform families are loop-built from the
  variant lists and ramp emitters and spread into it in place
- [variable.ts](src/lib/variable.ts) - The `StyleVariable` and `Theme`
  fuz_schema schemas (with `ThemeScheme` and `parse_theme`), kept apart from
  `theme.ts` so the renderer stays free of the schema library; a theme's
  optional `summary` is the sentence pickers show beside its name
- [variable_data.ts](src/lib/variable_data.ts) - The variable vocabulary:
  size/color/border variant lists plus the fitted value tables their ladders
  step through (`FONT_SIZES`, `SPACE_SIZES`, `BORDER_RADII`, `DISTANCES`,
  `LINE_HEIGHTS`, `ICON_SIZES`, `DURATIONS`, `SHADOW_GEOMETRY`,
  `SHADOW_ALPHAS`, `OVERLAY_ALPHAS`), keyed by variant and unitless -
  `variables.ts` adds the unit and any `calc()` wrapper - the tone classes
  (`ToneClassName`, `tone_class_names`, `tone_class_scale`) and the
  `--tone_NN` stops the components read (`tone_stops`), and `ColorScheme`,
  the rendered scheme (`light` or `dark`) that stances, the gates, the
  mirror, and the `dark:`/`light:` modifiers share
- [variable_registration.ts](src/lib/variable_registration.ts) - `@internal`:
  the `@property` rules for the private ramp numbers, rendered into bundled
  CSS and `theme.css`
- [ramps.ts](src/lib/ramps.ts) - The derived color system: fitted knob
  constants, numeric evaluators, the CSS `calc()`/`oklch()` emitters, and
  the private intermediates' names
- [wcag.ts](src/lib/wcag.ts) - WCAG luminance/contrast (design-time + tests)
- [theme.ts](src/lib/theme.ts) - Theme rendering, cascade layers, the color
  scheme selectors (`COLOR_SCHEME_ROOTS`, `render_color_scheme_rules`),
  `compose_themes` (flatten + last-wins fragment composition - the
  hand-flatten precursor to `extends`), `overlay_style_variable` (the one
  slot merge `compose_themes` and the build-time overlay share: wholesale
  replacement, a dark-only overlay keeping the base slot beneath it),
  the `ColorSchemePreference` setting (`ColorScheme` or `auto`) with its
  `color_schemes` picker list (`Theme` lives in `variable.ts`, `ColorScheme`
  in `variable_data.ts`). A pure renderer:
  it holds no variable data, so mounting a theme costs ~2.5KB minified
  instead of the ~14KB `default_variables` adds. It renders what the theme
  carries plus the derived data in its options (`ThemeDerived`: the mirror
  only under a stance), pins `color-scheme` for a `scheme`
  stance, and is total over junk options as over a junk theme.
  `render_style_variables` renders a variable set that isn't a theme, internal
  names included - how `theme.css` renders the full defaults
- [css_containment.ts](src/lib/css_containment.ts) - Containment checks for
  text rendered verbatim into a stylesheet (`css_value_is_contained` and its
  comment and property-name twins). A theme may be untrusted data, so the
  `Theme` schema rejects a value that could end its own declaration or the
  `<style>` element, and `render_theme_style` drops one. The checks take
  `unknown` and fail non-strings, and the renderer is total over any JSON
  value - what isn't the type `Theme` declares is dropped, never thrown on.
  `parse_css_literal` runs literal class values and custom-property names
  through the same checks, while a modifier's argument is held to its own
  grammar in `modifiers.ts`.
  `escape_css_identifier` writes the renderer's `id` option into its
  selector, escaping punctuation by code point so `</style` can't form, and
  `contain_variable` keeps the slots of a variable a stylesheet can hold
  (the graph, the bake, and the compile fold share it)
- [theme_stance.ts](src/lib/theme_stance.ts) - `resolve_theme_stance`, which
  returns a `ResolvedTheme` carrying a single-scheme theme's `scheme_mirror`
  (the scheme-adaptive defaults re-slotted so its one appearance holds in
  both schemes), and `compute_scheme_mirror`, which computes the mirror
  from any variable set (the generated twin by default). Kept out of
  `theme.ts` so only consumers of a stanced theme pay for the data; the
  shipped stanced exemplars export their authored theme and resolve where
  they render
- [scheme_adaptive_variables.ts](src/lib/scheme_adaptive_variables.ts) -
  generated literal twin of the dual-slot subset of `default_variables`,
  emitted so the mirror carries no dependency on `variables.ts` (whose
  module-init emitter calls defeat tree-shaking - reaching for
  `default_variables` costs ~14KB minified)
- [themes.ts](src/lib/themes.ts) - The curated theme registry
  (`default_themes`, semantic-tier policy, with `DEFAULT_THEME` its first -
  a registry policy, not an alias of `base_theme`) plus `contrast_modifiers`
  (`{high}`): high contrast is a modifier composed over any theme via
  `compose_themes`, not a theme itself - users see one flat "themes"
  list. It sets `--contrast` and underlines links (so does the OS preference,
  beneath the theme), so the theme beneath keeps its ground,
  cast, roles, and panel shadow, strengthened. `themes.test.ts` holds that
  it moves every shipped theme's ground toward the contrast end and never
  lowers the contrast of what reads against the ground (body text, links,
  the control border, selected text) or of body text on `shade_10`, and
  `theme_check.test.ts` holds the floors it is tuned against: body text at
  12:1 and the control border at 3:1 against the ground and against
  `shade_10` (`check_theme`'s border gate rises to
  `GATE_BORDER_HIGH_CONTRAST` and takes on the `shade_10` ground at
  `HIGH_CONTRAST`), over every shipped theme in both schemes
- `src/lib/themes/` - One module per theme. Registered: base and ledger
  (the plain working theme for apps and tools - cool, visibly compact, eased
  chroma, one sans family).
  Each shipped exemplar takes one channel to carry the structure and quiets
  the rest, and is named last, for the artifact that already looks that
  way: zine (line and weight - paper white and toner black, thick opaque
  borders, sharp, flat, heavy sans headings set tight, underlined links),
  pebble (depth and softness - pill controls through `control_radius` on
  rounded panels, raised on soft drop shadows through `button_shadow*` and
  `panel_shadow`, airy, cool whisper), parchment (type and ruling - serif
  body on a tinted paper ground, rubrication-red accent with the negative
  and caution intents moved off it, double-ruled borders, candlelit in
  dark), phosphor (packing - mono, compact, a flattened type scale under
  bold headings, a green cast on a ground lifted off black, halo button
  shadows, positive moved to teal off the green accent, dark-only),
  guestbook (controls as objects - colorless chrome on an off-white ground,
  serif everything, underlined links, a light palette stepped darker for the
  gray page, `outset` buttons pressing to `inset`
  over `inset` fields, a thin dotted focus ring), marquee (color - magenta
  accent on a purple ground, colored glow shadows, a radius floor, vivid
  past the gamut, a rotated yellow slot making it the one palette-tier
  exemplar, dark-only), and signage (scale and weight, for legibility -
  spacious, larger body text through `font_size_scale`, an opened-up type
  scale, heavier text under bold sans headings, thick borders, a wide focus
  ring, and an accent that changes between schemes). Each summary leads
  with who the theme is for, so a picker reads as a menu of use cases.
  Only phosphor and marquee take a `scheme` stance; everything else is
  dual-scheme. zine and phosphor zero the short `duration_*` tokens - base
  styles carry no transitions, so that reaches what a consumer times with
  the tokens (fuz_ui's dialog backdrop and hashlinks among them). The
  high-contrast modifier lives here too as its own module
- [shadow_css.ts](src/lib/shadow_css.ts) - `render_shadow_css`, the shape
  of a declared shadow variable (a geometry token plus a shadow color mixed
  down to an alpha step). A leaf module with type-only imports, so the
  theme modules that author `button_shadow*`/`panel_shadow` can use it
  without pulling variable data into a runtime chunk
- [knobs.ts](src/lib/knobs.ts) - The theme knob catalog: typed metadata
  (kind/axis/leverage/tier/bindable/range) for the knob-tier variables, joined
  against `default_variables` by name; includes hook knobs like
  `heading_font_weight` and the micro-surface color variables
- [style_hooks.ts](src/lib/style_hooks.ts) - The contextual hook catalog:
  every custom property `style.css` and the class definitions read without
  declaring it (`flow_margin`, `font_size`, `fill`, the `tone_*`, `button_*`,
  and `clickable_*` hooks, `shadow_color`, ...), with what reads it and its
  `var()` fallbacks, or `local` when the reading rule declares it; no `:root`
  defaults. `style_hooks.test.ts` fails on an uncataloged read, a stale entry,
  a fallback mismatch, or a fallback-less read of a hook nothing declares.
  `validate_theme` warns when a theme sets one
- [theme_resolver.ts](src/lib/theme_resolver.ts) - The string→number
  resolution core the lint and the gates share: it resolves a theme's knobs
  and derived stops the way the renderer's cascade would, exposed as
  `create_theme_resolver` for memoized UI lookups (the theme editor's
  derived-knob readouts)
- [theme_validate.ts](src/lib/theme_validate.ts) - Theme lint
  (`validate_theme`, which also warns when an intent binding drops a slot's
  chroma character or the accent hue lands on a status hue)
- [theme_check.ts](src/lib/theme_check.ts) - Numeric-twin accessibility gates
  (`check_theme`: gamut, ramp monotonicity, contrast - a directly authored
  color stop or role is measured when it's an `oklch(L C H)` numeric literal
  or an exact `var()` reference to a color the gates evaluate, and lands in
  `unchecked` otherwise)
- [theme_compile.ts](src/lib/theme_compile.ts) - `compile_theme`: the
  mirror, the gates, and the lint, in one `CompiledTheme`; given a build's
  configured `variables`, it mirrors from them and folds their changed
  knob-tier values beneath the theme for the gates (the bake's path); apart
  from `theme_check.ts` so the gates import without the lint
- [theme.gen.css.ts](src/lib/theme.gen.css.ts) - Gro generator that produces
  `theme.css`
- [scheme_adaptive_variables.gen.ts](src/lib/scheme_adaptive_variables.gen.ts) -
  Gro generator that produces `scheme_adaptive_variables.ts`

**CSS extraction:** the extractor is `@internal`; the filter and the
diagnostic types are public.

- [css_class_extractor.ts](src/lib/css_class_extractor.ts) - AST-based class
  extraction from Svelte/TS/JSX files
- [file_filter.ts](src/lib/file_filter.ts) - `FileFilter` type, the
  default filter (`filter_file_default`) for extractable files,
  `is_css_file` for the files scanned only for variables, and
  `to_filter_scope`, the root- or package-relative part it judges
- [diagnostics.ts](src/lib/diagnostics.ts) - `DiagnosticCode`, `SourceLocation`,
  `ExtractionDiagnostic`, `CssGenerationError` types, and the deduping
  dispatch the generator core runs

**CSS generation:** `@internal` but for the Vite plugin, its options
(`css_plugin_options.ts`), `modifiers.ts`, and the custom-class authoring
surface - the class registries consumers spread (`css_class_definitions.ts`,
`css_class_composites.ts`, `css_class_keywords.ts`,
`css_class_interpreters.ts`) and the definition types; `example_class_utilities.ts`
is an internal fixture the example apps import through node_modules.

- [vite_plugin_fuz_css.ts](src/lib/vite_plugin_fuz_css.ts) - Vite plugin
  (preferred) with HMR via `virtual:fuz.css`, as several plugin objects: the
  `enforce: 'pre'` one, a build-only one placed after Vite's CSS
  processing, and a serve-only `enforce: 'post'` one that appends the
  evaluation report to the virtual module's client code; it holds the dev
  side (pre-scan, watcher, HMR debounce, the handshake)
- [vite_plugin_fuz_css_build.ts](src/lib/vite_plugin_fuz_css_build.ts) - The
  plugin's build passes: the generated CSS, processed by `preprocessCSS`, is
  restated as the virtual module's text by calling the `transform` of
  Vite's `vite:css-post` plugin - a reach into Vite internals that degrades
  to the fallback splice (unprocessed CSS, a filename that doesn't track
  it) with a one-time warning, never to missing CSS
- [css_extraction_state.ts](src/lib/css_extraction_state.ts) - The Vite
  plugin's per-file extraction state: race-safe ingestion (a per-file epoch,
  so a deletion or newer ingest landing mid-cache-read wins), removal, and a
  version that keys the dev render cache
- [css_placeholder_splice.ts](src/lib/css_placeholder_splice.ts) - The
  build-mode placeholder (one declaration the build restates away) and the
  fallback splice that writes the generated CSS at its position in the
  bundled stylesheet
- [css_generator.ts](src/lib/css_generator.ts) - The core the Vite plugin
  renders through: option defaults, the resources a render needs, and the
  render with its diagnostics dispatched
- [generate_css.ts](src/lib/generate_css.ts) - Shared generation pipeline
  (generate → resolve → bundle) the generator core runs, taking the
  extracted classes, elements, and variables with the class, element,
  and variable include and exclude options (`GenerateCssOptions`), plus the checks that span options
  (`base_css_variables_undefined`, `theme_discarded`)
- [bundled_resources.ts](src/lib/bundled_resources.ts) - Builds the bundled CSS
  resources (style-rule index, variable graph)
- [extract_file_cached.ts](src/lib/extract_file_cached.ts) - Cache-aware
  single-file extraction for the plugin's transform hook and pre-scan
- [css_plugin_options.ts](src/lib/css_plugin_options.ts) - The generator
  options types the Vite plugin's options extend, and the `AcornPlugin` type
  `acorn_plugins` takes
- [css_cache.ts](src/lib/css_cache.ts) - Cache infrastructure with content hash
  validation, a cache version read from the installed fuz_css, svelte,
  acorn, and `@sveltejs/acorn-typescript` versions (`to_cache_version`, so
  an upgrade misses with no manual bump), plus a configuration key
  (`to_extraction_cache_key`, over `acorn_plugins` and `cache_salt`), atomic
  writes, and the cache-path lookup, skipped on CI (in Vite's `test` mode
  the Vite plugin reads the cache but doesn't write it, so a sandbox that
  denies the test runner writes to the directory costs nothing: a matching entry's
  payload is trusted unchecked)
- [ci.ts](src/lib/ci.ts) - CI detection (`is_ci`, from `parse_ci_value`:
  `CI` set to anything but empty, `false`, or `0`), which skips the
  extraction cache and flips the `on_error` default to `throw`
- [css_bundled_resolution.ts](src/lib/css_bundled_resolution.ts) - Core bundled
  CSS resolution algorithm
- [variable_graph.ts](src/lib/variable_graph.ts) - Variable dependency graph for
  transitive resolution; it leaves out a value that would escape its
  declaration, as the runtime renderer does, with a
  `variable_value_uncontained` error. `bake_theme` contains a build-time
  theme, compiles it over the configured variables (`compile_theme`), and
  reports the lint and gates as diagnostics, and the graph carries the baked
  theme for the `fuz.theme.baked` overlay
- [css_variable_utils.ts](src/lib/css_variable_utils.ts) - CSS variable
  extraction utilities: references, fallback-less references, declarations,
  and comment stripping
- [style_rule_parser.ts](src/lib/style_rule_parser.ts) - Base stylesheet
  parsing for tree-shaking: indexes top-level rules by the elements and
  classes they target, tracks their variables, and collects the `base_css`
  parse diagnostics
- [css_class_generation.ts](src/lib/css_class_generation.ts) -
  `generate_classes_css()` (modifier stripping, the structured
  `CssClassRule`, emission order and layering), `to_property_rank`
- [css_class_definitions.ts](src/lib/css_class_definitions.ts) - Token,
  composite, and keyword class registry, and the definition types
  (`CssClassDefinition` and its forms, `CssClassDefinitionInterpreter`,
  `CssClassInterpreterContext`)
- [css_classes.ts](src/lib/css_classes.ts) - `CssClasses` collection for
  tracking what each file extracted, unfiltered
- [css_class_generators.ts](src/lib/css_class_generators.ts) - Token class
  template generators
- [css_class_composites.ts](src/lib/css_class_composites.ts) - Composite class
  definitions
- [css_class_keywords.ts](src/lib/css_class_keywords.ts) - Keyword class
  definitions (and `hidden`), spread into the registry after the composites
- [css_class_resolution.ts](src/lib/css_class_resolution.ts) - Class resolution
  and cycle detection
- [css_class_interpreters.ts](src/lib/css_class_interpreters.ts) - The
  CSS-literal interpreter
- [css_ruleset_parser.ts](src/lib/css_ruleset_parser.ts) - CSS ruleset parsing
  and `modify_ruleset`, which rewrites a ruleset's selectors for a modified
  class
- [css_literal.ts](src/lib/css_literal.ts) - CSS-literal parser and validator
  (it rejects values and names that could end their declaration)
- [modifiers.ts](src/lib/modifiers.ts) - Modifier definitions (breakpoints
  with their width bounds, color schemes, states, pseudo-elements) and
  `compare_media_modifiers`; the arguments of `nth-*(...)` and arbitrary
  breakpoints are restricted to An+B and to lengths or math functions of
  lengths, which can't end their selector or media query
- [deps.ts](src/lib/deps.ts) - `FsDeps` (the filesystem deps the extraction
  cache and the `style.css` load go through), `FsSearchDeps` (the dev
  pre-scan's file search), and their `FsError`, for dependency injection
- [deps_defaults.ts](src/lib/deps_defaults.ts) - Default filesystem
  implementations
- [example_class_utilities.ts](src/lib/example_class_utilities.ts) - Example
  classes for Vite plugin integration tests

**Stylesheets (for utility-only mode or direct import):**

- [style.css](src/lib/style.css) - CSS reset and element defaults (all rules)
- [theme.css](src/lib/theme.css) - Generated base theme variables (all variables)

### Docs site - ./src/routes/

The home page shows the defaults with [KitchenSink.svelte](src/routes/KitchenSink.svelte)
and sections with [GroundSamples.svelte](src/routes/GroundSamples.svelte), one
content on a light, a dark, and a knob-set ground, each showing the tag that
makes it, under a picker for the page's own scheme (the themes docs page
shows it too). The home page's opening text,
[Introduction.svelte](src/routes/Introduction.svelte), also opens the docs, and
README.md says the same, so change them together.

The themes docs page hosts an inline theme editor built from
[ThemeEditor.svelte](src/routes/ThemeEditor.svelte),
[KnobControl.svelte](src/routes/KnobControl.svelte),
[RampStrip.svelte](src/routes/RampStrip.svelte), and
[theme_editor_state.svelte.ts](src/routes/theme_editor_state.svelte.ts)
(marked `TODO upstream to fuz_ui`), with
[ThemePreview.svelte](src/routes/ThemePreview.svelte) (beside the picker: the
picked theme's `summary` over a compact sample of basic elements, wrapping
below the picker on narrow screens), and
[theme_draft.ts](src/routes/theme_draft.ts), a leaf module holding the
draft-name constant, so the root layout doesn't pull the editor's dependency
graph. `ThemeEditorState` compiles the draft on every edit (`compile_theme`)
for its Gates panel, and the page renders what the gates measure. It
also owns what the page applies - the dirty draft or its base
(`picked_theme`) - plus the shared discard guard (`load_theme_guarded`) and
`sync_applied_theme`, which adopts a theme already applied at mount so a
persisted theme isn't replaced by the editor's default. Contrast is fuz_ui's
`theme_state.contrast`, set by its `ContrastInput` and composed by
`ThemeRoot`; `ThemeEditor` reads it only to disable the knobs the modifier
sets. The themes page keeps one editor per browser session, so a draft
survives in-app navigation, and only bridges `picked_theme` to fuz_ui's
theme state. The editor's `output`
and `draft` are wire themes; `compiled` carries the mirror the
rendered-CSS readout renders. The layout's fuz_ui `ThemeRoot` takes the
site's themes (`themes`, from the leaf module
[site_themes.ts](src/routes/site_themes.ts) - the registry plus the shipped
exemplars, which the themes page's editor bases drafts on too), so a picked
theme persists by name, and `resolve_theme={resolve_theme_stance}`, so a
stanced theme renders with its mirror; its `save_theme` wrapper skips the draft.
[root_color_scheme.svelte.ts](src/routes/root_color_scheme.svelte.ts) reads
the scheme the page renders off the root class reactively; the editor's
edited slot and the swatch readouts follow it rather than the theme state,
which can disagree with what's on screen. [resolved_color.svelte.ts](src/routes/docs/resolved_color.svelte.ts)
resolves rendered colors for the docs swatches. `vite.config.ts` declares
the docs site's own generator inputs: a `docs_classes` list plus
`additional_variables: 'all'` / `additional_elements: 'all'`, which is what
lets fully dynamic references like `RampStrip`'s `var(--{prefix}_{stop})`
work without per-page `@fuz-classes` walls.

### Examples - ./examples/

Vite plugin examples for Svelte, React, Preact, and Solid. Each demonstrates
token, composite, and literal classes with modifiers.

**Important:** All the example App files must be kept in sync. When updating one,
update all others with equivalent changes.

### Tests - ./src/test/

Tests use dot-separated aspect splitting. Major test suites:

- `css_class_extractor.{test,elements,expressions,jsx,locations,tracked_vars,typescript,utilities}.test.ts`
- `css_bundled_resolution.{test,diagnostics,variables}.test.ts`
- `css_ruleset_parser.{generation,modifiers,parse,selectors}.test.ts`
- `css_class_resolution.{test,literals}.test.ts`
- `generate_classes_css.{test,modifiers,order,validity}.test.ts`
- `style_rule_parser.{test,at_rules,custom}.test.ts`
- `theme_check.{test,pins}.test.ts`
- `theme_compile.{test,bake}.test.ts` (`bake` pins every shipped theme's
  compile and bake against `fixtures/theme_bake_fixture.json`, regenerated
  by its `.gen.json.ts`)
- `styles.{test,states}.test.ts` (`styles.test.ts` reads
  `fixtures/css_classes_fixture.json` - the class registry as JSON,
  regenerated by its `.gen.json.ts` - beside `style.css` to check the
  variables they reference)
- `theme_resolver.{test,defaults}.test.ts`
- `ramps.{test,emitters}.test.ts`

Plus standalone tests: `ci`, `css_cache`, `css_extraction_state`, `css_generator`, `css_classes`, `css_literal`,
`css_placeholder_splice`, `theme_validate`, `variable`, `variables`,
`variable_graph`, `variable_registration`, `modifiers`, `diagnostics`, `diagnostic_codes`, `file_filter`,
`themes`, `css_class_generators`, `css_plugin_options`, `css_variable_utils`,
`fuz_comments`, `bundled_resources`, `render_bundled_css`,
`generate_css`, and more.

The theme suites discover the shipped themes by glob through
`theme_test_helpers.ts` (`shipped_themes`, `shipped_base_themes`), so a new
module under `themes/` is linted, gated on its own, and composed with the
contrast modifier without being added to a list. A theme that knowingly
gives up a pairing gets its own test and a name in the standalone
exceptions set.

The Vite plugin has `vite_plugin_fuz_css.{build,cache,dev,ws}.test.ts`, plus
`css_placeholder_splice.test.ts` for the build splice: the
build suite runs in-memory `build()`s against `src/test/fixtures/vite_build/`,
varying the generated CSS through `additional_classes` so the emitted JS
stays byte-identical. The dev suite runs middleware-mode servers over
`src/test/fixtures/vite_dev/`, and over a temp root for the tests that write
files or stand in for the dependency optimizer's output; the ws suite runs a
listening server and speaks the `vite-hmr` protocol for the evaluation
handshake. The three share their fixture roots, filters, polling, and
capturing logger through `vite_plugin_test_helpers.ts`. Integration:
`vite_plugin_examples.test.ts`, opt-in with `FUZ_CSS_EXAMPLE_TESTS=1` (CI sets
it); it runs `npm install` and `npm pack`, so it runs on the Node gro.

Component tests (`KnobControl`, `RampStrip`, `ThemeEditor`,
`resolved_color.svelte`, `root_color_scheme.svelte`,
`theme_editor_state.rooted.svelte`) render in jsdom via a per-file
`@vitest-environment jsdom` pragma - mounting through
`component_test_helpers.ts` (`create_mount_tracker`) with context harnesses (`*Harness.svelte` in
`src/test/`), the fuz_ui pattern. `styles.states.test.ts` also runs in jsdom by the same pragma, matching the
base styles' state selectors against elements it creates without mounting
anything. All other suites stay in node;
`vite.config.ts` sets `resolve.conditions: ['browser']` in test mode so
svelte's `mount()` resolves to the client build.

## Known limitations

- **Static extraction only** - Runtime dynamic classes (`document.createElement`,
  `innerHTML`) won't be detected. Use `additional_classes` option as workaround.
- **No animation utilities** - Animation class generation not yet supported
- **Button composites incomplete** - Some button variant classes are work in
  progress
- **Browser floor, no fallbacks** - the shipped CSS needs Chrome or Edge
  120, Firefox 118 (both set by `pow()`), or Safari 16.2, and Safari 16.4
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
