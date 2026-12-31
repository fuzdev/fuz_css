/**
 * The generator's diagnostics: their types and codes, and the dispatch that logs or
 * throws them.
 *
 * @module
 */

//
// Source Location
//

export interface SourceLocation {
	/** The file's name as the extractor was given it, which under Vite is its module id. */
	file: string;
	/** 1-based. */
	line: number;
	/** 1-based. */
	column: number;
}

//
// Diagnostic Types
//

/**
 * What went wrong. Match on the code and not on the message, whose wording may change.
 *
 * Extraction:
 * - `file_parse_failed` - a source file, or an inline script of an HTML file, failed to parse, so nothing was extracted from it
 * - `hint_colon` - an `@fuz-*:` comment hint carries an unnecessary colon
 *
 * Classes:
 * - `class_unresolved` - a hinted or listed class that no definition, interpreter, or base rule in effect claims
 * - `class_literal_syntax` - a class with a colon but no `property:value` form, like `bg-[url(a:b)]`, whose colon is in parentheses, or with two colons in a row (`hover::color:red`)
 * - `class_property_unknown` - a CSS literal naming a property that doesn't exist, which is also how a token class with a mistyped modifier reads (`hovr:p_md`), and a modifier on something other than a utility class (`hover:p_mdd`)
 * - `class_value_uncontained` - a CSS literal value that could end its declaration or rule
 * - `class_calc_spacing` - a `calc()`, `min()`, `max()`, or `clamp()` in a literal value that looks like it's missing the spaces around `+` or `-`
 * - `class_modifier_unknown` - a segment before a CSS literal's property that names no modifier (`hovr:color:red`)
 * - `class_modifier_order` - modifiers out of their required order
 * - `class_modifier_conflict` - two modifiers that can't combine, like two media modifiers
 * - `class_modifier_skipped` - a modifier left off a ruleset rule that already has it or can't take it
 * - `class_declaration_empty` - a class definition with an empty `declaration`, or with an empty `composes` and no `declaration`
 * - `class_ruleset_empty` - a class definition with an empty `ruleset`
 * - `class_ruleset_invalid` - a `ruleset` that fails to parse
 * - `class_ruleset_unselected` - a `ruleset` with no selector naming its own class
 * - `class_ruleset_single` - a single-selector `ruleset` that could be a `declaration`
 * - `class_composes_unknown` - a `composes` entry naming no class
 * - `class_composes_cycle` - `composes` entries that lead back to a class still being resolved
 * - `class_composes_depth` - `composes` nested past the depth limit, as an interpreter's chain of classes can
 * - `class_composes_redundant` - a `composes` entry that an earlier one already includes
 * - `class_composes_modified` - a modified class in `composes`
 * - `class_composes_ruleset` - a `composes` entry naming a ruleset class
 * - `class_interpreter` - reported by a custom interpreter, for what the other codes don't cover (the default `code` of a failure or a `warn`)
 * - `class_interpreter_threw` - an interpreter that threw, which fails its class and not the render
 * - `class_interpreter_invalid` - an interpreter that returned something other than a result or null, or a malformed definition
 *
 * No code covers an element. A hinted or listed one that no rule styles is ignored,
 * since a typo can't be told from an element that fuz_css leaves unstyled.
 *
 * Variables:
 * - `variable_unknown` - a hinted (`@fuz-variables`) or listed (`additional_variables`) variable that names no theme variable
 * - `variable_misspelled` - an undefined name close to a theme variable's, referenced by a base rule in use, a generated class, or a shipped variable. One that a base rule in use or a generated class declares isn't reported. Neither is one that only the scanned source references.
 * - `variable_excluded_referenced` - an excluded variable that shipped styles, shipped variables, or the scanned source still reference
 * - `variable_cycle` - a cycle among variables' references to each other, in the light or the dark scheme
 * - `variable_value_uncontained` - a theme or configured variable, or one of its values, left out because the value is blank or could escape its declaration, or the name isn't a plain identifier
 *
 * Base styles:
 * - `base_css_variables_undefined` - shipped base styles reference default variables nothing defines
 * - `base_css_layer` - an `@layer` rule of the consumer's own in `base_css`
 * - `base_css_unsupported_at_rule` - an `@import` or `@namespace` in `base_css`
 *
 * Themes:
 * - `theme_lint` - a `lint_theme` issue in the baked theme, at the issue's level
 * - `theme_gate_failed` - the baked theme, or a build's configured variables with no theme, fails accessibility gates
 * - `theme_gate_unchecked` - the baked theme, or a build's configured variables with no theme, has gate inputs the checker can't evaluate
 * - `theme_waiver_unused` - `theme_waivers` entries that match no gate failure or lint warning
 */
