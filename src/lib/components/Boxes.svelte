<script lang="ts">
	import { copy, localize, type Lang } from '@/copy';
	import { SLOTS, type Box, type Corner } from '@/him/boxes';
	import { stage } from '@/him/stage.svelte';
	import { sounds } from '@/sound.svelte';

	/**
	 * The selections around him. him/boxes.ts moves them and tells the shader where they are, this is what
	 * they look like and how you grab them. `layer` is behind him for the tint, in front for the rest.
	 */
	let { lang, layer }: { lang: Lang; layer: 'tint' | 'front' } = $props();
	const t = $derived(copy[lang].tags);
	const says = $derived(stage.says === null ? '' : stage.says === 'stop' ? copy[lang].stop : copy[lang].dreams[stage.says % copy[lang].dreams.length]);

	let time = $state('');
	let held = $state<Box['name'] | null>(null);
	let size = $state('');

	const part = (name: Box['name'], kind: 'el' | 'tint') => (el: HTMLElement) => stage.him?.boxes.attach(name, kind, el);
	function arrow(el: HTMLElement) {
		if (stage.him) stage.him.boxes.cursor = el;
	}

	$effect(() => {
		if (stage.hot !== 'watch') return;
		let timer: ReturnType<typeof setInterval>;
		import('@/him/watch').then(({ timeThere }) => {
			const read = () => {
				const { text, mood } = timeThere();
				time = t.timeIs(text, mood);
			};
			read();
			timer = setInterval(read, 1000);
		});
		return () => clearInterval(timer);
	});

	const show = (what: 'watch' | 'sole0' | 'sole1' | null) => stage.him?.touch(what);
	const focused = (e: FocusEvent) => (e.currentTarget as HTMLElement).matches(':focus-visible');

	/** Grab one anywhere, or by a corner to resize it. Where there is none, you draw one. A press that doesn't move is still a click on him. */
	function grab(e: PointerEvent) {
		const boxes = stage.him?.boxes;
		if (layer !== 'front' || !boxes || e.button) return;
		const target = e.target as HTMLElement;
		const corner = target.dataset.corner === undefined ? undefined : (Number(target.dataset.corner) as Corner);
		// a finger scrolls the page, so there only the corners move
		if (corner === undefined && (e.pointerType === 'touch' || !target.closest('canvas, [data-sole]'))) return;
		const found = corner === undefined ? boxes.under(e.clientX, e.clientY) : boxes.get(target.closest<HTMLElement>('[data-box]')!.dataset.box as Box['name']);
		if (!found && !stage.him?.settled) return;
		let live = found!;
		let at = { x: e.clientX, y: e.clientY };
		const from = { x: at.x + scrollX, y: at.y + scrollY };
		let moving = false;
		const off = new AbortController();
		const { signal } = off;
		const move = (e: PointerEvent) => {
			const [dx, dy] = [e.clientX - at.x, e.clientY - at.y];
			if (!moving && Math.hypot(dx, dy) < 5) return;
			if (!moving) {
				moving = true;
				live ??= boxes.start();
				held = live.box.name;
				boxes.hold(live);
				sounds.play('grab');
				document.documentElement.classList.add(found ? 'dragging' : 'drawing');
			}
			at = { x: e.clientX, y: e.clientY };
			if (found) boxes.drag(live, dx, dy, corner);
			else boxes.stretch(live, from, { x: at.x + scrollX, y: at.y + scrollY });
			size = `${live.el?.offsetWidth} × ${live.el?.offsetHeight}`;
		};
		const drop = () => {
			off.abort();
			if (!moving) return;
			// the click that ends a drag is not a click
			addEventListener('click', (e) => (e.preventDefault(), e.stopPropagation()), { capture: true, once: true, signal: AbortSignal.timeout(60) });
			document.documentElement.classList.remove('dragging', 'drawing');
			held = null;
			sounds.play('drop');
			const { offsetWidth: w = 0, offsetHeight: h = 0 } = live.el ?? {};
			// too small to grab again, so it was a slip
			if (!found && Math.min(w, h) < 24) boxes.erase(live, stage.him!.tween);
			else if (!found) stage.did('draw');
			else if (corner !== undefined) stage.did('resize');
			setTimeout(() => boxes.hold(null));
		};
		addEventListener('pointermove', move, { signal });
		addEventListener('pointerup', drop, { signal });
		addEventListener('pointercancel', drop, { signal });
	}
</script>

<svelte:window onpointerdown={grab} />

