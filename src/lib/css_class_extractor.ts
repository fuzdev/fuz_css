/**
 * AST-based extraction of CSS classes, element names, and comment hints from
 * Svelte, HTML, and TS/JS files.
 *
 * Classes are found in:
 * - `class="box row"` - string attributes, `className` in JSX too
 * - `class={{ active, disabled: !enabled }}` - object attributes, by key
 * - `class={[cond && 'box', 'display:flex']}` - array attributes
 * - `class:active={cond}` - class directives
 * - `clsx('foo', { bar: true })` - calls to `clsx`, `cn`, and the like
 * - `const button_class = 'box'` - variables and object properties with class-related names
 * - `const foo = 'box'` with `class={foo}` - variables a class attribute names
 * - `{ class: foo = 'box' }` - a default in a destructuring pattern or a parameter list,
 *   by the same two rules
 *
 * In Svelte markup, the declarations of `{@const}`, `{const}`, `{let}`, `{#snippet}`,
 * `{#each}`, and `{#await}` are read as a script's are. Any other call, variable, or
 * object property outside a class attribute isn't, and in HTML markup none is.
 *
 * Comment hints add what can't be detected, like a name built at runtime:
 * - `// @fuz-classes class1 class2`
 * - `// @fuz-elements element1 element2`
 * - `// @fuz-variables var1 var2` - CSS variables, without the `--`
 *
 * @internal
 *
 * @module
 */

import { parse as parse_svelte, type AST } from 'svelte/compiler';
import { walk, type Visitors } from 'zimmerframe';
import { Parser, type Node, type Options, type Program } from 'acorn';
import { tsPlugin } from '@sveltejs/acorn-typescript';
import { to_error_message } from '@fuzdev/fuz_util/error.ts';

import { type SourceLocation, type ExtractionDiagnostic } from './diagnostics.ts';
import { css_value_is_contained } from './css_containment.ts';

//
// Types
//

/**
 * What extraction finds in one file, less `tracked_vars`, which isn't cached. An
 * empty collection is `null`.
 */
export interface ExtractionData {
	/** Each class name with the locations it was found at. */
	classes: Map<string, Array<SourceLocation>> | null;
	/**
	 * Classes from `@fuz-classes` comments, which are in `classes` too. Generation
	 * reports an unresolved one as an error.
	 */
	explicit_classes: Set<string> | null;
	diagnostics: Array<ExtractionDiagnostic> | null;
	/** Element names in lowercase, `@fuz-elements` hints included. */
	elements: Set<string> | null;
	/**
	 * Variables from `@fuz-variables` comments. Generation reports one the theme
	 * lacks as an error.
	 */
	explicit_variables: Set<string> | null;
}

/**
 * The full result of extracting from one file. Problems are in `diagnostics`
 * rather than thrown. When the file itself fails to parse, everything but
 * `diagnostics` is `null`.
 */
export interface ExtractionResult extends ExtractionData {
	/** Variable names collected from class attributes. */
	tracked_vars: Set<string> | null;
}

export interface ExtractCssClassesOptions {
	/**
	 * Its extension selects the parser (see `extract_css_classes_with_locations`),
	 * and it is the `file` of each location.
	 * @default '<unknown>'
	 */
	filename?: string;
}

//
// Utilities
//

/**
 * Converts character offsets to line and column positions, by binary search over
 * the line starts. Build one per source and reuse it.
 */
export class SourceIndex {
	private line_starts: Array<number>;

	constructor(source: string) {
		this.line_starts = [0];
		for (let i = 0; i < source.length; i++) {
			if (source[i] === '\n') this.line_starts.push(i + 1);
		}
	}

	/**
	 * Converts a character offset to a location, whose line and column are 1-based.
	 *
	 * @param offset - 0-based
	 */
	get_location(offset: number, file: string): SourceLocation {
		let low = 0;
		let high = this.line_starts.length - 1;
		while (low < high) {
			const mid = Math.ceil((low + high) / 2);
			if (this.line_starts[mid]! <= offset) low = mid;
			else high = mid - 1;
		}
		return { file, line: low + 1, column: offset - this.line_starts[low]! + 1 };
	}
}

const add_class_with_location = (
	classes: Map<string, Array<SourceLocation>>,
	class_name: string,
	location: SourceLocation
): void => {
	const existing = classes.get(class_name);
	if (existing) {
		// More than one visitor can reach the same string, like a `clsx` call in a JSX attribute
		if (!existing.some((l) => l.line === location.line && l.column === location.column)) {
			existing.push(location);
		}
	} else {
		classes.set(class_name, [location]);
	}
};

const CLASS_UTILITY_FUNCTIONS = new Set([
	'clsx', // clsx package
	'cn', // common alias (shadcn/ui convention)
	'classNames', // classnames package
	'classnames', // lowercase variant
	'cx' // emotion and other libs
]);

/** Svelte 5 runes that wrap expressions we should extract from. */
const SVELTE_RUNES = new Set(['$derived', '$state', '$bindable']);

const CLASS_NAME_PATTERN = /(class|classes|class_?names?|class_?lists?)$/i;

