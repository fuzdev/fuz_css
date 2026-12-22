/**
 * Fixture classes that show the Vite plugin extracting from `node_modules`, where the example
 * apps import them from. This isn't API.
 *
 * The names cover the suffixes `CLASS_NAME_PATTERN` in `css_class_extractor.ts` matches, in
 * camelCase and snake_case, so don't normalize them.
 *
 * @internal
 *
 * @module
 */

/* eslint-disable no-constant-condition, no-constant-binary-expression */

//
// Naming patterns - all CLASS_NAME_PATTERN suffix variants (mb_* + ml_* for plurals)
//

export const demoClass = 'mb_xs5';

export const demo_class = 'mb_xs4';

export const DEMO_CLASS = 'mb_xs3';

export const demoClasses = 'mb_xs2 ml_xs';

export const demo_classes = 'mb_xs ml_sm';

export const demoClassName = 'mb_sm';

export const demo_class_name = 'mb_md';

export const demoClassNames = 'mb_lg ml_md';

export const demo_class_names = 'mb_xl ml_lg';

export const demoClassList = 'mb_xl2';

export const demo_class_list = 'mb_xl3';

export const demoClassLists = 'mb_xl4 ml_xl';

export const demo_class_lists = 'mb_xl5 ml_xl2';

//
// Expression patterns - ternary, logical AND, array (mt_* incrementing)
//

export const ternaryClass = true ? 'mt_xs' : 'mt_sm';

export const logicalClass = true && 'mt_md';

export const arrayClasses = ['mt_lg', 'mt_xl'];

export const objectClasses = { mt_xl2: 'mt_xl2', mt_xl3: 'mt_xl3' };

//
// Comment hint examples - @fuz-classes directive
//

// @fuz-classes shadow_lg
/** Its class is extracted through the `@fuz-classes` comment, since the name doesn't match. */
export const fromComment = 'shadow_lg';
