import { clamp } from '@/him/clock';

export type Rect = { x: number; y: number; w: number; h: number };
/** The point of the canvas in the middle of the view, and how much it is zoomed. */
type View = { x: number; y: number; z: number };

const NEAREST = 3;
const FURTHEST = 0.42;
/** how eagerly it goes where it is sent. It gets there in about half a second, without overshooting */
const PULL = 11;

/** What looks at the canvas of projects. It can be dragged, thrown, zoomed and sent somewhere, and any of those can interrupt the others. */
export class Camera {
	view: View = { x: 0, y: 0, z: 1 };
	size = { w: 1, h: 1 };
	#to: View | null = null;
	/** of the view on its way there, and of the canvas when it is thrown */
	#pace: View = { x: 0, y: 0, z: 0 };
	#speed = { x: 0, y: 0 };
	#frame = 0;
	#last = 0;

	constructor(
		/** it can't leave this */
		private world: Rect,
		private still: boolean,
		private draw: () => void
	) {}

	get moving() {
		return this.#frame !== 0;
	}

	/** Where it will end up. */
	get goal() {
		return this.#to ?? this.view;
	}

	/** From the canvas to the screen. */
	place(x: number, y: number) {
		const { view, size } = this;
		return { x: (x - view.x) * view.z + size.w / 2, y: (y - view.y) * view.z + size.h / 2 };
	}

	/** The view that shows this much of the canvas. */
	fit(rect: Rect, margin: { x: number; y: number }): View {
		const z = clamp(Math.min((this.size.w - margin.x * 2) / rect.w, (this.size.h - margin.y * 2) / rect.h), FURTHEST, NEAREST);
		return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, z };
	}

	/** It is asked to go further than it can, one way or the other. */
	stuck(by: number) {
		const { z } = this.goal;
		return by > 1 && z >= NEAREST ? 'near' : by < 1 && z <= FURTHEST ? 'far' : null;
	}

	jump(view: View) {
		this.#let();
		this.view = { ...view };
		this.draw();
	}

	/** It leaves from wherever it is, as fast as it is already going, so it can change its mind halfway. */
	fly(to: View) {
		if (this.still) return this.jump(to);
		this.#speed = { x: 0, y: 0 };
		this.#to = { ...to };
		this.#run();
	}

	#let() {
		this.#to = null;
		this.#pace = { x: 0, y: 0, z: 0 };
		this.#speed = { x: 0, y: 0 };
	}

	drag(dx: number, dy: number) {
		this.#let();
		this.#move(dx, dy);
		this.draw();
	}

	/** Lets go of it, at so many pixels a second. */
	throw(x: number, y: number) {
		if (this.still || Math.hypot(x, y) < 60) return;
		this.#speed = { x, y };
		this.#run();
	}

	/** The same towards the middle, on its way there instead of at once. */
	glide(by: number) {
		const { x, y, z } = this.goal;
		this.fly({ x, y, z: clamp(z * by, FURTHEST, NEAREST) });
	}

	/** Zooms towards a point of the screen. */
	zoom(by: number, x = this.size.w / 2, y = this.size.h / 2) {
		this.#let();
		const { view, size } = this;
		const z = clamp(view.z * by, FURTHEST, NEAREST);
		const [ox, oy] = [x - size.w / 2, y - size.h / 2];
		view.x += ox / view.z - ox / z;
		view.y += oy / view.z - oy / z;
		view.z = z;
		this.#move(0, 0);
		this.draw();
	}

	stop() {
		cancelAnimationFrame(this.#frame);
		this.#frame = 0;
	}

	#move(dx: number, dy: number) {
		const { view, world } = this;
		view.x = clamp(view.x - dx / view.z, world.x, world.x + world.w);
		view.y = clamp(view.y - dy / view.z, world.y, world.y + world.h);
	}

	#run() {
		if (this.#frame) return;
		this.#last = performance.now();
		const tick = (now: number) => {
			const dt = Math.min(0.05, (now - this.#last) / 1000);
			this.#last = now;
			this.#frame = this.#step(dt) ? requestAnimationFrame(tick) : 0;
			this.draw();
		};
		this.#frame = requestAnimationFrame(tick);
	}

	#step(dt: number) {
		if (this.#to) return this.#approach(this.#to, dt);
		const { x, y } = this.#speed;
		this.#move(x * dt, y * dt);
		const slow = Math.exp(-4.5 * dt);
		this.#speed = { x: x * slow, y: y * slow };
		return Math.hypot(x, y) > 12;
	}

	/** A spring that never overshoots, on where it looks and on how close it is. */
	#approach(to: View, dt: number) {
		const { view, size } = this;
		const pace = this.#pace;
		const left = Math.hypot(to.x - view.x, to.y - view.y) * Math.min(to.z, view.z);
		// over a long way it backs off a little, so you see where you are going
		const back = clamp((left / size.w - 0.4) * 0.5, 0, 0.45);
		const fade = Math.exp(-PULL * dt);
		const follow = (from: number, goal: number, speed: number) => {
			const off = from - goal;
			const drift = (speed + PULL * off) * dt;
			return [goal + (off + drift) * fade, (speed - PULL * drift) * fade];
		};
		let z: number;
		[view.x, pace.x] = follow(view.x, to.x, pace.x);
		[view.y, pace.y] = follow(view.y, to.y, pace.y);
		[z, pace.z] = follow(Math.log(view.z), Math.log(to.z) - back, pace.z);
		view.z = Math.exp(z);
		if (left > 0.3 || Math.abs(z - Math.log(to.z)) > 0.0005) return true;
		this.view = { ...to };
		this.#let();
		return false;
	}
}
