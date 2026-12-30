import { clamp, ease, mix, Spring } from './clock';
import type { Vec } from './gl';

/**
 * The selections on the home page. Inside one he is finished, outside he is still outlines. They are
 * page elements, so they can be dragged, and the shader is told where they are on every frame.
 *
 * `at` is left, top, width and height in pixels of his picture, from the point he sits on.
 */
export type BoxName = 'hair' | 'eyes' | 'watch' | 'work' | 'hello';
/** One you drew yourself. */
export type OwnName = `own${number}`;
type Rect = [x: number, y: number, w: number, h: number];
export type Box = {
	name: BoxName | OwnName;
	color: string;
	/** what is written on that colour, if white is hard to read there */
	ink?: string;
	at: Rect;
	/** other crops the cursor tries on its own */
	also?: Rect[];
	/** it goes along with his head */
	head?: boolean;
	/** where it goes when he lifts his watch */
	raised?: Rect;
};

export const BOXES: Box[] = [
	{
		name: 'hair',
		color: '#8b4dff',
		at: [-304, -1055, 380, 328],
		also: [
			[-304, -1055, 560, 300],
			[-330, -1055, 440, 410],
			[-170, -1055, 460, 400]
		],
		head: true
	},
	{
		name: 'eyes',
		color: '#ff2f6d',
		at: [-151, -762, 362, 232],
		also: [
			[-151, -800, 420, 270],
			[-290, -790, 440, 262],
			[-190, -840, 400, 310]
		],
		head: true
	},
	{ name: 'watch', color: '#1fe04f', ink: '#0d0e0d', at: [-310, -484, 217, 183], raised: [-150, -600, 250, 196] },
	{ name: 'work', color: '#f25c00', at: [-427, -291, 358, 311] },
	{ name: 'hello', color: '#0a7cff', at: [69, -401, 358, 421] }
];

/** Room for the ones you draw. After the last one, the oldest makes way. */
const OWN: Box[] = ['#0097a7', '#d61fb0', '#b07d00', '#5a6472'].map((color, i) => ({ name: `own${i}`, color, at: [0, 0, 0, 0] }));

/** Every selection there can be. The shader has a place for each of them. */
export const SLOTS = [...BOXES, ...OWN];

type Place = { x: number; y: number; s: number };
export type Live = {
	box: Box;
	/** what it is on its way to, and what it is */
	to: Rect;
	now: Rect;
	open: number;
	/** you deleted it */
	gone: boolean;
	drift: { x: Spring; y: Spring };
	el?: HTMLElement;
	tint?: HTMLElement;
	/** last written to the page */
	was: string;
};

export type Corner = 0 | 1 | 2 | 3;
const SMALLEST = 56;

const live = (box: Box): Live => ({
	box,
	to: [...box.at],
	now: [...box.at],
	open: 0,
	gone: false,
	drift: { x: new Spring(0, 110, 15), y: new Spring(0, 110, 15) },
	was: ''
});

export class Boxes {
	/** his, which always come back */
	readonly all = BOXES.map(live);
	/** yours, the oldest first */
	#own = OWN.map(live);
	readonly #slots = [...this.all, ...this.#own];
	/** how far they can be dragged, in the same pixels */
	bounds = { left: -520, right: 520, top: -1180, bottom: 130 };
	/** the arrow that makes them */
	cursor: HTMLElement | null = null;
	#arrow = { x: 0, y: 0, shown: 0, to: 0, on: null as Live | null, alone: false };
	#held: Live | null = null;
	#near: Live | null = null;
	#at: Place = { x: 0, y: 0, s: 1 };

	get(name: Box['name']) {
		return this.#slots.find((b) => b.box.name === name)!;
	}

	/** Hands over the elements of one box. */
	attach(name: Box['name'], part: 'el' | 'tint', el: HTMLElement) {
		const live = this.get(name);
		live[part] = el;
		live.was = '';
		return () => {
			if (live[part] === el) live[part] = undefined;
		};
	}

