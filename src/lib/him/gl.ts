/**
 * The little bit of WebGL he needs: flat grids with a shader each, drawn one over the other. A 3D library
 * would be ten times the size of everything else on the page.
 */

/** Up to four numbers: a point, a rectangle or a colour. The shader decides how many of them it reads. */
export class Vec {
	constructor(
		public x = 0,
		public y = 0,
		public z = 0,
		public w = 0
	) {}

	set(x: number, y: number, z = 0, w = 0) {
		this.x = x;
		this.y = y;
		this.z = z;
		this.w = w;
		return this;
	}

	copy({ x, y, z, w }: Vec) {
		return this.set(x, y, z, w);
	}

	clone() {
		return new Vec(this.x, this.y, this.z, this.w);
	}

	/** Somewhere between two others. */
	mix(a: Vec, b: Vec, k: number) {
		return this.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k, a.w + (b.w - a.w) * k);
	}
}

/** `#rrggbb` as red, green and blue from 0 to 1. */
export const color = (hex: string) => {
	const n = parseInt(hex.slice(1), 16);
	return new Vec((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

/** Something with a place, that takes what is attached to it along. */
export class Node {
	readonly position = new Vec();
	readonly rotation = new Vec();
	readonly scale = new Vec(1, 1, 1);
	/** three axes and an origin, as columns of a 4 × 4 matrix */
	readonly world = new Float32Array(16);

	constructor(private parent?: Node) {
		this.world[15] = 1;
	}

	/** Works out where it is. Its parent goes first. */
	update() {
		const { position: p, rotation: r, scale: s, world: m } = this;
		const [cx, sx, cy, sy, cz, sz] = [Math.cos(r.x), Math.sin(r.x), Math.cos(r.y), Math.sin(r.y), Math.cos(r.z), Math.sin(r.z)];
		m[0] = cy * cz * s.x;
		m[1] = cy * sz * s.x;
		m[2] = -sy * s.x;
		m[4] = (sx * sy * cz - cx * sz) * s.y;
		m[5] = (sx * sy * sz + cx * cz) * s.y;
		m[6] = sx * cy * s.y;
		m[8] = (cx * sy * cz + sx * sz) * s.z;
		m[9] = (cx * sy * sz - sx * cz) * s.z;
		m[10] = cx * cy * s.z;
		m[12] = p.x;
		m[13] = p.y;
		m[14] = p.z;
		const a = this.parent?.world;
		if (!a) return;
		for (let i = 0; i < 16; i += 4) {
			const [x, y, z] = [m[i], m[i + 1], m[i + 2]];
			for (let k = 0; k < 3; k++) m[i + k] = a[k] * x + a[4 + k] * y + a[8 + k] * z + (i === 12 ? a[12 + k] : 0);
		}
	}

	/** From its own space to the scene. */
	out(x: number, y: number, z: number) {
		const m = this.world;
		return new Vec(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
	}

	/** And back. */
	in(at: Vec) {
		const m = this.world;
		const [x, y, z] = [at.x - m[12], at.y - m[13], at.z - m[14]];
		const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
		const [A, B, C] = [e * i - f * h, f * g - d * i, d * h - e * g];
		const k = 1 / (a * A + b * B + c * C);
		return new Vec(
			(A * x + (c * h - b * i) * y + (b * f - c * e) * z) * k,
			(B * x + (a * i - c * g) * y + (c * d - a * f) * z) * k,
			(C * x + (b * g - a * h) * y + (a * e - b * d) * z) * k
		);
	}
}

/** How many of the channels of a picture matter. The rest never takes room on the graphics card. */
export type Channels = 1 | 2 | 3 | 4;

export class Picture {
	id: WebGLTexture | null = null;
	/** what is in it has to go to the graphics card, again */
	fresh = true;

	constructor(
		public source: TexImageSource | null,
		readonly channels: Channels = 4
	) {}
}

export type Uniform = { value: number | Vec | Vec[] | Picture | null };
export type Uniforms = Record<string, Uniform>;

type Program = { id: WebGLProgram; shaders: WebGLShader[]; uniforms: { name: string; type: number; at: WebGLUniformLocation; unit: number }[] | null };

/** One picture with its shader. */
export type Sheet = {
	node: Node;
	order: number;
	visible: boolean;
	program: Program;
	uniforms: Uniforms;
	shape: WebGLVertexArrayObject;
	/** points in the grid, or none for a sheet that fills the canvas */
	count: number;
	/** the only part of the canvas it can change, from the bottom left */
	clip: [x: number, y: number, w: number, h: number] | null;
};

/** What a point of a grid can carry, in the order the shaders are told about it. */
const ATTRIBUTES = ['aAt', 'aLeft', 'aRight', 'aFace'] as const;

type Look = { vertex: string; fragment: string; defines?: string[]; uniforms: Uniforms; node?: Node; order: number };

export class Painter {
	readonly #gl: WebGL2RenderingContext;
	readonly #sheets: Sheet[] = [];
	readonly #programs = new Map<string, Program>();
	readonly #bound: (Picture | null)[] = [];
	readonly #none = new Picture(null);
	readonly #projection = new Float32Array(16);
	readonly #view = new Float32Array(16);
	#grid: { points: WebGLBuffer; triangles: WebGLBuffer; count: number };
	#parallel: { COMPLETION_STATUS_KHR: number } | null;
	#sharp: EXT_texture_filter_anisotropic | null;

	/** `cells` is how finely a sheet can bend. */
	constructor(
		readonly canvas: HTMLCanvasElement,
		readonly cells: number
	) {
		const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
		if (!gl) throw new Error('no WebGL');
		this.#gl = gl;
		this.#parallel = gl.getExtension('KHR_parallel_shader_compile');
		this.#sharp = gl.getExtension('EXT_texture_filter_anisotropic');
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		gl.enable(gl.CULL_FACE);
		gl.depthFunc(gl.LEQUAL);
		gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
		gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
		this.#grid = this.#makeGrid();
	}

	#buffer(target: number, data: BufferSource) {
		const gl = this.#gl;
		const buffer = gl.createBuffer()!;
		gl.bindBuffer(target, buffer);
		gl.bufferData(target, data, gl.STATIC_DRAW);
		return buffer;
	}

	/** Points from 0 to 1, starting at the top left like the pixels of a picture. */
	#makeGrid() {
		const gl = this.#gl;
		const { cells } = this;
		const side = cells + 1;
		const triangles = new Uint16Array(cells * cells * 6);
		for (let y = 0, i = 0; y < cells; y++)
			for (let x = 0; x < cells; x++) {
				const a = y * side + x;
				triangles.set([a, a + side, a + 1, a + side, a + side + 1, a + 1], i);
				i += 6;
			}
		gl.bindVertexArray(null);
		return { points: this.#buffer(gl.ARRAY_BUFFER, this.points()), triangles: this.#buffer(gl.ELEMENT_ARRAY_BUFFER, triangles), count: triangles.length };
	}

	points() {
		const side = this.cells + 1;
		return Float32Array.from({ length: side * side * 2 }, (_, i) => (i % 2 ? Math.floor(i / 2 / side) : (i / 2) % side) / this.cells);
	}

	/** Starts compiling, and doesn't wait for it. */
	#compile({ vertex, fragment, defines = [] }: Look) {
		const head = `#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n${defines.map((d) => `#define ${d}\n`).join('')}`;
		const key = head + vertex + fragment;
		const known = this.#programs.get(key);
		if (known) return known;
		const gl = this.#gl;
		const id = gl.createProgram();
		const shaders = [
			[gl.VERTEX_SHADER, vertex],
			[gl.FRAGMENT_SHADER, fragment]
		].map(([type, source]) => {
			const shader = gl.createShader(type as number)!;
			gl.shaderSource(shader, head + source);
			gl.compileShader(shader);
			gl.attachShader(id, shader);
			return shader;
		});
		ATTRIBUTES.forEach((name, i) => gl.bindAttribLocation(id, i, name));
		gl.linkProgram(id);
		const program: Program = { id, shaders, uniforms: null };
		this.#programs.set(key, program);
		return program;
	}

	/** Whether it can be drawn without holding everything up. */
	ready({ program }: Sheet) {
		return Boolean(program.uniforms) || !this.#parallel || Boolean(this.#gl.getProgramParameter(program.id, this.#parallel.COMPLETION_STATUS_KHR));
	}

	#open(program: Program) {
		const gl = this.#gl;
		const { id, shaders } = program;
		if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(id)!);
		for (const shader of shaders) gl.deleteShader(shader);
		gl.useProgram(id);
		let unit = 0;
		program.uniforms = Array.from({ length: gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) ?? 0 }, (_, i) => {
			const { name, type } = gl.getActiveUniform(id, i)!;
			const at = gl.getUniformLocation(id, name)!;
			const picture = type === gl.SAMPLER_2D;
			if (picture) gl.uniform1i(at, unit);
			return { name: name.replace('[0]', ''), type, at, unit: picture ? unit++ : -1 };
		});
		return program.uniforms;
	}

	/** Without a `node` it fills the canvas. */
	add(look: Look): Sheet {
		const gl = this.#gl;
		const shape = gl.createVertexArray()!;
		gl.bindVertexArray(shape);
		if (look.node) {
			gl.bindBuffer(gl.ARRAY_BUFFER, this.#grid.points);
			gl.enableVertexAttribArray(0);
			gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
			gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.#grid.triangles);
		}
		gl.bindVertexArray(null);
		const sheet = { node: look.node ?? new Node(), order: look.order, visible: false, program: this.#compile(look), uniforms: look.uniforms, shape, count: look.node ? this.#grid.count : 0, clip: null };
		this.#sheets.push(sheet);
		this.#sheets.sort((a, b) => a.order - b.order);
		return sheet;
	}

	/** Gives every point of a sheet two more numbers. */
	attribute({ shape }: Sheet, name: (typeof ATTRIBUTES)[number], data: Float32Array<ArrayBuffer>) {
		const gl = this.#gl;
		const at = ATTRIBUTES.indexOf(name);
		gl.bindVertexArray(shape);
		this.#buffer(gl.ARRAY_BUFFER, data);
		gl.enableVertexAttribArray(at);
		gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
		gl.bindVertexArray(null);
	}

	upload(picture: Picture) {
		const gl = this.#gl;
		const first = !picture.id;
		picture.id ??= gl.createTexture();
		picture.fresh = false;
		// the last one, which no shader gets to
		gl.activeTexture(gl.TEXTURE15);
		gl.bindTexture(gl.TEXTURE_2D, picture.id);
		const [inside, format] = [
			[gl.R8, gl.RED],
			[gl.RG8, gl.RG],
			[gl.RGB8, gl.RGB],
			[gl.RGBA8, gl.RGBA]
		][picture.channels - 1];
		if (picture.source) gl.texImage2D(gl.TEXTURE_2D, 0, inside, format, gl.UNSIGNED_BYTE, picture.source);
		else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
		gl.generateMipmap(gl.TEXTURE_2D);
		if (!first) return;
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
		if (this.#sharp) gl.texParameterf(gl.TEXTURE_2D, this.#sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
	}

	#set({ type, at, unit }: NonNullable<Program['uniforms']>[number], value: Uniform['value']) {
		const gl = this.#gl;
		if (unit >= 0) {
			const picture = (value as Picture | null) ?? this.#none;
			if (picture.fresh) this.upload(picture);
			if (this.#bound[unit] === picture) return;
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, picture.id);
			this.#bound[unit] = picture;
			return;
		}
		if (typeof value === 'number') return gl.uniform1f(at, value);
		const all = Array.isArray(value) ? value : [value as Vec];
		if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, all.flatMap((v) => [v.x, v.y]));
		else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, all.flatMap((v) => [v.x, v.y, v.z]));
		else gl.uniform4fv(at, all.flatMap((v) => [v.x, v.y, v.z, v.w]));
	}

	size(w: number, h: number) {
		this.canvas.width = Math.round(w);
		this.canvas.height = Math.round(h);
	}

	/**
	 * Draws everything that is visible. One unit is one pixel of the page, and the camera, `far` in front of him,
	 * looks straight at the point that shows up at `x`, `y`.
	 */
	draw(w: number, h: number, x: number, y: number, far: number) {
		const gl = this.#gl;
		const [near, end] = [10, 20000];
		const p = this.#projection;
		p[0] = (2 * far) / w;
		p[5] = (2 * far) / h;
		p[8] = 1 - (2 * x) / w;
		p[9] = (2 * y) / h - 1;
		p[10] = (end + near) / (near - end);
		p[11] = -1;
		p[14] = (2 * end * near) / (near - end);

		gl.viewport(0, 0, this.canvas.width, this.canvas.height);
		gl.clear(gl.COLOR_BUFFER_BIT);
		for (const sheet of this.#sheets) {
			if (!sheet.visible) continue;
			const { program, uniforms, count, clip } = sheet;
			const wants = program.uniforms ?? this.#open(program);
			gl.useProgram(program.id);
			for (const one of wants) {
				if (one.name === 'uProjection') gl.uniformMatrix4fv(one.at, false, p);
				else if (one.name === 'uView') {
					this.#view.set(sheet.node.world);
					this.#view[14] -= far;
					gl.uniformMatrix4fv(one.at, false, this.#view);
				} else if (uniforms[one.name]) this.#set(one, uniforms[one.name].value);
			}
			gl.bindVertexArray(sheet.shape);
			if (count) {
				// each sheet has its own relief, and they stack in order
				gl.enable(gl.DEPTH_TEST);
				gl.clear(gl.DEPTH_BUFFER_BIT);
				gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
				continue;
			}
			gl.disable(gl.DEPTH_TEST);
			if (clip) {
				gl.enable(gl.SCISSOR_TEST);
				gl.scissor(...clip);
			}
			gl.drawArrays(gl.TRIANGLES, 0, 3);
			gl.disable(gl.SCISSOR_TEST);
		}
		gl.bindVertexArray(null);
	}
}
