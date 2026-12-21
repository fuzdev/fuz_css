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
import type { ThemeGateReport } from './theme_gates.ts';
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
 * `theme_gate_failed` lists the report's `failures`, worst first and only
 * the stanced scheme's for a stanced theme, which renders its one appearance
 * in both, and `theme_gate_unchecked` the inputs the gates couldn't
 * evaluate. The lint runs over the contained theme and knows the configured
 * set's names, so a slot reported as uncontained isn't reported again and a
 * theme may set a variable of the build's own: each issue is a `theme_lint`
 * diagnostic at the issue's level, so an unknown variable fails a build that
 * throws on errors.
 *
 * @param theme - the configured `theme` option
 * @param variables - the configured variable set the theme overlays
 * @param diagnostics - collects the containment errors, the lint issues, and the gate warnings, when given
 * @returns the contained wire theme with its mirror
 */
export const bake_theme = (
	theme: Theme,
	variables: Array<StyleVariable>,
	diagnostics?: Array<GenerationDiagnostic>
): ResolvedTheme => {
	// a list containment can't read is a shape the schema refuses, so the
	// lint of the theme as given reports it, and the theme renders no variables
	const listed = Array.isArray(theme.variables);
	const wire = listed ? contain_theme(theme, diagnostics) : { ...theme, variables: [] };
	const compiled = compile_theme(wire, { variables });
	const { scheme_mirror, gates } = compiled;
	const lint = listed ? compiled.lint : lint_theme(theme, { variables });
	if (diagnostics) {
		for (const issue of lint) {
			diagnostics.push({
				phase: 'generation',
				code: 'theme_lint',
				level: issue.level,
				message: `Baked theme "${wire.name}": ${issue.message}`,
				suggestion: null,
				identifier: wire.name,
				locations: null
			});
		}
		report_gates(gates, diagnostics, {
			identifier: wire.name,
			subject: `Baked theme "${wire.name}"`,
			verb: { failed: 'fails', unchecked: 'has' },
			failed_suggestion:
				'Run compile_theme on the theme and read the gates it returns, then retune its knobs, or keep the failures if the theme gives them up knowingly.'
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
 * nothing.
 *
 * @param variables - the configured variable set
 * @param diagnostics - collects the gate warnings
 */
export const gate_configured_variables = (
	variables: Array<StyleVariable>,
	diagnostics: Array<GenerationDiagnostic>
): void => {
	const { gates } = compile_theme({ name: 'variables', variables: [] }, { variables });
	report_gates(gates, diagnostics, {
		identifier: 'variables',
		subject: 'Configured variables',
		verb: { failed: 'fail', unchecked: 'have' },
		failed_suggestion:
			'Run compile_theme with these variables and read the gates it returns, then retune them, or keep the failures if the build gives them up knowingly.'
	});
};

interface GateReportSubject {
	identifier: string;
	/** What the message names, leading it. */
	subject: string;
	/** The verbs agreeing with `subject`. */
	verb: { failed: string; unchecked: string };
	failed_suggestion: string;
}

// a gate report as warnings: the failures worst first, and the inputs the
// gates couldn't evaluate
const report_gates = (
	gates: ThemeGateReport,
	diagnostics: Array<GenerationDiagnostic>,
	subject: GateReportSubject
): void => {
	const warn = (
		code: 'theme_gate_failed' | 'theme_gate_unchecked',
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
	if (gates.failures.length) {
		warn(
			'theme_gate_failed',
			`${subject.subject} ${subject.verb.failed} accessibility gates: ${to_list(
				gates.failures.map(
					(e) =>
						`${e.gate} ${e.scheme} ${e.subject} (${round_gate_value(e.value)} against ${e.threshold})`
				)
			)}`,
			subject.failed_suggestion
		);
	}
	if (gates.unchecked.length) {
		warn(
			'theme_gate_unchecked',
			`${subject.subject} ${subject.verb.unchecked} gate inputs the checker can't evaluate: ${to_list(
				gates.unchecked.map((u) => `${u.variable}: ${u.value} (${u.reason})`)
			)}`,
			'Author those values as numbers, var() references, hex colors, or oklch() literals so the gates can read them.'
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
