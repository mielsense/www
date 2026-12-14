/**
 * The meadow's mini game: a few painted bees drift between the flowers, shy of the pointer. Click
 * one to catch it and it turns into honey (miel). The count is kept in the visitor's browser.
 * Clicks that miss every bee fall through to the garden, which plants a flower there.
 */
import { ASPECT, HUES, type Game, type View } from '@/garden';

const KEY = 'honey';
const MAX_BEES = 3;
/** How close a click must land to catch a bee, in cells across and rows down. */
const REACH = { col: 3, row: 1.6 };

type Bee = { x: number; y: number; vx: number; vy: number; tx: number; ty: number; rest: number; trail: { x: number; y: number }[]; tick: number };
type Pop = { x: number; y: number; age: number };

export function readHoney() {
	try {
		return Number(localStorage.getItem(KEY)) || 0;
	} catch {
		return 0;
	}
}

export function bees(onHoney: (total: number) => void): Game {
	const swarm: Bee[] = [];
	const pops: Pop[] = [];
	let honey = readHoney();
	let wait = 0.6;
	let t = 0;

	// somewhere among the flowers: the lower two thirds, away from the very edges
	const aim = (b: Bee, v: View) => {
		b.tx = 4 + Math.random() * (v.cols - 8);
		b.ty = v.rows * (0.3 + Math.random() * 0.55);
	};

	const spawn = (v: View) => {
		const left = Math.random() < 0.5;
		const b: Bee = { x: left ? -2 : v.cols + 2, y: v.rows * (0.2 + Math.random() * 0.4), vx: 0, vy: 0, tx: 0, ty: 0, rest: 0, trail: [], tick: 0 };
		aim(b, v);
		swarm.push(b);
	};

	return {
		step(dt, v) {
			t += dt;
			wait -= dt;
			if (swarm.length < MAX_BEES && wait <= 0) {
				spawn(v);
				wait = 2 + Math.random() * 3;
			}
			for (const b of swarm) {
				if (b.rest > 0) {
					// hovering on a flower: a small wobble in place
					b.rest -= dt;
					b.vx *= 0.8;
					b.vy *= 0.8;
					if (b.rest <= 0) aim(b, v);
				} else {
					const dx = b.tx - b.x, dy = (b.ty - b.y) / 0.6;
					const d = Math.hypot(dx, dy);
					if (d < 1.5) b.rest = 0.6 + Math.random() * 1.6;
					else {
						b.vx += (dx / d) * 40 * dt;
						b.vy += (dy / d) * 24 * dt;
					}
				}
				// shy: the pointer pushes them off, so catching one takes a quick hand
				if (v.pointer) {
					const px = b.x - v.pointer.col, py = (b.y - v.pointer.row) / 0.6;
					const d = Math.hypot(px, py);
					if (d < 7 && d > 0.01) {
						b.vx += (px / d) * (7 - d) * 9 * dt;
						b.vy += (py / d) * (7 - d) * 5 * dt;
						b.rest = 0;
					}
				}
				b.vx += Math.sin(t * 7 + b.tx) * 6 * dt;
				b.vy += Math.cos(t * 9 + b.ty) * 5 * dt;
				b.vx *= 1 - 1.6 * dt;
				b.vy *= 1 - 1.6 * dt;
				b.x = Math.max(-3, Math.min(v.cols + 3, b.x + b.vx * dt));
				b.y = Math.max(0.5, Math.min(v.rows - 1.5, b.y + b.vy * dt));
				// a dotted path behind it, a dot every few frames
				if ((b.tick += dt) > 0.09) {
					b.tick = 0;
					b.trail.unshift({ x: b.x, y: b.y });
					if (b.trail.length > 7) b.trail.pop();
				}
			}
			for (let k = pops.length - 1; k >= 0; k--) if ((pops[k].age += dt) > 1.1) pops.splice(k, 1);
		},

		draw(v) {
			for (const b of swarm) {
				// a dotted path behind it, fading
				b.trail.forEach((p, k) => {
					if (k > 0) v.mark(p.x, p.y, 0, 0.12, 0.16, HUES.amber, 0.7, 0.55 * (1 - k / b.trail.length));
				});
				const face = b.vx < 0 ? -1 : 1, heading = face > 0 ? 0 : Math.PI;
				const back = b.x - (face * 0.55) / ASPECT;
				// two pale wings beating over the body
				const beat = Math.sin(t * 40 + b.tx);
				v.mark(b.x - face * 0.25, b.y - 0.15, -Math.PI / 2 - face * (0.45 + beat * 0.35), 0.8, 0.46, HUES.periwinkle, 0.95, 0.6);
				v.mark(b.x - face * 0.05, b.y - 0.15, -Math.PI / 2 + face * (0.1 + beat * 0.3), 0.65, 0.38, HUES.periwinkle, 0.95, 0.5);
				// a fat amber body with two dark stripes and a dark head
				v.mark(back, b.y, heading, 1.1, 0.66, HUES.amber, 0.1);
				for (const u of [0.42, 0.68]) v.mark(back + (face * u) / ASPECT, b.y - 0.3, Math.PI / 2, 0.6, 0.14, HUES.ink, 0);
				v.mark(back + (face * 0.92) / ASPECT, b.y, heading, 0.3, 0.36, HUES.ink, 0.2);
			}
			// a caught bee: a burst of honey drops, and a few rising
			for (const p of pops) {
				const k = p.age / 1.1, fade = 1 - k;
				for (let a = 0; a < 7; a++) {
					const r = 0.6 + k * 2.6, ang = a * 0.9;
					v.mark(p.x + (Math.cos(ang) * r) / ASPECT, p.y + Math.sin(ang) * r, ang, 0.3 + k * 0.2, 0.22, HUES.amber, a % 2 ? 0.6 : -0.2, fade);
				}
				for (let d = 0; d < 3; d++) v.mark(p.x + (d - 1) * 0.9, p.y - k * 3 - d * 0.4, -Math.PI / 2, 0.36, 0.3, HUES.amber, 0.4, fade);
			}
		},

		click(col, row) {
			const hit = swarm.findIndex((b) => Math.abs(b.x - col) < REACH.col && Math.abs(b.y - row) < REACH.row);
			if (hit === -1) return false;
			const [b] = swarm.splice(hit, 1);
			pops.push({ x: b.x, y: b.y, age: 0 });
			honey++;
			try {
				localStorage.setItem(KEY, String(honey));
			} catch {
				// no storage: the honey lasts as long as the visit
			}
			onHoney(honey);
			wait = Math.max(wait, 1.5);
			return true;
		}
	};
}
