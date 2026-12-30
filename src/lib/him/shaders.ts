/**
 * He is a set of flat pictures pushed into relief: each one comes with a depth map, a normal map and
 * a mask. The vertex shaders bend the relief (breathing, leaning, hair), the fragment shader redraws
 * his eyes, his tee and the light on every frame.
 *
 * On the home page he is a drawing in a design file: only what is inside a selection is finished, the rest
 * is outlines. They come from one more map per picture, the distance to the nearest line, so they bend
 * and turn with him and stay equally thin at any size.
 *
 * Coordinates called `p` or `o` are pixels in the 1024px picture, y down.
 *
 * Each layer turns on one of these: HEAD (the front head), TURNED (a head seen from the side),
 * SEATED (the body on the floor, plus WAVE or WATCH for those arms), WHOLE (a full pose in one piece).
 */

const NOISE = /* glsl */ `
float hash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * .1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}`;

export const FIGURE_VERTEX = /* glsl */ `
in vec2 aAt;          // the point of the picture, from 0 to 1, y down
in vec2 aLeft, aRight; // where this point lands in the picture of the head turned one step further
in vec2 aFace;         // x: how rigid the face is here. y: how flat its relief is here
out vec2 vUv;

uniform mat4 uProjection, uView;
uniform sampler2D tDepth;
uniform vec2 uOrigin;
uniform float uRelief, uDepth0;
uniform vec4 uSway;
uniform vec3 uBreath;

vec2 rot(vec2 p, vec2 c, float a) {
	float cs = cos(a), sn = sin(a);
	vec2 e = p - c;
	return c + vec2(cs * e.x - sn * e.y, sn * e.x + cs * e.y);
}

#if defined(HEAD) || defined(TURNED)
uniform vec2 uMorph;
#endif

#ifdef SEATED
uniform vec4 uFoot; // left push, right push, left roll, right roll
uniform vec4 uArm;  // shoulder, elbow, wrist, fingers
uniform float uPush;
uniform vec3 uTurn;
#endif

#ifdef WHOLE
uniform vec4 uHead;     // turn, x, y
uniform vec4 uHeadAt;   // centre x, centre y, chin y, radius
#endif

void main() {
	vUv = aAt;
	vec2 p = aAt * 1024., o = p;
	float d = texture(tDepth, aAt).r;
	float z = (d - uDepth0) * uRelief;

#if defined(HEAD) || defined(TURNED)
	p += aLeft * uMorph.x + aRight * uMorph.y;
	z = mix(z, .12 * uRelief, aFace.y * .7);

	// the hair lags behind the head, more at the tips, and never drags the face along
	vec2 q = (o - vec2(512., 560.)) / 480.;
	float loose = smoothstep(.45, 1.15, length(q)) * (1. - .35 * d) * (1. - aFace.x);
	float top = smoothstep(.3, -1., q.y);
	p.x += uSway.x * loose * 46. * (.6 + .6 * top);
	p.y += uSway.y * loose * 40.;
	p += q * loose * uSway.z * 26.;
	p.x += sin(uSway.w + q.y * 3.1) * loose * 2.2;
	p.y += cos(uSway.w * .8 + q.x * 2.7) * loose * 1.8;
#endif

#ifdef SEATED
	#ifdef WAVE
	// fingers, wrist, elbow and shoulder each bend a little, one after the other
	float fingers = smoothstep(20., 120., dot(o - vec2(815., 315.), vec2(.45, -.89))) * step(o.y, 400.) * step(700., o.x);
	float wrist = smoothstep(-30., 46., dot(o - vec2(808., 325.), vec2(.46, -.89))) * step(700., o.x);
	float elbow = smoothstep(-52., 64., dot(o - vec2(738., 442.), vec2(.51, -.86))) * smoothstep(676., 716., o.x) * smoothstep(560., 500., o.y);
	float shoulder = smoothstep(604., 712., o.x) * smoothstep(600., 520., o.y);
	p = rot(p, vec2(836., 280.), uArm.w * fingers);
	p = rot(p, vec2(808., 325.), uArm.z * wrist);
	p = rot(p, vec2(738., 442.), uArm.y * elbow);
	p = rot(p, vec2(640., 486.), uArm.x * shoulder);
	z += wrist * 30.;
	#endif

	#ifdef WATCH
	// he holds the watch out to you
	vec2 watch = vec2(476., 522.);
	float near = smoothstep(104., 30., length(p - watch));
	p = watch + (p - watch) * (1. + uPush * .62 * near) - vec2(0., uPush * 4. * near);
	z += uPush * near * 60.;
	#endif

	// each shoe rolls on its heel and comes forward
	for (int i = 0; i < 2; i++) {
		vec2 c = vec2(i == 0 ? 247. : 777., 892.);
		float w = smoothstep(200., 95., length((p - c) * vec2(1., .96)));
		float push = i == 0 ? uFoot.x : uFoot.y, roll = i == 0 ? uFoot.z : uFoot.w;
		p = mix(p, rot(p, c + vec2(0., 120.), roll * w), w);
		p = mix(p, c + (p - c) * (1. + push * .085), w);
		z += push * w * 70.;
	}

	// the torso follows the head: it leans from the hips while the hands stay on the floor
	float torso = smoothstep(716., 420., o.y);
	p = rot(p, vec2(512., 716.), uTurn.x * .115 * torso);
	p.x += (d - .34) * uTurn.x * 64. * torso;
	p.y += (uTurn.y * 11. + abs(uTurn.x) * 4.) * torso;
	z -= uTurn.x * (o.x - 512.) * .16 * torso;
	p.x += (d - .55) * uTurn.x * 20. * (1. - torso);

	float chest = smoothstep(690., 520., p.y) * uBreath.x;
	p.y -= chest * 5.;
	p.x += (p.x - 512.) * chest * .009;
#endif

#ifdef WHOLE
	// the head turns on its neck
	float head = smoothstep(uHeadAt.w * 1.18, uHeadAt.w * .74, length((o - uHeadAt.xy) * vec2(.92, 1.)));
	vec2 turned = rot(p, vec2(uHeadAt.x, uHeadAt.z), uHead.x) + uHead.yz;
	p = mix(p, turned + vec2((d - .5) * uSway.x * 26., (d - .5) * uSway.y * 20.), head);
	float hair = smoothstep(uHeadAt.w * .62, uHeadAt.w * 1.02, length(o - uHeadAt.xy)) * smoothstep(uHeadAt.z, uHeadAt.z - 90., o.y);
	p += hair * vec2(uSway.z * 18., uSway.w * 14.);
#endif

	gl_Position = uProjection * uView * vec4(p.x - uOrigin.x, uOrigin.y - p.y, z, 1.);
}`;

