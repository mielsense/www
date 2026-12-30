import { browser } from '$app/environment';
import { defineCue, play, unlock, type Cue } from '@anaarsonist/ruido';
import { noise, thud, tone } from '@anaarsonist/ruido/layers';

const KEY = 'sound';

/** They all play on one scale, five notes that sound right together in any order. 0 is C5, 5 is the C above. */
const SCALE = [0, 2, 4, 7, 9];
const semitones = (step: number) => SCALE[((step % 5) + 5) % 5] + Math.floor(step / 5) * 12;
const note = (step: number) => 523.25 * 2 ** (semitones(step) / 12);

/** The one instrument: a small hollow piece of plastic, like him, being tapped. */
const tok = (step: number, { at = 0, long = 0.06, loud = 1 } = {}) => {
	const frequency = note(step);
	return [
		tone({ frequency, attack: 0.001, decay: long, peak: 0.12 * loud, offset: at }),
		// a duller pitch above it, and the click of the contact
		tone({ frequency: frequency * 2.64, attack: 0.001, decay: long * 0.3, peak: 0.026 * loud, offset: at }),
		noise({ type: 'bandpass', frequency: frequency * 1.9, q: 1.6, attack: 0.0005, decay: 0.008, peak: 0.26 * loud, offset: at })
	];
};
/** The same, with some weight behind it. */
const weight = (step: number, loud = 1, at = 0) => thud(note(step), { decay: 0.07, peak: 0.16 * loud, offset: at });
/** Air, for what moves. */
const air = (frequency: number, to: number, time: number, loud: number) =>
	noise({ type: 'bandpass', frequency, glideTo: to, glideTime: time, q: 0.9, attack: time * 0.4, decay: time * 0.7, peak: loud });

/** Small differences, so the same thing twice is never the same sound twice. */
const vary = { pitch: 0.012, level: 0.1 };

/** Every sound of the site. They are synthesised as they play, there are no files. */
export const cues = {
	// pointing at something. The quietest, and never more often than a hand can tell apart
	hover: defineCue({ vary, minInterval: 0.035, gain: 0.42, layers: tok(0, { long: 0.04 }) }),
	// pressing it
	press: defineCue({ vary, layers: [...tok(3, { long: 0.05 }), weight(-10)] }),
	// going in rises, coming out falls. Same for on and off, and for closer and further
	open: defineCue({ layers: [...tok(0, { long: 0.05, loud: 0.8 }), ...tok(3, { at: 0.055 }), weight(-10)] }),
	close: defineCue({ layers: [...tok(3, { long: 0.05, loud: 0.8 }), ...tok(0, { at: 0.055 }), weight(-10, 0.8)] }),
	on: defineCue({ layers: [...tok(2, { long: 0.03, loud: 0.6 }), ...tok(5, { at: 0.04, loud: 0.8 })] }),
	off: defineCue({ layers: [...tok(5, { long: 0.03, loud: 0.6 }), ...tok(2, { at: 0.04, loud: 0.8 })] }),
	// picking up a selection and putting it down
	grab: defineCue({ vary, layers: tok(4, { long: 0.03, loud: 0.8 }) }),
	drop: defineCue({ vary, layers: [...tok(1, { long: 0.04, loud: 0.8 }), weight(-9)] }),
	// it worked
	done: defineCue({ gain: 0.8, layers: [...tok(0, { long: 0.08, loud: 0.8 }), ...tok(2, { at: 0.07, long: 0.08, loud: 0.8 }), ...tok(5, { at: 0.14, long: 0.16 })] }),

	// and him, made of the same plastic
	poke: defineCue({
		vary,
		gain: 0.6,
		layers: [...tok(-2, { long: 0.05 }), tone({ waveform: 'sine', frequency: note(-5), glideTo: note(0), glideTime: 0.13, decay: 0.2, peak: 0.13, offset: 0.012 })]
	}),
	jump: defineCue({ vary, layers: [...tok(-3, { long: 0.04, loud: 0.6 }), air(420, 1300, 0.24, 0.16)] }),
	land: defineCue({
		gain: 0.8,
		vary,
		layers: [...tok(-5, { long: 0.06 }), tone({ frequency: note(-9), glideTo: note(-12), glideTime: 0.05, attack: 0.001, decay: 0.09, peak: 0.12 }), weight(-14, 1.6), air(700, 300, 0.09, 0.1)]
	}),
	chime: defineCue({ vary, minInterval: 0.08, gain: 0.75, layers: [...tok(8, { long: 0.09, loud: 0.45 }), ...tok(10, { at: 0.045, long: 0.12, loud: 0.4 })] }),
	brush: defineCue({ vary, minInterval: 0.08, gain: 0.7, layers: [...tok(5, { long: 0.02, loud: 0.4 }), ...tok(6, { at: 0.028, long: 0.02, loud: 0.4 }), ...tok(7, { at: 0.056, long: 0.03, loud: 0.4 })] }),
	tick: defineCue({ layers: tok(9, { long: 0.012, loud: 0.5 }) })
} satisfies Record<string, Cue>;

export type Sound = keyof typeof cues;

class Sounds {
	on = $state(true);
	/** browsers only allow sound after a click or a key, so nothing is tried before that */
	#unlocked = false;

	constructor() {
		if (!browser) return;
		try {
			this.on = localStorage.getItem(KEY) !== 'off';
		} catch {
			// no storage, sound starts on
		}
		const first = () => {
			if (this.#unlocked) return;
			this.#unlocked = true;
			// takes a moment, so it happens on the way down and the click is on time
			if (this.on) unlock();
		};
		addEventListener('pointerdown', first, { once: true, capture: true });
		addEventListener('keydown', first, { once: true, capture: true });
	}

	/** `step` moves it along the scale. */
	play(name: Sound, step = 0) {
		if (this.on && this.#unlocked) play(cues[name], { pitch: semitones(step) });
	}

	/** What you hear pointing at the things of a list: each one is a note higher than the last. */
	note(step: number) {
		this.play('hover', step);
	}

	toggle() {
		if (this.on) this.play('off');
		this.on = !this.on;
		try {
			localStorage.setItem(KEY, this.on ? 'on' : 'off');
		} catch {
			// no storage, the choice just won't persist
		}
		this.play('on');
	}
}

export const sounds = new Sounds();

/**
 * Every link and button makes the same sound without asking for it. `data-sound` picks another one,
 * or none for those that already have an answer of their own.
 */
export function answer(event: MouseEvent) {
	const { sound = 'press' } = (event.target as Element).closest?.<HTMLElement>('a, button')?.dataset ?? { sound: 'none' };
	if (sound !== 'none') sounds.play(sound as Sound);
}
