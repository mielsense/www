import { browser } from '$app/environment';

const KEY = 'theme';

/** Mirrors the `.dark` class on `<html>`, which the inline script in app.html sets before paint. */
class Theme {
	dark = $state(false);

	constructor() {
		if (!browser) return;
		const root = document.documentElement;
		const sync = () => (this.dark = root.classList.contains('dark'));
		sync();
		new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
	}

	/** Flips the theme. Given the point that was clicked, the new theme prints itself in from it, in grain. */
	toggle(from?: { x: number; y: number }) {
		const root = document.documentElement;
		const dark = !this.dark;
		const apply = () => {
			root.classList.toggle('dark', dark);
			try {
				localStorage.setItem(KEY, dark ? 'dark' : 'light');
			} catch {
				// no storage, the choice just won't persist
			}
		};
		if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
		// loaded on the first click, so it costs nothing until someone switches
		import('@/grain').then(({ grainSwitch }) => grainSwitch(from, apply), apply);
	}
}

export const theme = new Theme();
