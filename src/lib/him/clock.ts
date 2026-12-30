export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export const ease = {
	in: (x: number) => x * x * x,
	out: (x: number) => 1 - (1 - x) ** 4,
	inOut: (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2),
	/** overshoots a little, then settles */
	back: (x: number) => 1 + 2.9 * (x - 1) ** 3 + 1.9 * (x - 1) ** 2
};

type Job = { start: number; duration: number; run: (k: number) => void; curve: (x: number) => number; done: () => void };

/** One clock for everything he does. It only moves when it is told to, so any moment can be replayed exactly. */
export class Clock {
	t = 0;
	#jobs = new Set<Job>();

	get idle() {
		return this.#jobs.size === 0;
	}

	tween(duration: number, run: (k: number) => void, curve = ease.out, delay = 0) {
		return new Promise<void>((done) => this.#jobs.add({ start: this.t + delay, duration, run, curve, done }));
	}

	wait(seconds: number) {
		return this.tween(seconds, () => {});
	}

	step(dt: number) {
		this.t += dt;
		for (const job of [...this.#jobs]) {
			if (this.t < job.start) continue;
			const k = job.duration ? Math.min(1, (this.t - job.start) / job.duration) : 1;
			job.run(job.curve(k));
			if (k < 1) continue;
			this.#jobs.delete(job);
			job.done();
		}
	}
}

export class Spring {
	v: number;
	to: number;
	vel = 0;

	constructor(
		value = 0,
		public stiffness = 170,
		public damping = 20
	) {
		this.v = this.to = value;
	}

	set(value: number) {
		this.v = this.to = value;
		this.vel = 0;
	}

	step(dt: number) {
		this.vel += ((this.to - this.v) * this.stiffness - this.vel * this.damping) * dt;
		this.v += this.vel * dt;
		return this.v;
	}
}
