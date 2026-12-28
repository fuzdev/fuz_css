/**
 * Resolves a class name to its definition, and a definition's `composes` to the
 * declarations it combines. `CssClassDefinitionComposition.composes` says what an entry
 * can name.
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
import { strip_css_comments } from './css_variable_utils.ts';

/**
 * The pseudo-element modifiers whose names are also CSS properties. It stands in for
 * the property set when none is loaded.
 */
const PSEUDO_ELEMENT_PROPERTY_NAMES: ReadonlySet<string> = new Set(['cue', 'marker']);

const NO_MODIFIERS: ExtractedModifiers = {
	media: null,
	ancestor: null,
	states: [],
	pseudo_element: null
};

const FAILED = Symbol('failed');

const unflagged_patterns: WeakMap<RegExp, RegExp> = new WeakMap();

/**
 * The pattern without its `g` and `y` flags. With `g`, `match` returns every match and
 * no capture groups. With `y`, it starts at the pattern's `lastIndex`, left over from
 * the previous class.
 */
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
 * A class name's definition and modifiers, with any warnings from the interpreter that
 * made it. For a name that didn't resolve, the diagnostics say why, and are empty when its
 * modifiers are in order and nothing claims it.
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
			/** Whether the modifiers are at fault, out of order or in conflict. */
			malformed: boolean;
	  };

export interface CssClassResolutionContext {
	class_definitions: Record<string, CssClassDefinition | undefined>;
	interpreters: Array<CssClassInterpreter>;
	/**
	 * The property names a CSS literal can use, or null to check only a name's shape
	 * (`is_valid_css_property`).
	 */
	css_properties: Set<string> | null;
}

/**
 * Resolves a class name to its definition and modifiers. A name is `[modifier:]*base`,
 * and the base is in the registry, or an interpreter returns a definition for it. A name
 * that's in the registry whole, colons included, resolves to that entry with no modifiers.
 *
 * All the leading segments that name a modifier are read as modifiers first. When the
 * rest doesn't resolve, the last modifier is read as part of the base instead, and so
 * on. That's how `marker:none` resolves, because `marker` is both a modifier and a
 * property.
 *
 * An interpreter that fails ends the search. So do modifiers that are out of order or in
 * conflict, though `before:marker:none` still resolves, because `marker` is also a
 * property.
 */
