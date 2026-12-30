import turnUrl from './turn.bin?url';
import { device } from './device';
import { Picture, type Channels, type Painter } from './gl';
import { HEADS, isWhole, type HeadName, type Pose, type SeatedPose, type WholePose } from './poses';

const files = import.meta.glob<string>('./img/*.webp', { eager: true, query: '?url', import: 'default' });

/** What the letters after the name of a picture stand for, and how many of its channels are used. */
const MAPS: Record<string, Channels> = {
	a: 1, // his silhouette
	d: 1, // depth
	m: 3, // masks
	n: 2, // normals
	o: 1, // outlines
	q: 1, // the order they are drawn in
	t: 1 // tattoos
};
const isMap = (name: string) => name.slice(-2, -1) === '-' && name.slice(-1) in MAPS;
const maps = (name: string, letters: string) => [...letters].map((letter) => `${name}-${letter}`);
const picture = (name: string) => [name, ...maps(name, 'ndm')];

/** Enough to draw him sitting down in outlines. */
export const DRAWING = [...maps('head', 'admoq'), ...maps('sit', 'admoq')];

/** A face of the front head: `c` closed eyes, `w` wide open ones, `g` a grin. */
const face = (letter: string) => [`head-${letter}`, `head-${letter}-o`];

/** The other faces wait until he sits there: he only needs to blink. */
export const texturesFor = (pose: Pose): string[] => {
	if (isWhole(pose)) return picture(`f-${pose}`);
	const body = [...picture(pose), ...maps(pose, 'to')];
	return pose === 'sit' ? [...picture('head'), ...face('c'), ...DRAWING, ...body] : [...face('w'), ...face('g'), ...body];
};

export const TURNED = HEADS.filter((head) => head !== 'head').flatMap((head) => [...picture(head), `${head}-o`]);

/** Loads pictures once each, and hands them to the graphics card a few per frame so none is late. */
export class Library {
	readonly #pictures = new Map<string, Picture>();
	readonly #pending = new Map<string, Promise<void>>();
	readonly #uploads: { picture: Picture; bitmap: ImageBitmap; sent: () => void }[] = [];
	readonly #small = new Map<string, CanvasRenderingContext2D>();

	get(name: string) {
		let picture = this.#pictures.get(name);
		if (!picture) {
			const channels = isMap(name) ? MAPS[name.slice(-1)] : 4;
			this.#pictures.set(name, (picture = new Picture(null, channels)));
		}
		return picture;
	}

	/** There are pictures on their way to the graphics card. */
	get busy() {
		return this.#uploads.length > 0;
	}

	need(names: string[]) {
		return Promise.all(names.map((name) => this.#load(name)));
	}

	#load(name: string) {
		let job = this.#pending.get(name);
		if (!job) this.#pending.set(name, (job = this.#fetch(name)));
		return job;
	}

	async #fetch(name: string) {
		const file = await fetch(files[`./img/${name}.webp`]);
		if (!file.ok) throw new Error(`${name}: ${file.status}`);
		const blob = await file.blob();
		// decoded away from the page, and kept as it is: no colour profile, no premultiplied alpha
		const options: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
		const picture = this.get(name);
		const colored = picture.channels === 4;
		if (colored && device.texture) Object.assign(options, { resizeWidth: device.texture, resizeHeight: device.texture, resizeQuality: 'high' });
		const bitmap = await createImageBitmap(blob, options);
		if (colored) this.#small.set(name, shrink(bitmap));
		picture.source = bitmap;
		await new Promise<void>((sent) => this.#uploads.push({ picture, bitmap, sent }));
	}

	/** Called once a frame, and stops while there is still time to draw it. */
	upload(painter: Painter) {
		const start = performance.now();
		while (this.#uploads.length && performance.now() - start < 3) {
			const { picture, bitmap, sent } = this.#uploads.shift()!;
			painter.upload(picture);
			// the graphics card has its own copy now
			picture.source = null;
			bitmap.close();
			sent();
		}
	}

	#alpha = new Map<string, Uint8ClampedArray>();

	/** Whether there is something at a point of a picture, in pixels of the 1024px originals. */
	solid(name: string, x: number, y: number) {
		if (x <= 0 || y <= 0 || x >= 1024 || y >= 1024) return false;
		let alpha = this.#alpha.get(name);
		if (!alpha) {
			const small = this.#small.get(name);
			if (!small) return false;
			this.#alpha.set(name, (alpha = small.getImageData(0, 0, SMALL, SMALL).data));
		}
		const at = (v: number) => Math.floor((v / 1024) * SMALL);
		return alpha[(at(y) * SMALL + at(x)) * 4 + 3] > 90;
	}
}

const SMALL = 256;
function shrink(bitmap: ImageBitmap) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = SMALL;
	const g = canvas.getContext('2d', { willReadFrequently: true })!;
	g.drawImage(bitmap, 0, 0, SMALL, SMALL);
	return g;
}