interface WalkState {
	classes: Map<string, Array<SourceLocation>>;
	explicit_classes: Set<string>;
	/** Variable names found while `in_class_context`, to extract from their initializers and defaults. */
	tracked_vars: Set<string>;
	/**
	 * Variables that match `CLASS_NAME_PATTERN`, with their initializers. `walk_script`
	 * extracts these, so the tracked variables pass skips them.
	 */
	class_name_vars: Map<string, unknown>;
	/** Whether an identifier is added to `tracked_vars`. */
	in_class_context: boolean;
	file: string;
	/** Whether the markup is HTML, where a capitalized tag is an element, not a component. */
	is_html: boolean;
	/** Null for a TS/JS file, where acorn gives each node a line and column. */
	source_index: SourceIndex | null;
	/** How far a node's offset is past its place in the file, for the `HTML_WRAPPER_NAME` tag. */
	offset_shift: number;
	diagnostics: Array<ExtractionDiagnostic>;
	elements: Set<string>;
	explicit_variables: Set<string>;
}

const create_walk_state = (
	file: string,
	source_index: SourceIndex | null,
	is_html = false
): WalkState => ({
	classes: new Map(),
	explicit_classes: new Set(),
	tracked_vars: new Set(),
	class_name_vars: new Map(),
	in_class_context: false,
	file,
	is_html,
	source_index,
	offset_shift: 0,
	diagnostics: [],
	elements: new Set(),
	explicit_variables: new Set()
});

const finalize_extraction_result = (state: WalkState): ExtractionResult => ({
	classes: state.classes.size > 0 ? state.classes : null,
	explicit_classes: state.explicit_classes.size > 0 ? state.explicit_classes : null,
	tracked_vars: state.tracked_vars.size > 0 ? state.tracked_vars : null,
	diagnostics: state.diagnostics.length > 0 ? state.diagnostics : null,
	elements: state.elements.size > 0 ? state.elements : null,
	explicit_variables: state.explicit_variables.size > 0 ? state.explicit_variables : null
});

const empty_extraction_result = (diagnostics: Array<ExtractionDiagnostic>): ExtractionResult => ({
	classes: null,
	explicit_classes: null,
	tracked_vars: null,
	diagnostics: diagnostics.length > 0 ? diagnostics : null,
	elements: null,
	explicit_variables: null
});

const add_class = (state: WalkState, class_name: string, location: SourceLocation): void => {
	add_class_with_location(state.classes, class_name, location);
};

const location_from_offset = (state: WalkState, offset: number): SourceLocation => {
	if (state.source_index) {
		return state.source_index.get_location(offset - state.offset_shift, state.file);
	}
	// Fallback for script context (should have line/column from AST)
	return { file: state.file, line: 1, column: 1 };
};

/** The location of a node in an expression or a script. */
const to_node_location = (node: unknown, state: WalkState): SourceLocation => {
	const { start, loc } = node as {
		start?: number;
		loc?: { start: { line: number; column: number } };
	};
	// the offset first, as only it is corrected for the `HTML_WRAPPER_NAME` tag
	if (start !== undefined && state.source_index) return location_from_offset(state, start);
	return loc
		? { file: state.file, line: loc.start.line, column: loc.start.column + 1 }
		: { file: state.file, line: 1, column: 1 };
};

/**
 * @param subject - what failed to parse, as the message names it
 * @param location - where the source or script begins
 */
const create_parse_failed_diagnostic = (
	subject: string,
	err: unknown,
	location: SourceLocation
): ExtractionDiagnostic => ({
	phase: 'extraction',
	code: 'file_parse_failed',
	level: 'warning',
	message: `Failed to parse ${subject}: ${to_error_message(err, 'unknown error')}`,
	suggestion: 'Check for syntax errors in the file',
	location
});

export const extract_from_svelte = (source: string, file = '<unknown>'): ExtractionResult =>
	extract_from_markup(source, file, false);

/**
 * Extracts from an HTML file: its markup, parsed as Svelte's, and its inline
 * JS, classic or module.
 *
 * Each script stands alone: a data block like JSON is skipped, and a syntax error is
 * reported and costs only that script.
 */
export const extract_from_html = (source: string, file = '<unknown>'): ExtractionResult =>
	extract_from_markup(source, file, true);

/**
 * The element an HTML file is parsed inside when it fails to parse as it is. To Svelte's
 * parser a `<script>` or `<style>` outside any element is the component's own, so it allows
 * one and has to parse it. Inside an element each is raw text, and an element left open is
 * closed. No page has an element of this name.
 */
const HTML_WRAPPER_NAME = 'fuz-html-file';

interface ParsedMarkup {
	fragment: AST.Fragment;
	/** The scripts Svelte's parser takes as the component's own. */
	scripts: Array<AST.Script | null>;
	/** `WalkState.offset_shift` for the fragment. */
	offset_shift: number;
}

const parse_markup = (source: string): ParsedMarkup => {
	const { fragment, instance, module } = parse_svelte(source, { modern: true });
	return { fragment, scripts: [instance, module], offset_shift: 0 };
};

/**
 * Parses an HTML file as it is, so that everything Svelte's parser takes outside an element
 * works, and otherwise inside `HTML_WRAPPER_NAME`.
 *
 * @throws Error if both fail, with the message that describes the file
 */
