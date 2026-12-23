/**
 * The theme bake: a build-time theme compiled over the configured variable set
 * (`bake_theme`) and overlaid onto it (`apply_theme_variables`), so the bundled stylesheet
 * carries the theme's values without any JS. What the lint and the gates find becomes
 * generation diagnostics.
 *
 * @internal
 *
 * @module
 */

import { merge_repeated_names, overlay_style_variable, type ResolvedTheme } from './theme.ts';
import type { StyleVariable, Theme } from './variable.ts';
import { compile_theme } from './theme_compile.ts';
import type { ThemeGateEntry, ThemeGateReport } from './theme_gates.ts';
import { lint_theme } from './theme_lint.ts';
import { contain_variable } from './css_containment.ts';
import type { GenerationDiagnostic } from './diagnostics.ts';

/** How many gate entries or unchecked inputs a diagnostic lists before it counts the rest. */
const DIAGNOSTIC_LIST_LIMIT = 8;

const to_list = (items: Array<string>): string =>
	items.length > DIAGNOSTIC_LIST_LIMIT
		? `${items.slice(0, DIAGNOSTIC_LIST_LIMIT).join('; ')}; and ${
				items.length - DIAGNOSTIC_LIST_LIMIT
			} more`
		: items.join('; ');

/**
 * A gate failure as its warning names it. Users copy this text into `theme_waivers`, so
 * changing it breaks their waivers.
 */
const to_gate_failure_name = (e: ThemeGateEntry): string => `${e.gate} ${e.scheme} ${e.subject}`;

/** What a build accepts (the `theme_waivers` option), and which of it matched. */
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
 * Bakes a build-time theme: leaves out what a stylesheet can't hold, compiles the rest over
 * the configured variable set (`compile_theme`), and reports what that found. The result is
 * for `apply_theme_variables`.
 *
 * It adds these to `diagnostics`:
 *
 * - `variable_value_uncontained`, an error for each part of the theme left out
 *   (`contain_variable`). The lint and the gates see the theme without it, so they don't
 *   report it again.
 * - `theme_lint`, each lint issue at the issue's own level
 * - `theme_gate_failed` and `theme_gate_unchecked`, which are warnings because a theme can
 *   knowingly give up a gate
 * - `theme_waiver_unused`, a warning for the waivers that matched nothing. It's withheld when
 *   part of the theme was left out or the schema refused it, since such a theme isn't checked
 *   whole and the waiver may still be needed.
 *
 * A theme whose `variables` isn't a list renders none, and the lint reports it.
 *
 * @param theme_waivers - what not to report, as `CssOutputOptions.theme_waivers` describes
 * @returns the theme without what was left out, the same reference when nothing was, and its
 *   mirror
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
 * Gates a configured variable set that has no theme to bake, by compiling an empty theme over
 * it. A retune through the `variables` option gets the same gate warnings as one through
 * `theme`, identified as `variables`.
 *
 * The set isn't linted, so a value outside its knob's range isn't reported, and a waiver that
 * names a lint code is reported as unused.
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
	/** How to fix a failure. The message goes on to say how to accept one. */
	failed_suggestion: string;
}

/**
 * Reports a gate report as warnings: the failures no waiver accepts, worst first, then the
 * inputs the gates couldn't evaluate, then the waivers that matched nothing. Call it after
 * reporting the lint, whose waivers count too.
 */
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

/**
 * The theme without what `contain_variable` leaves out, which it reports. It's the same
 * reference when nothing is left out.
 */
const contain_theme = (theme: Theme, diagnostics?: Array<GenerationDiagnostic>): Theme => {
	const contained: Array<StyleVariable> = [];
	let changed = false;
	for (const v of theme.variables) {
		const c = contain_variable(v, diagnostics);
		if (!c || c !== v) changed = true;
		if (c) contained.push(c);
	}
	return changed ? { ...theme, variables: contained } : theme;
};

/**
 * Overlays a baked theme onto the configured variables by name (`overlay_style_variable`).
 * The dependency graph then reads the theme's values like any others, so the variables they
 * reference ship too.
 *
 * As in `render_theme_style`, the mirror goes first, without the names the theme sets. An
 * internal name in the theme is dropped, and so is a value a stylesheet can't hold, which
 * leaves the one beneath it.
 *
 * @param theme - from `bake_theme`
 * @returns `variables` itself when there's no theme
 */
export const apply_theme_variables = (
	variables: Array<StyleVariable>,
	theme: ResolvedTheme | null | undefined
): Array<StyleVariable> => {
	if (!theme) return variables;
	// contained first, so a nameless entry (untyped data) never reaches the name check
	const own = merge_repeated_names(
		theme.theme.variables.flatMap((v) => {
			const contained = contain_variable(v);
			return contained && !contained.name.startsWith('_') ? [contained] : [];
		})
	);
	// a null entry (untyped data) stays, for `build_variable_graph` to report
	const by_name = new Map(variables.map((v) => [v?.name, v]));
	// Replacement mirrors the runtime cascade: a base-slot theme value beats
	// the base default's dark slot by layer order, so it replaces wholesale,
	// while a dark-only value keeps the default's base slot.
	// a slot the stylesheet can't hold is dropped before the overlay, as the
	// runtime renderer drops it, so the default beneath it survives
	const overlay = (v: StyleVariable): void => {
		const contained = contain_variable(v);
		if (contained) by_name.set(v.name, overlay_style_variable(by_name.get(v.name), contained));
	};
	for (const v of theme.scheme_mirror ?? []) if (!own.has(v.name)) overlay(v);
	for (const v of own.values()) overlay(v);
	return [...by_name.values()];
};
