/**
 * The theme bake: a build-time theme compiled over the configured variable
 * set and overlaid onto it, so the bundled stylesheet carries the theme's
 * values without any JS. The compile's lint issues and failed gates surface
 * as generation diagnostics. A build that configures `variables` with no
 * theme is gated the same way, through `gate_configured_variables`.
 *
 * @internal
 *
 * @module
 */

import { overlay_style_variable, type ResolvedTheme } from './theme.ts';
import type { StyleVariable, Theme } from './variable.ts';
import { compile_theme } from './theme_compile.ts';
import type { ThemeGateEntry, ThemeGateReport } from './theme_gates.ts';
import { lint_theme } from './theme_lint.ts';
import { contain_variable } from './css_containment.ts';
import type { GenerationDiagnostic } from './diagnostics.ts';

// how many gate entries or unchecked inputs a diagnostic lists before summarizing
const DIAGNOSTIC_LIST_LIMIT = 8;

const to_list = (items: Array<string>): string =>
	items.length > DIAGNOSTIC_LIST_LIMIT
		? `${items.slice(0, DIAGNOSTIC_LIST_LIMIT).join('; ')}; and ${
				items.length - DIAGNOSTIC_LIST_LIMIT
			} more`
		: items.join('; ');

// a gate failure as its warning names it, which is what a waiver spells
const to_gate_failure_name = (e: ThemeGateEntry): string => `${e.gate} ${e.scheme} ${e.subject}`;

// what a build accepts (the `theme_waivers` option), and which of it matched
interface ThemeWaivers {
	/** Whether a failure's name or a lint warning's code is waived, marking it used. */
	accepts: (item: string) => boolean;
	/** The waivers nothing has matched yet. */
	unused: Set<string>;
}

const create_theme_waivers = (waivers: ReadonlyArray<string>): ThemeWaivers => {
	const all = new Set(waivers);
	const unused = new Set(waivers);
	return {
		accepts: (item) => {
			unused.delete(item);
			return all.has(item);
		},
		unused
	};
};

/**
 * Bakes a build-time theme: contains it, compiles it over the configured
 * variable set (`compile_theme` with `variables`), and reports what the
 * compile found as diagnostics. The result is what the theme renders with -
 * the stance mirror re-slotted from the configured `variables`, so a build
 * that customizes a scheme-adaptive variable mirrors its own value, not the
 * default.
 *
 * The theme's variables pass the containment checks first, as
 * `build_variable_graph` applies them: a slot the stylesheet can't hold, or
 * an entry without a plain-identifier name, is reported as a
 * `variable_value_uncontained` error and left out, and the gates and the
 * overlay both see the contained theme - what renders. A theme whose
 * `variables` isn't a list skips containment: the lint reports it as
 * `theme_malformed`, and the theme renders no variables.
 *
 * The gates report as warnings, since a theme can knowingly give up a gate:
 * `theme_gate_failed` lists the report's `failures`, worst first, and
 * `theme_gate_unchecked` the inputs the gates couldn't evaluate. For a
 * stanced theme both cover its stanced scheme alone, unless a variable with a
 * `dark` slot splits the two (`ThemeGateReport`). The lint runs over the
 * contained theme and knows the configured set's names, so a slot reported as
 * uncontained isn't reported again and a theme may set a variable of the
 * build's own: each issue is a `theme_lint` diagnostic at the issue's level,
 * so an unknown variable fails a build that throws on errors.
 *
 * The waivers leave out what the build accepts, as `theme_waivers` in
 * `CssOutputOptions` describes: a gate failure by its name, a lint warning by
 * its code. The rest report as without them, and the waivers that matched
 * nothing are one `theme_waiver_unused` warning.
 *
 * @param theme - the configured `theme` option
 * @param variables - the configured variable set the theme overlays
 * @param diagnostics - collects the containment errors, the lint issues, and the gate warnings, when given
 * @param theme_waivers - the gate failures and lint warnings the build accepts
 * @returns the contained wire theme with its mirror
 */