const parse_html = (source: string): ParsedMarkup => {
	try {
		return parse_markup(source);
	} catch (unwrapped_error) {
		const wrapper_tag = `<${HTML_WRAPPER_NAME}>`;
		// inside an element the parser doesn't take the whitespace in `</script >`
		const content = source.replace(/<\/(script|style)(\s+)>/g, '</$1>$2');
		try {
			const { fragment } = parse_markup(`${wrapper_tag}${content}</${HTML_WRAPPER_NAME}>`);
			return {
				fragment: (fragment.nodes[0] as AST.RegularElement).fragment,
				scripts: [],
				offset_shift: wrapper_tag.length
			};
		} catch (error) {
			const to_code = (e: unknown): string => String((e as { code?: unknown }).code);
			// a tag like `<svelte:head>`, which only the wrapper keeps from being at the top level
			if (to_code(error) === 'svelte_meta_invalid_placement') throw unwrapped_error;
			// the parser reached the wrapper's end tag with something still open, so the message
			// is about that tag, not the file
			const error_end = (error as { position?: [number, number] }).position?.[1] ?? 0;
			if (error_end >= wrapper_tag.length + content.length) {
				throw to_code(unwrapped_error).endsWith('_unclosed')
					? unwrapped_error
					: new Error('A tag, block, expression, or comment was left open', { cause: error });
			}
			throw error;
		}
	}
};

/**
 * Extracts from Svelte or HTML source.
 *
 * @param is_html - whether to read the inline scripts nested in the markup,
 *   which are ordinary elements to Svelte's parser, to skip scripts that aren't
 *   JS, and to count a capitalized tag as an element, not a component
 */
const extract_from_markup = (source: string, file: string, is_html: boolean): ExtractionResult => {
	// Svelte's parser removes a byte order mark, so its offsets index the source without one
	if (source.charCodeAt(0) === 0xfeff) return extract_from_markup(source.slice(1), file, is_html);

	let markup: ParsedMarkup;
	try {
		markup = is_html ? parse_html(source) : parse_markup(source);
	} catch (err) {
		return empty_extraction_result([
			create_parse_failed_diagnostic(is_html ? 'HTML file' : 'Svelte file', err, {
				file,
				line: 1,
				column: 1
			})
		]);
	}

	const state = create_walk_state(file, new SourceIndex(source), is_html);
	const { fragment, scripts, offset_shift } = markup;
	state.offset_shift = offset_shift;

	extract_fuz_comments_from_svelte(fragment, state);

	walk_template(fragment, state);

	// Walk the script ASTs (instance, module, and HTML inline) including @fuz-* comments
	for (const script of scripts) {
		if (!script || (is_html && !get_inline_script_type(script.attributes))) continue;
		extract_fuz_comments_from_script(script, source, state);
		walk_script(script.content, state);
	}
	if (is_html) extract_from_inline_scripts(fragment, source, state);

	// The tracked variables need no second pass: the template was walked first, so
	// `walk_script` already extracted them

	return finalize_extraction_result(state);
};

/** The JavaScript MIME type essences of the MIME Sniffing spec. */
const JS_MIME_TYPE_MATCHER =
	/^(?:(?:application|text)\/(?:x-)?(?:java|ecma)script|text\/(?:javascript1\.[0-5]|jscript|livescript))$/i;

/**
 * Determines how a browser runs an inline script, following the HTML spec's
 * "prepare the script element".
 *
 * @param attributes - the script element's attributes
 * @returns the acorn source type, or `null` when the element holds no inline
 *   JS: a data block (`application/json`, `importmap`, a template), or
 *   a script with `src`, whose body is ignored
 */
const get_inline_script_type = (
	attributes: AST.RegularElement['attributes']
): 'script' | 'module' | null => {
	const values: Map<string, string> = new Map();
	for (const attr of attributes) {
		if (attr.type !== 'Attribute') continue;
		const parts = attr.value === true ? [] : [attr.value].flat();
		// a mustache is literal text in HTML, and in no JS type
		const value = parts.map((part) => (part.type === 'Text' ? part.data : '{}')).join('');
		values.set(attr.name.toLowerCase(), value);
	}
	if (values.has('src')) return null;
	const language = values.get('language');
	const type = values.get('type') ?? (language ? `text/${language}` : '');
	if (type === '' || JS_MIME_TYPE_MATCHER.test(type.trim())) return 'script';
	return type.toLowerCase() === 'module' ? 'module' : null;
};

/**
 * Extracts from the inline scripts nested in an HTML document's markup, in
 * document order, their `@fuz-*` comments included. Svelte's parser gives each
 * as an element holding raw text.
 *
 * @mutates state - adds what the scripts hold, and a diagnostic for each that failed to parse
 */
const extract_from_inline_scripts = (
	fragment: AST.Fragment,
	source: string,
	state: WalkState
): void => {
	// the scripts are parsed from the file itself
	const script_state: WalkState = { ...state, offset_shift: 0 };
	walk(fragment as AST.SvelteNode, null, {
		RegularElement(node, { next }) {
			const text = node.name === 'script' ? node.fragment.nodes[0] : undefined;
			if (!text) {
				next();
				return;
			}
			const source_type = get_inline_script_type(node.attributes);
			if (!source_type) return;
			try {
				const { ast, comments } = parse_script(
					(options) =>
						InlineScriptParser.parse_from(
							source.slice(0, text.end - state.offset_shift),
							options,
							text.start - state.offset_shift
						),
					source_type
				);
				process_script_comments(comments, script_state);
				walk_script(ast, script_state);
			} catch (err) {
				state.diagnostics.push(
					create_parse_failed_diagnostic(
						'inline script',
						err,
						location_from_offset(state, node.start)
					)
				);
			}
		}
	});
};

