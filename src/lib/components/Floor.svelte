<script lang="ts">
	import { stage } from '@/him/stage.svelte';

	/**
	 * A page of checkerboard, with one square that is the wrong colour. Press it and the floor is a dance floor
	 * for a while. The canvas for that has a single pixel per square and is scaled up, so it costs next to
	 * nothing. Fewer and fewer squares light up towards `quiet`, where the text is.
	 */
	let { quiet }: { quiet?: HTMLElement } = $props();

	// the same lamps as the ones on the home page, in shaders.ts
	const LAMPS = [
		[139, 77, 255],
		[255, 47, 109],
		[31, 224, 79],
		[242, 92, 0],
		[10, 124, 255]
	];
	/** seconds between two changes, two of his nods. A square changes once in that time, so nothing flashes */
	const BEAT = 1.006;
	const BEATS = 8;
	/** how many squares a change crosses in a second */
	const SPEED = 16;

	const clamp = (n: number) => Math.min(1, Math.max(0, n));
	const ease = (n: number) => n * n * (3 - 2 * n);
	const hash = (x: number, y: number, z: number) => {
		const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
		return n - Math.floor(n);
	};

	let floor: HTMLElement;
	let odd: HTMLElement;
	let canvas = $state<HTMLCanvasElement>();
	let dancing = $state(false);

	function press() {
		if (dancing) return;
		dancing = true;
		stage.him?.dance(BEATS * 2);
	}

	// the canvas is only there while it is lit
	$effect(() => {
		const pen = canvas?.getContext('2d');
		if (!canvas || !pen) return;
		const box = floor.getBoundingClientRect();
		const from = odd.getBoundingClientRect();
		const calm = (quiet ?? floor).getBoundingClientRect();
		const cell = from.width;
		const [columns, rows] = [Math.ceil(box.width / cell), Math.ceil(box.height / cell)];
		canvas.width = columns;
		canvas.height = rows;
		canvas.style.width = `${columns * cell}px`;

		const squares = Array.from({ length: columns * rows }, (_, i) => {
			const [x, y] = [i % columns, Math.floor(i / columns)];
			const [left, top] = [box.left + x * cell, box.top + y * cell];
			const gap = Math.hypot(Math.max(0, calm.left - left - cell, left - calm.right), Math.max(0, calm.top - top - cell, top - calm.bottom)) / cell;
			const busy = ease(clamp((gap + 0.25) / Math.min(5, columns / 4))) * 0.55;
			const lamp = (beat: number) => LAMPS[Math.floor(hash(x, y, beat) * LAMPS.length)];
			const on = (beat: number) => gap > 0 && beat > 0 && beat <= BEATS && hash(x + 9, y, beat * 3) < busy;
			return { delay: Math.hypot(left - from.left, top - from.top) / cell / SPEED, lamp, on };
		});
		const image = pen.createImageData(columns, rows);

		function paint(at: (delay: number) => number) {
			squares.forEach(({ delay, lamp, on }, i) => {
				const beats = Math.max(0, at(delay));
				const beat = Math.floor(beats);
				const turn = ease(clamp((beats - beat) * 4));
				const [was, is] = [on(beat), on(beat + 1)];
				const [a, b] = [lamp(beat), lamp(beat + 1)];
				// a square that comes on has its colour from the start, and one that goes off keeps it
				const mix = was && is ? turn : Number(is);
				for (let c = 0; c < 3; c++) image.data[i * 4 + c] = a[c] + (b[c] - a[c]) * mix;
				image.data[i * 4 + 3] = 230 * (was && is ? 1 : was ? 1 - turn : is ? turn : 0);
			});
			pen!.putImageData(image, 0, 0);
		}

		const length = BEATS * BEAT + Math.max(...squares.map((s) => s.delay)) + 0.3;
		const end = setTimeout(() => (dancing = false), length * 1000);
		let frame = 0;
		// every change starts at the odd square and runs outwards. With less motion it is a single picture
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) paint(() => 3.9);
		else {
			const started = performance.now();
			const tick = (now: number) => {
				paint((delay) => ((now - started) / 1000 - delay) / BEAT);
				frame = requestAnimationFrame(tick);
			};
			frame = requestAnimationFrame(tick);
		}
		return () => {
			cancelAnimationFrame(frame);
			clearTimeout(end);
		};
	});
</script>

<svelte:window onresize={() => (dancing = false)} />

<div class="floor" aria-hidden="true" bind:this={floor}>
	<!-- a secret for who looks closely, so nothing announces it -->
	<!-- svelte-ignore a11y_consider_explicit_label -->
	<button tabindex="-1" data-sound="open" onclick={press} bind:this={odd}></button>
	{#if dancing}<canvas bind:this={canvas}></canvas>{/if}
</div>

<style>
	.floor {
		--cell: 44px;
		position: absolute;
		inset: 0;
		z-index: -1;
		overflow: clip;
		background: repeating-conic-gradient(var(--color-board) 0 25%, var(--color-square) 0 50%) 0 0 / calc(var(--cell) * 2) calc(var(--cell) * 2);
		pointer-events: none;
	}
	/* white where it should be grey */
	button {
		position: absolute;
		top: calc(var(--cell) * 4);
		left: 0;
		width: var(--cell);
		height: var(--cell);
		background: var(--color-board);
		cursor: pointer;
		pointer-events: auto;
	}
	@media (width >= 960px) {
		.floor {
			--cell: 60px;
		}
		button {
			top: calc(var(--cell) * 8);
			left: calc(var(--cell) * 4);
		}
	}
	/* the grain goes over the lamps too */
	.floor::after {
		position: absolute;
		inset: 0;
		background: var(--grain);
		content: '';
	}
	canvas {
		position: relative;
		display: block;
		max-width: none;
		image-rendering: pixelated;
	}
</style>
