import { SLOTS } from './boxes';
import { sample, type Library, type Turn } from './assets';
import { clamp, ease, Spring } from './clock';
import { color, Node, Vec, type Painter, type Picture, type Sheet, type Uniforms } from './gl';
import { FLOOR, FRONT, FRONT_EYES, HEAD_SCALE, HEADS, isWhole, TURNED_EYES, WATCH, WHOLE, type Eye, type HeadName, type Pose, type SeatedPose, type Vec4, type WholePose } from './poses';
import { FIGURE_FRAGMENT, FIGURE_VERTEX } from './shaders';
import { tune } from './tune';

/** What the pointer can touch. */
export type Part = 'hair' | 'head' | 'star' | 'tee' | 'arm' | 'watch' | 'sole0' | 'sole1' | 'body';

/** Where he should look (-1 to 1 each way) and how he is being moved around. */
export type Senses = { x: number; y: number; still: boolean; roll: number; scroll: number };

export const ACCENT = '#ff2d6b';

type Layer = { sheet: Sheet; u: Uniforms };
type LayerSpec = {
	kind: 'HEAD' | 'TURNED' | 'SEATED' | 'WAVE' | 'WATCH' | 'WHOLE';
	picture: string;
	origin: [number, number];
	relief: number;
	depth0: number;
	order: number;
	uniforms?: Uniforms;
	handOnly?: boolean;
};

const SEATED: SeatedPose[] = ['sit', 'wave', 'time'];
const vec4 = (v: Vec4) => new Vec(...v);

const eyeUniforms = (eyes: Eye[]): Uniforms => {
	return {
		uIris: { value: eyes.map((e) => new Vec(e.at[0], e.at[1], e.gap, e.dir)) },
		uLids: { value: eyes.map((e) => vec4(e.lids)) },
		uSquash: { value: new Vec(eyes[0].squash ?? 1, eyes[1].squash ?? 1) },
		uSkin: { value: new Vec(0.965, 0.69, 0.515) },
		uShut: { value: 0 }
	};
};

export class Puppet {
	readonly root = new Node();
	readonly body = new Node(this.root);
	readonly neck = new Node(this.body);
	/** nothing of him shows until he makes his entrance */
	visible = false;

	/** shared by every layer */
	readonly shared = {
		uLight: { value: new Vec(-0.3, 0.6) },
		uNight: { value: 0 },
		uTee: { value: color(ACCENT) },
		uFade: { value: 1 },
		uSpin: { value: 0 },
		uWarp: { value: 1 },
		uGaze: { value: new Vec() },
		uSway: { value: new Vec() },
		uInk: { value: 0 },
		uSweep: { value: 0 },
		tFace: { value: null as Picture | null },
		uBoxes: { value: SLOTS.map(() => new Vec()) },
		uPen: { value: new Vec() },
		uPaper: { value: new Vec() },
		uWhole: { value: 1 },
		uFlat: { value: 0 },
		uStroke: { value: 2.8 },
		uDraw: { value: 1 },
		uSketch: { value: 0 }
	};

	readonly springs = {
		yaw: new Spring(0, 62, 11),
		pitch: new Spring(0, 62, 11),
		tilt: new Spring(0.05, 60, 13),
		squash: new Spring(1, 300, 13),
		shoulder: new Spring(0, 90, 11),
		elbow: new Spring(0, 120, 9),
		wrist: new Spring(0, 170, 8),
		fingers: new Spring(0, 200, 8),
		push: new Spring(0, 210, 13),
		foot0: new Spring(0, 230, 15),
		foot1: new Spring(0, 230, 15),
		roll0: new Spring(0, 120, 9),
		roll1: new Spring(0, 120, 9),
		wide: new Spring(0, 1500, 74),
		grin: new Spring(0, 1500, 74),
		sleep: new Spring(0, 26, 9.5),
		/** one eye half open, when you bother him in his sleep */
		peek: new Spring(0, 30, 12),
		dizzy: new Spring(0, 30, 9),
		hairX: new Spring(0, 95, 7.5),
		hairY: new Spring(0, 95, 7.5),
		puff: new Spring(0, 130, 8),
		lean: new Spring(0, 60, 11),
		bodyX: new Spring(0, 52, 12),
		bodyY: new Spring(0, 52, 12),
		shoes: new Spring(0, 28, 8.5),
		light0: new Spring(0, 90, 19),
		light1: new Spring(0, 90, 19),
		ink: new Spring(0, 90, 16),
		/** 0 until the side pictures of his head are there, so the first turn never jumps */
		turning: new Spring(0, 30, 11)
	};

