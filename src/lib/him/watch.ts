import { ease } from './clock';
import { Picture } from './gl';
import { ACCENT } from './puppet';

const paris = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });

const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short' });

/** What he should be doing at that time, if it isn't work. */
export type Mood = 'late' | 'lunch' | 'weekend' | null;

/** The time where he lives, whatever the visitor's clock says. */
export function timeThere(now = new Date()) {
	const parts = Object.fromEntries(paris.formatToParts(now).map((p) => [p.type, Number(p.value)]));
	const text = [parts.hour, parts.minute].map((n) => String(n).padStart(2, '0')).join(':');
	const { hour, minute } = parts;
	const day = weekday.format(now);
	const off = day === 'Sat' || day === 'Sun' || (day === 'Fri' && hour >= 18);
	const mood: Mood = hour < 6 ? 'late' : off ? 'weekend' : hour === 12 ? 'lunch' : null;
	return { hour, minute, text, mood };
}

/** The face of his watch, drawn on a small canvas that the shader wraps onto his wrist. */
export class Watch {
	readonly picture: Picture;
	#g: CanvasRenderingContext2D;

	constructor() {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 256;
		this.#g = canvas.getContext('2d')!;
		this.picture = new Picture(canvas);
	}

	draw(now = new Date()) {
		const g = this.#g;
		const { hour, minute } = timeThere(now);
		const second = now.getSeconds() + now.getMilliseconds() / 1000;
		const line = (angle: number, from: number, to: number, width: number, stroke: string) => {
			g.save();
			g.rotate(angle);
			g.strokeStyle = stroke;
			g.lineWidth = width;
			g.beginPath();
			g.moveTo(0, from);
			g.lineTo(0, to);
			g.stroke();
			g.restore();
		};

		g.setTransform(1, 0, 0, 1, 0, 0);
		g.fillStyle = '#0d0e0d';
		g.fillRect(0, 0, 256, 256);
		g.translate(128, 128);
		g.lineCap = 'round';
		for (let i = 0; i < 12; i++) {
			const quarter = i % 3 === 0;
			line((i * Math.PI) / 6, -106, quarter ? -88 : -96, quarter ? 9 : 6, quarter ? '#f3f5ef' : '#5b6057');
		}
		line((((hour % 12) + minute / 60) * Math.PI) / 6, 0, -54, 15, '#ffffff');
		line(((minute + second / 60) * Math.PI) / 30, 0, -84, 11, '#ffffff');
		// the second hand ticks, and overshoots a hair on every tick
		const tick = Math.floor(second) - 1 + ease.back(Math.min(1, (second % 1) * 5));
		line((tick * Math.PI) / 30, 20, -92, 5, ACCENT);
		g.fillStyle = ACCENT;
		g.beginPath();
		g.arc(0, 0, 11, 0, 7);
		g.fill();
		this.picture.fresh = true;
	}
}
