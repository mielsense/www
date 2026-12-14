/**
 * Prints a garden from `garden.ts` in grain, with WebGL, in two passes. First every cell is laid
 * down as a soft blot of its colour, its strength the cell's weight, into a small texture: that
 * gives each leaf and flower a smooth outline and lets them sway by fractions of a cell. Then each
 * pixel-sized speck on the canvas looks up that texture and is printed or left blank, more often
 * printed where the blot is strong, and takes one cell's colour whole from a cell near it, a little
 * lighter or darker than the next speck. Shapes are solid in the middle and break up into loose
 * specks at their edges; where two colours meet they dither into each other, like a riso print.
 *
 * Each leaf and flower is a spring that sways in the wind, and the pointer brushing past pushes it.
 * A flower someone plants prints up from the ground. The loop runs at 30 fps, pauses off screen and
 * holds still for reduced motion. Without WebGL2 the cells are drawn once with a 2D canvas.
 */
import { ASPECT, CELL, defaultGarden, MIN_CELL, palette, sprout, type Game, type Garden, type RGB, type View } from '@/garden';

/** How long a planted flower takes to grow, in seconds, and how many may be planted per visit. */
const GROW = 1.4;
const MAX_PLANTS = 24;
/** A game's marks: x, y, angle, length; width, hue, shade, alpha. */
const MARK = 8;
/** One speck, in CSS pixels. */
const SPECK = 1.15;

const HASH = `float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }`;
const COLORS = `
uniform vec3 u_deep[10], u_base[10], u_light[10];
vec3 tint(int hue, float s){ return s < 0.0 ? mix(u_base[hue], u_deep[hue], min(-s, 1.0)) : mix(u_base[hue], u_light[hue], min(s, 1.0)); }`;

/** Pass one: a soft blot per cell, into the field texture. */
const BLOT_VERT = `#version 300 es
precision highp float;
precision highp sampler2D;
layout(location = 0) in vec2 a_c;    // corner, -1 to 1
layout(location = 1) in vec4 a0;     // column, row, hue, shade
layout(location = 2) in vec4 a1;     // weight, group, reach, born
uniform vec2 u_view;
uniform float u_cw, u_ch, u_x0, u_top, u_t;
uniform vec2 u_size;   // half the quad, in cells
uniform sampler2D u_bend;
${COLORS}
out vec2 v_uv;
out vec3 v_col;
out float v_w;
void main(){
  float w = a1.x;
  // a planted cell fades in once its turn comes
  if (a1.w >= 0.0) w *= smoothstep(a1.w, a1.w + 0.3, u_t);
  // its group's lean, more the further it is from where the group is attached
  float lean = 0.0;
  if (a1.y >= 0.0) {
    int gi = int(a1.y + 0.5);
    lean = texelFetch(u_bend, ivec2(gi % 1024, gi / 1024), 0).r*a1.z;
  }
  vec2 c = vec2(u_x0 + (a0.x + 0.5 + lean)*u_cw, (a0.y + 0.5 - u_top)*u_ch);
  vec2 p = c + a_c*u_size*vec2(u_cw, u_ch);
  gl_Position = vec4(p.x/u_view.x*2.0 - 1.0, 1.0 - p.y/u_view.y*2.0, 0.0, 1.0);
  v_uv = a_c;
  v_col = tint(int(a0.z + 0.5), a0.w);
  v_w = w;
}`;

const BLOT_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec3 v_col;
in float v_w;
uniform float u_solid;
out vec4 o;
void main(){
  // solid: the cell's own colour, edge to edge, for the specks to pick from
  if (u_solid > 0.5) {
    if (v_w < 0.05) discard;
    o = vec4(v_col, 1.0);
    return;
  }
  float a = v_w*(1.0 - smoothstep(0.4, 1.0, length(v_uv)));
  o = vec4(v_col*a, a);
}`;

const QUAD_VERT = `#version 300 es
layout(location = 0) in vec2 a_c;
void main(){ gl_Position = vec4(a_c, 0.0, 1.0); }`;

/** Pass two: every speck looks up the field and is printed, or not. */
const GRAIN_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_field, u_color;
uniform vec2 u_res, u_jitter;   // u_jitter: how far a speck may look for its colour, about a cell
uniform float u_dpr;
out vec4 o;
${HASH}
void main(){
  vec4 f = texture(u_field, gl_FragCoord.xy/u_res);
  if (f.a < 0.02) discard;
  vec2 css = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y)/u_dpr;
  // one random number per speck, on a grid turned a little so it never lines up with the screen
  vec2 g = floor(mat2(0.825, 0.565, -0.565, 0.825)*css/${SPECK.toFixed(2)});
  float n = hash(g), m = hash(g + 17.3);
  // solid inside, breaking up into loose specks toward the edges
  float on = step(n, smoothstep(0.08, 0.62, f.a));
  // each speck takes one cell's colour whole, from a cell near it, so colours meet in a dither
  // instead of a blend
  vec2 uv = gl_FragCoord.xy/u_res;
  vec4 c = texture(u_color, uv + (vec2(hash(g + 3.7), hash(g + 9.1)) - 0.5)*u_jitter);
  if (c.a < 0.5) c = texture(u_color, uv);
  vec3 col = (c.a < 0.5 ? f.rgb/f.a : c.rgb)*(0.84 + 0.32*m);
  o = vec4(col*on, on);
}`;