export type DiagnosticCode =
	| 'file_parse_failed'
	| 'hint_colon'
	| 'class_unresolved'
	| 'class_literal_syntax'
	| 'class_property_unknown'
	| 'class_value_uncontained'
	| 'class_calc_spacing'
	| 'class_modifier_unknown'
	| 'class_modifier_order'
	| 'class_modifier_conflict'
	| 'class_modifier_skipped'
	| 'class_declaration_empty'
	| 'class_ruleset_empty'
	| 'class_ruleset_invalid'
	| 'class_ruleset_unselected'
	| 'class_ruleset_single'
	| 'class_composes_unknown'
	| 'class_composes_cycle'
	| 'class_composes_depth'
	| 'class_composes_redundant'
	| 'class_composes_modified'
	| 'class_composes_ruleset'
	| 'class_interpreter'
	| 'class_interpreter_threw'
	| 'class_interpreter_invalid'
	| 'variable_unknown'
	| 'variable_misspelled'
	| 'variable_excluded_referenced'
	| 'variable_cycle'
	| 'variable_value_uncontained'
	| 'base_css_variables_undefined'
	| 'base_css_layer'
	| 'base_css_unsupported_at_rule'
	| 'theme_lint'
	| 'theme_gate_failed'
	| 'theme_gate_unchecked'
	| 'theme_waiver_unused';

export interface BaseDiagnostic {
	code: DiagnosticCode;
	level: 'error' | 'warning';
	message: string;
	suggestion: string | null;
}

/** A problem found while extracting from a source file. */
export interface ExtractionDiagnostic extends BaseDiagnostic {
	phase: 'extraction';
	location: SourceLocation;
}

/** A problem found while generating CSS: in a class, a variable, the base styles, or a theme. */
export interface GenerationDiagnostic extends BaseDiagnostic {
	phase: 'generation';
	/**
	 * The name of what the diagnostic is about:
	 *
	 * - a class, with its modifiers
	 * - a variable, without its `--` prefix
	 * - a theme, or `variables` for the gates of a configured set with no theme
	 * - for the base stylesheet, the at-rule at fault (`@layer foo`), or `base_css`
	 */
	identifier: string;
	/**
	 * Where the class is used. It's `null` for a class that is only listed in
	 * `additional_classes`, and for a diagnostic about anything but a class.
	 */
	locations: Array<SourceLocation> | null;
}

export type Diagnostic = ExtractionDiagnostic | GenerationDiagnostic;

/**
 * A problem found while resolving a class, before its source locations are attached
 * (`create_generation_diagnostic`). A custom interpreter doesn't make one: it reports
 * through its result and `CssClassInterpreterContext.warn`.
 */
export interface InterpreterDiagnostic extends BaseDiagnostic {
	/**
	 * The class name, which may lack the modifiers it has in the source, or be the name of a
	 * class it composes. `generate_classes_css` replaces it with the full name.
	 */
	identifier: string;
}

//
// Diagnostic Utilities
//

export const create_generation_diagnostic = (
	diagnostic: InterpreterDiagnostic,
	locations: Array<SourceLocation> | null
): GenerationDiagnostic => ({
	phase: 'generation',
	code: diagnostic.code,
	level: diagnostic.level,
	message: diagnostic.message,
	identifier: diagnostic.identifier,
	suggestion: diagnostic.suggestion,
	locations
});