/**
 * How to go from one picture of his head to the next: for every point of a 97 × 97 grid, how far it
 * moves to reach the same spot in the neighbouring picture. `face` keeps the skin rigid while the hair
 * moves, `flat` evens out its relief, so his jaw keeps one size and one shape through the whole turn.
 */
export type TurnMap = { left?: Float32Array; right?: Float32Array; face: Float32Array; flat: Float32Array };
export type Turn = Record<HeadName, TurnMap>;

const GRID = 97;

/** The file is gzip over differences of differences, in quarters of a pixel. */
export async function loadTurn(): Promise<Turn> {
	const file = await fetch(turnUrl);
	const packed = new Uint8Array(await file.arrayBuffer());
	// some servers undo the gzip on the way
	const zipped = packed[0] === 0x1f && packed[1] === 0x8b;
	const bytes = zipped ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : packed.buffer;
	const values = new Int16Array(bytes);
	let at = 0;

	const plane = () => {
		const sum = new Int32Array(GRID * GRID);
		for (let y = 0; y < GRID; y++)
			for (let x = 0, row = 0; x < GRID; x++) {
				const above = y ? sum[(y - 1) * GRID + x] - (x ? sum[(y - 1) * GRID + x - 1] : 0) : 0;
				row += values[at++] + above;
				sum[y * GRID + x] = row;
			}
		return sum;
	};
	const flow = () => {
		const x = plane();
		const y = plane();
		const out = new Float32Array(GRID * GRID * 2);
		for (let i = 0; i < x.length; i++) {
			out[i * 2] = x[i] / 4;
			out[i * 2 + 1] = y[i] / 4;
		}
		return out;
	};
	const amount = () => Float32Array.from(plane(), (v) => v / 255);

	const turn = {} as Turn;
	HEADS.forEach((name, i) => {
		const left = i > 0 ? flow() : undefined;
		const right = i < HEADS.length - 1 ? flow() : undefined;
		turn[name] = { left, right, face: amount(), flat: amount() };
	});
	return turn;
}

/** Reads a grid at a point given in picture pixels, blending the four values around it. */
export function sample(grid: Float32Array, parts: number, x: number, y: number, part: number) {
	const gx = Math.max(0, Math.min(GRID - 1.001, (x / 1023) * (GRID - 1)));
	const gy = Math.max(0, Math.min(GRID - 1.001, (y / 1023) * (GRID - 1)));
	const i = Math.floor(gx);
	const j = Math.floor(gy);
	const u = gx - i;
	const v = gy - j;
	const read = (m: number, n: number) => grid[(n * GRID + m) * parts + part];
	return (read(i, j) * (1 - u) + read(i + 1, j) * u) * (1 - v) + (read(i, j + 1) * (1 - u) + read(i + 1, j + 1) * u) * v;
}

export type { Pose, SeatedPose, WholePose };
