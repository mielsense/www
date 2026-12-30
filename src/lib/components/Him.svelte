<script lang="ts">
	import { browser, dev } from '$app/environment';
	import Boxes from '@/components/Boxes.svelte';
	import { copy, type Lang } from '@/copy';
	import { listen } from '@/him/eggs';
	import { stage } from '@/him/stage.svelte';
	import { sounds } from '@/sound.svelte';
	import { theme } from '@/theme.svelte';

	/**
	 * His canvas, mounted once for the whole site so he can jump from one page to the next.
	 * His code and his pictures load after the page is up.
	 */
	let { lang }: { lang: Lang } = $props();

	// asked for right away, used once there is a canvas
	const code = browser ? import('@/him/him') : null;

	function mount(canvas: HTMLCanvasElement) {
		let stop = start(canvas);
		// a phone short on memory takes the graphics card away, and gives it back later
		const lost = (e: Event) => (e.preventDefault(), stop());
		const back = () => (stop = start(canvas));
		canvas.addEventListener('webglcontextlost', lost);
		canvas.addEventListener('webglcontextrestored', back);
		return () => {
			canvas.removeEventListener('webglcontextlost', lost);
			canvas.removeEventListener('webglcontextrestored', back);
			stop();
		};
	}

	function start(canvas: HTMLCanvasElement) {
		let gone = false;
		let deaf: (() => void) | undefined;
		code!
			.then(({ Him }) => {
				if (gone) return;
				const him = new Him(canvas);
				him.onStar = () => theme.toggle();
				him.setDark(document.documentElement.classList.contains('dark'), true);
				stage.him = him;
				if (dev) Object.assign(window, { him, stage, sounds });
				if (stage.target) him.show(stage.target).catch(miss);
				him.start();
				deaf = listen(him);
			})
			.catch(miss);
		return () => {
			gone = true;
			deaf?.();
			stage.him?.dispose();
			stage.him = null;
			stage.ready = stage.here = false;
		};
	}

	/** No WebGL, or no pictures: the page works without him, and shows a picture of him instead. */
	function miss(error: unknown) {
		console.warn(error);
		stage.him?.dispose();
		stage.him = null;
		stage.missing = true;
		stage.open();
	}

	$effect(() => stage.him?.setDark(theme.dark));
</script>

<!-- the tags on him are only there on the home page -->
<div class="around" role={stage.soles.length ? 'region' : undefined} aria-label={stage.soles.length ? copy[lang].shortcuts : undefined}>
	{#if stage.him}<Boxes {lang} layer="tint" />{/if}
	<canvas {@attach mount} data-ready={stage.ready ? '' : undefined} data-home="true" aria-hidden="true"></canvas>
	{#if stage.him}<Boxes {lang} layer="front" />{/if}
</div>
<p class="sr-only" role="status">{stage.copied ? copy[lang].tags.copied[0] : ''}</p>

<style>
	/* as big as the page, so he scrolls with it, and clipped, so he never makes it bigger */
	.around {
		position: absolute;
		inset: 0;
		z-index: 1;
		overflow: clip;
		pointer-events: none;
	}
	canvas {
		position: absolute;
		top: 0;
		left: 0;
		will-change: transform;
	}
	/* on the home page you can touch him */
	canvas[data-home='true'] {
		pointer-events: auto;
		touch-action: pan-y;
	}
</style>