	pose: Pose = 'sit';
	blink = 0;
	/** seconds left to wave */
	waving = 0;
	waveTime = 0;
	nodding = false;

	#layers = new Map<string, Layer>();
	#whole = new Map<WholePose, Node>();
	#turn: Turn | null = null;
	#nextBlink = 1.6;
	#spin = 0;
	#lungs = 0;
	/** -1 to 1 */
	#angle = 0;
	#head = FRONT;
	#between = 0;

	constructor(
		private painter: Painter,
		private library: Library
	) {
		this.neck.scale.set(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE);
	}

	get seated() {
		return !isWhole(this.pose);
	}

	/** He can take this pose right away. */
	has(pose: Pose) {
		const layer = this.#layers.get(pose);
		return Boolean(layer && this.painter.ready(layer.sheet));
	}

	/** Builds what a pose needs, once its pictures are loaded. */
	add(pose: Pose) {
		if (this.#layers.has(pose)) return;
		if (isWhole(pose)) return this.#addWhole(pose);
		if (!this.#layers.has('head')) this.#addHead();
		this.#addSeated(pose);
	}

	/** Lets him turn his head, with four more pictures of it. */
	async addTurn(turn: Turn) {
		this.#turn = turn;
		for (const name of HEADS) {
			// one per frame
			await new Promise(requestAnimationFrame);
			if (name !== 'head')
				this.#layer(name, this.neck, {
					kind: 'TURNED',
					picture: name,
					origin: [512, 862],
					relief: 430,
					depth0: 0.55,
					order: 21,
					uniforms: { ...eyeUniforms(TURNED_EYES[name]), uMorph: { value: new Vec() } }
				});
			this.#teach(name);
		}
		this.springs.turning.to = 1;
	}

	setPose(pose: Pose) {
		this.pose = pose;
		this.#show();
	}

	/** One body, and one picture of his head: they swap at the halfway angle, where both have been bent into the same shape. */
	#show() {
		const { pose, visible, seated } = this;
		for (const [name, { sheet }] of this.#layers) {
			const head = HEADS.indexOf(name as HeadName);
			sheet.visible = visible && (head < 0 ? name === pose || (name === 'hand' && pose === 'wave') : seated && head === this.#head);
		}
	}

