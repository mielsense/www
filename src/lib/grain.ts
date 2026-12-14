/**
 * The theme switch, printed in grain: one wave out from the toggle with the old page outside it and
 * the new page inside. Ahead of the wave, specks of the new theme's ground color swell from a dust
 * to round dots that close up, eating the old page; behind it they shrink back to nothing and the
 * new page shows through. A few at the front take the garden's flower colors.
 *
 * The two pages come from a view transition: the new one is cut to a circle that grows with the
 * wave, its hard edge always hidden under the biggest specks. The specks are drawn on a canvas that
 * the transition shows live on top. Every speck size is drawn once into a small atlas and only
 * copied after that, so a frame stays cheap.
 */

/** How many speck sizes the atlas holds, from a dust to a dot wider than its cell. */
const STEPS = 9;
const FLOWERS = ['rose', 'orange', 'amber', 'lavender', 'periwinkle', 'pink'];
/** Above this size a cell is filled solid, so the edge of the circle never shows. */
const SOLID = 0.8;

const clamp = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** A steady pseudo-random number in [0, 1) for cell i. */
const hash = (i: number) => {
	let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
	h ^= h >>> 13;
	h = Math.imul(h, 0xc2b2ae35);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * How big a cell's character is (0 to 1) at signed distance `s` from the edge of the circle:
 * growing over `ahead` px outside it, shrinking over `behind` px inside it.
 */
const sizeAt = (s: number, ahead: number, behind: number) => (s >= 0 ? clamp(1 - s / ahead) : clamp(1 + s / behind));

let running = false;

export function grainSwitch(from: { x: number; y: number }, apply: () => void, { duration = 1100, cell = 9 } = {}) {
	if (running) return;
	if (!document.startViewTransition) return apply();
	running = true;

	const root = document.documentElement;
	const w = innerWidth;
	const h = innerHeight;
	const dpr = Math.min(devicePixelRatio || 1, 2);
	const far = Math.hypot(Math.max(from.x, w - from.x), Math.max(from.y, h - from.y));
	const ahead = far * 0.24;
	const behind = far * 0.16;
	const jitter = cell * 0.4;

	const canvas = document.createElement('canvas');
	canvas.width = w * dpr;
	canvas.height = h * dpr;
	canvas.setAttribute('aria-hidden', 'true');
	canvas.style.cssText = `position:fixed;inset:0;width:${w}px;height:${h}px;z-index:2147483647;pointer-events:none;view-transition-name:grain`;
	const ctx = canvas.getContext('2d')!;
	ctx.scale(dpr, dpr);

	// cells, each with its distance from the click (a little ragged), a speck nudged off the grid so
	// it never reads as one, and maybe a flower color
	const cols = Math.ceil(w / cell);
	const rows = Math.ceil(h / cell);
	const n = cols * rows;
	const dist = new Float32Array(n);
	const dx = new Float32Array(n);
	const dy = new Float32Array(n);
	const tint = new Uint8Array(n);
	for (let i = 0; i < n; i++) {
		const x = (i % cols) * cell + cell / 2;
		const y = Math.floor(i / cols) * cell + cell / 2;
		dist[i] = Math.hypot(x - from.x, y - from.y) + (hash(i) - 0.5) * 2 * jitter;
		dx[i] = (hash(i + 2 * n) - 0.5) * cell * 0.7;
		dy[i] = (hash(i + 3 * n) - 0.5) * cell * 0.7;
		const r = hash(i + n);
		tint[i] = r < 0.2 ? 1 + Math.floor((r / 0.2) * FLOWERS.length) : 0;
	}

	let atlas: HTMLCanvasElement;
	let ground = '';
	const box = Math.ceil(cell * 2.2);

	/** The new theme's colors, once it applies: one atlas row per color, one column per speck size. */
	const paint = () => {
		const css = getComputedStyle(root);
		const colors = ['page', ...FLOWERS].map((name) => css.getPropertyValue(`--color-${name}`).trim());
		ground = colors[0];
		atlas = document.createElement('canvas');
		atlas.width = STEPS * box * dpr;
		atlas.height = colors.length * box * dpr;
		const a = atlas.getContext('2d')!;
		a.scale(dpr, dpr);
		colors.forEach((color, row) => {
			a.fillStyle = color;
			for (let col = 0; col < STEPS; col++) {
				// from a speck of dust to a dot wide enough to cover its cell even nudged off center
				const r = cell * (0.08 + (col / (STEPS - 1)) * 0.92);
				a.beginPath();
				a.arc(col * box + box / 2, row * box + box / 2, r, 0, Math.PI * 2);
				a.fill();
			}
		});
	};

	const draw = (radius: number) => {
		ctx.clearRect(0, 0, w, h);
		ctx.fillStyle = ground;
		for (let i = 0; i < n; i++) {
			const size = sizeAt(dist[i] - radius, ahead, behind);
			if (size <= 0) continue;
			const x = (i % cols) * cell;
			const y = Math.floor(i / cols) * cell;
			if (size >= SOLID) {
				ctx.fillRect(x, y, cell, cell);
				continue;
			}
			const col = Math.min(STEPS - 1, Math.floor((size / SOLID) * STEPS));
			// flowers only where the specks are still small
			const row = size < 0.6 ? tint[i] : 0;
			ctx.drawImage(atlas, col * box * dpr, row * box * dpr, box * dpr, box * dpr, x + cell / 2 - box / 2 + dx[i], y + cell / 2 - box / 2 + dy[i], box, box);
		}
	};

	// from nothing on screen (every cell still ahead) to nothing on screen (every cell behind)
	const radiusAt = (t: number) => -ahead + ease(t) * (far + jitter + behind + ahead + cell);

	root.classList.add('theming');
	const transition = document.startViewTransition(() => {
		apply();
		paint();
		draw(radiusAt(0));
		document.body.append(canvas);
	});

	transition.ready
		.then(() => {
			// the new page, cut to the circle; this animation also holds the transition open
			const cut = (radius: number) => {
				const mask = `radial-gradient(circle at ${from.x}px ${from.y}px, #000 ${Math.max(0, radius)}px, transparent ${Math.max(0, radius)}px)`;
				return { maskImage: mask, webkitMaskImage: mask };
			};
			const hold = root.animate([cut(0), cut(0)], { duration, fill: 'forwards', pseudoElement: '::view-transition-new(root)' });
			const start = performance.now();
			const frame = (now: number) => {
				const t = clamp((now - start) / duration);
				const radius = radiusAt(t);
				(hold.effect as KeyframeEffect).setKeyframes([cut(radius), cut(radius)]);
				draw(radius);
				if (t < 1) requestAnimationFrame(frame);
			};
			requestAnimationFrame(frame);
		})
		.catch(() => {});

	transition.finished.finally(() => {
		canvas.remove();
		root.classList.remove('theming');
		running = false;
	});
}

