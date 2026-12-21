/**
 * CSS class resolution: a class name to the definition it renders, and a
 * definition's `composes` to the declarations it combines.
 *
 * `resolve_class_name` reads a name as `[modifier:]*base` and resolves the
 * base through the registry, then the interpreters. `resolve_composes` resolves
 * each `composes` entry the same way, so an entry can name anything a class
 * in markup can, except a modified class or a ruleset.
 *
 * @internal
 *
 * @module
 */

import { to_error_message } from '@fuzdev/fuz_util/error.ts';

import type { InterpreterDiagnostic } from './diagnostics.ts';
import type {
	CssClassDefinition,
	CssClassInterpreter,
	CssClassInterpreterContext,
	CssClassInterpretResult
} from './css_class_definitions.ts';
import { get_modifier } from './modifiers.ts';
import {
	extract_segments,
	extract_and_validate_modifiers,
	has_extracted_modifiers,
	type ExtractedModifiers
} from './css_literal.ts';

// the pseudo-element modifiers whose names are also CSS properties, for
// backing off when no property set is loaded
const PSEUDO_ELEMENT_PROPERTY_NAMES: ReadonlySet<string> = new Set(['cue', 'marker']);

const NO_MODIFIERS: ExtractedModifiers = {
	media: null,
	ancestor: null,
	states: [],
	pseudo_element: null
};

const FAILED = Symbol('failed');

// with `g`, `match` returns every match and no capture groups, and with `y`,
// matching starts at the pattern's `lastIndex`, left over from the previous
// class, so a pattern carrying either matches through a copy without them
const unflagged_patterns: WeakMap<RegExp, RegExp> = new WeakMap();
const to_match_pattern = (pattern: RegExp): RegExp => {
	if (!pattern.global && !pattern.sticky) return pattern;
	let unflagged = unflagged_patterns.get(pattern);
	if (!unflagged) {
		unflagged = new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''));
		unflagged_patterns.set(pattern, unflagged);
	}
	return unflagged;
};

/**
 * A class name resolved to its definition and the modifiers stripped from
 * it, or the diagnostics of why it didn't resolve.
 */
export type ResolveClassNameResult =
	| {
			ok: true;
			definition: CssClassDefinition;
			base_class_name: string;
			modifiers: ExtractedModifiers;
			from_interpreter: boolean;
			diagnostics: Array<InterpreterDiagnostic>;
	  }
	| {
			ok: false;
			diagnostics: Array<InterpreterDiagnostic>;
			/** Whether the class failed the modifier grammar (misordered modifiers). */
			malformed: boolean;
	  };

/**
 * What a class name resolves against: the registry, the interpreters, and the
 * property set the CSS-literal interpreter validates with.
 */
export interface CssClassResolutionContext {
	class_definitions: Record<string, CssClassDefinition | undefined>;
	interpreters: Array<CssClassInterpreter>;
	/** Valid CSS properties for literal validation, or null to skip validation. */
	css_properties: Set<string> | null;
}

/**
 * Resolves a class name by the grammar `[modifier:]*base`, where the base is
 * a static definition or what an interpreter returns for it. Leading segments
 * are taken as modifiers greedily, backing off one at a time when the base
 * doesn't resolve, so a base that starts with a modifier's name - the
 * `marker` property in `marker:none` or `before:marker:none` - still
 * resolves. Modifiers in the wrong order fail outright, and so does an
 * interpreter's failure (a `{ok: false}` result, a throw, or an invalid
 * result), with no other reading of the name tried, so a class nothing claims
 * comes back with no diagnostics. Markup classes and `composes` entries
 * resolve alike.
 */