export const resolve_class_name = (
	class_name: string,
	ctx: CssClassResolutionContext
): ResolveClassNameResult => {
	const static_definition = get_class_definition(class_name, ctx);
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
				// `before:marker:none`), so back off once to read it as the base,
				// unless what follows is a class (`before:marker:p_md`);
				// otherwise the modifiers are out of order or in conflict, and backing
				// off would only reread a modifier as part of the base
				const segment = segments[k - 1]!;
				if (
					grammar_error ||
					get_modifier(segment)?.type !== 'pseudo-element' ||
					!(ctx.css_properties ?? PSEUDO_ELEMENT_PROPERTY_NAMES).has(segment) ||
					is_class(segments.slice(k).join(':'), ctx)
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
			// after backing off a pseudo-element's name, the modifiers are out of order
			// or in conflict whichever reading fails, so the grammar error stands for it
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

/** The registry's own entry, so `constructor` doesn't find the one on `Object.prototype`. */
const get_class_definition = (
	name: string,
	ctx: CssClassResolutionContext
): CssClassDefinition | undefined =>
	Object.hasOwn(ctx.class_definitions, name) ? ctx.class_definitions[name] : undefined;

/**
 * The definition of a name without its modifiers, `FAILED` when an interpreter failed
 * it, or null when nothing claims it.
 *
 * @mutates `diagnostics` - adds why it failed, and the warnings of the interpreter whose result is used
 */
const resolve_base_class = (
	base_class_name: string,
	ctx: CssClassResolutionContext,
	diagnostics: Array<InterpreterDiagnostic>
): { definition: CssClassDefinition; from_interpreter: boolean } | typeof FAILED | null => {
	const static_definition = get_class_definition(base_class_name, ctx);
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

/** Whether the registry has the name or an interpreter returns a definition for it. */
const is_class = (name: string, ctx: CssClassResolutionContext): boolean => {
	const base = resolve_base_class(name, ctx, []);
	return base !== null && base !== FAILED;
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
 * Declarations combined into one string, which is empty when there are none, or the first
 * error found.
 */
export type ResolveComposesResult =
	| { ok: true; declaration: string; warnings: Array<InterpreterDiagnostic> | null }
	| { ok: false; error: InterpreterDiagnostic };

/**
 * Joins declaration blocks, adding a semicolon after each but the last, unless it already
 * ends in one, comments aside. A block ending in `}` gets one too, since that can be the end
 * of a custom property's value (`--x: {a: b}`).
 */
const join_declarations = (blocks: Array<string>): string =>
	blocks
		.map((block, i) =>
			i === blocks.length - 1 || strip_css_comments(block).trimEnd().endsWith(';')
				? block
				: `${block};`
		)
		.join(' ');

/**
 * How many levels deep `composes` may nest. The `composes` of the class being resolved is
 * the first level. An interpreter can return a definition composing a class it interprets
 * too (`y-1` composing `y-2`), a chain no cycle check ends.
 */
export const COMPOSES_DEPTH_MAX = 16;

/**
 * The declarations a definition renders: those of its `composes`, then its own. A
 * ruleset gives an empty string.
 *
 * @param class_name - the name `def` is defined under, for diagnostics and cycle detection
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
			visited: new Map()
		});
		if (!result.ok) return result;

		// Combine resolved declarations with explicit declaration (if present)
		let combined = result.declaration;
		if ('declaration' in def) {
			const trimmed = def.declaration?.trim();
			if (trimmed) {
				combined = combined ? join_declarations([combined, trimmed]) : trimmed;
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

/** What `composes` entries resolve against, and the state that every level of nesting shares. */
export interface ResolveComposesOptions extends CssClassResolutionContext {
	/** The class being defined, named in diagnostics. */
	class_name: string;
	/**
	 * The classes being resolved, the outermost one included, for cycle detection and the
	 * depth limit.
	 */
	resolution_stack: Set<string>;
	/** Every class already resolved, with the declarations it adds, by the class each is from. */
	visited: Map<string, ReadonlyMap<string, string>>;
}

/**
 * Combines the declarations of the classes in a `composes` array, in order, with nested
 * `composes` followed. `CssClassDefinitionComposition.composes` says what an entry can name.
 *
 * A class reached more than once counts only the last time, which gives what the cascade
 * would if it were written each time. The repeat is a warning when an earlier entry of the
 * same array was the first to reach the class, as itself or through its own `composes`. It's
 * silent when the class was reached before this array, as when two entries both compose it.
 *
 * @mutates `options.visited` - adds the classes resolved
 */
export const resolve_composes = (
	class_names: Array<string>,
	options: ResolveComposesOptions
): ResolveComposesResult => {
	const collected = collect_composes(class_names, options);
	return collected.ok
		? {
				ok: true,
				declaration: join_declarations([...collected.declarations.values()]),
				warnings: collected.warnings
			}
		: collected;
};

/** Adds declarations after the ones collected, moving those of a class that's there already. */
const append_declarations = (to: Map<string, string>, from: ReadonlyMap<string, string>): void => {
	for (const [name, declaration] of from) {
		to.delete(name);
		to.set(name, declaration);
	}
};

/** `resolve_composes` with the declarations apart, by the class each is from, in order. */
const collect_composes = (
	class_names: Array<string>,
	options: ResolveComposesOptions
):
	| {
			ok: true;
			declarations: Map<string, string>;
			warnings: Array<InterpreterDiagnostic> | null;
	  }
	| { ok: false; error: InterpreterDiagnostic } => {
	const { class_name: original_class_name, resolution_stack, visited } = options;
	const declarations: Map<string, string> = new Map();
	let warnings: Array<InterpreterDiagnostic> | null = null;

	// Snapshot of visited at start - classes added during this array's processing are redundant
	const visited_at_start: ReadonlySet<string> = new Set(visited.keys());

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

		// Deduplication - a class already resolved only moves to the end
		const repeated = visited.get(name);
		if (repeated) {
			// Warn if redundant (added during this array's processing), not diamond (was already there)
			if (!visited_at_start.has(name)) {
				warnings ??= [];
				warnings.push({
					code: 'class_composes_redundant',
					level: 'warning',
					identifier: original_class_name,
					message: `Class "${name}" is already included by an earlier entry`,
					suggestion: 'Remove it, unless it is repeated so its declarations come last'
				});
			}
			append_declarations(declarations, repeated);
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
		if (def.ruleset !== undefined) {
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

		const added: Map<string, string> = new Map();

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
			const nested = collect_composes(def.composes, options);
			resolution_stack.delete(name);
			if (!nested.ok) return nested; // Propagate error
			append_declarations(added, nested.declarations);
			if (nested.warnings) {
				warnings ??= [];
				warnings.push(...nested.warnings);
			}
		}

		// Add the declaration if present (trimmed)
		if ('declaration' in def) {
			const trimmed = def.declaration?.trim();
			if (trimmed) {
				added.set(name, trimmed);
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

		visited.set(name, added);
		append_declarations(declarations, added);
	}

	return { ok: true, declarations, warnings };
};
