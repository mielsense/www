/**
 * The gardens: the garland at the foot of every page and the meadow under the hero, printed in
 * grain. They are laid out exactly as the ASCII garden was, on a grid of columns and rows (a column
 * 0.6 of a row wide): leaves with a heavier midrib and a lit side, flowers split into petals by
 * darker seams, bouquets packed into one band. Each cell keeps its colour and its weight (how heavy
 * its glyph was), and `paint.ts` prints the cells as specks instead of characters.
 *
 * `grow()` and `growMeadow()` lay everything out from a fixed seed, so the composition is the same
 * on every visit.
 */

export const COLS = 184;
const ROWS = 32;
/** A column is this much narrower than a row is tall. */
export const ASPECT = 0.6;

/* ---------- palette ---------- */

/** Every hue comes as deep, base and light; a shade runs from -1 (deep) to 1 (light). */
export const HUES = { leaf: 0, twig: 1, amber: 2, orange: 3, coral: 4, rose: 5, pink: 6, periwinkle: 7, lavender: 8, ink: 9 } as const;
export type RGB = readonly [number, number, number];

export function palette(dark: boolean): { deep: RGB[]; base: RGB[]; light: RGB[] } {
	const base: RGB[] = dark
		? [[78, 140, 58], [150, 160, 128], [255, 196, 64], [255, 150, 70], [255, 120, 96], [255, 98, 120], [255, 170, 200], [150, 156, 255], [192, 168, 246], [40, 30, 22]]
		: [[64, 120, 48], [118, 128, 96], [214, 146, 0], [226, 110, 30], [224, 84, 60], [212, 60, 92], [210, 100, 150], [92, 98, 226], [128, 100, 214], [52, 36, 24]];
	const mix = (c: RGB, t: RGB, k: number): RGB => [c[0] + (t[0] - c[0]) * k, c[1] + (t[1] - c[1]) * k, c[2] + (t[2] - c[2]) * k];
	// shade toward plum, never black, so warm hues don't go brown; greens toward a deep forest green
	const deep = base.map((c, i): RGB => (i === HUES.leaf ? (dark ? [36, 78, 32] : [30, 66, 28]) : mix(c, [90, 30, 90], dark ? 0.32 : 0.24)));
	const light = base.map((c, i): RGB => (i === HUES.leaf ? (dark ? [182, 214, 136] : [140, 176, 92]) : mix(c, [255, 255, 255], dark ? 0.3 : 0.16)));
	return { deep, base, light };
}

/* ---------- cells ---------- */

/**
 * One printed cell, eight floats: column, row, hue, shade; weight (0 to 1, how thick the specks
 * are), group (-1 holds still), reach (0 where its group is attached, 1 at the tip), born (seconds,
 * -1 always there).
 */
export const CELL = 8;

export type Garden = {
	cols: number;
	rows: number;
	cells: Float32Array;
	count: number;
	groups: number;
	/** The column each group is rooted at, for the pointer to push the right ones. */
	anchor: number[];
	/** The first and last rows anything grows on; the canvas shows only these. */
	top: number;
	bottom: number;
};