/** A game's marks (the bees): plain ribbons, pointed at both ends, over the print. */
const MARK_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_sv;
layout(location = 1) in vec4 a0;     // x, y, angle, length
layout(location = 2) in vec4 a1;     // width, hue, shade, alpha
uniform vec2 u_view;
uniform float u_ch, u_x0, u_top;
${COLORS}
out vec3 v_col;
out float v_alpha, v_d, v_half;
void main(){
  float s = a_sv.x;
  vec2 dir = vec2(cos(a0.z), sin(a0.z)), nrm = vec2(-dir.y, dir.x);
  vec2 pos = vec2(a0.x*${ASPECT.toFixed(2)}, a0.y) + dir*s*a0.w;
  float halfPx = a1.x*u_ch*0.5*pow(sin(3.14159*mix(0.03, 0.97, s)), 0.55);
  float quad = max(halfPx, 0.6) + 0.75;
  vec2 px = vec2(u_x0 + pos.x*u_ch, (pos.y - u_top)*u_ch) + nrm*a_sv.y*quad;
  gl_Position = vec4(px.x/u_view.x*2.0 - 1.0, 1.0 - px.y/u_view.y*2.0, 0.0, 1.0);
  v_col = tint(int(a1.y + 0.5), a1.z);
  v_alpha = a1.w;
  v_d = a_sv.y*quad;
  v_half = halfPx;
}`;

const MARK_FRAG = `#version 300 es
precision highp float;
in vec3 v_col;
in float v_alpha, v_d, v_half;
out vec4 o;
void main(){
  float a = clamp(v_half + 0.5 - abs(v_d), 0.0, 1.0)*min(1.0, v_half*1.6 + 0.15)*v_alpha;
  o = vec4(v_col*a, a);
}`;

function compile(gl: WebGL2RenderingContext, vert: string, frag: string) {
	const prog = gl.createProgram()!;
	for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
		const sh = gl.createShader(type)!;
		gl.shaderSource(sh, src);
		gl.compileShader(sh);
		if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
		gl.attachShader(prog, sh);
	}
	gl.linkProgram(prog);
	if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
	const loc = new Map<string, WebGLUniformLocation | null>();
	const u = (name: string) => {
		if (!loc.has(name)) loc.set(name, gl.getUniformLocation(prog, name));
		return loc.get(name)!;
	};
	return { prog, u };
}

export function mountGarden(canvas: HTMLCanvasElement, source: Garden = defaultGarden, game?: Game) {
	let g = source;
	let bend = new Float32Array(Math.max(1, g.groups)), speed = new Float32Array(bend.length);
	const still = matchMedia('(prefers-reduced-motion: reduce)');

	let W = 0, H = 0, cw = 0, ch = 0, x0 = 0, dpr = 1, raf = 0, last = 0, time = 0, visible = false, dark = false, planted = 0;
	const pointer = { x: -1e9, y: 0, vx: 0 };
	/** What the game draws this frame. */
	let live = new Float32Array(64 * MARK), liveCount = 0;

	const view: View = {
		cols: g.cols,
		rows: g.bottom - g.top + 1,
		pointer: null,
		mark(x, y, angle, len, wid, hue, shade = 0, alpha = 1) {
			if ((liveCount + 1) * MARK > live.length) {
				const next = new Float32Array(live.length * 2);
				next.set(live);
				live = next;
			}
			live.set([x, y + g.top, angle, len, wid, hue, shade, alpha], liveCount++ * MARK);
		}
	};
	const sync = () => {
		view.cols = g.cols;
		view.rows = g.bottom - g.top + 1;
		view.pointer = pointer.x > -1e8 ? { col: (pointer.x - x0) / cw, row: pointer.y / ch } : null;
	};

	/* ---------- WebGL ---------- */

	const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
	type GL = {
		blot: ReturnType<typeof compile>;
		grain: ReturnType<typeof compile>;
		mark: ReturnType<typeof compile>;
		cells: WebGLVertexArrayObject;
		cellBuf: WebGLBuffer;
		marks: WebGLVertexArrayObject;
		markBuf: WebGLBuffer;
		quad: WebGLVertexArrayObject;
		field: WebGLTexture;
		fieldFbo: WebGLFramebuffer;
		color: WebGLTexture;
		colorFbo: WebGLFramebuffer;
		fieldSize: [number, number];
		bendTex: WebGLTexture;
		bendRows: number;
	};
	let res: GL | null = null;

	function setup(gl: WebGL2RenderingContext): GL {
		const blot = compile(gl, BLOT_VERT, BLOT_FRAG);
		const grain = compile(gl, QUAD_VERT, GRAIN_FRAG);
		const mark = compile(gl, MARK_VERT, MARK_FRAG);

		const corners = gl.createBuffer()!;
		gl.bindBuffer(gl.ARRAY_BUFFER, corners);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
		const strip = gl.createBuffer()!;
		gl.bindBuffer(gl.ARRAY_BUFFER, strip);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 0, 1, 0.33, -1, 0.33, 1, 0.67, -1, 0.67, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

		// the shape in attribute 0, then two vec4s per instance
		const instanced = (shape: WebGLBuffer, buf: WebGLBuffer) => {
			const vao = gl.createVertexArray()!;
			gl.bindVertexArray(vao);
			gl.bindBuffer(gl.ARRAY_BUFFER, shape);
			gl.enableVertexAttribArray(0);
			gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
			gl.bindBuffer(gl.ARRAY_BUFFER, buf);
			for (let a = 0; a < 2; a++) {
				gl.enableVertexAttribArray(1 + a);
				gl.vertexAttribPointer(1 + a, 4, gl.FLOAT, false, 32, a * 16);
				gl.vertexAttribDivisor(1 + a, 1);
			}
			gl.bindVertexArray(null);
			return vao;
		};
		const cellBuf = gl.createBuffer()!, markBuf = gl.createBuffer()!;
		const cells = instanced(corners, cellBuf), marks = instanced(strip, markBuf);

		const quad = gl.createVertexArray()!;
		gl.bindVertexArray(quad);
		gl.bindBuffer(gl.ARRAY_BUFFER, corners);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
		gl.bindVertexArray(null);

		const texture = (filter: number) => {
			const t = gl.createTexture()!;
			gl.bindTexture(gl.TEXTURE_2D, t);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			return t;
		};
		const field = texture(gl.LINEAR), color = texture(gl.NEAREST), bendTex = texture(gl.NEAREST);
		const fieldFbo = gl.createFramebuffer()!, colorFbo = gl.createFramebuffer()!;

		gl.enable(gl.BLEND);
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
		return { blot, grain, mark, cells, cellBuf, marks, markBuf, quad, field, fieldFbo, color, colorFbo, fieldSize: [0, 0], bendTex, bendRows: 0 };
	}

	/** Sends the garden's cells to the GPU: once, and again when something is planted. */
	function upload() {
		if (!gl || !res) return;
		gl.bindBuffer(gl.ARRAY_BUFFER, res.cellBuf);
		gl.bufferData(gl.ARRAY_BUFFER, g.cells.subarray(0, g.count * CELL), gl.STATIC_DRAW);
	}

	function colors() {
		if (!gl || !res) return;
		const p = palette(dark);
		const flat = (list: RGB[]) => new Float32Array(list.flatMap((c) => [c[0] / 255, c[1] / 255, c[2] / 255]));
		for (const s of [res.blot, res.mark]) {
			gl.useProgram(s.prog);
			gl.uniform3fv(s.u('u_deep'), flat(p.deep));
			gl.uniform3fv(s.u('u_base'), flat(p.base));
			gl.uniform3fv(s.u('u_light'), flat(p.light));
		}
	}

	function init() {
		if (!gl) return;
		try {
			res = setup(gl);
		} catch (e) {
			console.error(e);
			res = null;
			return;
		}
		upload();
		colors();
	}

	function drawGL() {
		if (!gl || !res) return;
		const t = still.matches ? 0 : time;

		// each group's lean, one float a texel, 1024 to a row
		const rows = Math.max(1, Math.ceil(bend.length / 1024));
		const tex = new Float32Array(rows * 1024);
		tex.set(bend);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, res.bendTex);
		if (rows !== res.bendRows) {
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 1024, rows, 0, gl.RED, gl.FLOAT, tex);
			res.bendRows = rows;
		} else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, rows, gl.RED, gl.FLOAT, tex);

		// pass one: the blots, at half the CSS size; they're soft, so that's plenty
		const fw = Math.max(1, Math.ceil(W / 2)), fh = Math.max(1, Math.ceil(H / 2));
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, res.field);
		if (res.fieldSize[0] !== fw || res.fieldSize[1] !== fh) {
			for (const [tex, fbo] of [[res.field, res.fieldFbo], [res.color, res.colorFbo]] as const) {
				gl.bindTexture(gl.TEXTURE_2D, tex);
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
				gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
				gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
			}
			res.fieldSize = [fw, fh];
		}
		// neither texture may stay bound while it's drawn into
		gl.bindTexture(gl.TEXTURE_2D, null);
		gl.activeTexture(gl.TEXTURE2);
		gl.bindTexture(gl.TEXTURE_2D, null);
		gl.viewport(0, 0, fw, fh);
		gl.clearColor(0, 0, 0, 0);
		const b = res.blot;
		gl.useProgram(b.prog);
		gl.uniform2f(b.u('u_view'), W, H);
		gl.uniform1f(b.u('u_cw'), cw);
		gl.uniform1f(b.u('u_ch'), ch);
		gl.uniform1f(b.u('u_x0'), x0);
		gl.uniform1f(b.u('u_top'), g.top);
		gl.uniform1f(b.u('u_t'), t);
		gl.uniform1i(b.u('u_bend'), 0);
		gl.bindVertexArray(res.cells);
		// the soft blots, for how thick the print is
		gl.bindFramebuffer(gl.FRAMEBUFFER, res.fieldFbo);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.uniform2f(b.u('u_size'), 1.2, 0.95);
		gl.uniform1f(b.u('u_solid'), 0);
		gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, g.count);
		// and each cell solid, for what colour
		gl.bindFramebuffer(gl.FRAMEBUFFER, res.colorFbo);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.disable(gl.BLEND);
		gl.uniform2f(b.u('u_size'), 0.5, 0.5);
		gl.uniform1f(b.u('u_solid'), 1);
		gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, g.count);
		gl.enable(gl.BLEND);

		// pass two: the grain, a speck at a time
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		gl.viewport(0, 0, canvas.width, canvas.height);
		gl.clear(gl.COLOR_BUFFER_BIT);
		const s = res.grain;
		gl.useProgram(s.prog);
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, res.field);
		gl.uniform1i(s.u('u_field'), 1);
		gl.activeTexture(gl.TEXTURE2);
		gl.bindTexture(gl.TEXTURE_2D, res.color);
		gl.uniform1i(s.u('u_color'), 2);
		gl.uniform2f(s.u('u_jitter'), (cw * 1.1) / W, (ch * 0.8) / H);
		gl.uniform2f(s.u('u_res'), canvas.width, canvas.height);
		gl.uniform1f(s.u('u_dpr'), dpr);
		gl.bindVertexArray(res.quad);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

		if (game) {
			liveCount = 0;
			sync();
			game.draw(view);
			if (liveCount) {
				const m = res.mark;
				gl.useProgram(m.prog);
				gl.uniform2f(m.u('u_view'), W, H);
				gl.uniform1f(m.u('u_ch'), ch);
				gl.uniform1f(m.u('u_x0'), x0);
				gl.uniform1f(m.u('u_top'), g.top);
				gl.bindBuffer(gl.ARRAY_BUFFER, res.markBuf);
				gl.bufferData(gl.ARRAY_BUFFER, live.subarray(0, liveCount * MARK), gl.DYNAMIC_DRAW);
				gl.bindVertexArray(res.marks);
				gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 8, liveCount);
			}
		}
		gl.bindVertexArray(null);
	}

	/* ---------- without WebGL2: the cells once, flat ---------- */

	function draw2D() {
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const p = palette(dark);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, W, H);
		const c = g.cells;
		for (let k = 0; k < g.count; k++) {
			const i = k * CELL;
			const hue = c[i + 2] | 0, shade = c[i + 3];
			const to = shade < 0 ? p.deep[hue] : p.light[hue], base = p.base[hue], f = Math.min(1, Math.abs(shade));
			ctx.fillStyle = `rgb(${base.map((v, j) => Math.round(v + (to[j] - v) * f)).join(',')})`;
			ctx.globalAlpha = c[i + 4];
			ctx.fillRect(x0 + c[i] * cw, (c[i + 1] - g.top) * ch, cw, ch);
		}
		ctx.globalAlpha = 1;
	}

	const draw = () => (gl ? drawGL() : draw2D());

	/* ---------- size, motion, input ---------- */

	function resize() {
		// a speck is about a CSS pixel, so past 1.5 device pixels to one it looks no different and only costs more
		dpr = Math.min(devicePixelRatio || 1, 1.5);
		W = canvas.clientWidth;
		H = canvas.clientHeight;
		// sized from the width: every column fits, until the cells would get too small on a phone,
		// then the sides are cropped instead
		cw = Math.max(W / g.cols, MIN_CELL);
		ch = cw / ASPECT;
		x0 = (W - cw * g.cols) / 2;
		canvas.width = Math.round(W * dpr);
		canvas.height = Math.round(H * dpr);
		const isDark = document.documentElement.classList.contains('dark');
		if (isDark !== dark || !res) {
			dark = isDark;
			colors();
		}
	}

	// Each leaf and flower is a spring that leans toward the wind and gets pushed by the pointer
	// passing over it. Its lean is in columns, a fraction of a cell at the tips.
	function step(dt: number) {
		time += dt;
		for (let p = 0; p < g.groups; p++) {
			const a = g.anchor[p] ?? 0;
			const wind = Math.sin(time * 0.9 + p * 2.39 + a * 0.05) * 0.28 + Math.sin(time * 0.37 + p * 1.2) * 0.18;
			speed[p] += (wind - bend[p]) * 16 * dt - speed[p] * 3.4 * dt;
		}
		if (pointer.vx !== 0) {
			const col = (pointer.x - x0) / cw;
			for (let p = 0; p < g.groups; p++) {
				const d = Math.abs((g.anchor[p] ?? 0) - col);
				if (d < 8) speed[p] += (pointer.vx / cw) * 0.05 * (1 - d / 8);
			}
			pointer.vx = 0;
		}
		for (let p = 0; p < g.groups; p++) {
			speed[p] = Math.max(-30, Math.min(30, speed[p]));
			bend[p] = Math.max(-2.5, Math.min(2.5, bend[p] + speed[p] * dt));
		}
		if (game) {
			sync();
			game.step(dt, view);
		}
	}

	function frame(now: number) {
		// 30 fps: the sway is slow, and the page's own interactions get the time back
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
		if (still.matches || !visible || !gl) return draw();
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
		sync();
		if (!game || game.click(col, row, view)) return still.matches && draw();
		if (planted >= MAX_PLANTS) return;
		planted++;
		const shoot = sprout(g, col, row + g.top, (Math.random() * 2 ** 31) | 0, time, still.matches ? 0 : GROW);
		const cells = new Float32Array((g.count + shoot.count) * CELL);
		cells.set(g.cells.subarray(0, g.count * CELL));
		cells.set(shoot.cells.subarray(0, shoot.count * CELL), g.count * CELL);
		// a garden of our own from the first planting on, so the shared one stays as it grew
		g = { ...g, cells, count: g.count + shoot.count, groups: shoot.groups, anchor: shoot.anchor };
		const grow = (old: Float32Array) => {
			const next = new Float32Array(Math.max(1, g.groups));
			next.set(old.subarray(0, Math.min(old.length, next.length)));
			return next;
		};
		bend = grow(bend);
		speed = grow(speed);
		upload();
		if (still.matches) draw();
	};
	const onLeave = () => (pointer.x = -1e9);
	const redraw = () => {
		resize();
		draw();
	};
	const onLost = (e: Event) => {
		e.preventDefault();
		cancelAnimationFrame(raf);
		res = null;
	};
	const onRestored = () => {
		init();
		redraw();
		start();
	};

	init();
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
	canvas.addEventListener('webglcontextlost', onLost);
	canvas.addEventListener('webglcontextrestored', onRestored);
	if (game) canvas.addEventListener('click', onClick);
	redraw();

	return () => {
		cancelAnimationFrame(raf);
		sized.disconnect();
		seen.disconnect();
		themed.disconnect();
		still.removeEventListener('change', start);
		canvas.removeEventListener('pointermove', onMove);
		canvas.removeEventListener('pointerleave', onLeave);
		canvas.removeEventListener('webglcontextlost', onLost);
		canvas.removeEventListener('webglcontextrestored', onRestored);
		canvas.removeEventListener('click', onClick);
	};
}
