/**
 * The ASCII garland at the foot of the page: vines across the width, leaves drawn with stroke
 * edges and flowers in the page's accent colors. Every glyph sits on a faint tile of its own
 * color.
 *
 * `grow()` lays it out from a fixed seed, so the composition is the same on every visit.
 * `mountGarden(canvas)` draws it, sways leaves and flowers in a light wind, lets the pointer brush
 * through them, pauses off screen and holds still for reduced motion.
 */

export const COLS = 184;
const ROWS = 32;
/** A character cell is this much narrower than it is tall. */
const ASPECT = 0.6;

type RGB = readonly [number, number, number];

/* ---------- palette ---------- */

// Each hue comes in three shades: deep, base, light. Slots index into the flat list below.
export const HUES = {
	leaf: 0, // greens get five shades, see GREENS
	twig: 5,
	amber: 8,
	orange: 11,
	coral: 14,
	rose: 17,
	pink: 20,
	periwinkle: 23,
	lavender: 26
} as const;
const BLOOMS = [HUES.amber, HUES.orange, HUES.orange, HUES.coral, HUES.rose, HUES.pink, HUES.periwinkle, HUES.lavender, HUES.amber, HUES.coral];

const shades = (c: RGB, dark: boolean): RGB[] => {
	const mix = (t: RGB, k: number): RGB => [c[0] + (t[0] - c[0]) * k, c[1] + (t[1] - c[1]) * k, c[2] + (t[2] - c[2]) * k];
	// shade toward plum, never black, so warm hues don't go brown
	return [mix([90, 30, 90], dark ? 0.32 : 0.22), c, mix([255, 255, 255], dark ? 0.28 : 0.12)];
};

function palette(dark: boolean): RGB[] {
	const greens: RGB[] = dark
		? [[56, 100, 46], [78, 128, 58], [106, 158, 72], [140, 188, 96], [182, 214, 136]]
		: [[40, 82, 34], [56, 104, 42], [74, 126, 50], [98, 146, 62], [128, 166, 86]];
	const hues: RGB[] = dark
		? [[150, 160, 128], [255, 196, 64], [255, 150, 70], [255, 120, 96], [255, 98, 120], [255, 170, 200], [150, 156, 255], [192, 168, 246]]
		: [[118, 128, 96], [214, 146, 0], [226, 110, 30], [224, 84, 60], [212, 60, 92], [210, 100, 150], [92, 98, 226], [128, 100, 214]];
	return [...greens, ...hues.flatMap((c) => shades(c, dark))];
}

/* ---------- layout ---------- */

export type Garden = {
	/** How many columns wide the grid is. */
	cols: number;
	ch: string[];
	color: Uint8Array;
	/** Strength of the tile behind the glyph, 0 for none. */
	tile: Float32Array;
	/** Which leaf or flower a cell belongs to, -1 for what doesn't sway. */
	group: Int16Array;
	/** How far a cell sits from where its group is attached, 0 to 1. Sway grows with it. */
	reach: Float32Array;
	groups: number;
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

/** The stroke that runs along angle `a` (screen space, y down). */
const stroke = (a: number) => {
	const t = ((a % Math.PI) + Math.PI) % Math.PI;
	return t < Math.PI / 8 || t > (7 * Math.PI) / 8 ? '-' : t < (3 * Math.PI) / 8 ? '\\' : t < (5 * Math.PI) / 8 ? '|' : '/';
};

const LEAF = ':=+*xo%';
const BLOOM = '+*xo%#@';
/** A glyph from a ramp, 0 the sparsest and 1 the densest. */
const at = (ramp: string, t: number) => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t * ramp.length)))];

const DEFAULT_SEED = 23;

