import { test, assert, describe } from 'vitest';

import { extract_css_classes_with_locations } from '#lib/css_class_extractor.ts';

import { class_names_equal, extract_jsx } from './css_class_extractor_test_helpers.ts';

describe('JSX className attribute (React)', () => {
	test('extracts from static className', () => {
		const source = `
const Button = () => <button className="btn primary hover:opacity:80%">Click</button>;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['btn', 'primary', 'hover:opacity:80%']);
	});

	test('extracts from className with clsx', () => {
		const source = `
const Card = ({ active }) => (
	<div className={clsx("card", active && "active", "p_md")}>Content</div>
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['card', 'active', 'p_md']);
	});

	test('extracts from className with ternary', () => {
		const source = `
const Box = ({ big }) => <div className={big ? "large" : "small"} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['large', 'small']);
	});

	test('extracts from className with cn() utility', () => {
		const source = `
const Card = () => <div className={cn("card", "shadow_lg")} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['card', 'shadow_lg']);
	});

	test('extracts from className with logical AND', () => {
		const source = `
const Button = ({ disabled }) => (
	<button className={disabled && "opacity:50%"} />
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['opacity:50%']);
	});

	test('extracts from className with template literal', () => {
		const source = `
const Box = () => <div className={\`box \${variant}\`} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['box']);
	});

	test('extracts from multiple nested elements', () => {
		const source = `
const Layout = () => (
	<div className="container">
		<header className="header p_lg">
			<nav className="nav">Links</nav>
		</header>
		<main className="main">Content</main>
		<footer className="footer">Footer</footer>
	</div>
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['container', 'header', 'p_lg', 'nav', 'main', 'footer']);
	});

	test('extracts with TypeScript types', () => {
		const source = `
interface Props {
	variant: 'primary' | 'secondary';
}

const Button: React.FC<Props> = ({ variant }) => (
	<button className={cn("btn", variant === 'primary' && "btn-primary")}>
		Click
	</button>
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['btn', 'btn-primary']);
	});

	test('does not extract template literal fragments', () => {
		const source = `
const Icon = ({ size, color }) => (
	<svg className={clsx("icon", size && \`icon-\${size}\`, color && \`color_\${color}_5\`)} />
);
`;
		const result = extract_jsx(source);
		// Fragments like 'icon-', 'color_', '_5' are NOT extracted (incomplete tokens)
		class_names_equal(result, ['icon']);
	});
});

describe('JSX class attribute (Preact/Solid/Vue)', () => {
	test('extracts from static class attribute', () => {
		const source = `
const Button = () => <button class="btn primary">Click</button>;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['btn', 'primary']);
	});

	test('extracts from class with clsx expression', () => {
		const source = `
const Card = ({ active }) => (
	<div class={clsx("card", active && "active")}>Content</div>
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['card', 'active']);
	});

	test('extracts from class with ternary', () => {
		const source = `
const Box = ({ big }) => <div class={big ? "large" : "small"} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['large', 'small']);
	});

	test('extracts from class with template literal', () => {
		const source = `
const Box = () => <div class={\`box \${variant}\`} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['box']);
	});

	test('extracts from class with array syntax', () => {
		const source = `
const Box = ({ active }) => (
	<div class={['box', active && 'active', 'p_md']} />
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['box', 'active', 'p_md']);
	});

	test('extracts from class with object syntax', () => {
		const source = `
const Box = ({ active, disabled }) => (
	<div class={{ box: true, active, disabled, 'text-muted': disabled }} />
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['box', 'active', 'disabled', 'text-muted']);
	});
});

describe('JSX framework-specific constructs', () => {
	test('Solid: extracts from classList object syntax', () => {
		const source = `
const Toggle = ({ isOn, hasError }) => (
	<button classList={{ active: isOn, 'text-red': hasError, disabled: false }}>
		Toggle
	</button>
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['active', 'text-red', 'disabled']);
	});

	test('Solid: extracts from mixed class and classList', () => {
		const source = `
const Item = ({ selected }) => (
	<div class="item p_md" classList={{ selected, 'shade_20': selected }}>
		Item
	</div>
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['item', 'p_md', 'selected', 'shade_20']);
	});

	test('Solid: extracts from classList with string literal keys', () => {
		const source = `
const Alert = ({ type }) => (
	<div classList={{
		'alert': true,
		'alert-success': type === 'success',
		'alert-error': type === 'error',
		'p_md': true
	}} />
);
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['alert', 'alert-success', 'alert-error', 'p_md']);
	});

	test('Solid: extracts static keys from classList with spread', () => {
		const source = `
const Button = ({ variant }) => (
	<button classList={{ ...baseStyles, active: isActive, 'btn-primary': true }} />
);
`;
		const result = extract_jsx(source);
		// Spread can't be statically analyzed, but static keys are extracted
		class_names_equal(result, ['active', 'btn-primary']);
	});

	test('Solid: does not extract computed keys from classList (parameter)', () => {
		const source = `
const Dynamic = ({ className }) => (
	<div classList={{ [className]: true, 'static-class': true }} />
);
`;
		const result = extract_jsx(source);
		// Function parameters can't be statically analyzed
		class_names_equal(result, ['static-class']);
	});

	test('Solid: extracts from variable in computed key via naming convention', () => {
		const source = `
const dynamicClass = 'extracted-via-naming';
const Component = () => <div classList={{ [dynamicClass]: true, static: true }} />;
`;
		const result = extract_jsx(source);
		// dynamicClass matches *Class naming convention, so it's extracted
		// Note: computed keys don't trigger usage tracking, only naming convention works here
		class_names_equal(result, ['extracted-via-naming', 'static']);
	});

	test('extracts from variables ending in classList or class_list', () => {
		const source = `
const buttonClassList = 'btn-list';
const card_class_list = 'card-list-a card-list-b';
const Component = () => <div className="static" />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['btn-list', 'card-list-a', 'card-list-b', 'static']);
	});

	test('extracts from variables ending in classLists or class_lists', () => {
		const source = `
const buttonClassLists = ['btn-lists-a', 'btn-lists-b'];
const card_class_lists = 'card-lists';
const Component = () => <div className="static" />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['btn-lists-a', 'btn-lists-b', 'card-lists', 'static']);
	});
});

describe('JSX general', () => {
	test('extracts @fuz-classes comments in JSX files', () => {
		const source = `
// @fuz-classes dynamic-opacity opacity:50%
const Component = ({ opacity }) => (
	<div className={\`opacity:\${opacity}%\`} />
);
`;
		const result = extract_jsx(source);
		// Template literal fragments like 'opacity:' and '%' are NOT extracted
		class_names_equal(result, ['dynamic-opacity', 'opacity:50%']);
	});
});

describe('JSX variable tracking', () => {
	test('tracks variable in className={foo}', () => {
		const source = `
const foo = 'my-class';
const Component = () => <div className={foo} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['my-class']);
		assert.isTrue(result.tracked_vars!.has('foo'));
	});

	test('tracks variable in class={foo} (Preact style)', () => {
		const source = `
const foo = 'my-class';
const Component = () => <div class={foo} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['my-class']);
		assert.isTrue(result.tracked_vars!.has('foo'));
	});

	test('tracks multiple variables in className={clsx(foo, bar)}', () => {
		const source = `
const foo = 'foo-class';
const bar = 'bar-class';
const Component = () => <div className={clsx(foo, bar)} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['foo-class', 'bar-class']);
		assert.isTrue(result.tracked_vars!.has('foo'));
		assert.isTrue(result.tracked_vars!.has('bar'));
	});

	test('tracks variables in ternary className={cond ? foo : bar}', () => {
		const source = `
const foo = 'foo-class';
const bar = 'bar-class';
const Component = () => <div className={cond ? foo : bar} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['foo-class', 'bar-class']);
		assert.isTrue(result.tracked_vars!.has('foo'));
		assert.isTrue(result.tracked_vars!.has('bar'));
	});

	test('tracks variable in logical AND className={cond && foo}', () => {
		const source = `
const foo = 'conditional-class';
const Component = () => <div className={isActive && foo} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['conditional-class']);
		assert.isTrue(result.tracked_vars!.has('foo'));
	});

	test('tracks variable with array value in className', () => {
		const source = `
const classes = ['class-a', 'class-b'];
const Component = () => <div className={clsx(classes)} />;
`;
		const result = extract_jsx(source);
		class_names_equal(result, ['class-a', 'class-b']);
	});

	test('tracks a variable declared inside an arrow component, before its use', () => {
		const source = `
const Component = () => {
	const foo = 'my-class';
	return <div className={foo} />;
};
`;
		class_names_equal(extract_jsx(source), ['my-class']);
	});

	test('extracts from variable in classList computed key via naming convention (Solid)', () => {
		const source = `
const activeClass = 'is-active';
const Component = () => <div classList={{ [activeClass]: isActive, base: true }} />;
`;
		const result = extract_jsx(source);
		// activeClass is extracted via naming convention (*Class pattern), not usage tracking
		// 'base' is extracted as a static key
		class_names_equal(result, ['is-active', 'base']);
	});
});

describe('JSX element detection', () => {
	test('detects lowercase HTML elements', () => {
		const source = `
const Layout = () => (
	<div className="container">
		<header>Header</header>
		<main>Content</main>
		<footer>Footer</footer>
	</div>
);
`;
		const result = extract_jsx(source);
		assert.isTrue(result.elements!.has('div'));
		assert.isTrue(result.elements!.has('header'));
		assert.isTrue(result.elements!.has('main'));
		assert.isTrue(result.elements!.has('footer'));
	});

	test('filters out PascalCase components from elements', () => {
		const source = `
import Button from './Button';
import Card from './Card';

const App = () => (
	<div>
		<Button className="btn">Click</Button>
		<Card>
			<span>Content</span>
		</Card>
	</div>
);
`;
		const result = extract_jsx(source);
		// Lowercase elements should be detected
		assert.isTrue(result.elements!.has('div'));
		assert.isTrue(result.elements!.has('span'));
		// PascalCase components should NOT be detected as elements
		assert.isFalse(result.elements!.has('Button'));
		assert.isFalse(result.elements!.has('Card'));
		assert.isFalse(result.elements!.has('App'));
	});

	test('handles JSX fragments', () => {
		const source = `
const List = () => (
	<>
		<ul>
			<li>Item 1</li>
			<li>Item 2</li>
		</ul>
	</>
);
`;
		const result = extract_jsx(source);
		assert.isTrue(result.elements!.has('ul'));
		assert.isTrue(result.elements!.has('li'));
		// Fragments don't have a tag name
	});

	test('detects SVG elements in JSX', () => {
		const source = `
const Icon = () => (
	<svg viewBox="0 0 100 100" className="icon">
		<circle cx="50" cy="50" r="40" />
		<path d="M10 10" />
	</svg>
);
`;
		const result = extract_jsx(source);
		assert.isTrue(result.elements!.has('svg'));
		assert.isTrue(result.elements!.has('circle'));
		assert.isTrue(result.elements!.has('path'));
	});

	test('detects custom elements with dashes in JSX', () => {
		const source = `
const App = () => (
	<div>
		<my-button>Click</my-button>
		<custom-card>Content</custom-card>
	</div>
);
`;
		const result = extract_jsx(source);
		assert.isTrue(result.elements!.has('div'));
		assert.isTrue(result.elements!.has('my-button'));
		assert.isTrue(result.elements!.has('custom-card'));
	});

	test('distinguishes HTML elements from React built-ins', () => {
		const source = `
import { Suspense, Fragment } from 'react';

const App = () => (
	<Suspense fallback={<div>Loading...</div>}>
		<Fragment>
			<section>Content</section>
		</Fragment>
	</Suspense>
);
`;
		const result = extract_jsx(source);
		// Lowercase elements are detected
		assert.isTrue(result.elements!.has('div'));
		assert.isTrue(result.elements!.has('section'));
		// PascalCase React built-ins are NOT detected
		assert.isFalse(result.elements!.has('Suspense'));
		assert.isFalse(result.elements!.has('Fragment'));
	});

	test('returns null elements when no HTML elements present', () => {
		const source = `
import Button from './Button';
import Card from './Card';

// Only components, no HTML elements
const App = () => (
	<Button>
		<Card>Content</Card>
	</Button>
);
`;
		const result = extract_jsx(source);
		// No lowercase elements, so elements should be null
		assert.isNull(result.elements);
	});
});

describe('the parser a file name selects', () => {
	// a file that fails to parse loses all its classes
	test('a JSX file reads the TypeScript that looks like JSX', () => {
		for (const source of [
			'const f = <T,>(a: T): T => a; const A = () => <p class="box" />;',
			'const f = <const T,>(a: T): T => a; const A = () => <p class="box" />;',
			'const A = () => <Select<string> className="box" />;',
			'const A = (p) => <p class="box">{...p.children}</p>;'
		]) {
			for (const filename of ['A.tsx', 'A.jsx']) {
				const result = extract_css_classes_with_locations(source, { filename });
				assert.isNull(result.diagnostics, source);
				class_names_equal(result, ['box']);
			}
		}
	});

	// a Vite id can keep its query when a custom `filter_file` accepts it
	test('a JSX file name with a query is still JSX', () => {
		for (const filename of ['A.tsx?split=a', 'A.jsx?split=a']) {
			const result = extract_css_classes_with_locations('const A = <p className="box" />;', {
				filename
			});
			assert.isNull(result.diagnostics, filename);
			class_names_equal(result, ['box']);
		}
	});

	test('a .ts or .js file reads a generic arrow and a cast, not JSX', () => {
		for (const filename of ['a.ts', 'a.js']) {
			const result = extract_css_classes_with_locations(
				"const f = <T>(a: T): T => a; const g = <T extends object>(a: T): T => a; const n = <string>m; const box_classes = 'box';",
				{ filename }
			);
			assert.isNull(result.diagnostics, filename);
			class_names_equal(result, ['box']);
			const jsx = extract_css_classes_with_locations('const A = <p class="box" />;', { filename });
			assert.deepEqual(
				jsx.diagnostics?.map((d) => d.code),
				['file_parse_failed'],
				filename
			);
		}
	});
});
