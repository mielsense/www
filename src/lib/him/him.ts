import { projects } from '@/data/projects';
import { sounds } from '@/sound.svelte';
import { DRAWING, Library, loadTurn, texturesFor, TURNED } from './assets';
import { Backdrop } from './backdrop';
import { Boxes, type Box, type BoxName, type Live } from './boxes';
import { clamp, Clock, ease, mix, Spring } from './clock';
import { device } from './device';
import { color, Painter, Vec } from './gl';
import { WHOLE, type Pose } from './poses';
import { ACCENT, Puppet, type Part } from './puppet';
import { stage, type Says, type Target, type Trick } from './stage.svelte';
import { tune } from './tune';
import { Watch } from './watch';

/** Where his feet are, in page coordinates, and how big he is. */
type Place = { x: number; y: number; s: number };
type Flight = { from: Place; at: number; duration: number; height: number; side: number; land: () => void };

/** the camera is this many times the height of the canvas away from him: far, so he hardly has any perspective */
const FAR = 0.5 / Math.tan((6.5 * Math.PI) / 180);
/** the middle of his body, above his feet, in picture pixels */
const MIDDLE = 470;
const WIDE = 960;
/** the size of a square of the checkerboard, on a wide screen and on a phone. Home.svelte draws the same ones */
const CELL = [60, 44];

const PEN = [color('#0a7cff'), color('#4c9bff')];
const PAPER = [color('#fdfefc'), color('#161914')];

/** seconds. Slow enough that nothing on the floor flashes faster than twice a second, and the same as his nod */
const BEAT = 0.503;
const TUNE = [0, 2, 4, 5, 3, 5, 4, 2];

const TEES = [ACCENT, ...projects.map((p) => p.color)];

export class Him {
	readonly clock = new Clock();
	readonly puppet: Puppet;
	readonly boxes = new Boxes();
	#library = new Library();
	#painter: Painter;
	#backdrop: Backdrop;
	#watch = new Watch();
	#off = new AbortController();

	#still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	#dark = false;
	#night = new Spring(0, 50, 13);

	#target: Target | null = null;
	#held: Place | null = null;
	/** where he should be, read from the page once a frame */
	#goal: Place = { x: 0, y: 0, s: 1 };
	#now: Place = { x: 0, y: 0, s: 1 };
	#flight: Flight | null = null;
	/** counts moves, so a new one can take over from the last */
	#move = 0;
	#awake = false;
	/** 0 to 1 while he moves aside to make room for the text, in the intro */
	#aside: number | null = null;
	/** the clock runs faster once you skip the intro */
	#rate = 1;
	/** the selections are there */
	#shown = 0;
	#lift = new Spring(0, 130, 15);
	#nextFiddle = 6;
	/** how much of the home page's floor shows, and where he sits on it, in window coordinates */
	#floor = 0;
	#floorAt: Place = { x: 0, y: 0, s: 1 };

	#pointer = { x: 0, y: 0, at: -99 };
	/** where his eyes are. They get there first, then his head, then his body */
	#lookX = new Spring(0, 320, 34);
	#lookY = new Spring(0, 320, 34);
	#glance = { x: 0, y: 0, next: 3 };
	/** the pointer is near enough for him to care */
	#close = false;
	#hot: Part | null = null;
	#pressed: { part: Part | null; x: number; y: number } | null = null;
	#showing = false;
	#awakeUntil = 0;
	#surprise = 0;
	/** how many times in a row you poked him, and how many tees he tried on */
	#pokes = { count: 0, at: -99 };
	#changes = { count: 0, at: -99 };
	/** he had enough of it and left */
	#away = false;
	#dancing = false;
	#nextDream = 0;
	/** the selections you deleted, the oldest first */
	#erased: Live[] = [];
	/** the last one of yours that you deleted */
	#dropped: Live | null = null;
	#repairing = 0;
	/** the line of the list you are pointing at, and the selection drawn to explain it */
	#hint: Trick | null = null;
	#hinting = 0;
	#sample: Live | null = null;
	#tee: string = ACCENT;
	#finishing = 0;
	#dressing = 0;
	#second = -1;
	#scrollY = 0;
	#scrollSpeed = 0;

	#box = { x: 0, y: 0, w: 0, h: 0 };
	#dpr = device.dpr;
	#frame = 0;
	#last = 0;
	/** seconds he has been late for */
	#late = 0;
	/** everything he needs to be finished, as opposed to drawn */
	#finished: Promise<unknown> = Promise.resolve();

