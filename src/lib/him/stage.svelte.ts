import { SvelteSet } from 'svelte/reactivity';
import { site } from '@/data/site';
import { sounds } from '@/sound.svelte';
import type { BoxName } from './boxes';
import type { Him } from './him';

/** Sitting on the checkerboard of the home page. `hero` is the area he has for himself. */
export type Home = { kind: 'home'; hero: HTMLElement };

/** Sitting in an element of another page, as a drawing. With a `tee`, that part is coloured in. */
export type Seat = { kind: 'seat'; el: HTMLElement; tee?: string; asleep?: boolean };

export type Target = Home | Seat;

/** What he says himself: when you poke him too much, or a number of a dream. */
export type Says = 'stop' | number;

/** What the arrow says: when you delete something of his, everything, or when he has left. */
export type Chat = BoxName | 'all' | 'away';

/** What you can do with the selections, for the list in Play.svelte. */
export type Trick = 'resize' | 'draw' | 'delete';

/** Where his two soles are, so real links can lie on top of them. */
export type Sole = { x: number; y: number; size: number };

/**
 * What the pages know about him. They say where he should be, and he gets there when he is loaded:
 * his code and his pictures only arrive after the page itself.
 */
class Stage {
	him = $state.raw<Him | null>(null);
	/** this browser can't draw him */
	missing = $state(false);
	/** he is on the page, finished or as a drawing */
	ready = $state(false);
	/** he is where the page wants him, as opposed to on his way or still being drawn */
	here = $state(false);
	/** what you are pointing at, for the tags to answer */
	hot = $state<'watch' | 'work' | 'hello' | null>(null);
	soles = $state.raw<Sole[]>([]);
	copied = $state(false);
	/** how many times you copied it */
	copies = $state(0);
	says = $state<Says | null>(null);
	chat = $state<Chat | null>(null);
	/** the ones you have done */
	readonly tricks = new SvelteSet<Trick>();
	target: Target | null = null;
	#copying: ReturnType<typeof setTimeout> | undefined;

	show(target: Target) {
		this.target = target;
		this.him?.show(target);
	}

	/** You did one of the things on the list. */
	did(trick: Trick) {
		if (this.tricks.has(trick)) return;
		this.tricks.add(trick);
		// after the sound of doing it
		setTimeout(() => sounds.play(this.tricks.size === 3 ? 'done' : 'chime'), 160);
	}

	/** Copies my email, and he waves. */
	async hello() {
		sounds.play('done');
		this.him?.hello();
		try {
			await navigator.clipboard.writeText(site.email);
			this.copies++;
			this.copied = true;
		} catch {
			// no clipboard: open the mail app instead
			location.href = `mailto:${site.email}`;
		}
		clearTimeout(this.#copying);
		this.#copying = setTimeout(() => (this.copied = false), 2600);
	}

	/** Called as a page leaves: he stays where he is on screen until the next page says where to go. */
	hold() {
		this.him?.hold();
	}

	/**
	 * The home page opens with the drawing alone. app.html hides the page for it before the first paint,
	 * this lets it in.
	 */
	open() {
		const { classList } = document.documentElement;
		if (!classList.contains('opening')) return;
		classList.replace('opening', 'arriving');
	}
}

export const stage = new Stage();
