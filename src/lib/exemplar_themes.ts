import type { Theme } from './variable.ts';
import { zine_theme } from './themes/zine.ts';
import { pebble_theme } from './themes/pebble.ts';
import { parchment_theme } from './themes/parchment.ts';
import { phosphor_theme } from './themes/phosphor.ts';
import { guestbook_theme } from './themes/guestbook.ts';
import { marquee_theme } from './themes/marquee.ts';
import { signage_theme } from './themes/signage.ts';

/**
 * The shipped themes outside `default_themes`. Each takes one channel, like line, depth, or
 * color, to carry the structure and quiets the rest.
 *
 * For a gallery, or an app that offers more than the registry, use
 * `[...default_themes, ...exemplar_themes]`. Phosphor and marquee are single-scheme themes, so
 * resolve them before rendering at runtime (`resolve_theme_stance`).
 *
 * They're apart from `themes.ts` so that importing the registry doesn't load them. For one
 * exemplar, import its own module under `themes/`.
 */
export const exemplar_themes: Array<Theme> = [
	zine_theme,
	pebble_theme,
	parchment_theme,
	phosphor_theme,
	guestbook_theme,
	marquee_theme,
	signage_theme
];