	constructor(private canvas: HTMLCanvasElement) {
		this.#painter = new Painter(canvas, device.cells);
		this.puppet = new Puppet(this.#painter, this.#library);
		this.puppet.shared.tFace.value = this.#watch.picture;
		this.#backdrop = new Backdrop(this.#painter);
		this.#watch.draw();
		this.#listen();
	}

	get home() {
		return this.#target?.kind === 'home';
	}

	/** Sitting still where he should be, as opposed to being in the air. */
	get settled() {
		return this.#awake && !this.#flight && !this.#held && !this.#away && this.#aside === null;
	}

	start() {
		const loop = (now: number) => {
			this.#frame = requestAnimationFrame(loop);
			const dt = (now - this.#last) / 1000;
			// while he only breathes, half of the frames are enough
			const calm = this.#calm;
			if (calm && dt < 0.03) return;
			this.#last = now;
			this.frame(Math.min(0.12, Math.min(0.05, dt) * this.#rate));
			if (!calm) this.#pace(dt);
		};
		this.#frame = requestAnimationFrame(loop);
	}

	dispose() {
		this.#off.abort();
		cancelAnimationFrame(this.#frame);
	}

	/** Nothing is going on, and nobody has touched anything for a while. */
	get #calm() {
		const { t, idle } = this.clock;
		return idle && t - this.#pointer.at > 1.2 && this.settled && !this.#showing && !this.boxes.held && this.puppet.waving <= 0 && !this.puppet.nodding && !this.#library.busy;
	}

	// ---- loading -----------------------------------------------------------------------------------

	async #prepare(...poses: Pose[]) {
		await this.#library.need(poses.flatMap(texturesFor));
		for (const pose of poses) this.puppet.add(pose);
		// the first frame of a new pose shouldn't wait for its shaders
		while (!poses.every((pose) => this.puppet.has(pose))) await new Promise(requestAnimationFrame);
	}

	/** Loads the drawing alone, so there is something to see early on, and the rest of him behind it. */
	async #prepareDrawing() {
		const { uSketch } = this.puppet.shared;
		await this.#library.need(DRAWING);
		this.puppet.add('sit');
		uSketch.value = 1;
		this.#finished = this.#prepare('sit').then(() => (uSketch.value = 0));
		while (!this.puppet.has('sit')) await new Promise(requestAnimationFrame);
	}

	/** Everything he might need later, in the order he is likely to need it. */
	async #loadTheRest() {
		const turnHead = async () => {
			const [turn] = await Promise.all([loadTurn(), this.#library.need(TURNED)]);
			await this.puppet.addTurn(turn);
		};
		await this.#prepare('time');
		// without these he still leans and looks around, and he fetches the jump when he leaves
		if (device.saving) return;
		await turnHead();
		await this.#prepare('jump', 'dive');
	}

	// ---- going places ------------------------------------------------------------------------------

	async show(target: Target) {
		const was = this.#target;
		const same = was?.kind === target.kind && (target.kind === 'home' || (was.kind === 'seat' && was.el === target.el));
		const from = this.#held ? { ...this.#held, x: this.#held.x + scrollX, y: this.#held.y + scrollY } : this.#now;
		if (same && !this.#held) {
			this.#target = target;
			if (this.#awake) this.#wear(this.#outfit, 0.22, true);
			return;
		}
		const move = ++this.#move;

		if (!this.#awake) {
			this.#target = target;
			await this.#prepareDrawing();
			if (move !== this.#move) return;
			this.#wear(this.#outfit, 0);
			await (this.home ? this.#introduce(move) : this.#sketch(move));
			await this.#finished;
			// the rest can wait until he is there
			await this.#prepare('wave');
			if (this.home && !this.#dark && this.settled && this.puppet.pose === 'sit' && move === this.#move) this.wave(2);
			await this.#loadTheRest();
			return;
		}

		stage.open();
		const air = target.kind === 'home' ? 'jump' : 'dive';
		await this.#prepare('sit', air);
		if (move !== this.#move) return;
		this.#rest();
		this.#target = target;
		this.#goal = this.#resolve();
		this.#held = null;
		this.#now = this.#flight ? this.#now : from;
		await this.#leap(air, move);
	}

	hold() {
		if (!this.#awake) return;
		stage.here = false;
		this.#move++;
		this.#held = { x: this.#now.x - scrollX, y: this.#now.y - scrollY, s: this.#now.s };
		this.#flight = null;
		this.#aside = null;
		this.#away = false;
		this.#rest();
		stage.soles = [];
		this.#clear();
		// he can only leave the file finished
		this.#finish(1, 0.12);
	}

	/** In a corner he is only a drawing, until you point at him. */
	greet(on: boolean) {
		if (this.#target?.kind !== 'seat' || !this.#awake || this.#flight || this.#held) return;
		this.#finish(on ? 1 : 0, 0.22);
		if (on) this.wave(1.2);
	}

	/** From outlines to the finished thing, or back. */
	#finish(to: 0 | 1, duration: number) {
		const { uWhole } = this.puppet.shared;
		const from = uWhole.value;
		const id = ++this.#finishing;
		if (from === to) return;
		this.clock.tween(duration, (k) => id === this.#finishing && (uWhole.value = mix(from, to, k)), (x) => x);
	}

	/** Drops whatever he was busy with. */
	#rest() {
		const p = this.puppet;
		this.#touch(null);
		this.hint(null);
		this.canvas.style.cursor = '';
		p.waving = 0;
		p.nodding = false;
		p.springs.grin.to = 0;
		p.springs.wide.to = 0;
		p.springs.sleep.to = 0;
	}

	/**
	 * His first appearance on the home page. Someone draws him, starts finishing him one selection at a time,
	 * and moves him aside meanwhile to make room for the text. A page that was too slow to open on him only gets the end of it.
	 */
	async #introduce(move: number) {
		const { shared } = this.puppet;
		const going = () => move === this.#move;
		const { tween } = this;
		const linear = (x: number) => x;
		this.#goal = this.#now = this.#resolve();
		this.#awake = true;
		this.puppet.visible = true;
		this.puppet.setPose('sit');
		shared.uWhole.value = 0;
		this.#awakeUntil = this.clock.t + 10;
		stage.ready = true;
		if (this.#still) {
			stage.open();
			this.#settle();
			await this.#finished;
			if (going()) this.boxes.pop(tween, true);
			return;
		}
		// he is selected while he is still being drawn. His head is there first, and so are its selections
		const select = async (after: number, fast: boolean) => {
			await this.clock.wait(after);
			await this.#finished;
			if (going()) await this.boxes.draw(tween, going, fast);
		};
		let selected: Promise<void>;
		const opening = document.documentElement.classList.contains('opening');
		shared.uDraw.value = 0;
		if (opening) {
			this.#aside = 0;
			selected = select(0.85, false);
			await tween(1.9, (k) => (shared.uDraw.value = k), linear);
			if (!going()) return;
			stage.open();
			await tween(0.85, (k) => this.#aside !== null && (this.#aside = k), ease.inOut);
			if (!going()) return;
			this.#aside = null;
		} else {
			selected = select(0.35, true);
			await tween(0.7, (k) => (shared.uDraw.value = k), linear);
		}
		if (!going()) return;
		shared.uDraw.value = 1;
		this.#settle();
		await selected;
		this.#rate = 1;
	}

	/** His first appearance in a corner: he is drawn where he sits. */
	async #sketch(move: number) {
		const { shared } = this.puppet;
		this.#goal = this.#now = this.#resolve();
		this.#awake = true;
		this.puppet.visible = true;
		this.puppet.setPose('sit');
		shared.uWhole.value = 0;
		if (!this.#still) {
			shared.uDraw.value = 0;
			await this.tween(0.8, (k) => move === this.#move && (shared.uDraw.value = k), (x) => x);
			if (move !== this.#move) return;
		}
		shared.uDraw.value = 1;
		this.#settle();
	}

	/** For what lives next to him and moves on the same clock. */
	readonly tween = this.clock.tween.bind(this.clock);

	/** He crouches, leaps and lands somewhere else. Where he is going can move meanwhile, and so can his mind. */
	async #leap(air: 'jump' | 'dive', move: number) {
		if (this.#still) {
			this.puppet.shared.uFade.value = 0;
			this.puppet.setPose('sit');
			this.#wear(this.#outfit);
			this.clock.tween(0.2, (k) => (this.puppet.shared.uFade.value = k));
			this.#settle();
			if (this.home) this.#backToWork(true);
			else this.#finish(0, 0.01);
			return;
		}
		if (!(await this.#takeOff(air, move))) return;
		this.#land();
		this.#settle();
		if (this.home) this.#backToWork();
		else this.#finish(0, 0.35);
	}

	/** Off he goes. Tells whether he got there, or changed his mind on the way. */
	async #takeOff(air: 'jump' | 'dive', move: number) {
		const { springs } = this.puppet;
		this.puppet.shared.uDraw.value = 1;
		if (!this.#flight) {
			this.#held = { x: this.#now.x - scrollX, y: this.#now.y - scrollY, s: this.#now.s };
			springs.squash.vel = -4.4;
			await this.clock.wait(0.085);
			if (move !== this.#move) return false;
			this.#held = null;
		}
		const from = this.#now;
		const to = this.#goal;
		const far = Math.hypot(to.x - from.x, to.y - from.y);
		this.puppet.setPose(air);
		springs.squash.vel = 3.4;
		springs.hairY.vel -= 16;
		sounds.play('jump');
		this.#wear(this.#outfit);
		await new Promise<void>((land) => {
			this.#flight = {
				from,
				at: 0,
				duration: clamp(tune.hop.duration * (0.8 + far / 2600), 0.45, 0.86),
				// high, but not out of the window
				height: Math.min(clamp(70 + far * 0.13, 80, 190) * tune.hop.height, Math.max(44, Math.min(from.y, to.y) - scrollY - WHOLE[air].tall * to.s)),
				side: Math.sign(to.x - from.x),
				land
			};
		});
		return move === this.#move;
	}

	/** Home again: he turns back into a drawing, and the selections come back. */
	#backToWork(still = false) {
		this.#finish(0, still ? 0.01 : 0.35);
		this.boxes.pop(this.tween, still);
	}

	/** The tee for where he is. */
	get #outfit() {
		return (this.#target && 'tee' in this.#target && this.#target.tee) || ACCENT;
	}

	/** The drawing has a colour of its own only when a page gives it one. */
	get #flat() {
		return this.#target?.kind === 'seat' && this.#target.tee ? 1 : 0;
	}

	#land() {
		const { springs } = this.puppet;
		this.puppet.setPose('sit');
		springs.squash.v = 0.86;
		springs.squash.vel = -2.6;
		springs.hairY.vel += 24;
		springs.puff.vel += 6;
		this.puppet.blink = 1;
		sounds.play('land');
		if (this.home) this.#backdrop.ring(1);
	}

	#settle() {
		stage.ready = stage.here = true;
		this.#awakeUntil = this.clock.t + (this.#dark || (this.#target?.kind === 'seat' && this.#target.asleep) ? 1.1 : 45);
		this.#placeSoles();
	}

	/** Reads from the page where he should be right now. */
	#resolve(away = this.#away): Place {
		const target = this.#target;
		if (!target) return this.#now;
		if (target.kind === 'home') {
			const { x, y, w, h, wide } = this.#hero(target.hero);
			const s = Math.min((h * (wide ? 0.81 : 0.8)) / 1060, (w * (wide ? 0.8 : 0.84)) / 830);
			const home = { x: x + w / 2, y: y + h * (wide ? 0.907 : 0.9), s };
			if (away) return { ...home, x: x + w + 620 * s };
			if (this.#aside === null) return home;
			// the intro starts in the middle of the window
			const middle = Math.min(home.s * 1.1, (innerWidth * 0.84) / 830);
			return {
				x: mix(scrollX + document.documentElement.clientWidth / 2, home.x, this.#aside),
				y: mix(scrollY + innerHeight * 0.5 + 530 * middle, home.y, this.#aside),
				s: mix(middle, home.s, this.#aside)
			};
		}
		const r = target.el.getBoundingClientRect();
		return { x: r.left + scrollX + r.width / 2, y: r.bottom + scrollY, s: Math.min(r.width / 830, r.height / 1060) };
	}

	#hero(el: HTMLElement) {
		const r = el.getBoundingClientRect();
		return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, wide: innerWidth >= WIDE };
	}

	// ---- what he does ------------------------------------------------------------------------------

	wave(seconds = 2) {
		const p = this.puppet;
		if (!p.seated || !p.has('wave') || this.#still) return;
		if (p.waving > 0) {
			p.waving = Math.max(p.waving, seconds);
			return;
		}
		const { springs } = p;
		p.setPose('wave');
		p.waving = seconds;
		p.waveTime = 0;
		springs.shoulder.v = 0.62;
		springs.shoulder.vel = -5;
		springs.elbow.v = springs.wrist.v = 0.5;
		springs.fingers.v = 0.3;
		springs.squash.vel += 2.2;
		springs.hairY.vel += 8;
		springs.grin.to = 1;
		this.#wake();
		const stop = async (): Promise<void> => {
			if (p.pose !== 'wave') return;
			if (p.waving > 0) return this.clock.wait(p.waving).then(stop);
			springs.shoulder.to = 0.55;
			springs.elbow.to = 0.4;
			await this.clock.wait(0.12);
			if (p.pose !== 'wave') return;
			p.setPose('sit');
			springs.squash.vel -= 1.8;
			springs.shoulder.to = springs.elbow.to = 0;
			await this.clock.wait(0.5);
			if (p.pose === 'wave') return;
			springs.grin.to = 0;
			p.blink = 1;
		};
		this.clock.wait(seconds).then(stop);
	}

	/** You poked his face. */
	async #poke() {
		const p = this.puppet;
		const { springs } = p;
		const id = ++this.#surprise;
		this.#wake();
		sounds.play('poke');
		springs.grin.to = 0;
		springs.wide.to = 1;
		springs.dizzy.v = Math.max(springs.dizzy.v, 0.55);
		springs.dizzy.vel = 3.2;
		springs.squash.vel = -2.9;
		springs.puff.vel = 9;
		springs.hairY.vel += 12;
		springs.hairX.vel += (Math.random() - 0.5) * 26;
		this.#backdrop.ring(1, 1);
		const times = this.#again(this.#pokes, 2.5);
		if (times === 4) this.#say('stop', 1.8);
		if (times === 8) return this.#leave();
		await this.clock.wait(1.05);
		if (id !== this.#surprise) return;
		springs.wide.to = 0;
		p.blink = 1;
	}

	/** Counts what you keep doing, as long as you don't pause for too long. */
	#again(what: { count: number; at: number }, pause: number) {
		const { t } = this.clock;
		what.count = t - what.at < pause ? what.count + 1 : 1;
		what.at = t;
		return what.count;
	}

	/** Says something, in the tag of his face. */
	async #say(what: Says, seconds: number) {
		stage.says = what;
		await this.clock.wait(seconds);
		if (stage.says === what) stage.says = null;
	}

	/** You poked him too much. He walks out of the file, and comes back once he has calmed down. */
	async #leave() {
		this.#pokes.count = 0;
		if (this.#still || !this.settled) return;
		const move = ++this.#move;
		await this.#prepare('jump');
		if (move !== this.#move) return;
		this.#rest();
		stage.soles = [];
		this.#clear();
		this.#away = true;
		this.#goal = this.#resolve();
		this.#finish(1, 0.12);
		if (!(await this.#takeOff('jump', move))) return;
		await this.clock.wait(0.35);
		if (move !== this.#move) return;
		this.boxes.wait(-150, -560);
		await this.clock.wait(0.3);
		if (move !== this.#move) return;
		stage.chat = 'away';
		await this.clock.wait(2.6);
		if (move !== this.#move) return;
		this.#clear();
		this.#away = false;
		this.#goal = this.#resolve();
		this.#now = this.#resolve(true);
		await this.#leap('jump', move);
	}

	/** Nobody is saying anything, and nothing is selected. */
	#clear() {
		stage.says = stage.chat = null;
		this.#erased = [];
		this.boxes.close();
	}

	/** Deletes a selection, the one under the pointer if you don't say which, and tells whether there was one. */
	erase(name?: Box['name']) {
		if (!this.home || !this.settled || this.boxes.held) return false;
		const live = name ? this.boxes.get(name) : this.boxes.under(this.#pointer.x, this.#pointer.y);
		if (!live || live.gone) return false;
		this.#touch(null);
		this.boxes.point();
		this.boxes.erase(live, this.tween);
		sounds.play('close');
		stage.did('delete');
		// what you drew yourself is yours to delete
		const mine = this.boxes.mine(live);
		this.#dropped = mine ? live : null;
		if (mine) return true;
		// it may have been on its way back
		this.#erased = [...this.#erased.filter((b) => b !== live), live];
		this.#repair();
		return true;
	}

	/** Brings the last one back. */
	undo() {
		if (!this.settled) return false;
		// unless you have drawn another one in its place
		const mine = this.#dropped?.gone ? this.#dropped : null;
		const live = mine ?? this.#erased.pop();
		if (!live) return false;
		this.#dropped = null;
		this.boxes.trace(live, this.tween, 0.24);
		sounds.play('open');
		if (!mine) this.#repair();
		return true;
	}

	/** The arrow selects again what you deleted, and has something to say about it. */
	async #repair() {
		const id = ++this.#repairing;
		const move = this.#move;
		const going = () => id === this.#repairing && move === this.#move;
		const { tween, boxes } = this;
		stage.chat = null;
		await this.clock.wait(1);
		const all = this.#erased.length === boxes.all.length;
		for (let first = true; going() && this.#erased.length; first = false) {
			const live = this.#erased[0];
			// with nothing left of him, he says it once and hurries
			const brief = all && !first;
			await boxes.reach(live, tween, brief ? 0.2 : 0.4);
			if (!going()) return;
			if (!brief) {
				stage.chat = all ? 'all' : (live.box.name as BoxName);
				sounds.play('grab');
				await this.clock.wait(1.5);
				if (!going()) return;
				stage.chat = null;
			}
			this.#erased.shift();
			await boxes.trace(live, tween, 0.34);
		}
	}

	/** You point at a line of the list in the corner, and the selections show what it means until you stop. */
	async hint(trick: Trick | null) {
		const id = ++this.#hinting;
		const going = () => id === this.#hinting;
		const { boxes, tween } = this;
		if (this.#sample) {
			boxes.erase(this.#sample, tween);
			this.#sample = null;
			// the arrow goes back to work
			this.#nextFiddle = this.clock.t + 0.8;
		}
		boxes.point();
		this.#hint = trick;
		if (!trick || !this.home || !this.settled || this.#dancing || this.#erased.length) return;
		if (trick === 'delete') return boxes.point(boxes.get('hello'), true);
		if (this.#still) return;
		this.#nextFiddle = this.clock.t + 8;
		if (trick === 'draw') {
			// over his tee, where there is only the drawing
			this.#sample = boxes.sample([-120, -548, 220, 262]);
			if (!this.#sample) return;
			await boxes.reach(this.#sample, tween, 0.3);
			if (going()) await boxes.trace(this.#sample, tween, 0.4);
			return;
		}
		while (going()) {
			await boxes.fiddle(tween, going, 0.3);
			await this.clock.wait(0.35);
		}
	}

	/** The checkerboard was a dance floor all along. */
	async disco() {
		if (!this.home || !this.settled || this.#still || this.#dancing) return;
		this.#dancing = true;
		const move = this.#move;
		const going = () => move === this.#move;
		const { puppet: p } = this;
		const { springs } = p;
		const beats = 16;
		this.#touch(null);
		this.#wake();
		this.#awakeUntil = Math.max(this.#awakeUntil, this.clock.t + beats * BEAT + 1);
		this.#nextFiddle = this.clock.t + beats * BEAT + 4;
		p.nodding = true;
		for (let i = 0; i < beats && going(); i++) {
			this.#wear(TEES[(i + 1) % TEES.length], 0.12);
			this.#bounce(i, going);
			const loud = Math.min(1, (beats - i) / 3);
			await this.tween(BEAT, (k) => this.#backdrop.disco(loud, i + Math.min(k, 0.999)), (x) => x);
		}
		this.#backdrop.disco(0);
		this.#dancing = false;
		if (!going()) return;
		p.nodding = false;
		springs.grin.to = 0;
		p.blink = 1;
		this.#wear(this.#outfit, 0.22, true);
		sounds.play('done');
	}

	/** One beat of a dance, with its two notes. */
	#bounce(i: number, going: () => boolean) {
		const { springs } = this.puppet;
		const side = i % 2 ? 1 : -1;
		// on every beat, as the end of a wave takes it away
		springs.grin.to = 1;
		springs.squash.vel -= 3;
		springs.tilt.vel += side * 1.5;
		springs.hairX.vel += side * 9;
		springs[side > 0 ? 'roll1' : 'roll0'].vel += side * 3.2;
		sounds.play('drop', -5);
		this.clock.wait(BEAT / 2).then(() => going() && sounds.play('chime', TUNE[i % TUNE.length] - 5));
	}

	/** Someone found the odd square of the missing page: he wakes up finished, dances, and goes back to sleep as a drawing. */
	async dance(beats: number) {
		if (this.home || !this.settled || this.#still || this.#dancing) return;
		this.#dancing = true;
		const move = this.#move;
		const going = () => move === this.#move;
		const { puppet: p } = this;
		this.#wake();
		this.#awakeUntil = this.clock.t + beats * BEAT + 1;
		this.#finish(1, 0.3);
		p.nodding = true;
		for (let i = 0; i < beats && going(); i++) {
			this.#bounce(i, going);
			await this.clock.wait(BEAT);
		}
		this.#dancing = false;
		if (!going()) return;
		p.nodding = false;
		p.springs.grin.to = 0;
		p.blink = 1;
		this.#finish(0, 0.6);
	}

	/** Once he is well asleep, he talks. */
	#dream(t: number) {
		if (!this.home || !this.settled || !this.puppet.springs.sleep.to) {
			this.#nextDream = t + 5;
			if (typeof stage.says === 'number') stage.says = null;
		} else if (t > this.#nextDream) {
			this.#nextDream = t + 14 + Math.random() * 8;
			this.#say(Math.floor(Math.random() * 12), 3.4);
		}
	}

	/** He lifts his arm so you can read the time. */
	#checkTime(on: boolean) {
		if (on === this.#showing) return;
		const p = this.puppet;
		if (on && !p.has('time')) return;
		this.#showing = on;
		const { springs } = p;
		if (on) {
			this.#wake();
			p.waving = 0;
			springs.grin.to = 0;
			p.setPose('time');
			springs.push.v = -0.35;
			springs.push.vel = 9;
			springs.push.to = 1;
			springs.squash.vel -= 1.9;
			springs.hairY.vel += 7;
			sounds.play('tick');
			return;
		}
		springs.push.to = 0;
		this.clock.wait(0.1).then(() => {
			if (this.#showing || p.pose !== 'time') return;
			p.setPose('sit');
			springs.squash.vel += 1.6;
			p.blink = 1;
		});
	}

	/** The answer to pressing Hello. */
	hello() {
		this.puppet.springs.light1.v = 1.2;
		this.wave(2.2);
	}

	/** Nods along, for the word that has a voice in it. */
	nod(on: boolean) {
		// not in his sleep
		if (on && this.puppet.springs.sleep.to) return;
		this.puppet.nodding = on && !this.#still;
		this.puppet.springs.grin.to = on ? 1 : 0;
	}

	/** Shuffles his shoes. */
	fidget() {
		const { springs } = this.puppet;
		springs.roll0.vel -= 2;
		springs.roll1.vel += 2;
		springs.squash.vel -= 1.5;
	}

	wear(hex: string | null) {
		if (this.home) this.#wear(hex ?? ACCENT, 0.22, true);
	}

	#wear(hex: string, duration = 0.22, rustle = false) {
		if (hex === this.#tee) return;
		this.#tee = hex;
		const id = ++this.#dressing;
		const tee = this.puppet.shared.uTee.value;
		const from = tee.clone();
		const to = color(hex);
		if (!duration) return void tee.copy(to);
		this.clock.tween(duration, (k) => id === this.#dressing && tee.mix(from, to, k));
		if (!rustle) return;
		this.puppet.springs.squash.vel -= 0.7;
		this.puppet.springs.hairY.vel += 4;
	}

	setDark(dark: boolean, first = false) {
		if (dark === this.#dark && !first) return;
		this.#dark = dark;
		this.#night.to = dark ? 1 : 0;
		if (first) return this.#night.set(dark ? 1 : 0);
		if (this.#target) {
			// lights off, he goes to sleep. Lights on, he is up for a while
			this.#awakeUntil = dark ? this.clock.t + 0.25 : this.clock.t + 45;
			const { springs } = this.puppet;
			if (!dark && springs.sleep.to) {
				// that woke him up
				springs.sleep.to = 0;
				springs.wide.to = 1;
				springs.hairY.vel += 9;
				const id = ++this.#surprise;
				this.clock.wait(0.55).then(() => {
					if (id === this.#surprise) springs.wide.to = 0;
				});
			}
			if (this.home) this.#backdrop.ring(0.8);
		}
		if (dark) return;
		this.puppet.blink = 1;
		this.puppet.springs.squash.vel += 1.4;
	}

	#wake() {
		const { springs } = this.puppet;
		this.#awakeUntil = this.clock.t + (this.#dark ? 4.5 : 45);
		if (!springs.sleep.to) return;
		springs.sleep.to = 0;
		springs.squash.vel += 1.4;
		springs.hairY.vel += 5;
		this.puppet.blink = 1;
	}

	// ---- pointer and keyboard ----------------------------------------------------------------------

	#listen() {
		const { signal } = this.#off;
		const passive = { signal, passive: true };

		addEventListener('pointermove', (e) => this.#onMove(e), passive);
		addEventListener('pointerdown', (e) => this.#onDown(e), passive);
		addEventListener('pointerup', (e) => this.#onUp(e), passive);
		addEventListener('pointercancel', () => this.#release(), passive);
		// anything you do during the intro hurries it along
		const hurry = () => {
			if (this.#aside !== null) this.#rate = 7;
		};
		for (const event of ['pointerdown', 'keydown', 'wheel'] as const) addEventListener(event, hurry, passive);
		document.documentElement.addEventListener('pointerleave', () => (this.#touch(null), this.boxes.point()), passive);
		// from the keyboard, he looks at what has focus
		addEventListener(
			'focusin',
			(e) => {
				const el = e.target as HTMLElement;
				if (!el.matches(':focus-visible')) return;
				const r = el.getBoundingClientRect();
				this.#pointer = { x: r.left + r.width / 2, y: r.top + r.height / 2, at: this.clock.t };
				if (this.home && !this.#dark) this.#wake();
			},
			{ signal }
		);
	}

	#pick(e: PointerEvent): Part | null {
		const { x, y, w, h } = this.#box;
		if (!w || !this.#awake || this.#flight) return null;
		// the line from the camera through the pointer
		const { cx, cy } = this.#centre;
		return this.puppet.hit(new Vec(0, 0, h * FAR), new Vec(e.clientX + scrollX - x - cx, cy - (e.clientY + scrollY - y), 0));
	}

	/** His soles have links lying on them, everything else is the canvas itself. */
	#under(e: PointerEvent): Part | null {
		if ((e.target as Element).closest('[data-bin]')) return null;
		// a tag says itself what it is for
		if ((e.target as Element).closest('button.tag, a.tag')) return this.#hot;
		const sole = (e.target as Element).closest<HTMLElement>('[data-sole]')?.dataset.sole;
		if (sole) return sole === '0' ? 'sole0' : 'sole1';
		return e.target === this.canvas || (e.target as Element).closest('[data-box]') ? this.#pick(e) : null;
	}

	#onMove(e: PointerEvent) {
		const dx = e.clientX - this.#pointer.x;
		const dy = e.clientY - this.#pointer.y;
		this.#pointer = { x: e.clientX, y: e.clientY, at: this.clock.t };
		if (e.pointerType === 'touch' || !this.home || !this.settled) return;
		// your hands are full
		if (this.boxes.held) return this.#touch(null);
		const over = this.#under(e);
		// at night the pointer doesn't wake him, poking him does
		if (!this.#dark) this.#wake();
		this.#touch(over);
		const box = this.boxes.under(e.clientX, e.clientY);
		if (!this.#hint) this.boxes.point(box);
		if (!this.#hot) this.canvas.style.cursor = box ? 'move' : 'crosshair';
		// brushing his hair moves it
		if ((over === 'hair' || over === 'head') && Math.abs(dx) + Math.abs(dy) < 200) {
			this.puppet.springs.hairX.vel += clamp(dx, -40, 40) * 0.3;
			this.puppet.springs.hairY.vel += clamp(dy, -40, 40) * 0.22;
		}
	}

	#onDown(e: PointerEvent) {
		if (e.button || !this.settled || !this.home) return;
		const part = this.#under(e);
		this.#pressed = { part, x: e.clientX, y: e.clientY };
		if (part === 'sole0') this.puppet.springs.foot0.vel = -9;
		else if (part === 'sole1') this.puppet.springs.foot1.vel = -9;
		else if (part && part !== 'body') this.puppet.springs.squash.to = 0.955;
	}

	#onUp(e: PointerEvent) {
		const down = this.#pressed;
		this.#release();
		if (!down || !this.home || this.boxes.held || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return;
		// a tap has no hover, so it does both
		if (e.pointerType === 'touch') this.#touch(down.part === 'watch' && this.#hot !== 'watch' ? 'watch' : null);
		this.#act(down.part);
	}

	#release() {
		this.#pressed = null;
		this.puppet.springs.squash.to = 1;
	}

	/** For the tags of the selections, which do the same as the part they are on. */
	touch(part: Part | null) {
		if (this.settled && this.home) this.#touch(part);
	}

	#touch(part: Part | null) {
		if (part === 'body') part = null;
		if (part === this.#hot) return;
		const was = this.#hot;
		this.#hot = part;
		const { springs } = this.puppet;
		const sole = part === 'sole0' ? 0 : part === 'sole1' ? 1 : -1;
		springs.light0.to = sole === 0 ? 1.2 : 0;
		springs.light1.to = sole === 1 ? 1.2 : 0;
		springs.foot0.to = sole === 0 ? 1 : 0;
		springs.foot1.to = sole === 1 ? 1 : 0;
		if (sole >= 0) {
			sounds.note(sole * 2);
			springs[sole ? 'roll1' : 'roll0'].vel += sole ? 1.3 : -1.3;
		}
		if (part === 'star') {
			sounds.play('chime');
			springs.tilt.vel += 0.8;
		}
		springs.ink.to = part === 'arm' ? 1 : 0;
		if (part === 'arm') {
			this.puppet.shared.uSweep.value = 0;
			sounds.play('brush');
		}
		this.puppet.springs.peek.to = this.#dark && (part === 'head' || part === 'hair') ? 1 : 0;
		if (part === 'watch') this.#checkTime(true);
		else if (was === 'watch') this.#checkTime(false);
		this.canvas.style.cursor = part ? 'pointer' : '';
		stage.hot = part === 'watch' ? 'watch' : part === 'sole0' ? 'work' : part === 'sole1' ? 'hello' : null;
	}

	#act(part: Part | null) {
		if (part === 'head' || part === 'hair') this.#poke();
		if (part === 'tee') {
			sounds.play('press');
			this.#wear(TEES[(TEES.indexOf(this.#tee) + 1) % TEES.length], 0.22, true);
			this.#backdrop.ring(0.5, 1, this.#tee);
			// the whole wardrobe
			if (this.#again(this.#changes, 1.2) === TEES.length) this.disco();
		}
		if (part === 'arm') {
			this.puppet.springs.ink.v = 1.4;
			sounds.play('chime');
		}
		if (part === 'watch') {
			this.puppet.springs.push.vel = 7;
			sounds.play('tick');
		}
		if (part === 'star') this.onStar?.();
	}

	/** his earring is a light switch */
	onStar: (() => void) | null = null;

	/** Tells the page where his soles are. They barely move, so once per layout is enough. */
	#placeSoles() {
		if (!this.home || !this.settled) return;
		const { x, y, s } = this.#goal;
		const sole = (px: number) => ({ x: x + (px - 512) * s, y: y + (868 - 1012) * s, size: 270 * s });
		stage.soles = [sole(247), sole(777)];
	}

	// ---- every frame -------------------------------------------------------------------------------

	frame(dt: number) {
		if (this.#target && !this.#held) {
			const goal = this.#resolve();
			if (this.home && (goal.x !== this.#goal.x || goal.y !== this.#goal.y || goal.s !== this.#goal.s)) {
				this.#goal = goal;
				this.#placeSoles();
			}
			this.#goal = goal;
		}
		const steps = Math.max(1, Math.ceil(dt / 0.009));
		for (let i = 0; i < steps; i++) this.#step(dt / steps);
		this.#library.upload(this.#painter);
		if (this.#fit()) this.#draw();
	}

	#step(dt: number) {
		this.clock.step(dt);
		const { t } = this.clock;
		const p = this.puppet;

		this.#night.step(dt);
		const speed = (scrollY - this.#scrollY) / Math.max(dt, 0.001);
		this.#scrollY = scrollY;
		this.#scrollSpeed = mix(this.#scrollSpeed, speed, 1 - Math.exp(-14 * dt));

		let roll = 0;
		if (this.#flight) {
			const f = this.#flight;
			f.at = Math.min(1, f.at + dt / f.duration);
			const u = f.at;
			const across = u * u * (3 - 2 * u) * 0.55 + u * 0.45;
			this.#now = {
				x: mix(f.from.x, this.#goal.x, across),
				y: mix(f.from.y, this.#goal.y, u * u * 0.35 + u * 0.65) - f.height * 4 * u * (1 - u),
				s: mix(f.from.s, this.#goal.s, across)
			};
			roll = f.side * (-Math.sin(u * Math.PI) * 0.16 + (u - 0.5) * 0.1);
			if (u >= 1) {
				this.#flight = null;
				this.#now = this.#goal;
				f.land();
			}
		} else if (this.#held) {
			this.#now = { x: this.#held.x + scrollX, y: this.#held.y + scrollY, s: this.#held.s };
		} else this.#now = this.#goal;

		this.#look(dt, t);
		p.step(dt, t, {
			x: this.#lookX.v,
			y: this.#lookY.v,
			still: this.#still,
			roll,
			scroll: this.home || this.#flight ? 0 : clamp(this.#scrollSpeed * 0.0016, -3, 3)
		});
		const night = clamp(this.#night.v, 0, 1);
		p.shared.uNight.value = night;
		p.shared.uFlat.value += (this.#flat - p.shared.uFlat.value) * (1 - Math.exp(-9 * dt));
		p.shared.uPen.value.mix(PEN[0], PEN[1], night);
		p.shared.uPaper.value.mix(PAPER[0], PAPER[1], night);
		this.#backdrop.step(dt, night);

		// the checkerboard only lives on the home page
		const onFloor = this.home && !this.#flight && !this.#held && !this.#away && this.#awake && this.#aside === null;
		if (onFloor) this.#floorAt = { x: this.#goal.x - scrollX, y: this.#goal.y - scrollY, s: this.#goal.s };
		this.#floor = clamp(this.#floor + (onFloor ? dt * 2.4 : -dt * 4.5), 0, 1);

		// they are there before the floor is: they go along as he moves aside
		this.#shown = clamp(this.#shown + (onFloor || this.#aside !== null ? dt * 9 : -dt * 9), 0, 1);
		this.#lift.to = this.#showing ? 1 : 0;
		this.#lift.step(dt);
		this.boxes.step(dt, { head: this.#headMoved, lift: this.#lift.v, shown: this.#shown });
		// the arrow keeps working while nobody touches anything
		if (onFloor && !this.#still && !this.#dark && !this.#showing && !this.#hint && !this.boxes.held && t > this.#nextFiddle && this.boxes.all.every((b) => b.open === 1)) {
			const move = this.#move;
			this.#nextFiddle = t + 5 + Math.random() * 4;
			this.boxes.fiddle(this.tween, () => move === this.#move && !this.#dark && !this.#hint && !this.#erased.length);
		}

		this.#dream(t);
		if (p.seated) this.#tick();
	}

	/** How far his head is from where it rests, in pixels of his picture. */
	#headMoved = { x: 0, y: 0 };

	/** Whether the pointer moved lately, and close to him. It has to go a bit further away before he loses interest. */
	#noticed(t: number) {
		const { s } = this.#now;
		const dx = Math.max(0, Math.abs(this.#pointer.x - (this.#now.x - scrollX)) - 300 * s);
		const dy = Math.max(0, Math.abs(this.#pointer.y - (this.#now.y - scrollY - 500 * s)) - 500 * s);
		this.#close = t - this.#pointer.at < 6 && Math.hypot(dx, dy) < (60 + 110 * s) * (this.#close ? 1.3 : 1);
		return this.#close;
	}

	#look(dt: number, t: number) {
		const p = this.puppet;
		const headX = this.#now.x - scrollX;
		const headY = this.#now.y - scrollY - 700 * this.#now.s;
		let x: number;
		let y: number;
		if (this.#still) x = y = 0;
		else if (this.#showing) [x, y] = [-0.1, 1];
		else if (this.#noticed(t)) {
			// the angle to the pointer as he would see it
			const far = 300 + 200 * this.#now.s;
			const dx = this.#pointer.x - headX;
			const dy = this.#pointer.y - headY;
			x = clamp((dx / Math.hypot(dx, far)) * 1.12, -1, 1);
			y = clamp((dy / Math.hypot(dy, far * 0.8)) * 1.1, -0.9, 1);
		} else {
			// nobody is near: he looks around on his own
			const glance = this.#glance;
			if ((glance.next -= dt) < 0) {
				glance.next = 2 + Math.random() * 3;
				const front = Math.random() < 0.4;
				glance.x = front ? 0 : (Math.random() - 0.6) * 1.1;
				glance.y = front ? 0 : (Math.random() - 0.4) * 0.8;
				if (Math.random() < 0.35 && p.pose === 'sit') p.springs[Math.random() < 0.5 ? 'roll0' : 'roll1'].vel += 1.6;
			}
			[x, y] = [glance.x, glance.y];
			// and dozes off after a while
			if (p.pose === 'sit' && this.settled && t > this.#awakeUntil) p.springs.sleep.to = 1;
		}
		// with the lights off he sleeps, whatever the pointer does
		const nap = this.#target?.kind === 'seat' && this.#target.asleep;
		if ((this.#dark || nap) && p.pose === 'sit' && this.settled && t > this.#awakeUntil && !p.nodding) p.springs.sleep.to = 1;
		if (p.springs.sleep.to) x = y = 0;
		this.#lookX.to = x;
		this.#lookY.to = y;
		// quick to follow you, lazy when he is on his own
		this.#lookX.stiffness = this.#lookY.stiffness = this.#close ? 320 : 60;
		this.#lookX.damping = this.#lookY.damping = this.#close ? 34 : 15;
		this.#lookX.step(dt);
		this.#lookY.step(dt);
		p.shared.uLight.value.set(clamp(this.#lookX.v * 1.1 - 0.12, -0.9, 0.9), clamp(0.58 - this.#lookY.v * 0.5, 0.34, 0.95));
	}

	#tick() {
		const now = new Date();
		const second = now.getSeconds();
		const fresh = second !== this.#second;
		if (!fresh && !this.#showing) return;
		this.#second = second;
		this.#watch.draw(now);
		if (fresh && this.#showing) sounds.play('tick', second % 2);
	}

	/** The canvas is only as big as it needs to be. Returns whether any of it is on screen. */
	#fit() {
		let x: number;
		let y: number;
		let w: number;
		let h: number;
		const travelling = this.#aside !== null || this.#held || (this.#flight && (this.home || this.#flight.from.s > this.#goal.s * 1.4));
		if (travelling) {
			// anywhere in the window
			[x, y, w, h] = [scrollX, scrollY, document.documentElement.clientWidth, innerHeight];
		} else if (this.#target?.kind === 'home') {
			({ x, y, w, h } = this.#hero(this.#target.hero));
		} else {
			// a square that follows him
			const side = Math.ceil((1300 * Math.max(this.#now.s, this.#goal.s)) / 40) * 40;
			[x, y, w, h] = [Math.round(this.#now.x - side / 2), Math.round(this.#now.y - side * 0.88), side, side];
		}
		const box = this.#box;
		if (w !== box.w || h !== box.h) {
			this.#painter.size(w * this.#dpr, h * this.#dpr);
			this.canvas.style.width = `${w}px`;
			this.canvas.style.height = `${h}px`;
		}
		if (x !== box.x || y !== box.y) this.canvas.style.transform = `translate(${x}px, ${y}px)`;
		this.#box = { x, y, w, h };
		// under the text at home, over the cards everywhere else
		this.canvas.dataset.home = String(this.home && !travelling && !this.#flight);
		return w > 0 && y < scrollY + innerHeight && y + h > scrollY;
	}

	/** Where the middle of his body is on the canvas. */
	#centre = { cx: 0, cy: 0 };

	#draw() {
		const { w, h } = this.#box;
		const { s } = this.#now;
		const { root } = this.puppet;

		// the camera always looks straight at him, and the picture is shifted to where he is
		root.scale.set(s, s, s);
		root.position.set(0, -MIDDLE * s);
		this.puppet.place();
		const { cx, cy } = (this.#centre = { cx: this.#now.x - this.#box.x, cy: this.#now.y - this.#box.y - MIDDLE * s });

		const { shared } = this.puppet;
		const wide = innerWidth >= WIDE;
		if (this.#awake && this.puppet.seated) {
			const head = this.puppet.point('head', 512, 690);
			this.#headMoved = { x: clamp(head.x / s, -130, 130), y: clamp(210 - head.y / s, -90, 130) };
		}
		// a hair thinner on a phone, where he is small
		shared.uStroke.value = (wide ? 1.35 : 1.1) * this.#dpr;
		if (this.home) {
			const { x: left, y: top, w: across, h: down } = this.#hero((this.#target as { hero: HTMLElement }).hero);
			this.boxes.bounds = { left: (left - this.#goal.x) / s, right: (left + across - this.#goal.x) / s, top: (top - this.#goal.y) / s, bottom: (top + down - this.#goal.y) / s };
		}
		// without him, the arrow stays where he was
		this.boxes.place(this.#away ? this.#resolve(false) : this.#now, this.#shown, this.#box, this.#dpr, shared.uBoxes.value);

		const { sheet, u } = this.#backdrop;
		sheet.visible = this.#floor > 0 && this.home;
		if (sheet.visible) {
			const goal = { x: this.#floorAt.x + scrollX - this.#box.x, y: this.#floorAt.y + scrollY - this.#box.y, s: this.#floorAt.s };
			const near = this.#floor;
			u.uSize.value.set(w, h);
			u.uDpr.value = this.#dpr;
			u.uCell.value = CELL[wide ? 0 : 1];
			u.uShadow.value = near;
			u.uCentre.value.set(goal.x, goal.y - 640 * goal.s);
			u.uGround.value.set(goal.x, goal.y - 30 * goal.s, 520 * goal.s * (1.1 - 0.1 * near), 90 * goal.s);
			u.uFeet.value.set(goal.x - 262 * goal.s, goal.y - 4 * goal.s, goal.x + 268 * goal.s, 165 * goal.s);
			this.#backdrop.clip();
		}
		this.#painter.draw(w, h, cx, cy, h * FAR);
	}

	/** On a machine that can't keep up, draw fewer pixels rather than fewer frames. */
	#pace(dt: number) {
		if (!stage.ready || this.#library.busy || dt > 0.3) return;
		this.#late = Math.max(0, this.#late + (dt > 0.021 ? dt : -dt / 2));
		if (this.#late < 0.8 || this.#dpr <= 0.75) return;
		this.#late = 0;
		this.#dpr = Math.max(0.75, this.#dpr * 0.75);
		this.#box.w = 0;
	}
}