export const FIGURE_FRAGMENT = /* glsl */ `
in vec2 vUv;
out vec4 color;

uniform sampler2D tMap, tNormal, tMask, tShape;
uniform vec2 uLight;
uniform vec3 uTee;
uniform float uNight, uFade, uSpin, uWarp;
uniform vec2 uGaze;

// the design file: outlines everywhere, the finished picture inside the selections
uniform sampler2D tLines;
uniform vec4 uBoxes[BOXES]; // left, bottom, right, top, in pixels of the canvas
uniform vec3 uPen, uPaper;
uniform float uWhole;       // 1 when he is finished all over
uniform float uFlat;        // 1 when the tee of the drawing is coloured in
uniform float uStroke;      // how thick a line is, in pixels of the canvas
uniform float uDraw;        // 0 to 1 while he is being drawn
uniform float uSketch;      // 1 while there is nothing but the drawing
#ifdef DRAWN
uniform sampler2D tOrder;   // when each line gets its turn
#endif

#ifdef HEAD
uniform sampler2D tClosed, tWide, tGrin, tClosedLines, tWideLines, tGrinLines;
uniform vec4 uEye[4]; // half-open left and right, then wide left and right: x, y, spacing
uniform vec2 uBlink;
uniform float uWide, uGrin;
#endif

#if defined(TURNED) || defined(WHOLE)
uniform vec4 uIris[2]; // x, y, spacing, direction
uniform vec4 uLids[2]; // left, right, top, bottom
uniform vec2 uSquash;  // an eye seen from the side is narrower
uniform vec3 uSkin;
uniform float uShut;
#endif

#ifdef SEATED
uniform sampler2D tInk, tFace;
uniform vec3 uAccent;
uniform vec2 uSole;
uniform vec4 uChinShade, uWatch;
uniform float uInk, uSweep;
#endif

${NOISE}

vec3 spiral(vec2 p, vec2 c, float gap, float dir) {
	vec2 q = p - c;
	float r = length(q) + .001, turn = atan(q.y, q.x) * dir / 6.2831853, a = r / gap;
	float f = abs(fract(a - turn - uSpin) - .5);
	float soft = clamp(fwidth(a) * 1.1, .02, .3);
	float s = mix(1., smoothstep(.255 + soft, .255 - soft, f), smoothstep(gap * .18, gap * .42, r));
	return mix(vec3(.985, .975, .985), vec3(1., .09, .36), s);
}

// how far this pixel is from the edge of the spiral, in pixels of the picture
float coil(vec2 p, vec2 c, float gap, float dir) {
	vec2 q = p - c;
	float r = length(q) + .001;
	return mix(8., abs(abs(fract(r / gap - atan(q.y, q.x) * dir / 6.2831853 - uSpin) - .5) - .255) * gap, smoothstep(gap * .1, gap * .3, r));
}

// the maps hold the distance to the nearest line, up to 8 pixels
// (where his arm bends, vUv jumps: without a limit the smallest mipmap would show up there as dashes)
float lod;
float lines(sampler2D map) { return textureLod(map, vUv, lod).r * 8.; }

void main() {
	float finished = uWhole;
	#ifdef WHOLE
	finished = 1.;
	#endif
	for (int i = 0; i < BOXES; i++) {
		vec4 b = uBoxes[i];
		if (gl_FragCoord.x > b.x && gl_FragCoord.x < b.z && gl_FragCoord.y > b.y && gl_FragCoord.y < b.w) finished = 1.;
	}

	vec4 picture = texture(tMap, vUv), relief = texture(tNormal, vUv);
	vec3 mask = texture(tMask, vUv).rgb;
	#ifdef HAND_ONLY
	// the waving hand is drawn a second time, over the head
	if (vUv.x < .635 || vUv.y > .52 || mask.r > .4) discard;
	#endif
	vec2 p = vUv * 1024.;
	vec3 c = picture.rgb;
	// his outline comes before the picture, so he can be drawn while that one loads
	float alpha = max(picture.a, texture(tShape, vUv).r * uSketch), eye = 0., screen = 0.;
	float scale = clamp(length(vec2(dFdx(p.x), dFdy(p.x))), .001, 5.);
	lod = clamp(log2(scale), 0., 1.5);
	float line = lines(tLines);
	float shutSkin = 0.; // the skin of a closed eye

#ifdef HEAD
	bool left = p.x < 520.;
	float dir = left ? 1. : -1.;
	vec4 wide4 = texture(tWide, vUv);
	float isWide = wide4.a * uWide;
	vec4 e0 = left ? uEye[0] : uEye[1], e1 = left ? uEye[2] : uEye[3];
	vec3 s0 = spiral(p, e0.xy + uGaze * 13., e0.z * uWarp, dir) * (1. - .2 * smoothstep(26., 0., p.y - 656.));
	vec3 s1 = spiral(p, e1.xy + uGaze * 15., e1.z * uWarp, dir) * (1. - .07 * smoothstep(40., 86., length(p - e1.xy)));
	c = mix(mix(c, s0, mask.r), mix(wide4.rgb, s1, mask.g), isWide);
	eye = mix(mask.r, mask.g, isWide);
	float closedLine = lines(tClosedLines), wideLine = lines(tWideLines), grinLine = lines(tGrinLines);
	if (isWide > .5) line = min(wideLine, mask.g > .5 ? coil(p, e1.xy + uGaze * 15., e1.z * uWarp, dir) : 8.);
	else if (mask.r > .5) line = min(line, coil(p, e0.xy + uGaze * 13., e0.z * uWarp, dir));

	float blink = left ? uBlink.x : uBlink.y;
	if (blink > .001 && uWide < .5) {
		vec4 closed = texture(tClosed, vUv);
		vec2 k = vec2(left ? 384. : 666., 676.);
		float x = (p.x - k.x) / 104.;
		float bottom = k.y + 74. * sqrt(max(0., 1. - x * x));
		float lid = mix(mix(650., 646., x * x), bottom, blink), shut = smoothstep(.9, 1., blink);
		float over = closed.a * step(abs(x), 1.12) * max(smoothstep(1.2, -1.2, p.y - lid), shut);
		float lash = smoothstep(7.5, 5., abs(p.y - lid)) * step(abs(x), .96) * (1. - shut) * smoothstep(0., .06, blink);
		c = mix(mix(c, closed.rgb, over), vec3(.075, .07, .08), lash);
		eye *= 1. - over;
		shutSkin = over * smoothstep(.25, .4, (closed.r - closed.b) / max(closed.r, .02));
		if (over > .5) line = closedLine;
		if (abs(x) < .96 && shut < .5) line = min(line, abs(p.y - lid));
	}
	vec4 grin = texture(tGrin, vUv);
	float grinning = grin.a * uGrin;
	c = mix(c, grin.rgb, grinning);
	eye *= 1. - grinning;
	shutSkin = max(shutSkin, grinning * smoothstep(.25, .4, (grin.r - grin.b) / max(grin.r, .02)) * smoothstep(800., 770., p.y));
	if (grinning > .5) line = grinLine;
#endif

#if defined(TURNED) || defined(WHOLE)
	if (mask.g > .004) {
		bool first = distance(p, uIris[0].xy) < distance(p, uIris[1].xy);
		vec4 iris = first ? uIris[0] : uIris[1], lids = first ? uLids[0] : uLids[1];
		vec2 squash = vec2(first ? uSquash.x : uSquash.y, 1.);
		#ifdef TURNED
		vec2 gaze = uGaze * vec2(9., 12.);
		#else
		vec2 gaze = uGaze * 6.;
		#endif
		vec3 s = spiral(p / squash, (iris.xy + gaze) / squash, iris.z * uWarp, iris.w) * (1. - .16 * smoothstep(12., 0., p.y - lids.z));
		c = mix(c, s, mask.g);
		eye = mask.g;
		if (mask.g > .5) line = min(line, coil(p / squash, (iris.xy + gaze) / squash, iris.z * uWarp, iris.w));
		if (uShut > .001) {
			float x = (p.x - (lids.x + lids.y) * .5) / max(1., (lids.y - lids.x) * .5);
			float lid = mix(lids.z - 4., lids.w + 3., uShut) - x * x * 8. * uShut;
			float over = smoothstep(1.2, -1.2, p.y - lid);
			c = mix(c, uSkin * (1. - .05 * uShut), over * mask.g);
			c = mix(c, vec3(.08, .07, .08), smoothstep(5., 3., abs(p.y - lid)) * mask.g);
			eye *= 1. - over;
			if (mask.g > .5) line = min(over > .5 ? 8. : line, abs(p.y - lid));
		}
	}
#endif

#ifdef SEATED
	// the watch face is drawn live, see watch.ts
	vec2 dial = (p - uWatch.xy) / uWatch.zw;
	screen = smoothstep(1., .95, length(dial));
	c = mix(c, texture(tFace, dial * .5 + .5).rgb, screen);
#endif

	float pen = clamp(.5 + uStroke * .5 - line / scale, 0., 1.) * smoothstep(7.8, 6.5, line);
	#ifdef DRAWN
	pen *= smoothstep(0., .02, uDraw * 1.03 - texture(tOrder, vUv).r);
	#endif
	if (alpha < .012 && pen < .012) discard;

	// the outlines, on paper that comes in once most of them are there
	float grain = (hash(floor(vUv * 980.) + .5) - .5) * .8 + (hash(floor(vUv * 520.) + 7.5) - .5) * .35;
	vec3 sketch = clamp(uPaper + grain * .06, 0., 1.);
	#ifdef SEATED
	sketch = mix(sketch, uTee, mask.r * uFlat);
	sketch = mix(sketch, uPen, screen * smoothstep(.3, .7, dot(c, vec3(.4))));
	sketch = mix(sketch, uAccent, mask.g * smoothstep(0., 60., uSole.x * 330. - (p.x - 150.)) + mask.b * smoothstep(0., 60., uSole.y * 330. - (p.x - 672.)));
	#endif
	#ifdef HEAD
	float sheet = max(alpha * smoothstep(.3, .5, uDraw), pen);
	#else
	float sheet = max(alpha * smoothstep(.55, .95, uDraw), pen);
	#endif
	vec4 drawn = vec4(mix(sketch, uPen, pen) * sheet, sheet);
	if (finished < .001) {
		color = drawn * uFade;
		return;
	}

	vec3 n = vec3(relief.rg * 2. - 1., 0.);
	#ifdef HEAD
	// the relief is the one of his half-open eyes. Where they are closed it follows the curve of his face instead,
	// measured on the skin around them, or the edge of the old lid would show across the new one
	vec2 f = (p - vec2(525., 690.)) / vec2(250., 100.);
	n.xy = mix(n.xy, vec2(.02 + .142 * f.x + .118 * f.x * f.y + .703 * f.x * f.x * f.x, -.013 - .044 * f.x - .071 * f.y - .086 * f.x * f.x - .131 * f.y * f.y), shutSkin);
	#endif
	n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
	float lum = dot(c, vec3(.3, .59, .11));

#if defined(SEATED) || defined(WHOLE)
	// the tee is white in the pictures, so it can be any colour
	float shade = pow(clamp(lum / .92, 0., 1.08), 1.25);
	c = mix(c, uTee * shade + vec3(.1) * smoothstep(.86, 1.05, lum) * (1. - uTee.g), mask.r);
#endif

#ifdef SEATED
	// the words under his shoes fill with colour, left to right
	vec3 lit = uAccent * (.8 + 1.3 * lum) + vec3(0., .03, .05);
	c = mix(c, lit, mask.g * smoothstep(0., 60., uSole.x * 330. - (p.x - 150.)));
	c = mix(c, lit, mask.b * smoothstep(0., 60., uSole.y * 330. - (p.x - 672.)));
	float ink = texture(tInk, vUv).r;
	if (ink > .02 && uInk > .001) {
		float run = smoothstep(.16, 0., abs(fract(uSweep - p.y * .0042) - .5) - .18);
		c = mix(c, uAccent * 1.05 + vec3(0., .04, .06), ink * uInk * (.35 + .65 * run));
	}
	// the shadow of his head on his chest
	vec2 q = (p - uChinShade.xy) / uChinShade.zw;
	float s = exp(-dot(q, q) * 1.6);
	s = clamp(s + grain * s * (1. - s), 0., 1.);
	#ifdef WATCH
	float hand = smoothstep(.12, .3, picture.r - picture.b);
	#else
	float hand = 0.;
	#endif
	c *= 1. - s * vec3(.4, .42, .4) * (1. - screen) * (1. - .78 * hand);
#endif

	// a soft light that follows the pointer, broken up by grain where it fades
	float matte = 1. - max(screen, eye * .85);
	float key = dot(n.xy, uLight) + grain * .26 * matte;
	c *= 1. + matte * (max(key, -.45) * .23 + .035);
	c += matte * max(key, 0.) * max(key, 0.) * vec3(.085, .08, .1) * (1. - lum);
	c *= 1. - matte * .05 * pow(1. - n.z, 1.6) * (1. - uNight);

	// lights off changes the room, never his skin: only clothes and hair lose a touch and catch a rim of light
	float warm = max(c.r, .02);
	float skin = smoothstep(.05, .14, (c.g - c.b) / warm) * smoothstep(.16, .3, (c.r - c.b) / warm) * smoothstep(.12, .25, c.r);
	vec3 night = c * mix(vec3(.93, .92, .94) * (1. - .12 * smoothstep(0., -.8, n.y - n.x * .4)), vec3(1.), skin);
	vec2 side = normalize(n.xy + 1e-4);
	float cool = pow(1. - n.z, 1.15) * smoothstep(-.05, .75, dot(side, normalize(vec2(-.75, .62))));
	float pink = pow(1. - n.z, 1.3) * smoothstep(.1, .9, dot(side, normalize(vec2(.9, .1))));
	night += matte * (1. - skin * .92) * (cool * vec3(.34, .36, .5) + pink * vec3(.3, .066, .154)) * (.8 + grain * .7);
	c = mix(c, mix(night, c, max(screen, eye * .62)), uNight);

	c += grain * (.036 + .034 * (1. - lum)) * (1. - screen * .9) * (1. - eye * .4);
	// a colour brighter than its own alpha wraps around to its opposite in some browsers
	color = mix(drawn, vec4(clamp(c, 0., 1.) * alpha, alpha), finished) * uFade;
}`;