export const resolve_class_name = (
	class_name: string,
	ctx: CssClassResolutionContext
): ResolveClassNameResult => {
	const static_definition = ctx.class_definitions[class_name];
	if (static_definition) {
		return {
			ok: true,
			definition: static_definition,
			base_class_name: class_name,
			modifiers: NO_MODIFIERS,
			from_interpreter: false,
			diagnostics: []
		};
	}

	const segments = extract_segments(class_name);
	let modifier_count = 0;
	while (modifier_count < segments.length - 1 && get_modifier(segments[modifier_count]!)) {
		modifier_count++;
	}

	let grammar_error: InterpreterDiagnostic | null = null;
	for (let k = modifier_count; k >= 0; k--) {
		const attempt_diagnostics: Array<InterpreterDiagnostic> = [];
		let modifiers = NO_MODIFIERS;
		if (k > 0) {
			const extracted = extract_and_validate_modifiers(segments.slice(0, k), class_name);
			if (!extracted.ok) {
				// a pseudo-element's name can also be a property's (`marker` in
				// `before:marker:none`), so back off once to read it as the base;
				// otherwise the modifiers are in the wrong order, and backing off
				// would only reread a modifier as part of the base
				const segment = segments[k - 1]!;
				if (
					grammar_error ||
					get_modifier(segment)?.type !== 'pseudo-element' ||
					!(ctx.css_properties ?? PSEUDO_ELEMENT_PROPERTY_NAMES).has(segment)
				) {
					return { ok: false, diagnostics: [grammar_error ?? extracted.error], malformed: true };
				}
				grammar_error = extracted.error;
				continue;
			}
			modifiers = extracted.modifiers;
		}
		const base_class_name = k > 0 ? segments.slice(k).join(':') : class_name;
		const base = resolve_base_class(base_class_name, ctx, attempt_diagnostics);
		if (base === FAILED) {
			// after backing off a pseudo-element's name, the name is misordered
			// whichever reading fails, so the grammar error stands for it
			return grammar_error
				? { ok: false, diagnostics: [grammar_error], malformed: true }
				: { ok: false, diagnostics: attempt_diagnostics, malformed: false };
		}
		if (base) {
			return {
				ok: true,
				definition: base.definition,
				base_class_name,
				modifiers,
				from_interpreter: base.from_interpreter,
				diagnostics: attempt_diagnostics
			};
		}
	}
	if (grammar_error) return { ok: false, diagnostics: [grammar_error], malformed: true };
	return { ok: false, diagnostics: [], malformed: false };
};

// a base class name's static definition, the first interpreter's result for
// it, `FAILED` after reporting an interpreter that failed it, or null when
// nothing claims it. Only the warnings of the interpreter whose result is
// used reach `diagnostics`
const resolve_base_class = (
	base_class_name: string,
	ctx: CssClassResolutionContext,
	diagnostics: Array<InterpreterDiagnostic>
): { definition: CssClassDefinition; from_interpreter: boolean } | typeof FAILED | null => {
	const static_definition = ctx.class_definitions[base_class_name];
	if (static_definition) return { definition: static_definition, from_interpreter: false };
	for (const interpreter of ctx.interpreters) {
		const matched = base_class_name.match(to_match_pattern(interpreter.pattern));
		if (!matched) continue;
		const warnings: Array<InterpreterDiagnostic> = [];
		const interpreter_ctx: CssClassInterpreterContext = {
			warn: (message, suggestion = null, code = 'class_interpreter') => {
				warnings.push({ code, level: 'warning', identifier: base_class_name, message, suggestion });
			},
			class_definitions: ctx.class_definitions,
			css_properties: ctx.css_properties
		};
		let result: unknown;
		try {
			result = interpreter.interpret(matched, interpreter_ctx);
		} catch (e) {
			// one class's broken interpreter shouldn't take down the whole render
			diagnostics.push({
				code: 'class_interpreter_threw',
				level: 'error',
				identifier: base_class_name,
				message: `Interpreter ${String(interpreter.pattern)} threw: ${to_error_message(e)}`,
				suggestion: null
			});
			return FAILED;
		}
		if (result === null) continue;
		if (!is_interpret_result(result)) {
			// plain JS can return anything, and an unrecognized result dropped
			// silently would read as a class nothing claims. An async
			// interpreter's rejection is handled here, since unhandled it would
			// end the process rather than fail the class
			if (is_thenable(result)) result.then(undefined, () => undefined);
			diagnostics.push({
				code: 'class_interpreter_invalid',
				level: 'error',
				identifier: base_class_name,
				message: `Interpreter ${String(interpreter.pattern)} returned an invalid result`,
				suggestion: 'Return {ok: true, definition}, {ok: false, message}, or null'
			});
			return FAILED;
		}
		diagnostics.push(...warnings);
		if (!result.ok) {
			diagnostics.push({
				code: result.code ?? 'class_interpreter',
				level: 'error',
				identifier: base_class_name,
				message: result.message,
				suggestion: result.suggestion ?? null
			});
			return FAILED;
		}
		return { definition: result.definition, from_interpreter: true };
	}
	return null;
};

const is_thenable = (value: unknown): value is PromiseLike<unknown> =>
	typeof value === 'object' &&
	value !== null &&
	'then' in value &&
	typeof value.then === 'function';