/**
 * Parses a script from its position in the file, so every position acorn
 * gives is the file's, its error messages included. acorn's own `parse` takes
 * no start, and `parseExpressionAt` reads only an expression.
 */
class InlineScriptParser extends Parser {
	static parse_from(source: string, options: Options, start: number): Program {
		return new InlineScriptParser(options, source, start).parse();
	}
}

/** A comment acorn found in a script, with its 1-based line and 0-based column. */
interface ScriptComment {
	value: string;
	start: { line: number; column: number };
}

/**
 * Parses a script, collecting its comments through acorn's `onComment` callback.
 *
 * @throws SyntaxError if the script doesn't parse
 */
const parse_script = (
	parse: (options: Options) => Program,
	source_type: 'script' | 'module'
): { ast: Node; comments: Array<ScriptComment> } => {
	const comments: Array<ScriptComment> = [];
	const ast = parse({
		ecmaVersion: 'latest',
		sourceType: source_type,
		locations: true,
		onComment: (_block, text, _start, _end, start_loc) => {
			if (start_loc) comments.push({ value: text, start: start_loc });
		}
	});
	return { ast, comments };
};

/**
 * Processes a script's comments for `@fuz-*` annotations.
 *
 * @param origin - where in the file the source the comments were parsed from begins
 */
const process_script_comments = (
	comments: Array<ScriptComment>,
	state: WalkState,
	origin: SourceLocation = { file: state.file, line: 1, column: 1 }
): void => {
	for (const { value, start } of comments) {
		process_fuz_comment(
			value,
			{
				file: state.file,
				line: origin.line + start.line - 1,
				column: start.column + (start.line === 1 ? origin.column : 1)
			},
			state
		);
	}
};

/**
 * Creates a parser for one kind of `@fuz-{tag}` comment, which returns the names
 * listed, or `null` for any other comment. The tag has to open the comment and the
 * names share one line, so one in a `/**` comment isn't a hint. A colon after
 * the tag is accepted with a warning.
 */
const create_fuz_comment_parser = (
	tag: string
): ((
	content: string,
	location: SourceLocation,
	diagnostics: Array<ExtractionDiagnostic>
) => Array<string> | null) => {
	const pattern = new RegExp(`^\\s*@fuz-${tag}(:?)\\s+(.+?)\\s*$`);
	return (content, location, diagnostics) => {
		const match = pattern.exec(content);
		if (!match) return null;
		if (match[1] === ':') {
			diagnostics.push({
				phase: 'extraction',
				code: 'hint_colon',
				level: 'warning',
				message: `@fuz-${tag}: colon is unnecessary`,
				suggestion: `Use @fuz-${tag} without the colon`,
				location
			});
		}
		return match[2]!.split(/\s+/).filter(Boolean);
	};
};

const parse_fuz_classes_comment = create_fuz_comment_parser('classes');
const parse_fuz_elements_comment = create_fuz_comment_parser('elements');
const parse_fuz_variables_comment = create_fuz_comment_parser('variables');

const process_fuz_comment = (content: string, location: SourceLocation, state: WalkState): void => {
	const class_list = parse_fuz_classes_comment(content, location, state.diagnostics);
	if (class_list) {
		for (const cls of class_list) {
			add_class(state, cls, location);
			state.explicit_classes.add(cls);
		}
		return;
	}

	const element_list = parse_fuz_elements_comment(content, location, state.diagnostics);
	if (element_list) {
		for (const el of element_list) {
			state.elements.add(el.toLowerCase());
		}
		return;
	}

	const variable_list = parse_fuz_variables_comment(content, location, state.diagnostics);
	if (variable_list) {
		for (const v of variable_list) {
			state.explicit_variables.add(v);
		}
	}
};

/**
 * Extracts the hints in the markup's HTML comments. JS comments inside its
 * expressions aren't read.
 */
const extract_fuz_comments_from_svelte = (fragment: AST.Fragment, state: WalkState): void => {
	const visitors: Visitors<AST.SvelteNode, WalkState> = {
		Comment(node, { state }) {
			process_fuz_comment(node.data, location_from_offset(state, node.start), state);
		}
	};
	walk(fragment as AST.SvelteNode, state, visitors);
};

/**
 * Extracts the hints in a component's script, which it parses again with acorn to
 * get the comments. If that parse fails the hints are lost without a diagnostic.
 */
const extract_fuz_comments_from_script = (
	script: AST.Script,
	source: string,
	state: WalkState
): void => {
	// Svelte AST nodes have start/end but the TypeScript types don't include them
	const content = script.content as unknown as { start: number; end: number };
	const script_source = source.slice(content.start, content.end);

	let comments: Array<ScriptComment>;
	try {
		const parser = Parser.extend(tsPlugin());
		({ comments } = parse_script((options) => parser.parse(script_source, options), 'module'));
	} catch {
		return;
	}

	process_script_comments(comments, state, location_from_offset(state, content.start));
};

/**
 * Matches a JSX file's name, or a Vite id with a query (`App.tsx?foo`). JSX reads `<T>` as a
 * tag, so other files are parsed without it.
 */
const JSX_FILE_MATCHER = /\.[jt]sx(?:\?|$)/;