	/** The one on top at a point of the page. */
	under(x: number, y: number) {
		return [...this.all, ...this.#own].findLast((b) => {
			const r = b.el?.getBoundingClientRect();
			return b.open > 0.9 && r && x > r.left - 6 && x < r.right + 6 && y > r.top - 6 && y < r.bottom + 6;
		});
	}

	/** The one you are pointing at shows how to delete it. `look` makes sure you see it. */
	point(live: Live | null = null, look = false) {
		if (live === this.#near) return;
		this.#near?.el?.removeAttribute('data-near');
		live?.el?.setAttribute('data-near', look ? 'look' : '');
		this.#near = live;
	}

	hold(live: Live | null) {
		this.#held = live;
		if (live && this.#arrow.on === live) this.#arrow.to = 0;
	}

	get held() {
		return this.#held;
	}

	/** Whether it is one you drew. */
	mine(live: Live) {
		return this.#own.includes(live);
	}

	/** You start a new one. It has no size until `stretch`. */
	start() {
		const free = this.#own.find((b) => !b.open) ?? this.#own[0];
		// the newest lies on top, and is the last to make way
		this.#own = [...this.#own.filter((b) => b !== free), free];
		Object.assign(free, { to: [0, 0, 0, 0], now: [0, 0, 0, 0], open: 1, gone: false });
		return free;
	}

	/** One of yours that the arrow is about to draw, if there is room for it. */
	sample(at: Rect) {
		const free = this.#own.find((b) => !b.open);
		return free ? Object.assign(free, { to: [...at], now: [...at], gone: false }) : null;
	}

	/** Makes it reach from one point of the page to another. */
	stretch(live: Live, from: { x: number; y: number }, to: { x: number; y: number }) {
		const { left, right, top, bottom } = this.bounds;
		const { x, y, s } = this.#at;
		const [ax, bx] = [from.x, to.x].map((v) => clamp((v - x) / s, left, right)).sort((a, b) => a - b);
		const [ay, by] = [from.y, to.y].map((v) => clamp((v - y) / s, top, bottom)).sort((a, b) => a - b);
		live.to = [ax, ay, bx - ax, by - ay];
		live.now = [...live.to];
	}

	/** Moves a box, or one of its corners, by so many pixels of the page. */
	drag(live: Live, dx: number, dy: number, corner?: Corner) {
		const { to } = live;
		dx /= this.#at.s;
		dy /= this.#at.s;
		if (corner === undefined) {
			const { left, right, top, bottom } = this.bounds;
			to[0] = clamp(to[0] + dx, left, Math.max(left, right - to[2]));
			to[1] = clamp(to[1] + dy, top, Math.max(top, bottom - to[3]));
		} else {
			const least = SMALLEST / this.#at.s;
			for (const [axis, d, far] of [
				[0, dx, corner % 2 === 1],
				[1, dy, corner > 1]
			] as const) {
				const size = Math.max(least, to[axis + 2] + (far ? d : -d));
				if (!far) to[axis] += to[axis + 2] - size;
				to[axis + 2] = size;
			}
		}
		live.now = [...to];
	}

	/** The arrow draws them one after the other, from corner to corner. */
	async draw(tween: Tween, going: () => boolean, fast = false) {
		const arrow = this.#arrow;
		const time = fast ? 0.16 : 0.26;
		for (const live of this.all) {
			live.to = [...live.box.at];
			live.now = [...live.to];
			live.open = 0;
			live.gone = false;
		}
		const [x, y] = this.all[0].now;
		Object.assign(arrow, { x: x + 420, y: y - 120 });
		for (const live of this.all) {
			await this.reach(live, tween, time * 0.8);
			if (!going()) return;
			await this.trace(live, tween, time * 1.35);
			if (!going()) return;
		}
	}

	/** The arrow goes to the corner where a selection starts. */
	reach(live: Live, tween: Tween, time: number) {
		const arrow = this.#arrow;
		const from = { x: arrow.x, y: arrow.y };
		arrow.on = null;
		arrow.to = 1;
		return tween(time, (k) => {
			arrow.x = mix(from.x, live.now[0] + live.drift.x.v, k);
			arrow.y = mix(from.y, live.now[1] + live.drift.y.v, k);
		}, ease.inOut);
	}

	/** And drags it open from there. */
	trace(live: Live, tween: Tween, time: number) {
		const from = live.open;
		live.gone = false;
		this.#arrow.on = live;
		return tween(time, (k) => live.gone || (live.open = mix(from, 1, k)), ease.inOut);
	}

	/** Takes one away, and what was finished inside goes with it. */
	erase(live: Live, tween: Tween) {
		const from = live.open;
		live.gone = true;
		if (this.#arrow.on === live) this.#arrow.on = null;
		tween(0.16, (k) => live.gone && (live.open = from * (1 - k)));
	}

	/** The arrow waits on its own, with nothing to select. */
	wait(x: number, y: number) {
		Object.assign(this.#arrow, { x, y, on: null, to: 1, alone: true });
	}

	/** All at once, for when he comes back or motion is not wanted. */
	pop(tween: Tween, still = false) {
		this.all.forEach((live, i) => {
			live.to = [...live.box.at];
			live.now = [...live.to];
			live.gone = false;
			if (still) live.open = 1;
			else tween(0.42, (k) => (live.open = Math.max(live.open, k)), ease.out, i * 0.06);
		});
		if (still) return;
		this.#arrow.on = this.get('eyes');
		this.#arrow.to = 1;
	}

	/** Once in a while the arrow goes back to one of the first two and crops it differently. */
	async fiddle(tween: Tween, going: () => boolean, time = 0.55) {
		const choices = this.all.filter((b) => b.box.also && b !== this.#held);
		const live = choices[Math.floor(Math.random() * choices.length)];
		if (!live) return;
		const crops = [live.box.at, ...live.box.also!].filter((c) => Math.abs(c[0] - live.to[0]) + Math.abs(c[2] - live.to[2]) + Math.abs(c[3] - live.to[3]) > 20);
		const next = crops[Math.floor(Math.random() * crops.length)];
		const arrow = this.#arrow;
		const from = { x: arrow.x, y: arrow.y };
		arrow.on = null;
		arrow.to = 1;
		await tween(time, (k) => {
			arrow.x = mix(from.x, live.now[0] + live.now[2] + live.drift.x.v, k);
			arrow.y = mix(from.y, live.now[1] + live.now[3] + live.drift.y.v, k);
		}, ease.inOut);
		if (!going() || this.#held === live) return;
		arrow.on = live;
		const was = [...live.now];
		await tween(0.7, (k) => {
			if (this.#held !== live) live.to = live.now = was.map((v, i) => mix(v, next[i], k)) as Rect;
		}, ease.inOut);
	}

	close() {
		this.#arrow.to = 0;
		this.#arrow.alone = false;
		this.#held = null;
		this.point();
		for (const live of this.all) live.to = [...live.box.at];
	}

	/**
	 * `head` is how far his head is from where it rests, `lift` how far he has raised his watch.
	 * `shown` closes all of them as he leaves.
	 */
	step(dt: number, s: { head: { x: number; y: number }; lift: number; shown: number }) {
		for (const live of this.#slots) {
			const { x, y } = live.drift;
			x.to = live.box.head ? s.head.x : 0;
			y.to = live.box.head ? s.head.y : 0;
			x.step(dt);
			y.step(dt);
			if (live.box.raised && this.#held !== live) live.now = live.to.map((v, i) => mix(v, live.box.raised![i], s.lift)) as Rect;
			if (!s.shown) live.open = 0;
		}
		const arrow = this.#arrow;
		if (arrow.on) {
			const { now, open, drift } = arrow.on;
			arrow.x = now[0] + now[2] * open + drift.x.v;
			arrow.y = now[1] + now[3] * open + drift.y.v;
		}
		arrow.shown = clamp(arrow.shown + (arrow.to && (s.shown || arrow.alone) ? dt * 7 : -dt * 7), 0, 1);
	}

	/** Writes them to the page, and to the shader. `box` is where the canvas is. */
	place(at: Place, shown: number, canvas: { x: number; y: number; h: number }, dpr: number, out: Vec[]) {
		this.#at = at;
		for (const [i, live] of this.#slots.entries()) {
			const { now, open, drift } = live;
			// whole pixels, so its edge and the edge of the picture are the same line
			const x = Math.round(at.x + (now[0] + drift.x.v) * at.s);
			const y = Math.round(at.y + (now[1] + drift.y.v) * at.s);
			const w = Math.round(now[2] * at.s * open);
			const h = Math.round(now[3] * at.s * open);
			const on = open > 0.01 && shown > 0;
			if (on) out[i].set((x - canvas.x) * dpr, (canvas.h - (y - canvas.y) - h) * dpr, (x - canvas.x + w) * dpr, (canvas.h - (y - canvas.y)) * dpr);
			else out[i].set(0, 0, 0, 0);

			const key = on ? `${x} ${y} ${w} ${h} ${shown.toFixed(2)}` : '';
			if (key === live.was) continue;
			live.was = key;
			for (const el of [live.el, live.tint]) {
				if (!el) continue;
				el.style.visibility = on ? 'visible' : 'hidden';
				if (!on) continue;
				el.style.transform = `translate(${x}px, ${y}px)`;
				el.style.width = `${w}px`;
				el.style.height = `${h}px`;
				el.style.opacity = String(shown);
			}
			if (live.box.raised) {
				// its tag stays where it was, or it would slip out from under the pointer
				live.el?.style.setProperty('--x', `${Math.round(at.x + live.to[0] * at.s) - x}px`);
				live.el?.style.setProperty('--y', `${Math.round(at.y + live.to[1] * at.s) - y}px`);
			}
			if (live.el) live.el.dataset.open = String(open > 0.98);
		}
		const { cursor } = this;
		const arrow = this.#arrow;
		if (!cursor) return;
		cursor.style.visibility = arrow.shown ? 'visible' : 'hidden';
		if (!arrow.shown) return;
		cursor.style.transform = `translate(${at.x + arrow.x * at.s}px, ${at.y + arrow.y * at.s}px) scale(${0.5 + arrow.shown * 0.5})`;
		cursor.style.opacity = String(arrow.shown);
		const box = arrow.on?.box;
		if (!box) return;
		cursor.style.color = box.color;
		cursor.style.setProperty('--ink', box.ink ?? '#fff');
	}
}

export type Tween = (duration: number, run: (k: number) => void, curve?: (x: number) => number, delay?: number) => Promise<void>;