const is_interpret_result = (value: unknown): value is CssClassInterpretResult => {
	if (typeof value !== 'object' || value === null || !('ok' in value)) return false;
	if (value.ok === true) {
		return (
			'definition' in value && typeof value.definition === 'object' && value.definition !== null
		);
	}
	return value.ok === false && 'message' in value && typeof value.message === 'string';
};

/**
 * Result from resolving a `composes` array to combined declarations.
 */
export type ResolveComposesResult =
	| { ok: true; declaration: string; warnings: Array<InterpreterDiagnostic> | null }
	| { ok: false; error: InterpreterDiagnostic };

/**
 * How deep `composes` may nest, counting the class being resolved's own
 * `composes` as the first level. An interpreter can return a definition
 * composing a class it interprets too (`y-1` composing `y-2`), a chain no
 * cycle check ends.
 */
export const COMPOSES_DEPTH_MAX = 16;

/**
 * Resolves a class definition's declaration, handling `composes` composition.
 *
 * If the definition has a `composes` property, resolves those classes recursively
 * and combines with any explicit `declaration`. If no `composes`, returns the
 * explicit `declaration` directly.
 *
 * @param def - the class definition to resolve
 * @param class_name - the name of the class being resolved (for error messages)
 * @param ctx - what `composes` entries resolve against
 * @returns combined declaration or an error
 */
export const resolve_class_definition = (
	def: CssClassDefinition,
	class_name: string,
	ctx: CssClassResolutionContext
): ResolveComposesResult => {
	let warnings: Array<InterpreterDiagnostic> | null = null;

	// Handle composes-based definitions
	if ('composes' in def && def.composes) {
		const result = resolve_composes(def.composes, {
			...ctx,
			class_name,
			resolution_stack: new Set([class_name]),
			visited: new Set()
		});
		if (!result.ok) return result;

		// Combine resolved declarations with explicit declaration (if present)
		let combined = result.declaration;
		if ('declaration' in def) {
			const trimmed = def.declaration?.trim();
			if (trimmed) {
				combined = combined ? `${combined} ${trimmed}` : trimmed;
			} else if (def.declaration !== undefined) {
				// Warn about empty declaration
				warnings = result.warnings ? [...result.warnings] : [];
				warnings.push({
					code: 'class_declaration_empty',
					level: 'warning',
					identifier: class_name,
					message: `Class "${class_name}" has an empty declaration`,
					suggestion: 'Remove the empty declaration property or add CSS'
				});
			}
		}
		if (!warnings && result.warnings) {
			warnings = result.warnings;
		}
		return { ok: true, declaration: combined, warnings };
	}

	// Handle declaration-only definitions
	if ('declaration' in def) {
		const trimmed = def.declaration?.trim();
		if (!trimmed && def.declaration !== undefined) {
			warnings = [
				{
					code: 'class_declaration_empty',
					level: 'warning',
					identifier: class_name,
					message: `Class "${class_name}" has an empty declaration`,
					suggestion: 'Remove the empty declaration property or add CSS'
				}
			];
		}
		return { ok: true, declaration: trimmed ?? '', warnings };
	}

	// Ruleset definitions don't have a single declaration
	return { ok: true, declaration: '', warnings: null };
};

/**
 * Options for `resolve_composes`: what entries resolve against, and the
 * recursion's state.
 */
export interface ResolveComposesOptions extends CssClassResolutionContext {
	/** The class being defined, named in diagnostics. */
	class_name: string;
	/** The classes currently being resolved, for cycle detection and the depth limit. */
	resolution_stack: Set<string>;
	/** Every class already resolved, for deduplication. */
	visited: Set<string>;
}

/**
 * Resolves an array of class names to their combined CSS declarations.
 *
 * Each entry resolves like a class in markup (`resolve_class_name`), so it
 * can name a static definition or a class an interpreter matches, CSS
 * literals included when the CSS-literal interpreter is configured. An entry
 * that resolves with modifiers or to a `ruleset` is an error, since neither
 * merges into one declaration block, and so is one nothing resolves.
 * Nested `composes` resolve recursively, up to `COMPOSES_DEPTH_MAX` levels.
 *
 * Deduplication behavior:
 * - Diamond dependencies (class reached via different composition branches) are silently skipped
 * - Redundant listings (class already included by an earlier sibling in this array) emit a warning
 *
 * @param class_names - array of class names to resolve
 * @param options - what entries resolve against, and the recursion's state
 * @returns combined declarations or an error
 * @mutates `options.resolution_stack` - temporarily adds/removes names during recursion
 * @mutates `options.visited` - adds resolved class names for deduplication
 */