export const bake_theme = (
	theme: Theme,
	variables: Array<StyleVariable>,
	diagnostics?: Array<GenerationDiagnostic>,
	theme_waivers: ReadonlyArray<string> = []
): ResolvedTheme => {
	// a list containment can't read is a shape the schema refuses, so the
	// lint of the theme as given reports it, and the theme renders no variables
	const listed = Array.isArray(theme.variables);
	const reported = diagnostics?.length;
	const wire = listed ? contain_theme(theme, diagnostics) : { ...theme, variables: [] };
	const compiled = compile_theme(wire, { variables });
	const { scheme_mirror, gates } = compiled;
	const lint = listed ? compiled.lint : lint_theme(theme, { variables });
	if (diagnostics) {
		const waivers = create_theme_waivers(theme_waivers);
		// a theme with a value left out or a shape the schema refuses isn't
		// checked whole, so a waiver it doesn't match may still be needed
		if (
			diagnostics.length !== reported ||
			lint.some((i) => i.code === 'theme_malformed' || i.code === 'variable_malformed')
		) {
			waivers.unused.clear();
		}
		for (const issue of lint) {
			const waivable = issue.level === 'warning';
			if (waivable && waivers.accepts(issue.code)) continue;
			diagnostics.push({
				phase: 'generation',
				code: 'theme_lint',
				level: issue.level,
				message: `Baked theme "${wire.name}": ${issue.message}`,
				suggestion: waivable
					? `To accept every warning of this kind, list '${issue.code}' in theme_waivers.`
					: null,
				identifier: wire.name,
				locations: null
			});
		}
		report_gates(gates, diagnostics, waivers, {
			identifier: wire.name,
			subject: `Baked theme "${wire.name}"`,
			verb: { failed: 'fails', has: 'has' },
			failed_suggestion:
				'Run compile_theme on the theme and read the gates it returns, then retune its knobs'
		});
	}
	return { theme: wire, ...(scheme_mirror && { scheme_mirror }) };
};

/**
 * Gates a configured variable set that has no theme to bake, as the bake
 * gates a theme over it: `compile_theme` of an empty theme over the set, so
 * the gates measure each variable that differs from its default or adds one.
 * A retune through a `variables` callback renders as the same retune through
 * `theme` does, so it is gated the same way, as warnings with the subject
 * `variables`; it isn't linted, since a theme is the place a retune is
 * checked by name. A set that only adds variables no gate reads reports
 * nothing. The waivers apply as they do to a theme's gates, and one naming a
 * lint code matches nothing here.
 *
 * @param variables - the configured variable set
 * @param diagnostics - collects the gate warnings
 * @param theme_waivers - the gate failures the build accepts
 */
export const gate_configured_variables = (
	variables: Array<StyleVariable>,
	diagnostics: Array<GenerationDiagnostic>,
	theme_waivers: ReadonlyArray<string> = []
): void => {
	const { gates } = compile_theme({ name: 'variables', variables: [] }, { variables });
	report_gates(gates, diagnostics, create_theme_waivers(theme_waivers), {
		identifier: 'variables',
		subject: 'Configured variables',
		verb: { failed: 'fail', has: 'have' },
		failed_suggestion:
			'Run compile_theme with these variables and read the gates it returns, then retune them'
	});
};

interface GateReportSubject {
	identifier: string;
	/** What the message names, leading it. */
	subject: string;
	/** The verbs agreeing with `subject`. */
	verb: { failed: string; has: string };
	/** How to fix a failure, which how to accept one completes. */
	failed_suggestion: string;
}