/** An empty grid of `cols` by `rows`, and the tools that grow things on it. */
function sketch(cols: number, rows: number, seed: number, stemColor: number = HUES.twig + 1, firstGroup = 0) {
	const r = rng(seed);
	const between = (a: number, b: number) => a + r() * (b - a);
	const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
	const n = cols * rows;
	const g: Garden = {
		cols, ch: Array(n).fill(' '), color: new Uint8Array(n), tile: new Float32Array(n),
		group: new Int16Array(n).fill(-1), reach: new Float32Array(n), groups: firstGroup, top: 0, bottom: rows - 1
	};

	// `layer.back` draws a layer behind: each color's deepest shade, on a fainter tile
	const layer = { back: false };
	const put = (x: number, y: number, ch: string, color: number, tile: number, group = -1, reach = 0) => {
		x = Math.round(x);
		y = Math.round(y);
		if (x < 0 || y < 0 || x >= cols || y >= rows || ch === ' ') return;
		const i = y * cols + x;
		if (layer.back) {
			if (g.ch[i] !== ' ' && g.tile[i] > tile * 0.55) return;
			color = color < HUES.twig ? Math.max(0, color - 1) : color - ((color - HUES.twig) % 3);
			tile *= 0.55;
		}
		g.ch[i] = ch;
		g.color[i] = color;
		g.tile[i] = tile;
		g.group[i] = group;
		g.reach[i] = reach;
	};

	// A leaf: pointed at both ends, attached at (x, y), pointing along `a`. Its edge is drawn in
	// strokes that follow the leaf, its body in a ramp that thickens toward the midrib.
	const leaf = (x: number, y: number, a: number, length: number, width: number, tone: number) => {
		const id = g.groups++;
		const ca = Math.cos(a), sa = Math.sin(a);
		const span = Math.ceil(length / ASPECT) + 2;
		for (let cy = Math.floor(y - length - 1); cy <= Math.ceil(y + length + 1); cy++)
			for (let cx = Math.floor(x - span); cx <= Math.ceil(x + span); cx++) {
				const dx = (cx - x) * ASPECT, dy = cy - y;
				const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
				if (u < 0 || u > length) continue;
				const half = width * Math.sin((Math.PI * u) / length) ** 0.7;
				if (Math.abs(v) > half + 0.15) continue;
				// only the outer rim of the upper side is a stroke; the rest is filled
				const edge = (Math.abs(v) > half * 0.82 && v < 0) || u > length * 0.94;
				const depth = 1 - Math.abs(v) / (half + 0.15);
				const ch = edge ? stroke(a + (v < 0 ? -0.35 : 0.35)) : at(LEAF, depth * 0.9 + r() * 0.3);
				// the side facing up catches the light
				const shade = Math.max(0, Math.min(4, tone + (v * Math.sign(ca || 1) < 0 ? 1 : 0) - (edge ? 1 : 0)));
				put(cx, cy, ch, HUES.leaf + shade, edge ? 0.1 : 0.12 + depth * 0.22, id, u / length);
			}
	};

	// A flower: a round head of dense glyphs split into petals by darker strokes, lighter at the heart.
	const flower = (x: number, y: number, radius: number, hue: number) => {
		const id = g.groups++;
		const petals = 5 + Math.floor(r() * 3), turn = r() * 6;
		for (let cy = Math.floor(y - radius - 1); cy <= Math.ceil(y + radius + 1); cy++)
			for (let cx = Math.floor(x - radius / ASPECT - 1); cx <= Math.ceil(x + radius / ASPECT + 1); cx++) {
				const dx = (cx - x) * ASPECT, dy = cy - y;
				const d = Math.hypot(dx, dy) / radius, a = Math.atan2(dy, dx);
				const lobe = Math.cos(((a + turn) * petals) / 2);
				const edge = 0.78 + 0.22 * Math.abs(lobe);
				if (d > edge + (r() - 0.5) * 0.16) continue;
				const seam = Math.abs(lobe) < 0.16 && d > 0.3;
				const heart = d < 0.28;
				const ch = seam ? stroke(a) : heart ? pick(['@', '%', 'o']) : at(BLOOM, (1 - d / edge) * 0.95 + r() * 0.3);
				put(cx, cy, ch, hue + (seam ? 0 : heart ? 2 : d > 0.75 ? 0 : 1), seam ? 0.14 : 0.18 + (1 - d) * 0.26, id, Math.min(1, d + 0.4));
			}
	};

	// A bud: two or three glyphs at the tip of a sprig.
	const bud = (x: number, y: number, hue: number) => {
		const id = g.groups++;
		put(x, y, pick(['o', '@', '%']), hue + 1, 0.3, id, 1);
		put(x - 1, y, pick(['(', '*', '+']), hue, 0.18, id, 1);
		if (r() < 0.6) put(x + 1, y, pick([')', '*', '+']), hue, 0.18, id, 1);
	};

	// A thin stem in strokes, from (x, y) along `a`, wandering a little. Returns where it ends.
	const stem = (x: number, y: number, a: number, steps: number, wander = 0.3) => {
		for (let k = 0; k < steps; k++) {
			a += (r() - 0.5) * wander;
			x += (Math.cos(a) * 0.5) / ASPECT;
			y += Math.sin(a) * 0.5;
			if (k % 2 === 0) put(x, y, stroke(a), stemColor, 0.07);
		}
		return { x, y, a };
	};

	return { g, r, between, pick, put, layer, leaf, flower, bud, stem };
}