export const resolve_composes = (
	class_names: Array<string>,
	options: ResolveComposesOptions
): ResolveComposesResult => {
	const { class_name: original_class_name, resolution_stack, visited } = options;
	const declarations: Array<string> = [];
	let warnings: Array<InterpreterDiagnostic> | null = null;

	// Snapshot of visited at start - classes added during this array's processing are redundant
	const visited_at_start: ReadonlySet<string> = new Set(visited);

	for (const name of class_names) {
		// Cycle detection (current path)
		if (resolution_stack.has(name)) {
			const cycle_path = [...resolution_stack, name].join(' → ');
			return {
				ok: false,
				error: {
					code: 'class_composes_cycle',
					level: 'error',
					identifier: original_class_name,
					message: `Circular reference detected: ${cycle_path}`,
					suggestion: 'Remove the circular dependency from composes arrays'
				}
			};
		}

		// Deduplication - skip if already resolved
		if (visited.has(name)) {
			// Warn if redundant (added during this array's processing), not diamond (was already there)
			if (!visited_at_start.has(name)) {
				warnings ??= [];
				warnings.push({
					code: 'class_composes_redundant',
					level: 'warning',
					identifier: original_class_name,
					message: `Class "${name}" is redundant`,
					suggestion: 'Already included by another class in this definition'
				});
			}
			continue;
		}

		const resolved = resolve_class_name(name, options);
		if (!resolved.ok) {
			// a failure carries its error; a class nothing claims carries none
			const error = resolved.diagnostics.find((d) => d.level === 'error');
			return {
				ok: false,
				error: error
					? { ...error, identifier: original_class_name }
					: {
							code: 'class_composes_unknown',
							level: 'error',
							identifier: original_class_name,
							message: `Unknown class "${name}" in composes array`,
							suggestion: `Check that "${name}" is defined in class_definitions or matched by a class interpreter`
						}
			};
		}

		if (has_extracted_modifiers(resolved.modifiers)) {
			return {
				ok: false,
				error: {
					code: 'class_composes_modified',
					level: 'error',
					identifier: original_class_name,
					message: `Modified class "${name}" cannot be used in composes array`,
					suggestion: 'Apply modified classes directly in markup, not in composes arrays'
				}
			};
		}

		const def = resolved.definition;

		// Ruleset not allowed in composes
		if (def.ruleset) {
			return {
				ok: false,
				error: {
					code: 'class_composes_ruleset',
					level: 'error',
					identifier: original_class_name,
					message: `Cannot reference ruleset class "${name}" in composes array`,
					suggestion: 'Ruleset classes have multiple selectors and cannot be inlined'
				}
			};
		}

		if (resolved.diagnostics.length) {
			warnings ??= [];
			warnings.push(...resolved.diagnostics);
		}

		// Mark as visited before processing (for deduplication)
		visited.add(name);

		// Recursive resolution for nested composes
		if (def.composes?.length) {
			if (resolution_stack.size >= COMPOSES_DEPTH_MAX) {
				return {
					ok: false,
					error: {
						code: 'class_composes_depth',
						level: 'error',
						identifier: original_class_name,
						message: `Composes nesting exceeds ${COMPOSES_DEPTH_MAX} levels: ${[
							...resolution_stack,
							name
						].join(' → ')}`,
						suggestion: "Flatten the composes chain, or end an interpreter's chain of classes"
					}
				};
			}
			resolution_stack.add(name);
			const nested = resolve_composes(def.composes, options);
			resolution_stack.delete(name);
			if (!nested.ok) return nested; // Propagate error
			if (nested.declaration) {
				declarations.push(nested.declaration);
			}
			if (nested.warnings) {
				warnings ??= [];
				warnings.push(...nested.warnings);
			}
		}

		// Add the declaration if present (trimmed)
		if ('declaration' in def) {
			const trimmed = def.declaration?.trim();
			if (trimmed) {
				declarations.push(trimmed);
			} else if (def.declaration !== undefined) {
				// Warn about empty declaration
				warnings ??= [];
				warnings.push({
					code: 'class_declaration_empty',
					level: 'warning',
					identifier: name,
					message: `Class "${name}" has an empty declaration`,
					suggestion: 'Remove the empty declaration property or add CSS'
				});
			}
		}
	}

	return { ok: true, declaration: declarations.join(' '), warnings };
};