function rng(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

// Colours on the grid are the ASCII garden's slots: five greens, then three shades (deep, base,
// light) of each hue from twig on.
const S = { leaf: 0, twig: 5, amber: 8, orange: 11, coral: 14, rose: 17, pink: 20, periwinkle: 23, lavender: 26 } as const;
const BLOOMS = [S.amber, S.orange, S.orange, S.coral, S.rose, S.pink, S.periwinkle, S.lavender, S.amber, S.coral];
const MEADOW_BLOOMS = [S.amber, S.orange, S.coral, S.rose, S.pink, S.periwinkle, S.lavender, S.amber, S.coral, S.pink];
/** A slot as a hue and a shade. */
const unslot = (s: number): [number, number] => (s < S.twig ? [HUES.leaf, (s - 2) * 0.45] : [HUES.twig + Math.floor((s - S.twig) / 3), [-1, 0, 1][(s - S.twig) % 3]]);

/** An empty grid of `cols` by `rows`, the tools that grow things on it, and `finish()` to list its cells. */
function sketch(cols: number, rows: number, seed: number, stemColor: number = S.leaf + 1, firstGroup = 0, anchor: number[] = []) {
	const r = rng(seed);
	const between = (a: number, b: number) => a + r() * (b - a);
	const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
	const g: Garden = { cols, rows, cells: new Float32Array(0), count: 0, groups: firstGroup, anchor: [...anchor], top: 0, bottom: rows - 1 };

	const n = cols * rows;
	const slot = new Int16Array(n).fill(-1);
	const weight = new Float32Array(n);
	const tile = new Float32Array(n);
	const group = new Int16Array(n).fill(-1);
	const reach = new Float32Array(n);
	const back = new Uint8Array(n);

	// `layer.back` draws a layer behind: each colour's deepest shade, printed thinner
	const layer = { back: false };
	const put = (x: number, y: number, w: number, color: number, strength: number, id = -1, at = 0) => {
		x = Math.round(x);
		y = Math.round(y);
		if (x < 0 || y < 0 || x >= cols || y >= rows) return;
		const i = y * cols + x;
		if (layer.back) {
			if (slot[i] >= 0 && tile[i] > strength * 0.55) return;
			color = color < S.twig ? Math.max(0, color - 1) : color - ((color - S.twig) % 3);
			strength *= 0.55;
		}
		slot[i] = color;
		weight[i] = w;
		tile[i] = strength;
		group[i] = id;
		reach[i] = at;
		back[i] = layer.back ? 1 : 0;
	};

	const newGroup = (x: number) => {
		g.anchor[g.groups] = x;
		return g.groups++;
	};

	// A leaf: pointed at both ends, attached at (x, y), pointing along `a`. Its rim is lighter
	// print, its body thickens toward the midrib, and the side facing up catches the light.
	const leaf = (x: number, y: number, a: number, length: number, width: number, tone: number) => {
		const id = newGroup(x);
		const ca = Math.cos(a), sa = Math.sin(a);
		const span = Math.ceil(length / ASPECT) + 2;
		for (let cy = Math.floor(y - length - 1); cy <= Math.ceil(y + length + 1); cy++)
			for (let cx = Math.floor(x - span); cx <= Math.ceil(x + span); cx++) {
				const dx = (cx - x) * ASPECT, dy = cy - y;
				const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
				if (u < 0 || u > length) continue;
				const half = width * Math.sin((Math.PI * u) / length) ** 0.7;
				if (Math.abs(v) > half + 0.15) continue;
				const edge = (Math.abs(v) > half * 0.82 && v < 0) || u > length * 0.94;
				const depth = 1 - Math.abs(v) / (half + 0.15);
				const w = edge ? 0.55 : Math.min(1, 0.55 + depth * 0.4 + r() * 0.2);
				const shade = Math.max(0, Math.min(4, tone + (v * Math.sign(ca || 1) < 0 ? 1 : 0) - (edge ? 1 : 0)));
				put(cx, cy, w, S.leaf + shade, edge ? 0.1 : 0.12 + depth * 0.22, id, u / length);
			}
	};

	// A flower: a round head split into petals by darker seams, round an amber heart.
	const flower = (x: number, y: number, radius: number, hue: number) => {
		const id = newGroup(x);
		const petals = 5 + Math.floor(r() * 3), turn = r() * 6;
		// the heart in a colour of its own, so a head reads as a flower and not a blot
		const core = hue === S.amber ? S.orange : S.amber + 1;
		for (let cy = Math.floor(y - radius - 1); cy <= Math.ceil(y + radius + 1); cy++)
			for (let cx = Math.floor(x - radius / ASPECT - 1); cx <= Math.ceil(x + radius / ASPECT + 1); cx++) {
				const dx = (cx - x) * ASPECT, dy = cy - y;
				const d = Math.hypot(dx, dy) / radius, a = Math.atan2(dy, dx);
				const lobe = Math.cos(((a + turn) * petals) / 2);
				const edge = 0.78 + 0.22 * Math.abs(lobe);
				if (d > edge + (r() - 0.5) * 0.16) continue;
				const seam = Math.abs(lobe) < 0.16 && d > 0.3;
				const heart = d < 0.28;
				const w = seam ? 0.6 : heart ? (r(), 1) : Math.min(1, 0.6 + (1 - d / edge) * 0.35 + r() * 0.15);
				put(cx, cy, w, heart ? core : hue + (seam ? 0 : d > 0.75 ? 0 : 1), seam ? 0.14 : 0.18 + (1 - d) * 0.26, id, Math.min(1, d + 0.4));
			}
	};

	// A bud: two or three cells at the tip of a sprig.
	const bud = (x: number, y: number, hue: number) => {
		const id = newGroup(x);
		put(x, y, (r(), 1), hue + 1, 0.3, id, 1);
		put(x - 1, y, (r(), 0.75), hue, 0.18, id, 1);
		if (r() < 0.6) put(x + 1, y, (r(), 0.75), hue, 0.18, id, 1);
	};

	/** A thin stem from (x, y) along `a`, wandering a little, a cell every other step. Returns where it ends. */
	const stem = (x: number, y: number, a: number, steps: number, wander = 0.3, color = stemColor) => {
		for (let k = 0; k < steps; k++) {
			a += (r() - 0.5) * wander;
			x += (Math.cos(a) * 0.5) / ASPECT;
			y += Math.sin(a) * 0.5;
			if (k % 2 === 0) put(x, y, 0.5, color, 0.07);
		}
		return { x, y, a };
	};

	/** Lists the grid's cells, the layer behind first, and crops to the rows they're on. */
	const finish = (pad = 1) => {
		const list: number[] = [];
		let top = rows, bottom = -1;
		for (const far of [1, 0])
			for (let i = 0; i < n; i++) {
				if (slot[i] < 0 || back[i] !== far) continue;
				const [hue, shade] = unslot(slot[i]);
				const x = i % cols, y = (i / cols) | 0;
				list.push(x, y, hue, shade, weight[i] * (far ? 0.6 : 1), group[i], reach[i], -1);
				top = Math.min(top, y);
				bottom = Math.max(bottom, y);
			}
		g.cells = Float32Array.from(list);
		g.count = list.length / CELL;
		// a row to spare either side: the specks feather out past their cells
		if (bottom >= top) {
			g.top = Math.max(0, top - pad);
			g.bottom = Math.min(rows - 1, bottom + pad);
		}
		return g;
	};

	return { g, r, between, pick, put, layer, leaf, flower, bud, stem, finish };
}

type Tools = ReturnType<typeof sketch>;

/** The garland at the foot of the page. */
function grow(seed = 23): Garden {
	const { r, between, pick, leaf, flower, bud, stem, finish } = sketch(COLS, ROWS, seed);

	// A bouquet: leaves fanning out from a center, one to three big flower heads over them, a
	// sprig or two reaching up with a bud, a tendril hanging down.
	const bouquet = (cx: number, cy: number, size: number) => {
		const leaves = Math.round(7 + size * 1.2);
		for (let k = 0; k < leaves; k++) {
			// all the way round, so the bouquet is a round mass; the ones pointing up are shorter
			const a = (k / leaves) * Math.PI * 2 + between(-0.3, 0.3);
			const reach = Math.sin(a) < -0.4 ? 0.65 : 1;
			const at = between(0, size * 0.2);
			leaf(cx + (Math.cos(a) * at) / ASPECT, cy + Math.sin(a) * at, a, between(size * 0.55, size * 0.9) * reach, between(1.3, 2.1), 1 + Math.floor(r() * 3));
		}
		for (let k = 0; k < 1 + Math.floor(r() * 2.4); k++) {
			const up = stem(cx + between(-2, 2), cy, -Math.PI / 2 + between(-0.7, 0.7), Math.floor(between(size * 0.6, size * 1.3)));
			if (r() < 0.4) flower(up.x, up.y - 1, between(1.4, 2), pick(BLOOMS));
			else bud(up.x, up.y, pick(BLOOMS));
			if (r() < 0.6) leaf(up.x, up.y + 2, up.a + (r() < 0.5 ? 1 : -1) * 1.2 + Math.PI, between(2.2, 3), 0.9, 2);
		}
		if (r() < 0.7) {
			const down = stem(cx + between(-4, 4), cy + 1, Math.PI / 2 + between(-0.5, 0.5), Math.floor(between(4, 10)));
			leaf(down.x, down.y, down.a + between(-0.8, 0.8), between(2, 3), 0.9, 1);
		}
		// heads sit apart, one a little higher than the other, so they read as two flowers
		const heads = r() < 0.3 ? 2 : 1;
		for (let k = 0; k < heads; k++)
			flower(cx + (heads === 1 ? between(-3, 3) : (k ? 1 : -1) * between(5, 7)), cy - between(0, 2) - k * between(1, 3), between(size * 0.34, size * 0.44) * (heads === 1 ? 1 : 0.85), pick(BLOOMS));
	};

	// bouquets across the width, joined by light tendrils
	const spots: number[] = [];
	for (let x = between(4, 9); x < COLS - 4; x += between(15, 22)) spots.push(x);
	for (let k = 0; k < spots.length - 1; k++) {
		const end = stem(spots[k], between(15, 21), between(-0.2, 0.2), Math.floor((spots[k + 1] - spots[k]) * ASPECT * 2), 0.25);
		if (r() < 0.6) leaf(end.x, end.y, end.a + 1, 2.4, 0.9, 1);
	}
	for (const x of spots) bouquet(x, between(10, 19), between(6.5, 10));
	return finish();
}

/** One meadow plant: a curving stem up from the bottom edge, leaves up it, a flower or bud on top. */
function meadowPlant({ r, between, pick, put, leaf, flower, bud, stem }: Tools, rows: number, x: number, height: number, curl: number, front: boolean) {
	let y = rows + 0.5, a = -Math.PI / 2 + between(-0.15, 0.15);
	const steps = Math.floor(height * 2), pts: { x: number; y: number; a: number }[] = [];
	for (let k = 0; k < steps; k++) {
		a += curl * 0.035 + (r() - 0.5) * 0.18;
		x += (Math.cos(a) * 0.5) / ASPECT;
		y += Math.sin(a) * 0.5;
		pts.push({ x, y, a });
		if (k % 2 === 0) put(x, y, 0.55, S.leaf + 1, 0.08);
	}
	// leaves alternate up the stem, smaller toward the top
	for (let k = 3, side = r() < 0.5 ? 1 : -1; k < pts.length - 3; k += Math.floor(between(3, 6)), side = -side) {
		const p = pts[k], t = k / pts.length;
		leaf(p.x, p.y, p.a + side * between(0.9, 1.4), between(2.2, 3.8) * (1.1 - t * 0.5), between(0.8, 1.25), front ? 1 + Math.floor(r() * 3) : 1);
	}
	// sometimes a side shoot with its own flower
	if (pts.length > 14 && r() < 0.55) {
		const p = pts[Math.floor(pts.length * between(0.4, 0.65))], side = r() < 0.5 ? 1 : -1;
		const end = stem(p.x, p.y, p.a + side * 0.8, Math.floor(between(5, 10)), 0.3);
		if (r() < 0.5) flower(end.x, end.y - 0.5, between(1.2, 1.8), pick(MEADOW_BLOOMS));
		else bud(end.x, end.y, pick(MEADOW_BLOOMS));
	}
	const tip = pts[pts.length - 1];
	if (r() < 0.8) flower(tip.x, tip.y - 0.6, front ? between(1.8, 3.1) : between(1.3, 2.2), pick(MEADOW_BLOOMS));
	else bud(tip.x, tip.y, pick(MEADOW_BLOOMS));
}

/**
 * The framed garden under the hero: grown, not placed. Plants rise from the bottom edge on
 * curving stems in clumps of different sizes, a thinner layer behind them, a vine trailing in
 * from the top left, and grass at their feet. The whole frame shows.
 */
function growMeadow(seed = 11): Garden {
	const cols = 130, rows = 31;
	const tools = sketch(cols, rows, seed);
	const { g, r, between, pick, put, layer, leaf, finish } = tools;
	const plant = (x: number, height: number, curl: number, front: boolean) => meadowPlant(tools, rows, x, height, curl, front);

	layer.back = true;
	for (let k = 0; k < 16; k++) plant(between(-4, cols + 4), between(9, 22), between(-1.2, 1.2), false);
	layer.back = false;

	// clumps of different sizes with open ground between them, then a few loners
	for (const [cx, count, tall] of [[12, 6, 1], [44, 3, 0.7], [70, 5, 0.9], [101, 4, 0.8], [124, 3, 0.6]])
		for (let k = 0; k < count; k++) {
			const x = cx + between(-7, 7);
			plant(x, between(8, 24) * tall, (x - cx) * 0.12 + between(-0.6, 0.6), true);
		}
	for (const x of [29, 58, 86, 115]) if (r() < 0.75) plant(x + between(-3, 3), between(5, 10), between(-0.8, 0.8), true);

	// a vine trailing in from the top left, leaves hanging off it, clusters drooping
	let x = -1, y = 1.5, a = 0.12;
	for (let k = 0; k < 70; k++) {
		a += 0.012 + (r() - 0.5) * 0.16;
		x += (Math.cos(a) * 0.5) / ASPECT;
		y += Math.sin(a) * 0.5;
		if (k % 2 === 0) put(x, y, 0.5, S.leaf + 1, 0.08);
		if (k % 7 === 3) leaf(x, y, Math.PI / 2 + between(-0.6, 0.6), between(1.8, 2.8), 0.9, 2);
		if (k % 11 === 6) {
			const hue = pick([S.lavender, S.pink, S.periwinkle]);
			for (let d = 1; d < 4; d++) put(x + between(-0.5, 0.5), y + d, (r(), 0.9), hue + (d === 1 ? 2 : 1), 0.22);
		}
	}

	// grass at the foot: a band of green, ragged on top
	for (let x = 0; x < cols; x++)
		for (let k = 0, h = Math.floor(between(1, 3.6)); k < h; k++) put(x, rows - 1 - k, between(0.55, 0.95), S.leaf + Math.floor(between(1, 4.9)), 0.12);

	finish();
	g.top = 0;
	g.bottom = rows - 1;
	return g;
}

/**
 * A new plant for `base`, rooted at column `x` and reaching up to about row `tip`. Each cell is
 * born a moment after the one below it, starting at `now`, so the plant prints up from the ground.
 */
export function sprout(base: Garden, x: number, tip: number, seed: number, now: number, duration: number) {
	const tools = sketch(base.cols, base.rows, seed, S.leaf + 1, base.groups, base.anchor);
	const height = Math.max(5, base.rows + 0.5 - tip);
	meadowPlant(tools, base.rows, x, height, tools.between(-0.5, 0.5), true);
	const g = tools.finish();
	for (let k = 0; k < g.count; k++) {
		const i = k * CELL;
		g.cells[i + 7] = duration > 0 ? now + duration * Math.min(1, Math.max(0, (base.rows - g.cells[i + 1]) / (height + 2))) : -1;
	}
	return g;
}

/** The garland is the same on every visit, so it's grown once; the layout reads its height. */
const garden = grow();
export const defaultGarden = garden;
/** How many rows the canvas shows, and the smallest a column may get on a phone. */
export const GARDEN_ROWS = garden.bottom - garden.top + 1;
export const MIN_CELL = 3.75;
export const meadow = growMeadow();

/* ---------- games ---------- */

/** What a game played over a garden sees: the grid's size, the pointer in columns and rows, and a brush. */
export type View = {
	cols: number;
	rows: number;
	pointer: { col: number; row: number } | null;
	/** Draws one stroke this frame, in the garden's own measures: from (x, y) along `angle`, `len` long and `wid` wide. */
	mark(x: number, y: number, angle: number, len: number, wid: number, hue: number, shade?: number, alpha?: number): void;
};

/** Something played over a garden: stepped and drawn with it, offered each click first. */
export type Game = {
	step(dt: number, view: View): void;
	draw(view: View): void;
	/** True when the click was the game's; otherwise it plants a flower where it landed. */
	click(col: number, row: number, view: View): boolean;
};