	#layer(name: string, node: Node, spec: LayerSpec) {
		const { kind, picture } = spec;
		const defines: string[] = [kind, `BOXES ${SLOTS.length}`];
		// the first drawing of him is the only one you see being made
		if (picture === 'head' || picture === 'sit') defines.push('DRAWN');
		if (kind === 'WAVE' || kind === 'WATCH') defines.push('SEATED');
		if (spec.handOnly) defines.push('HAND_ONLY');
		const u: Uniforms = {
			...this.shared,
			tMap: { value: this.library.get(picture) },
			tNormal: { value: this.library.get(`${picture}-n`) },
			tDepth: { value: this.library.get(`${picture}-d`) },
			tMask: { value: this.library.get(`${picture}-m`) },
			tShape: { value: this.library.get(`${picture}-a`) },
			tLines: { value: this.library.get(`${picture}-o`) },
			tOrder: { value: this.library.get(`${picture}-q`) },
			uOrigin: { value: new Vec(...spec.origin) },
			uRelief: { value: spec.relief },
			uDepth0: { value: spec.depth0 },
			uBreath: { value: new Vec() },
			...spec.uniforms
		};
		const sheet = this.painter.add({ vertex: FIGURE_VERTEX, fragment: FIGURE_FRAGMENT, defines, uniforms: u, node, order: spec.order });
		const layer = { sheet, u };
		this.#layers.set(name, layer);
		return layer;
	}

	#addHead() {
		this.#layer('head', this.neck, {
			kind: 'HEAD',
			picture: 'head',
			origin: [512, 862],
			relief: 430,
			depth0: 0.55,
			order: 20,
			uniforms: {
				tClosed: { value: this.library.get('head-c') },
				tWide: { value: this.library.get('head-w') },
				tGrin: { value: this.library.get('head-g') },
				tClosedLines: { value: this.library.get('head-c-o') },
				tWideLines: { value: this.library.get('head-w-o') },
				tGrinLines: { value: this.library.get('head-g-o') },
				uEye: { value: FRONT_EYES.map(vec4) },
				uMorph: { value: new Vec() },
				uBlink: { value: new Vec() },
				uWide: { value: 0 },
				uGrin: { value: 0 }
			}
		});
	}

	#addSeated(pose: SeatedPose) {
		const spec = (): LayerSpec => ({
			kind: pose === 'wave' ? 'WAVE' : pose === 'time' ? 'WATCH' : 'SEATED',
			picture: pose,
			origin: [512, FLOOR],
			relief: 300,
			depth0: 0.3,
			order: 10,
			uniforms: {
				tInk: { value: this.library.get(`${pose}-t`) },
				uAccent: { value: color(ACCENT) },
				uWatch: { value: vec4(WATCH[pose]) },
				uChinShade: { value: new Vec(512, 470, 150, 46) },
				uFoot: { value: new Vec() },
				uSole: { value: new Vec() },
				uArm: { value: new Vec() },
				uPush: { value: 0 },
				uTurn: { value: new Vec() }
			}
		});
		this.#layer(pose, this.body, spec());
		if (pose === 'wave') this.#layer('hand', this.body, { ...spec(), order: 25, handOnly: true });
	}

	#addWhole(pose: WholePose) {
		const w = WHOLE[pose];
		const node = new Node(this.body);
		node.scale.set(w.scale, w.scale, w.scale);
		this.#whole.set(pose, node);
		this.#layer(pose, node, {
			kind: 'WHOLE',
			picture: `f-${pose}`,
			origin: w.origin,
			relief: 190,
			depth0: 0.45,
			order: 10,
			uniforms: { ...eyeUniforms(w.eyes), uHead: { value: new Vec() }, uHeadAt: { value: vec4(w.head) } }
		});
	}

	/** Tells every point of a head the way to the neighbouring ones. */
	#teach(name: HeadName) {
		const map = this.#turn?.[name];
		const layer = this.#layers.get(name);
		if (!map || !layer) return;
		const at = this.painter.points();
		const [left, right, face] = [new Float32Array(at.length), new Float32Array(at.length), new Float32Array(at.length)];
		for (let i = 0; i < at.length; i += 2) {
			const [x, y] = [at[i] * 1024, at[i + 1] * 1024];
			for (const part of [0, 1]) {
				if (map.left) left[i + part] = sample(map.left, 2, x, y, part);
				if (map.right) right[i + part] = sample(map.right, 2, x, y, part);
			}
			face[i] = sample(map.face, 1, x, y, 0);
			face[i + 1] = sample(map.flat, 1, x, y, 0);
		}
		this.painter.attribute(layer.sheet, 'aLeft', left);
		this.painter.attribute(layer.sheet, 'aRight', right);
		this.painter.attribute(layer.sheet, 'aFace', face);
	}

	/** Works out where everything is, before it is drawn or pointed at. */
	place() {
		this.root.update();
		this.body.update();
		this.neck.update();
		for (const node of this.#whole.values()) node.update();
	}

	/** Which part of him is on the line between two points of the scene. */
	hit(from: Vec, to: Vec): Part | null {
		const flat = (name: string, z: number) => {
			const { sheet, u } = this.#layers.get(name)!;
			const [a, b] = [sheet.node.in(from), sheet.node.in(to)];
			const k = (z - a.z) / (b.z - a.z);
			const origin = u.uOrigin.value as Vec;
			return [origin.x + a.x + (b.x - a.x) * k, origin.y - a.y - (b.y - a.y) * k] as const;
		};
		if (!this.seated) return null;

		const [x, y] = flat(this.pose, 200);
		const showing = this.pose === 'time';
		if (Math.hypot(x - (showing ? 476 : 313), y - (showing ? 522 : 641)) < (showing ? 90 : 46)) return 'watch';
		// the arm it came from still counts, so it doesn't flicker as he lifts it
		if (showing && Math.hypot(x - 313, y - 641) < 76) return 'watch';

		const onHead = this.#hitHead(...flat(HEADS[this.#head], 40));
		if (onHead) return onHead;

		for (const i of [0, 1]) if (Math.hypot((x - (i ? 777 : 247)) / 138, (y - 868) / 150) < 1) return i ? 'sole1' : 'sole0';
		if (!this.library.solid(this.pose, x, y)) return null;
		if (y < 664 && Math.abs(x - 512) < 128) return 'tee';
		return y < 706 ? 'arm' : 'body';
	}

	#hitHead(x: number, y: number): Part | null {
		// undo the bend, so the point is in the pixels of the picture on screen
		const undo = (head: number, amount: number) => {
			const map = this.#turn?.[HEADS[head]];
			const grid = amount < 0 ? map?.left : map?.right;
			if (!grid || !amount) return;
			const [fx, fy] = [x, y];
			for (let n = 0; n < 4; n++) {
				const [dx, dy] = [sample(grid, 2, x, y, 0), sample(grid, 2, x, y, 1)];
				x = fx - dx * Math.abs(amount);
				y = fy - dy * Math.abs(amount);
			}
		};
		undo(this.#head, this.#between);
		const solid = this.library.solid(HEADS[this.#head], x, y);
		const at = this.#head;
		// then walk back to the front picture, where the ear is known
		const side = Math.sign(at - FRONT);
		if (Math.abs(at - FRONT) === 2) undo(FRONT + side, side);
		if (side) undo(FRONT, side);
		if (this.#angle > -0.5 && Math.hypot(x - 210, y - 778) < 40) return 'star';
		return solid ? (y < 520 ? 'hair' : 'head') : null;
	}

	/** A point of one of his pictures, in the scene. */
	point(name: 'head' | Pose, x: number, y: number, z = 60) {
		const { sheet, u } = this.#layers.get(name)!;
		if (name === 'head') {
			const side = Math.sign(this.#angle);
			const steps = Math.abs(this.#angle) * 2;
			for (let i = 0; i < 2 && side; i++) {
				const map = this.#turn?.[HEADS[FRONT + side * i]];
				const grid = side < 0 ? map?.left : map?.right;
				const amount = clamp(steps - i, 0, 1);
				if (!grid || !amount) continue;
				const [dx, dy] = [sample(grid, 2, x, y, 0), sample(grid, 2, x, y, 1)];
				x += dx * amount;
				y += dy * amount;
			}
		}
		const origin = u.uOrigin.value as Vec;
		return sheet.node.out(x - origin.x, origin.y - y, z);
	}

	step(dt: number, t: number, s: Senses) {
		const p = this.springs;
		p.yaw.stiffness = p.pitch.stiffness = tune.head.stiffness;
		p.yaw.damping = p.pitch.damping = tune.head.damping;
		p.bodyX.stiffness = p.bodyY.stiffness = tune.body.follow;
		p.shoes.stiffness = tune.body.shoes;
		p.hairX.stiffness = p.hairY.stiffness = tune.hair.stiffness;
		p.hairX.damping = p.hairY.damping = tune.hair.damping;
		for (const spring of Object.values(p)) spring.step(dt);

		const live = s.still ? 0 : 1;
		const sleep = clamp(p.sleep.v, 0, 1);
		this.#lungs += dt * (1.9 - 0.75 * sleep);
		const breath = Math.sin(this.#lungs) * live * (1 + 0.9 * sleep);
		// asleep, his head sinks bit by bit, then he catches it
		const drift = (t * 0.17) % 1;
		const nod = sleep * live * (drift < 0.86 ? (drift / 0.86) ** 2 : 1 - ease.out((drift - 0.86) / 0.14));
		const beat = this.nodding ? Math.sin(t * 12.5) * 0.5 + 0.5 : 0;
		const waving = this.waving > 0;
		const showing = this.pose === 'time';

		// the head leads
		p.yaw.to = s.x * tune.head.turn * (1 - sleep * 0.85) + (waving ? 0.12 : 0);
		p.pitch.to = s.y * tune.head.nod * (1 - sleep) + sleep * 0.2 + nod * 0.13 + beat * 0.1 + (showing ? 0.17 : 0) - (waving ? 0.05 : 0);
		p.tilt.to =
			// the same small lean whichever way he looks, or his chin leaves his neck
			0.045 +
			sleep * 0.11 +
			nod * 0.05 +
			Math.sin(t * 0.8) * 0.018 * live +
			(this.nodding ? Math.sin(t * 6.25) * 0.045 : 0) +
			(waving ? -0.17 + Math.sin(this.waveTime * 8.2 - 0.8) * 0.055 : 0) -
			(showing ? 0.06 : 0);
		// then the body, then the shoes
		p.bodyX.to = s.x * (1 - sleep * 0.8);
		p.bodyY.to = s.y * (1 - sleep);
		p.shoes.to = p.bodyX.to;
		// and the hair is thrown the other way
		p.hairX.vel += (-p.yaw.vel * 9 - p.tilt.vel * 7) * dt * 6;
		p.hairY.vel += (p.pitch.vel * 6 + (p.squash.vel - s.scroll) * 3.2) * dt * 6;

		const dizzy = clamp(p.dizzy.v, 0, 1.4);
		const yaw = p.yaw.v + Math.cos(t * 9.5) * dizzy * 0.143;
		const tilt = p.tilt.v + Math.sin(t * 9.5) * dizzy * 0.11;
		const calm = 1 - Math.max(clamp(p.wide.v, 0, 1), clamp(p.grin.v, 0, 1));

		this.neck.position.set(
			// turning, the chin comes round the neck rather than sliding off it
			p.bodyX.v * tune.body.lean - this.#angle * 26,
			FLOOR - 432 - p.bodyY.v * 9 - Math.abs(p.bodyX.v) * 5 + breath * 3.4 - sleep * 14 - nod * 9 - beat * 6,
			30
		);
		this.neck.rotation.set(p.pitch.v + breath * 0.012, yaw * 0.14, tilt - p.bodyX.v * 0.015);

		// the wide-eyed and grinning faces only exist from the front, so he faces you for those
		this.#angle = clamp(yaw * 2.25, -1, 1) * calm * clamp(p.turning.v, 0, 1);
		const station = this.#angle * 2 + FRONT;
		if (Math.abs(station - this.#head) > 0.52) this.#head = clamp(Math.round(station), 0, HEADS.length - 1);
		this.#between = station - this.#head;
		this.#show();

		p.lean.to = 0;
		if (waving) this.#wave(dt);

		const squash = clamp(p.squash.v, 0.72, 1.28);
		this.body.scale.set(1 / Math.sqrt(squash), squash, 1);
		this.body.rotation.set(0, p.bodyX.v * 0.07, p.lean.v + s.roll);

		if ((this.#nextBlink -= dt) < 0) {
			this.blink = 1;
			this.#nextBlink = Math.random() < 0.2 ? 0.28 : 2.2 + Math.random() * 3.6;
		}
		this.blink = Math.max(0, this.blink - dt * 5.4);
		const lids = Math.sin(Math.min(1, this.blink) * Math.PI) ** 0.8;

		this.#spin += dt * (tune.eyes.spin + dizzy * 1.5);
		this.shared.uSpin.value = this.#spin * live;
		this.shared.uInk.value = clamp(p.ink.v, 0, 1.2);
		this.shared.uSweep.value += dt * 1.1;

		if (this.seated) {
			this.shared.uWarp.value = 1 - dizzy * 0.22 + Math.sin(t * 6) * 0.05 * dizzy;
			this.shared.uGaze.value.set(clamp(s.x * 1.2, -1, 1), clamp(s.y * 1.1, -0.7, 1));
			this.shared.uSway.value.set(clamp(p.hairX.v, -1.6, 1.6), clamp(p.hairY.v, -1.5, 1.5), clamp(p.puff.v, -0.6, 1.3), t * 1.25 * live);
			this.#dressHead(lids, sleep);
			this.#dressBody(breath, yaw);
		} else {
			this.shared.uWarp.value = 1;
			this.shared.uGaze.value.set(clamp(s.x, -1, 1), clamp(s.y, -1, 1));
			this.#dressWhole(this.pose as WholePose, t, s, live);
		}
	}

	/** The shoulder leads, the elbow follows, the wrist is late and the fingers are last. */
	#wave(dt: number) {
		const p = this.springs;
		this.waving -= dt;
		this.waveTime += dt;
		const w = this.waveTime * 8.2;
		const amount = clamp(this.waveTime * 4, 0, 1) * clamp(this.waving * 3, 0, 1);
		p.shoulder.to = Math.sin(w) * 0.05 * amount - 0.03;
		p.elbow.to = Math.sin(w - 0.55) * 0.27 * amount + 0.12;
		p.wrist.to = Math.sin(w - 1.35) * 0.3 * amount;
		p.fingers.to = Math.sin(w - 2.1) * 0.2 * amount;
		p.lean.to = Math.sin(w - 0.3) * 0.012 - 0.02;
	}

	#dressHead(lids: number, sleep: number) {
		const p = this.springs;
		const front = this.#head === FRONT;
		const layer = this.#layers.get(HEADS[this.#head]);
		if (!layer) return;
		const { u } = layer;
		(u.uMorph.value as Vec).set(Math.max(-this.#between, 0), Math.max(this.#between, 0));
		if (!front) {
			u.uShut.value = Math.max(lids, sleep);
			return;
		}
		u.uWide.value = clamp(p.wide.v, 0, 1);
		u.uGrin.value = clamp(p.grin.v, 0, 1);
		(u.uBlink.value as Vec).set(Math.max(lids, sleep), Math.max(lids, sleep * (1 - 0.62 * clamp(p.peek.v, 0, 1))));
	}

	#dressBody(breath: number, yaw: number) {
		const p = this.springs;
		for (const name of [...SEATED, 'hand']) {
			const layer = this.#layers.get(name);
			if (!layer?.sheet.visible) continue;
			const { u } = layer;
			(u.uBreath.value as Vec).x = breath * 0.5 + 0.5;
			(u.uChinShade.value as Vec).set(this.neck.position.x + 512 + yaw * 60, FLOOR - this.neck.position.y + 24 + p.pitch.v * 60, 185, 62);
			(u.uTurn.value as Vec).set(p.bodyX.v, p.bodyY.v, 0);
			(u.uFoot.value as Vec).set(p.foot0.v, p.foot1.v, p.roll0.v + p.shoes.v * 0.07, p.roll1.v + p.shoes.v * 0.07);
			(u.uSole.value as Vec).set(clamp(p.light0.v, 0, 1.2), clamp(p.light1.v, 0, 1.2));
			(u.uArm.value as Vec).set(p.shoulder.v, p.elbow.v, p.wrist.v, p.fingers.v);
			u.uPush.value = p.push.v;
		}
	}

	#dressWhole(pose: WholePose, t: number, s: Senses, live: number) {
		const u = this.#layers.get(pose)?.u;
		if (!u) return;
		const hairX = clamp(this.springs.hairX.v, -1.5, 1.5);
		const hairY = clamp(this.springs.hairY.v, -1.5, 1.5);
		this.shared.uSway.value.set(s.x, s.y, hairX, hairY);
		(u.uHead.value as Vec).set(s.x * 0.035 + hairX * 0.04 + (Math.sin(t * 0.8) * 0.012 + Math.sin(t * 22) * 0.02) * live, s.x * 5, s.y * 5);
	}
}