/**
 * Extracts from a TS or JS file, parsed as a module. JSX is read when `file` ends in
 * `.tsx` or `.jsx`, and fails to parse otherwise.
 *
 * In a JSX file, a generic arrow with one type parameter needs a trailing comma,
 * `<T,>(a: T) => a`, unless it is `async`. Without it, even `<T extends object>(a: T) => a`,
 * which TypeScript accepts, fails the file.
 */
export const extract_from_ts = (source: string, file = '<unknown>'): ExtractionResult => {
	// acorn counts a byte order mark as a column of line 1, which an editor doesn't show
	if (source.charCodeAt(0) === 0xfeff) return extract_from_ts(source.slice(1), file);

	let ast: Node;
	let comments: Array<ScriptComment>;
	try {
		const parser = Parser.extend(tsPlugin({ jsx: JSX_FILE_MATCHER.test(file) }));
		({ ast, comments } = parse_script((options) => parser.parse(source, options), 'module'));
	} catch (err) {
		return empty_extraction_result([
			create_parse_failed_diagnostic('TypeScript/JS file', err, { file, line: 1, column: 1 })
		]);
	}

	const state = create_walk_state(file, null); // null source_index - acorn provides locations

	process_script_comments(comments, state);

	walk_script(ast, state);

	// Second pass over the tracked variables, for JSX patterns where className={foo}
	// comes after const foo = '...'
	if (state.tracked_vars.size > 0) {
		extract_from_tracked_vars_in_script(ast, state);
	}

	return finalize_extraction_result(state);
};

/**
 * The class names `extract_css_classes_with_locations` finds, without its
 * diagnostics: `null` can mean no classes or a file that failed to parse.
 */
export const extract_css_classes = (
	source: string,
	options: ExtractCssClassesOptions = {}
): Set<string> | null => {
	const result = extract_css_classes_with_locations(source, options);
	return result.classes ? new Set(result.classes.keys()) : null;
};

/**
 * Adds the tag names a `<svelte:element>` can have, from the string literals its `this`
 * picks between. Any other expression adds none.
 */
const add_tag_names = (tag: AST.SvelteElement['tag'], elements: Set<string>): void => {
	if (tag.type === 'Literal') {
		if (typeof tag.value === 'string') elements.add(tag.value.toLowerCase());
	} else if (tag.type === 'ConditionalExpression') {
		add_tag_names(tag.consequent, elements);
		add_tag_names(tag.alternate, elements);
	} else if (tag.type === 'LogicalExpression') {
		if (tag.operator !== '&&') add_tag_names(tag.left, elements);
		add_tag_names(tag.right, elements);
	}
};

/**
 * Extracts from a file by its extension: `.svelte`, `.html`, or `.ts`, `.js`,
 * `.tsx`, and `.jsx`. A `.css` file gives an empty result.
 *
 * Anything else, a missing `filename` included, is read as Svelte, and when that
 * finds no classes the TS/JS result is returned in its place, dropping everything
 * the Svelte one found. JSX is read only for a `.tsx` or `.jsx` `filename`.
 */
export const extract_css_classes_with_locations = (
	source: string,
	options: ExtractCssClassesOptions = {}
): ExtractionResult => {
	const { filename } = options;
	const ext = filename ? filename.slice(filename.lastIndexOf('.')) : '';
	const file = filename ?? '<unknown>';

	if (ext === '.svelte') {
		return extract_from_svelte(source, file);
	} else if (ext === '.html') {
		return extract_from_html(source, file);
	} else if (ext === '.ts' || ext === '.js' || ext === '.tsx' || ext === '.jsx') {
		return extract_from_ts(source, file);
	} else if (ext === '.css') {
		// a stylesheet has no classes or elements to extract - its `var(--*)`
		// references are detected by the variable scan every file gets
		return empty_extraction_result([]);
	}

	// Default to Svelte-style extraction (handles both)
	const svelte_result = extract_from_svelte(source, file);
	if (svelte_result.classes) {
		return svelte_result;
	}
	return extract_from_ts(source, file);
};

// Template AST walking

