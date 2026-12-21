import type { Theme } from './variable.ts';
import { zine_theme } from './themes/zine.ts';
import { pebble_theme } from './themes/pebble.ts';
import { parchment_theme } from './themes/parchment.ts';
import { phosphor_theme } from './themes/phosphor.ts';
import { guestbook_theme } from './themes/guestbook.ts';
import { marquee_theme } from './themes/marquee.ts';
import { signage_theme } from './themes/signage.ts';

/**
 * The shipped themes outside `default_themes`. Each takes one channel, like
 * line, depth, or color, to carry the structure and quiets the rest, and is
 * named for the artifact that already looks that way. Its module under
 * `themes/` says what it does and what it gives up for it.
 *
 * For a gallery, or an app that wants more to offer than the registry:
 * `[...default_themes, ...exemplar_themes]`. Phosphor and marquee are
 * single-scheme themes, so a runtime renderer resolves them first
 * (`resolve_theme_stance`). It's a module of its own, apart from
 * `themes.ts`, so a picker over the registry alone doesn't load them, and an
 * app that wants one imports its module.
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
