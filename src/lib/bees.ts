/**
 * The meadow's mini game: a few ASCII bees drift between the flowers, shy of the pointer. Click
 * one to catch it and it turns into honey (miel). The count is kept in the visitor's browser.
 * Clicks that miss every bee fall through to the garden, which plants a flower there.
 */
import { HUES, type Game, type View } from '@/garden';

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

		draw({ ctx, cw, ch, x0, colors }) {
			const px = (x: number) => x0 + (x + 0.5) * cw;
			const py = (y: number) => (y + 0.54) * ch;
			const body = colors[HUES.amber + 1], light = colors[HUES.amber + 2];
			ctx.save();
			for (const b of swarm) {
				ctx.fillStyle = light;
				b.trail.forEach((p, k) => {
					if (k === 0) return;
					ctx.globalAlpha = 0.5 * (1 - k / b.trail.length);
					ctx.fillText('.', px(p.x), py(p.y));
				});
				ctx.globalAlpha = 1;
				// wings beat between two glyphs over a striped body
				ctx.fillText(Math.sin(t * 40 + b.tx) > 0 ? '^' : '-', px(b.x), py(b.y - 0.75));
				ctx.fillStyle = body;
				ctx.fillText('@', px(b.x), py(b.y));
				ctx.fillText(b.vx < 0 ? '>' : '<', px(b.x + (b.vx < 0 ? 1 : -1)), py(b.y));
			}
			// a caught bee: "+1" floating up in honey, and a little burst
			for (const p of pops) {
				const k = p.age / 1.1;
				ctx.globalAlpha = 1 - k;
				ctx.fillStyle = light;
				ctx.fillText('+1', px(p.x), py(p.y - k * 3));
				ctx.fillStyle = body;
				for (let a = 0; a < 6; a++) {
					const r = 1 + k * 3;
					ctx.fillText('*', px(p.x + (Math.cos(a) * r) / 0.6), py(p.y + Math.sin(a) * r));
				}
			}
			ctx.restore();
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