const walk_template = (fragment: AST.Fragment, state: WalkState): void => {
	/** What the markup itself declares, like `{@const}`, read after the attributes that name it. */
	const declarations: Array<unknown> = [];
	const visitors: Visitors<AST.SvelteNode, WalkState> = {
		ConstTag(node, { next }) {
			declarations.push(node.declaration);
			next();
		},
		DeclarationTag(node, { next }) {
			declarations.push(node.declaration);
			next();
		},
		SnippetBlock(node, { next }) {
			declarations.push(...node.parameters);
			next();
		},
		EachBlock(node, { next }) {
			declarations.push(node.context);
			next();
		},
		AwaitBlock(node, { next }) {
			declarations.push(node.value, node.error);
			next();
		},
		// Handle regular elements - capture element name
		RegularElement(node, { state, next }) {
			// Track HTML element names (not components, not svelte:* elements)
			// Lowercase, as the style rule index has them
			state.elements.add(node.name.toLowerCase());
			process_element_attributes(node.attributes, state, true);
			next();
		},
		SvelteElement(node, { state, next }) {
			add_tag_names(node.tag, state.elements);
			process_element_attributes(node.attributes, state, true);
			next();
		},
		// Components are PascalCase - don't add to elements, except in HTML, which has none
		SvelteComponent(node, { state, next }) {
			process_element_attributes(node.attributes, state);
			next();
		},
		SvelteSelf(node, { state, next }) {
			process_element_attributes(node.attributes, state);
			next();
		},
		Component(node, { state, next }) {
			if (state.is_html) state.elements.add(node.name.toLowerCase());
			process_element_attributes(node.attributes, state);
			next();
		},
		SvelteFragment(node, { state, next }) {
			process_element_attributes(node.attributes, state);
			next();
		},
		// SvelteHead injects children into document <head> - walk its fragment
		SvelteHead(_node, { next }) {
			next();
		},
		// TitleElement is a special element type for <title> inside svelte:head
		TitleElement(node, { state, next }) {
			state.elements.add(node.name);
			process_element_attributes(node.attributes, state);
			next();
		},
		// SlotElement is <slot> - can have fallback content with elements
		SlotElement(node, { state, next }) {
			state.elements.add(node.name);
			process_element_attributes(node.attributes, state);
			next();
		},
		// SvelteBody, SvelteWindow, SvelteDocument don't have element children
		SvelteBody(_node, { next }) {
			next();
		},
		SvelteWindow(_node, { next }) {
			next();
		},
		SvelteDocument(_node, { next }) {
			next();
		}
	};

	walk(fragment as AST.SvelteNode, state, visitors);

	if (state.is_html) return; // it's text there
	for (const declaration of declarations) if (declaration) walk_script(declaration, state);
};

/**
 * @param ignore_case - whether to read `CLASS` as the class attribute, as on an element. On a
 *   component or a slot it's a prop of its own, except in HTML, where each is an element.
 */
const process_element_attributes = (
	attributes: Array<AST.Attribute | AST.SpreadAttribute | AST.Directive | AST.AttachTag>,
	state: WalkState,
	ignore_case = state.is_html
): void => {
	for (const attr of attributes) {
		// Handle class attribute
		if (
			attr.type === 'Attribute' &&
			(ignore_case ? attr.name.toLowerCase() : attr.name) === 'class'
		) {
			extract_from_attribute_value(attr.value, state);
		}

		// Handle class: directive
		if (attr.type === 'ClassDirective') {
			add_class(state, attr.name, location_from_offset(state, attr.start));
		}
	}
};

/**
 * The class names in the static text of an attribute or a template literal.
 *
 * An expression right beside a name may add to it, so such a name counts only when it could
 * be whole, like `btn` in `btn${active ? ' active' : ''}`. A part isn't extracted: one cut at
 * a `-`, a `_`, a `:`, or other punctuation (`color_${hue}_50`), or with a bracket or quote
 * left open (`min-width(${n}px):p_md`).
 *
 * @param after_expression - whether an expression comes right before the text
 * @param before_expression - whether an expression comes right after the text
 */
const to_class_names = (
	text: string,
	after_expression = false,
	before_expression = false
): Array<string> => {
	// whitespace at an end of the text leaves an empty string there, so a name that's
	// first or last touches what's beside the text
	const names = text.split(/\s+/);
	return names.filter((name, i) => {
		if (!name) return false;
		const starts_cut = after_expression && i === 0;
		const ends_cut = before_expression && i === names.length - 1;
		if (!starts_cut && !ends_cut) return true;
		return (
			!(starts_cut && !/^[\p{L}\p{N}]/u.test(name)) &&
			!(ends_cut && !/[\p{L}\p{N}%)\]'"]$/u.test(name)) &&
			css_value_is_contained(name.replace(/!important$/, ''))
		);
	});
};

const extract_from_attribute_value = (value: AST.Attribute['value'], state: WalkState): void => {
	if (value === true) {
		// Boolean attribute, no classes
		return;
	}

	// Handle array of Text and ExpressionTag (e.g., class="foo {expr} bar")
	if (Array.isArray(value)) {
		for (const [i, part] of value.entries()) {
			if (part.type === 'Text') {
				// Static text, between any expressions
				const location = location_from_offset(state, part.start);
				for (const cls of to_class_names(part.data, i > 0, i < value.length - 1)) {
					add_class(state, cls, location);
				}
			} else {
				// ExpressionTag: extract from the expression
				state.in_class_context = true;
				extract_from_expression(part.expression, state);
				state.in_class_context = false;
			}
		}
		return;
	}

	// Handle single ExpressionTag (e.g., class={expression})
	// At this point, value is an ExpressionTag
	state.in_class_context = true;
	extract_from_expression(value.expression, state);
	state.in_class_context = false;
};

/**
 * Extracts classes from an expression, recursively. A form with no case here adds
 * nothing and reports nothing.
 */