/**
 * Formats a diagnostic as an indented list item, like
 * `- file:line:column: [code] subject: message (suggestion)`. Only its first location is
 * shown, and an extraction diagnostic has no subject.
 */
export const format_diagnostic = (d: Diagnostic): string => {
	const suggestion = d.suggestion ? ` (${d.suggestion})` : '';
	if (d.phase === 'extraction') {
		return `  - ${d.location.file}:${d.location.line}:${d.location.column}: [${d.code}] ${d.message}${
			suggestion
		}`;
	}
	const loc = d.locations?.[0];
	const location_str = loc ? `${loc.file}:${loc.line}:${loc.column}: ` : '';
	return `  - ${location_str}[${d.code}] ${d.identifier}: ${d.message}${suggestion}`;
};

/**
 * Thrown by a render whose diagnostics include a level that `on_error` or `on_warning`
 * sets to `'throw'`. The message lists what `diagnostics` holds.
 */
export class CssGenerationError extends Error {
	/** The render's diagnostics at the levels set to `'throw'`, errors first. */
	diagnostics: Array<Diagnostic>;

	constructor(diagnostics: Array<Diagnostic>) {
		const errors = diagnostics.filter((d) => d.level === 'error');
		const warnings = diagnostics.filter((d) => d.level === 'warning');

		const parts: Array<string> = [];
		if (errors.length > 0) {
			parts.push(`${errors.length} error${errors.length === 1 ? '' : 's'}`);
		}
		if (warnings.length > 0) {
			parts.push(`${warnings.length} warning${warnings.length === 1 ? '' : 's'}`);
		}

		const summary = parts.length > 0 ? parts.join(' and ') : '0 issues';
		const formatted = diagnostics.map(format_diagnostic).join('\n');
		const message = `CSS generation failed with ${summary}:\n${formatted}`;

		super(message);
		this.name = 'CssGenerationError';
		this.diagnostics = diagnostics;
	}
}

/**
 * Where a dispatcher writes the diagnostics it logs, each formatted by `format_diagnostic`.
 *
 * @internal
 */
export interface DiagnosticSink {
	warn: (message: string) => void;
	error: (message: string) => void;
}

/**
 * The options of `CssDiagnosticsOptions`, with their defaults applied.
 *
 * @internal
 */
export interface DiagnosticDispatchOptions {
	on_error: 'log' | 'throw';
	on_warning: 'log' | 'throw' | 'ignore';
}

/**
 * Creates a function to call once per render, with all its diagnostics. It handles each
 * level as `options` says: logged to `sink`, thrown in a `CssGenerationError`, or, for
 * warnings, ignored.
 *
 * One level is logged before the other throws. When both are set to throw, one error holds
 * both.
 *
 * A message isn't logged again if it was in the last dispatch too. A render reports on every
 * file, so without this a dev server would repeat them all on each edit.
 *
 * @internal
 */
export const create_diagnostic_dispatcher = (
	options: DiagnosticDispatchOptions,
	sink: DiagnosticSink
): ((diagnostics: Array<Diagnostic>) => void) => {
	const { on_error, on_warning } = options;
	let logged: Set<string> = new Set();
	return (diagnostics) => {
		const errors = diagnostics.filter((d) => d.level === 'error');
		const warnings = diagnostics.filter((d) => d.level === 'warning');
		const next_logged: Set<string> = new Set();
		const log = (d: Diagnostic, write: (message: string) => void): void => {
			const message = format_diagnostic(d);
			next_logged.add(message);
			if (!logged.has(message)) write(message);
		};
		// everything is logged before either level throws, so a failing render still shows it
		if (on_warning === 'log') for (const w of warnings) log(w, sink.warn);
		if (on_error === 'log') for (const e of errors) log(e, sink.error);
		logged = next_logged;
		const thrown = [
			...(on_error === 'throw' ? errors : []),
			...(on_warning === 'throw' ? warnings : [])
		];
		if (thrown.length > 0) throw new CssGenerationError(thrown);
	};
};