/** The garland at the foot of the page. */
function grow(seed = DEFAULT_SEED): Garden {
	const { g, r, between, pick, leaf, flower, bud, stem } = sketch(COLS, ROWS, seed);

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

	// the canvas is cropped to what grew, so there's no empty band above the flowers
	const used = (y: number) => g.ch.slice(y * COLS, (y + 1) * COLS).some((c) => c !== ' ');
	while (g.top < g.bottom && !used(g.top)) g.top++;
	while (g.bottom > g.top && !used(g.bottom)) g.bottom--;
	return g;
}

const MEADOW_BLOOMS = [HUES.amber, HUES.orange, HUES.coral, HUES.rose, HUES.pink, HUES.periwinkle, HUES.lavender, HUES.amber, HUES.coral, HUES.pink];

/** One meadow plant: a curving stem up from the bottom edge, leaves up it, a flower or bud on top. */
function meadowPlant({ r, between, pick, put, leaf, flower, bud, stem }: ReturnType<typeof sketch>, rows: number, x: number, height: number, curl: number, front: boolean) {
	let y = rows + 0.5, a = -Math.PI / 2 + between(-0.15, 0.15);
	const steps = Math.floor(height * 2), pts: { x: number; y: number; a: number }[] = [];
	for (let k = 0; k < steps; k++) {
		a += curl * 0.035 + (r() - 0.5) * 0.18;
		x += (Math.cos(a) * 0.5) / ASPECT;
		y += Math.sin(a) * 0.5;
		pts.push({ x, y, a });
		if (k % 2 === 0) put(x, y, stroke(a), HUES.leaf + 1, 0.08);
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
 * curving stems in clumps of different sizes, a dimmer layer behind them, a vine trailing in
 * from the top left. The whole grid shows, sky included.
 */
function growMeadow(seed = 11): Garden {
	const cols = 130, rows = 31;
	const tools = sketch(cols, rows, seed, HUES.leaf + 1);
	const { g, r, between, pick, put, layer, leaf } = tools;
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
		if (k % 2 === 0) put(x, y, stroke(a), HUES.leaf + 1, 0.08);
		if (k % 7 === 3) leaf(x, y, Math.PI / 2 + between(-0.6, 0.6), between(1.8, 2.8), 0.9, 2);
		if (k % 11 === 6) {
			const hue = pick([HUES.lavender, HUES.pink, HUES.periwinkle]);
			for (let d = 1; d < 4; d++) put(x + between(-0.5, 0.5), y + d, pick(['o', '*', '%']), hue + (d === 1 ? 2 : 1), 0.22);
		}
	}

	// grass at the foot
	for (let x = 0; x < cols; x++)
		if (r() < 0.7) for (let k = 0; k < Math.floor(between(1, 3)); k++) put(x, rows - 1 - k, pick(['|', '/', '\\', "'", ',']), HUES.leaf + Math.floor(between(1, 4.9)), 0.12);
	return g;
}

/**
 * A new plant for `base`, rooted at column `x` and reaching up to about row `tip`: drawn on a
 * blank grid of the same size, with `order` listing its cells from the ground up, so it can be
 * copied in a few at a time and look like it grows.
 */
export function sprout(base: Garden, x: number, tip: number, seed: number) {
	const rows = base.ch.length / base.cols;
	const tools = sketch(base.cols, rows, seed, HUES.leaf + 1, base.groups);
	meadowPlant(tools, rows, x, Math.max(5, rows + 0.5 - tip), tools.between(-0.5, 0.5), true);
	const { g } = tools;
	const row = (i: number) => (i / g.cols) | 0;
	const order = g.ch.flatMap((c, i) => (c === ' ' ? [] : [i])).sort((a, b) => row(b) - row(a));
	return { from: g, order };
}

/** The garden is the same on every visit, so it's grown once; the layout reads its height. */
const garden = grow();
/** How many rows the canvas shows, and the smallest a cell may get on a phone. */
export const GARDEN_ROWS = garden.bottom - garden.top + 1;
export const MIN_CELL = 3.75;
export const meadow = growMeadow();

/* ---------- drawing ---------- */

/** What a game drawn over a garden sees: the grid's metrics in px, its colors, and the pointer in cells. */
export type View = {
	ctx: CanvasRenderingContext2D;
	cw: number;
	ch: number;
	x0: number;
	cols: number;
	rows: number;
	colors: string[];
	pointer: { col: number; row: number } | null;
};

/** Something played over a garden: stepped and drawn with it, offered each click first. */
export type Game = {
	step(dt: number, view: View): void;
	draw(view: View): void;
	/** True when the click was the game's; otherwise it plants a flower where it landed. */
	click(col: number, row: number, view: View): boolean;
};

/** How long a planted flower takes to grow, in seconds, and how many may be planted per visit. */
const GROW = 1.4;
const MAX_PLANTS = 24;

export function mountGarden(canvas: HTMLCanvasElement, source: Garden = garden, game?: Game) {
	const ctx = canvas.getContext('2d')!;
	let g = source;
	let bend = new Float32Array(0), speed = new Float32Array(0), phase = new Float32Array(0), anchor = new Float32Array(0);
	// only the cells that hold something, grouped by color so the canvas changes fill as little as
	// it can; and each tile's color as a string, built once per theme instead of every frame
	let cells = new Int32Array(0);
	let tileStyles: string[] = [];
	// (re)index what grew; leaves already swaying keep their motion when new ones join
	function index() {
		const grow = (old: Float32Array) => {
			const next = new Float32Array(g.groups);
			next.set(old.subarray(0, Math.min(old.length, g.groups)));
			return next;
		};
		bend = grow(bend);
		speed = grow(speed);
		phase = Float32Array.from({ length: g.groups }, (_, i) => i * 2.39);
		anchor = new Float32Array(g.groups);
		for (let i = 0; i < g.ch.length; i++) if (g.group[i] >= 0) anchor[g.group[i]] = i % g.cols;
		cells = Int32Array.from(g.ch.flatMap((c, i) => (c === ' ' ? [] : [i]))).sort((a, b) => g.color[a] - g.color[b]);
	}
	// planting changes the grid, so a shared garden is copied before the first one
	const own = (from: Garden): Garden => ({ ...from, ch: [...from.ch], color: from.color.slice(), tile: from.tile.slice(), group: from.group.slice(), reach: from.reach.slice() });
	index();
	const still = matchMedia('(prefers-reduced-motion: reduce)');

	let W = 0, H = 0, cw = 0, ch = 0, x0 = 0, tileAlpha = 1, raf = 0, last = 0, time = 0, visible = false;
	let colors: string[] = [], tiles: RGB[] = [];
	const pointer = { x: -1e9, y: 0, vx: 0 };
	/** Flowers on their way up: a drawing to copy in, cell by cell from the ground, and how far it got. */
	const growing: { from: Garden; order: number[]; done: number; age: number }[] = [];
	let planted = 0;
	const view = (): View => ({
		ctx, cw, ch, x0, cols: g.cols, rows: g.bottom - g.top + 1, colors,
		pointer: pointer.x > -1e8 ? { col: (pointer.x - x0) / cw, row: pointer.y / ch } : null
	});

	function resize() {
		const dpr = Math.min(devicePixelRatio || 1, 2);
		W = canvas.clientWidth;
		// sized from the width: every column fits, until the glyphs would get too small to read on
		// a phone, then the sides are cropped instead
		cw = Math.max(W / g.cols, MIN_CELL);
		ch = cw / ASPECT;
		H = canvas.clientHeight;
		canvas.width = Math.round(W * dpr);
		canvas.height = Math.round(H * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		// wider than the screen on phones: keep the middle
		x0 = (W - cw * g.cols) / 2;
		ctx.font = `600 ${ch * 1.02}px ${getComputedStyle(canvas).fontFamily}`;
		ctx.textBaseline = 'middle';
		ctx.textAlign = 'center';
		const dark = document.documentElement.classList.contains('dark');
		tiles = palette(dark);
		colors = tiles.map((c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`);
		tileAlpha = dark ? 1 : 0.75;
		styleTiles();
	}

	function styleTiles() {
		tileStyles = Array.from(cells, (i) => {
			const c = tiles[g.color[i]];
			return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${(g.tile[i] * tileAlpha).toFixed(2)})`;
		});
	}

	/** Copies the next cells of each growing flower into the garden; all of them when `now`. */
	function tend(dt: number, now = false) {
		if (growing.length === 0) return;
		for (const p of growing) {
			p.age += dt;
			const to = now ? p.order.length : Math.min(p.order.length, Math.ceil((p.age / GROW) * p.order.length));
			for (; p.done < to; p.done++) {
				const i = p.order[p.done];
				g.ch[i] = p.from.ch[i];
				g.color[i] = p.from.color[i];
				g.tile[i] = p.from.tile[i];
				g.group[i] = p.from.group[i];
				g.reach[i] = p.from.reach[i];
			}
		}
		for (let k = growing.length - 1; k >= 0; k--) if (growing[k].done === growing[k].order.length) growing.splice(k, 1);
		index();
		styleTiles();
	}

	function draw() {
		ctx.clearRect(0, 0, W, H);
		const { ch: glyphs, color, tile, group, reach } = g;
		const gap = Math.max(0.5, cw * 0.12);
		const at = (i: number) => {
			const p = group[i];
			return x0 + ((i % g.cols) + (p < 0 ? 0 : bend[p] * reach[i])) * cw;
		};
		// tiles first, then glyphs over them: the glyph's own color, faint, a hair smaller than its cell
		for (let k = 0; k < cells.length; k++) {
			const i = cells[k];
			if (tile[i] === 0) continue;
			ctx.fillStyle = tileStyles[k];
			ctx.fillRect(at(i) + gap / 2, (((i / g.cols) | 0) - g.top) * ch + gap / 2, cw - gap, ch - gap);
		}
		let fill = -1;
		for (let k = 0; k < cells.length; k++) {
			const i = cells[k];
			if (color[i] !== fill) ctx.fillStyle = colors[(fill = color[i])];
			ctx.fillText(glyphs[i], at(i) + cw / 2, (((i / g.cols) | 0) - g.top + 0.54) * ch);
		}
		game?.draw(view());
	}

	// Each leaf and flower is a spring that leans toward the wind and gets pushed by the pointer
	// passing over it. Sway is a fraction of a cell at the tips, so the glyphs stay on their grid.
	function step(dt: number) {
		time += dt;
		for (let p = 0; p < g.groups; p++) {
			const wind = (Math.sin(time * 0.9 + phase[p] + anchor[p] * 0.05) * 0.28 + Math.sin(time * 0.37 + phase[p] * 0.5) * 0.18);
			speed[p] += (wind - bend[p]) * 16 * dt - speed[p] * 3.4 * dt;
		}
		if (pointer.vx !== 0) {
			const col = (pointer.x - x0) / cw;
			for (let p = 0; p < g.groups; p++) {
				const d = Math.abs(anchor[p] - col);
				if (d < 8) speed[p] += (pointer.vx / cw) * 0.05 * (1 - d / 8);
			}
			pointer.vx = 0;
		}
		for (let p = 0; p < g.groups; p++) {
			speed[p] = Math.max(-30, Math.min(30, speed[p]));
			bend[p] = Math.max(-2.5, Math.min(2.5, bend[p] + speed[p] * dt));
		}
		tend(dt);
		game?.step(dt, view());
	}

	function frame(now: number) {
		// 30 fps, like the sea: the sway is slow, and the page's own interactions get the time back
		if (now - last < 1000 / 30 - 2) {
			raf = requestAnimationFrame(frame);
			return;
		}
		const dt = Math.min(0.05, (now - last) / 1000 || 0);
		last = now;
		step(dt);
		draw();
		raf = requestAnimationFrame(frame);
	}

	function start() {
		cancelAnimationFrame(raf);
		if (still.matches || !visible) return draw();
		last = performance.now();
		raf = requestAnimationFrame(frame);
	}

	const onMove = (e: PointerEvent) => {
		const box = canvas.getBoundingClientRect();
		const x = e.clientX - box.left;
		if (pointer.x > -1e8) pointer.vx += x - pointer.x;
		pointer.x = x;
		pointer.y = e.clientY - box.top;
	};
	// a click is the game's first (a bee, say); anywhere else in a playable garden plants a flower
	const onClick = (e: MouseEvent) => {
		const box = canvas.getBoundingClientRect();
		const col = (e.clientX - box.left - x0) / cw;
		const row = (e.clientY - box.top) / ch;
		if (!game || game.click(col, row, view())) return still.matches && draw();
		if (planted >= MAX_PLANTS) return;
		if (planted++ === 0) g = own(g);
		growing.push({ ...sprout(g, col, row + g.top, (Math.random() * 2 ** 31) | 0), done: 0, age: 0 });
		// claim the new groups now, so a second click before this one is up doesn't reuse them
		g.groups = growing[growing.length - 1].from.groups;
		if (still.matches) {
			tend(0, true);
			draw();
		}
	};
	const onLeave = () => (pointer.x = -1e9);
	const redraw = () => {
		resize();
		draw();
	};

	const sized = new ResizeObserver(redraw);
	const seen = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		start();
	});
	const themed = new MutationObserver(redraw);
	sized.observe(canvas);
	seen.observe(canvas);
	themed.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
	still.addEventListener('change', start);
	canvas.addEventListener('pointermove', onMove);
	canvas.addEventListener('pointerleave', onLeave);
	if (game) canvas.addEventListener('click', onClick);
	redraw();
	// the first frame may have drawn with a fallback mono; draw again once the font is in
	document.fonts?.ready.then(redraw);

	return () => {
		cancelAnimationFrame(raf);
		sized.disconnect();
		seen.disconnect();
		themed.disconnect();
		still.removeEventListener('change', start);
		canvas.removeEventListener('pointermove', onMove);
		canvas.removeEventListener('pointerleave', onLeave);
		canvas.removeEventListener('click', onClick);
	};
}