/** One triangle, big enough to cover the canvas. */
export const BACKDROP_VERTEX = /* glsl */ `void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

/**
 * The floor of the home page: the shadow he sits in, and rings that light up the squares of the
 * checkerboard as they run outwards. The squares themselves are plain CSS, see Home.svelte.
 */
export const BACKDROP_FRAGMENT = /* glsl */ `
out vec4 color;
uniform vec2 uSize, uCentre;
uniform float uDpr, uCell, uNight, uShadow;
uniform vec4 uGround;
uniform vec4 uFeet;  // left x, y, right x, width
uniform vec3 uHue, uPulse;
uniform vec2 uDisco; // how much, and the beat it is at

const vec3 LAMPS[5] = vec3[5](vec3(.545, .302, 1.), vec3(1., .184, .427), vec3(.122, .878, .31), vec3(.949, .361, 0.), vec3(.039, .486, 1.));

${NOISE}

float blob(vec2 p, vec2 c, vec2 r) {
	vec2 q = (p - c) / r;
	return exp(-dot(q, q) * 2.2);
}

void main() {
	vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
	float grain = hash(floor(px * 1.05) + 3.5) - .5;

	vec2 cell = floor(px / uCell);
	float dark = mod(cell.x + cell.y, 2.) < .5 ? 1. : 0.;
	float far = length((cell + .5) * uCell - uCentre);
	float lit = dark * uPulse.x * exp(-pow((far - uPulse.y) / 110., 2.)) * uPulse.z * mix(.3, .42, uNight);

	vec3 hue = uHue;
	if (uDisco.x > .001) {
		// half of the squares are on, and they all change on the beat
		float beat = floor(uDisco.y);
		hue = LAMPS[int(hash(cell + beat * 7.3 + .5) * 4.99)];
		lit = step(.5, hash(cell * 1.7 + beat * 3.1 + 9.)) * uDisco.x * mix(.8, .45, fract(uDisco.y));
	}

	float shadow = blob(px, uGround.xy, uGround.zw) * .5 + blob(px, uGround.xy + vec2(0., uGround.w * .12), uGround.zw * vec2(.72, .5)) * .45;
	vec2 shoe = vec2(uFeet.w * 1.1, uFeet.w * .17);
	shadow += (blob(px, uFeet.xy, shoe) + blob(px, uFeet.zy, shoe)) * .5;
	shadow = clamp(shadow, 0., 1.);
	shadow = clamp(shadow + grain * shadow * (1. - shadow), 0., 1.) * uShadow * mix(.3, .7, uNight);

	lit = clamp(lit, 0., 1.);
	color = vec4(hue * lit * (1. - shadow), lit + shadow - lit * shadow);
}`;
