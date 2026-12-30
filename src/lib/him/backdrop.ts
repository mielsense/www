import { color, Vec, type Painter, type Sheet } from './gl';
import { ACCENT } from './puppet';
import { BACKDROP_FRAGMENT, BACKDROP_VERTEX } from './shaders';

/** His shadow on the floor of the home page, and the squares that light up. */
export class Backdrop {
	readonly u = {
		uSize: { value: new Vec(1, 1) },
		uCentre: { value: new Vec() },
		uDpr: { value: 1 },
		uCell: { value: 60 },
		uNight: { value: 0 },
		uShadow: { value: 0 },
		uGround: { value: new Vec() },
		uFeet: { value: new Vec() },
		uHue: { value: color(ACCENT) },
		uPulse: { value: new Vec() },
		uDisco: { value: new Vec() }
	};
	readonly sheet: Sheet;

	constructor(painter: Painter) {
		this.sheet = painter.add({ vertex: BACKDROP_VERTEX, fragment: BACKDROP_FRAGMENT, uniforms: this.u, order: 0 });
	}

	/** A ring runs outwards over the checkerboard and lights up its squares. */
	ring(strength = 0.9, tint = 0.4, hue = ACCENT) {
		this.u.uHue.value.copy(color(hue));
		this.u.uPulse.value.set(strength, 0, tint);
	}

	/** The checkerboard as a dance floor. `beat` counts up, and the squares change on every whole one. */
	disco(amount: number, beat = 0) {
		this.u.uDisco.value.set(amount, beat);
	}

	step(dt: number, night: number) {
		const { uNight, uPulse } = this.u;
		uNight.value = night;
		uPulse.value.y += 1300 * dt;
		uPulse.value.x *= Math.exp(-2.1 * dt);
	}

	/** Without a ring there is only his shadow, so the rest of the canvas can be left alone. */
	clip() {
		const { uSize, uDpr, uGround, uPulse, uDisco } = this.u;
		const { y, w } = uGround.value;
		const [bottom, height] = [uSize.value.y - y - w * 2, w * 4];
		this.sheet.clip = uPulse.value.x > 0.004 || uDisco.value.x > 0 ? null : [0, Math.max(0, bottom * uDpr.value), uSize.value.x * uDpr.value, height * uDpr.value].map(Math.round) as Sheet['clip'];
	}
}