// a gate report as warnings: the failures no waiver accepts, worst first, the
// inputs the gates couldn't evaluate, and the waivers that matched nothing,
// the lint's included, so this runs after it
const report_gates = (
	gates: ThemeGateReport,
	diagnostics: Array<GenerationDiagnostic>,
	waivers: ThemeWaivers,
	subject: GateReportSubject
): void => {
	const warn = (
		code: 'theme_gate_failed' | 'theme_gate_unchecked' | 'theme_waiver_unused',
		message: string,
		suggestion: string
	): void => {
		diagnostics.push({
			phase: 'generation',
			code,
			level: 'warning',
			message,
			suggestion,
			identifier: subject.identifier,
			locations: null
		});
	};
	const failures = gates.failures.filter((e) => !waivers.accepts(to_gate_failure_name(e)));
	if (failures.length) {
		warn(
			'theme_gate_failed',
			`${subject.subject} ${subject.verb.failed} accessibility gates: ${to_list(
				failures.map(
					(e) => `${to_gate_failure_name(e)} (${round_gate_value(e.value)} against ${e.threshold})`
				)
			)}`,
			`${subject.failed_suggestion}, or accept a failure by listing it in theme_waivers without the numbers in parentheses, as '${to_gate_failure_name(
				failures[0]!
			)}'.`
		);
	}
	if (gates.unchecked.length) {
		warn(
			'theme_gate_unchecked',
			`${subject.subject} ${subject.verb.has} gate inputs the checker can't evaluate: ${to_list(
				gates.unchecked.map((u) => `${u.variable}: ${u.value} (${u.reason})`)
			)}`,
			'Author those values as numbers, var() references, hex colors, transparent, or oklch() literals so the gates can read them.'
		);
	}
	if (waivers.unused.size) {
		warn(
			'theme_waiver_unused',
			`${subject.subject} ${subject.verb.has} theme_waivers that match nothing: ${[
				...waivers.unused
			]
				.map((waiver) => `'${waiver}'`)
				.join('; ')}`,
			"Remove a waiver whose failure is fixed. To correct one, copy a gate failure exactly as theme_gate_failed prints it, without the numbers in parentheses, or use the code a theme_lint warning's suggestion names."
		);
	}
};

const round_gate_value = (value: number): string => String(Math.round(value * 1000) / 1000);

// the theme with its variables contained, reporting what's left out - the same
// reference when nothing is
const contain_theme = (theme: Theme, diagnostics?: Array<GenerationDiagnostic>): Theme => {
	const contained: Array<StyleVariable> = [];
	let changed = false;
	for (const v of theme.variables) {
		const c = contain_variable(v, diagnostics);
		if (c !== v) changed = true;
		if (c) contained.push(c);
	}
	return changed ? { ...theme, variables: contained } : theme;
};

/**
 * Overlays a baked theme onto a resolved variable set, last-wins by name.
 *
 * This is how a theme is baked in at build time: the overlaid values flow
 * through the dependency graph like any other, so the variables a theme
 * references are pulled in transitively and the output stays tree-shaken.
 * The overlay follows `render_theme_style`'s order - the stance mirror
 * (minus the names the theme sets), then the theme's own variables (minus
 * any internal name, which a theme can't set). A slot the stylesheet can't
 * hold is dropped before it overlays, as `render_theme_style` drops it, so the
 * value beneath it stays.
 *
 * @param variables - the resolved default or custom variables
 * @param theme - the baked theme to overlay (see `bake_theme`), or null/undefined for none
 * @returns the composed variables, or `variables` unchanged when there's no theme
 */
export const apply_theme_variables = (
	variables: Array<StyleVariable>,
	theme: ResolvedTheme | null | undefined
): Array<StyleVariable> => {
	if (!theme) return variables;
	// contained first, so a nameless entry (untyped data) never reaches the name check
	const own = theme.theme.variables.flatMap((v) => {
		const contained = contain_variable(v);
		return contained && !contained.name.startsWith('_') ? [contained] : [];
	});
	const shadowed = new Set(own.map((v) => v.name));
	const by_name = new Map(variables.map((v) => [v.name, v]));
	// Replacement mirrors the runtime cascade: a base-slot theme value beats
	// the base default's dark slot by layer order, so it replaces wholesale,
	// while a dark-only value keeps the default's base slot.
	// a slot the stylesheet can't hold is dropped before the overlay, as the
	// runtime renderer drops it, so the default beneath it survives
	const overlay = (v: StyleVariable): void => {
		const contained = contain_variable(v);
		if (contained) by_name.set(v.name, overlay_style_variable(by_name.get(v.name), contained));
	};
	for (const v of theme.scheme_mirror ?? []) if (!shadowed.has(v.name)) overlay(v);
	for (const v of own) overlay(v);
	return [...by_name.values()];
};