const extract_from_expression = (expr: AST.SvelteNode, state: WalkState): void => {
	// Widened, since Svelte's types leave out the TypeScript nodes its parser gives
	switch (expr.type as string) {
		case 'Literal': {
			// String literal
			const node = expr as unknown as { value: unknown };
			if (typeof node.value === 'string') {
				const location = to_node_location(expr, state);
				for (const cls of to_class_names(node.value)) {
					add_class(state, cls, location);
				}
			}
			break;
		}

		case 'TemplateLiteral': {
			// Template literal - the text parts have an expression between each two
			const node = expr as unknown as {
				quasis: Array<{ value: { raw: string } }>;
				expressions: Array<unknown>;
			};

			for (const [i, quasi] of node.quasis.entries()) {
				const location = to_node_location(quasi, state);
				for (const cls of to_class_names(quasi.value.raw, i > 0, i < node.quasis.length - 1)) {
					add_class(state, cls, location);
				}
			}

			// Also extract from expressions (e.g., ternaries inside the template)
			for (const subexpr of node.expressions) {
				extract_from_expression(subexpr as AST.SvelteNode, state);
			}
			break;
		}

		case 'ArrayExpression': {
			// Array: extract from each element
			const node = expr as unknown as { elements: Array<unknown> };
			for (const element of node.elements) {
				if (element) {
					extract_from_expression(element as AST.SvelteNode, state);
				}
			}
			break;
		}

		case 'ObjectExpression': {
			// Object: extract keys (values are conditions)
			const node = expr as unknown as {
				properties: Array<{
					type: string;
					key: unknown;
					computed: boolean;
				}>;
			};
			for (const prop of node.properties) {
				if (prop.type === 'Property' && !prop.computed) {
					// Non-computed key - extract the key as a class name
					const key = prop.key as { type: string; name?: string; value?: string };
					const location = to_node_location(prop, state);
					if (key.type === 'Identifier') {
						add_class(state, key.name!, location);
					} else if (key.type === 'Literal' && typeof key.value === 'string') {
						// Handle string keys like { 'display:flex': condition }
						for (const cls of to_class_names(key.value)) {
							add_class(state, cls, location);
						}
					}
				}
			}
			break;
		}

		case 'ConditionalExpression': {
			// Ternary: extract from both branches
			const node = expr as unknown as { consequent: unknown; alternate: unknown };
			extract_from_expression(node.consequent as AST.SvelteNode, state);
			extract_from_expression(node.alternate as AST.SvelteNode, state);
			break;
		}

		case 'LogicalExpression': {
			// &&, ||, or ??: extract from both sides
			const node = expr as unknown as { left: unknown; right: unknown };
			extract_from_expression(node.left as AST.SvelteNode, state);
			extract_from_expression(node.right as AST.SvelteNode, state);
			break;
		}

		case 'CallExpression': {
			// Function call: check if it's a class utility function or Svelte rune
			const node = expr as unknown as {
				callee: {
					type: string;
					name?: string;
					object?: { name?: string };
					property?: { name?: string };
				};
				arguments: Array<unknown>;
			};

			let should_extract = false;

			if (node.callee.type === 'Identifier') {
				// Direct call: clsx(), cn(), $derived(), etc.
				should_extract =
					CLASS_UTILITY_FUNCTIONS.has(node.callee.name!) || SVELTE_RUNES.has(node.callee.name!);
			} else if (node.callee.type === 'MemberExpression') {
				// Member call: $derived.by(), etc.
				const obj = node.callee.object;
				if (obj?.name && SVELTE_RUNES.has(obj.name)) {
					should_extract = true;
				}
			}

			if (should_extract) {
				for (const arg of node.arguments) {
					extract_from_expression(arg as AST.SvelteNode, state);
				}
			}
			break;
		}

		case 'Identifier': {
			// Variable reference: track it for later extraction
			const node = expr as unknown as { name: string };
			if (state.in_class_context) {
				state.tracked_vars.add(node.name);
			}
			break;
		}

		case 'MemberExpression': {
			// Member access like obj.prop - nothing is extracted or tracked
			break;
		}

		case 'TaggedTemplateExpression': {
			// Tagged template literal like css`class-name` - extract from the template
			const node = expr as unknown as { quasi: unknown };
			if (node.quasi) {
				extract_from_expression(node.quasi as AST.SvelteNode, state);
			}
			break;
		}

		case 'ArrowFunctionExpression':
		case 'FunctionExpression': {
			// Function expression: extract from the body
			// Handles $derived.by(() => cond ? 'a' : 'b')
			const node = expr as unknown as { body: unknown };
			if (node.body) {
				extract_from_expression(node.body as AST.SvelteNode, state);
			}
			break;
		}

		case 'BlockStatement': {
			// Function body: extract from each `return` of its own, at any depth
			const skip = (): void => {};
			walk(expr as unknown as Node, null, {
				ReturnStatement(node) {
					const { argument } = node as unknown as { argument: unknown };
					if (argument) extract_from_expression(argument as AST.SvelteNode, state);
				},
				ArrowFunctionExpression: skip,
				FunctionExpression: skip,
				FunctionDeclaration: skip
			});
			break;
		}

		case 'AssignmentPattern': {
			// A default, in a pattern: extract from it, unless it's an object to destructure further
			const node = expr as unknown as { left: { type: string }; right: unknown };
			if (node.left.type !== 'ObjectPattern') {
				extract_from_expression(node.right as AST.SvelteNode, state);
			}
			break;
		}

		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
		case 'TSTypeAssertion': {
			// Type syntax, which the value passes through unchanged
			const node = expr as unknown as { expression: unknown };
			extract_from_expression(node.expression as AST.SvelteNode, state);
			break;
		}

		default:
			// Other expression types we don't handle
			break;
	}
};

// Script AST walking