{#each SLOTS as { name, color, ink = '#fff' } (name)}
	{#if layer === 'tint'}
		<div class="tint" style:--c={color} {@attach part(name, 'tint')}></div>
	{:else}
		<div class={['box', name, { held: held === name }]} style:--c={color} style:--ink={ink} data-box={name} data-open="false" {@attach part(name, 'el')}>
			{#each [0, 1, 2, 3] as corner (corner)}<i data-corner={corner}></i>{/each}
			<!-- a shortcut for the Delete key, and as playful, so the keyboard and screen readers can do without -->
			<button
				type="button"
				class="bin"
				data-bin
				data-sound="none"
				tabindex="-1"
				aria-hidden="true"
				hidden={held === name || (name === 'watch' && stage.hot === 'watch')}
				onpointerenter={() => sounds.note(1)}
				onclick={() => stage.him?.erase(name)}
				><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"
					><g class="lid"><path d="M2.750 4.250h10.500M6 4V2.750h4V4" /></g><path d="M4 6.500l.5 6.750h7l.5-6.750M6.900 8.500v2.750M9.100 8.500v2.750" /></svg
				></button
			>
			{#if held === name}
				<span class="tag size">{size}</span>
			{:else if name === 'eyes' && says}
				<span class="tag says" aria-hidden="true">{says}</span>
			{:else if name === 'watch'}
				<button
					type="button"
					class="tag"
					data-sound="none"
					onpointerenter={() => show('watch')}
					onpointerleave={() => show(null)}
					onclick={() => show('watch')}
					onfocus={(e) => focused(e) && show('watch')}
					onblur={() => show(null)}>{stage.hot === 'watch' && time ? time : t.time}</button
				>
			{:else if name === 'work'}
				<a
					class="tag"
					data-sound="open"
					href={localize('/projects', lang)}
					onpointerenter={() => show('sole0')}
					onpointerleave={() => show(null)}
					onfocus={(e) => focused(e) && show('sole0')}
					onblur={() => show(null)}>{t.work}</a
				>
			{:else if name === 'hello'}
				<button
					type="button"
					class="tag"
					data-sound="none"
					onpointerenter={() => show('sole1')}
					onpointerleave={() => show(null)}
					onclick={() => stage.hello()}
					onfocus={(e) => focused(e) && show('sole1')}
					onblur={() => show(null)}>{stage.copied ? t.copied[Math.min(stage.copies, t.copied.length) - 1] : t.hello}</button
				>
			{/if}
		</div>
	{/if}
{/each}
{#if layer === 'front'}
	<div class="cursor" {@attach arrow} aria-hidden="true">
		<svg viewBox="0 0 24 24" width="28" height="28"><path d="M3 3l6.600 17.200 2.700-7.100 7.200-2.600z" fill="currentColor" stroke="#fff" stroke-width="1.600" stroke-linejoin="round" /></svg>
		{#if stage.chat}<span class="chat"><b>{copy[lang].chat[stage.chat]}</b></span>{/if}
	</div>
{/if}

<style>
	.tint,
	.box,
	.cursor {
		position: absolute;
		top: 0;
		left: 0;
		visibility: hidden;
		pointer-events: none;
		will-change: transform;
	}
	.tint {
		background: color-mix(in srgb, var(--c) 8%, transparent);
	}
	:global(.dark) .tint {
		background: color-mix(in srgb, var(--c) 16%, transparent);
	}
	.box {
		z-index: 1;
		box-shadow: inset 0 0 0 1.500px var(--c);
	}
	.held {
		z-index: 2;
	}
	i {
		position: absolute;
		width: 9px;
		height: 9px;
		border: 1.500px solid var(--c);
		border-radius: 1px;
		background: #fff;
		pointer-events: auto;
		cursor: nwse-resize;
		touch-action: none;
	}
	/* easier to grab than it looks */
	i::before {
		position: absolute;
		inset: -9px;
		content: '';
	}
	i:nth-of-type(odd) {
		left: -4px;
	}
	i:nth-of-type(even) {
		right: -4px;
	}
	i:nth-of-type(-n + 2) {
		top: -4px;
	}
	i:nth-of-type(n + 3) {
		bottom: -4px;
	}
	i:nth-of-type(2),
	i:nth-of-type(3) {
		cursor: nesw-resize;
	}
	/* inside the corner, so the pointer never has to leave the selection to reach it */
	.bin {
		position: absolute;
		top: 8px;
		right: 8px;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border-radius: 4px;
		background: var(--c);
		color: var(--ink);
		cursor: pointer;
		visibility: hidden;
		opacity: 0;
		scale: 0.6;
		transition:
			scale var(--time-move) var(--ease-pop),
			opacity var(--time-fade),
			visibility 0s var(--time-fade);
	}
	.bin[hidden] {
		display: none;
	}
	.bin::before {
		position: absolute;
		inset: -6px;
		content: '';
	}
	@media (hover: hover) {
		.box:global([data-near][data-open="true"]) .bin {
			pointer-events: auto;
			visibility: visible;
			opacity: 1;
			scale: 1;
			transition-delay: 0s;
		}
	}
	.bin:active {
		scale: 0.94 !important;
	}
	.lid {
		transform-origin: 13px 4.250px;
		transition: rotate var(--time-move) var(--ease-pop);
	}
	.bin:hover .lid,
	.box:global([data-near="look"]) .lid {
		rotate: 16deg;
	}
	.box:global([data-near="look"]) .bin {
		animation: look 0.7s var(--ease-in-out) infinite alternate;
	}
	@keyframes look {
		to {
			scale: 1.3;
		}
	}
	.tag {
		position: absolute;
		display: flex;
		align-items: center;
		height: 26px;
		padding: 0 9px;
		border-radius: 4px;
		background: var(--c);
		color: var(--ink);
		font-size: 16px;
		font-weight: 500;
		line-height: 20px;
		letter-spacing: -0.008em;
		white-space: nowrap;
		cursor: pointer;
		pointer-events: auto;
		opacity: 0;
		scale: 0.6;
	}
	/* a finger needs more than the tag shows */
	.tag::before {
		position: absolute;
		inset: -9px 0;
		content: '';
	}
	.box:global([data-open="true"]) .tag {
		opacity: 1;
		scale: 1;
		transition:
			scale var(--time-pop) var(--ease-pop),
			opacity var(--time-fade);
	}
	.watch .tag:not(.size) {
		top: -34px;
		left: 0;
		translate: var(--x) var(--y);
		transform-origin: 0 100%;
		font-variant-numeric: tabular-nums;
	}
	.work .tag {
		top: calc(100% + 8px);
		left: 0;
		transform-origin: 0 0;
	}
	.hello .tag {
		top: calc(100% + 8px);
		right: 0;
		transform-origin: 100% 0;
	}
	.box .size {
		top: calc(100% + 8px);
		right: auto;
		bottom: auto;
		left: 50%;
		translate: -50% 0;
		pointer-events: none;
		font-size: 14px;
		font-variant-numeric: tabular-nums;
		transition: none;
	}
	/* he talks over his hair, where there is only the drawing */
	.box .says {
		right: 0;
		bottom: calc(100% + 8px);
		pointer-events: none;
		transform-origin: 100% 100%;
		animation: say var(--time-pop) var(--ease-pop) both;
	}
	/* on a phone there is no room to the left of it */
	@media (width < 960px) {
		.box .says {
			right: 50%;
			translate: 50% 0;
			transform-origin: 50% 100%;
		}
	}
	/* the arrow talks the way people do in a design file */
	.chat {
		position: absolute;
		top: 24px;
		left: 20px;
		padding: 5px 12px 5px 11px;
		border-radius: 3px 15px 15px;
		background: currentColor;
		font-size: 16px;
		font-weight: 500;
		line-height: 20px;
		letter-spacing: -0.008em;
		white-space: nowrap;
		transform-origin: 0 0;
		animation: say var(--time-pop) var(--ease-pop) both;
	}
	.chat b {
		color: var(--ink);
		font-weight: inherit;
	}
	@keyframes say {
		from {
			opacity: 0;
			scale: 0.6;
		}
	}
	.tag:active {
		scale: 0.97 !important;
		transition-duration: 0.1s !important;
	}
	.cursor {
		z-index: 3;
		color: #ff2f6d;
		transform-origin: 0 0;
		transition: color var(--time-fade);
	}
	:global(.drawing),
	:global(.drawing *) {
		cursor: crosshair !important;
		user-select: none;
		-webkit-user-select: none;
	}
	:global(.dragging),
	:global(.dragging *) {
		cursor: grabbing !important;
		user-select: none;
		-webkit-user-select: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.box:global([data-open="true"]) .tag {
			transition: none;
		}
		.bin,
		.lid {
			transition: none;
			animation: none !important;
		}
		.box .says,
		.chat {
			animation: none;
		}
	}
</style>