const extract_from_jsx_attribute_value = (value: unknown, state: WalkState): void => {
	const node = value as {
		type: string;
		value?: string;
		expression?: unknown;
	};

	if (node.type === 'Literal' && typeof node.value === 'string') {
		// Static className="foo bar"
		const location = to_node_location(node, state);
		for (const cls of to_class_names(node.value)) {
			add_class(state, cls, location);
		}
	} else if (node.type === 'JSXExpressionContainer' && node.expression) {
		// Dynamic className={expr} - enable variable tracking
		const prev_context = state.in_class_context;
		state.in_class_context = true;
		extract_from_expression(node.expression as AST.SvelteNode, state);
		state.in_class_context = prev_context;
	}
};

const walk_script = (ast: unknown, state: WalkState): void => {
	const visitors: Visitors<Node, WalkState> = {
		// Variable declarations
		VariableDeclarator(node, { state, next }) {
			const declarator = node as unknown as { id: { type: string; name: string }; init: unknown };
			if (declarator.id.type === 'Identifier') {
				const name = declarator.id.name;
				// Check if variable name matches class pattern
				if (CLASS_NAME_PATTERN.test(name)) {
					state.class_name_vars.set(name, declarator.init);
					if (declarator.init) {
						extract_from_expression(declarator.init as AST.SvelteNode, state);
					}
				}
				// Also check if this variable was tracked from usage
				if (state.tracked_vars.has(name) && declarator.init) {
					extract_from_expression(declarator.init as AST.SvelteNode, state);
				}
			}
			next();
		},

		// Defaults in destructuring patterns and parameter lists
		AssignmentPattern(node, { state, next }) {
			const { left, right } = node as unknown as {
				left: { type: string; name: string };
				right: unknown;
			};
			if (
				left.type === 'Identifier' &&
				(CLASS_NAME_PATTERN.test(left.name) || state.tracked_vars.has(left.name))
			) {
				extract_from_expression(right as AST.SvelteNode, state);
			}
			next();
		},

		// Call expressions (for clsx/cn calls outside of class attributes)
		CallExpression(node, { state, next }) {
			const call = node as unknown as {
				callee: { type: string; name?: string };
				arguments: Array<unknown>;
			};
			if (call.callee.type === 'Identifier' && CLASS_UTILITY_FUNCTIONS.has(call.callee.name!)) {
				for (const arg of call.arguments) {
					extract_from_expression(arg as AST.SvelteNode, state);
				}
			}
			next();
		},

		// Object properties with class-related keys
		Property(node, { state, next }) {
			const prop = node as unknown as {
				key: { type: string; name?: string; value?: string };
				value: unknown;
				computed: boolean;
			};
			if (!prop.computed) {
				// Extract key name from identifier or string literal
				let key_name: string | undefined;
				if (prop.key.type === 'Identifier') {
					key_name = prop.key.name;
				} else if (prop.key.type === 'Literal' && typeof prop.key.value === 'string') {
					key_name = prop.key.value;
				}
				if (key_name && CLASS_NAME_PATTERN.test(key_name)) {
					extract_from_expression(prop.value as AST.SvelteNode, state);
				}
			}
			next();
		},

		// JSX elements (React/Preact/Solid) - extract class-related attributes and element names
		// These are only present in a `.tsx` or `.jsx` file
		JSXElement(node, { state, next }) {
			const element = node as unknown as {
				openingElement: {
					name?: { type: string; name?: string };
					attributes: Array<{
						type: string;
						name?: { type: string; name?: string };
						value?: unknown;
					}>;
				};
			};

			// Track element names (lowercase = HTML element, PascalCase = component)
			const tag_name = element.openingElement.name?.name;
			if (tag_name && /^[a-z]/.test(tag_name)) {
				state.elements.add(tag_name.toLowerCase());
			}

			for (const attr of element.openingElement.attributes) {
				if (attr.type === 'JSXAttribute' && attr.value) {
					const attr_name = attr.name?.name;
					// className (React), class (Preact/Solid)
					if (attr_name === 'className' || attr_name === 'class') {
						extract_from_jsx_attribute_value(attr.value, state);
					}
					// classList (Solid) - object syntax like classList={{ active: isActive }}
					else if (attr_name === 'classList') {
						extract_from_jsx_attribute_value(attr.value, state);
					}
				}
			}
			next();
		}
	};

	walk(ast as Node, state, visitors);
};

/**
 * Second pass over one script, for a variable or a parameter declared before the JSX
 * that uses it. `walk_script` had already passed the declaration when it tracked the name.
 */
const extract_from_tracked_vars_in_script = (ast: Node, state: WalkState): void => {
	const find_visitors: Visitors<Node, WalkState> = {
		VariableDeclarator(node, { state, next }) {
			const declarator = node as unknown as { id: { type: string; name: string }; init: unknown };
			if (
				declarator.id.type === 'Identifier' &&
				state.tracked_vars.has(declarator.id.name) &&
				!state.class_name_vars.has(declarator.id.name) &&
				declarator.init
			) {
				extract_from_expression(declarator.init as AST.SvelteNode, state);
			}
			next();
		},
		AssignmentPattern(node, { state, next }) {
			const { left, right } = node as unknown as {
				left: { type: string; name: string };
				right: unknown;
			};
			if (left.type === 'Identifier' && state.tracked_vars.has(left.name)) {
				extract_from_expression(right as AST.SvelteNode, state);
			}
			next();
		}
	};

	walk(ast, state, find_visitors);
};
