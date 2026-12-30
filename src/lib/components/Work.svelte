<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { Camera, type Rect } from '@/camera';
	import Foot from '@/components/Foot.svelte';
	import Icon from '@/components/Icon.svelte';
	import Shots from '@/components/Shots.svelte';
	import him from '@/assets/him.webp';
	import { copy, localize, type Lang } from '@/copy';
	import { byId, heightOf, projects, WIDTH, type Project, type ProjectId } from '@/data/projects';
	import { stage } from '@/him/stage.svelte';
	import { sounds } from '@/sound.svelte';

	/**
	 * Everything I built on one canvas, with its index on the left. The page of a project is the same canvas,
	 * seen from closer. Phones get the index and the screens in one column instead.
	 */
	let { lang, id }: { lang: Lang; id?: ProjectId } = $props();
	const t = $derived(copy[lang]);
	const open = $derived(id ? byId[id] : undefined);

	const rectOf = (p: Project): Rect => ({ x: p.at[0], y: p.at[1], w: p.at[2], h: (heightOf(p) * p.at[2]) / WIDTH });
	const world: Rect = { x: -180, y: 60, w: 1640, h: 860 };
	/** what you see first */
	const start: Rect = { x: 0, y: 0, w: 1048, h: 900 };
	/** two squares of the checkerboard, before any zoom. It repeats after that */
	const PAIR = 120;

	let seat: HTMLElement;
	let sheet: HTMLElement;
	let checks: HTMLElement;
	let layer: HTMLElement;
	let frame: HTMLElement;
	const labels = {} as Record<ProjectId, HTMLElement>;

	let over = $state<ProjectId | null>(null);
	let percent = $state(100);
	let there = $state(false);
	/** what it says when you want to go past the end */
	let limit = $state<'near' | 'far' | null>(null);
	let limiting: ReturnType<typeof setTimeout> | undefined;
	let camera: Camera | null = null;
	/** the zoom the checkerboard was last painted for */
	let checked = 0;

	const label = (id: ProjectId) => (el: HTMLElement) => void (labels[id] = el);

	/** Moves the canvas, then what lies on it but keeps its own size: the names and the selection. */
	function draw() {
		if (!camera) return;
		const { z } = camera.view;
		const o = camera.place(0, 0);
		layer.style.transform = `translate(${o.x}px, ${o.y}px) scale(${z})`;
		layer.style.willChange = camera.moving ? 'transform' : 'auto';
		// the checkerboard has no end: it only ever slides by less than it takes to repeat, and is only painted again to zoom
		const pair = PAIR * z;
		const slide = (at: number) => ((at % pair) + pair) % pair;
		checks.style.transform = `translate(${slide(o.x)}px, ${slide(o.y)}px)`;
		if (z !== checked) checks.style.backgroundSize = `${pair}px ${pair}px`;
		checked = z;
		for (const p of projects) {
			const at = camera.place(p.at[0], p.at[1]);
			labels[p.id].style.transform = `translate(${at.x}px, ${at.y}px)`;
		}
		const now = Math.round(z * 100);
		if (now !== percent) percent = now;
		select();
	}

	function select() {
		const show = over && over !== id ? byId[over] : null;
		frame.style.visibility = show && camera ? 'visible' : 'hidden';
		if (!show || !camera) return;
		const r = rectOf(show);
		const [a, b] = [camera.place(r.x, r.y), camera.place(r.x + r.w, r.y + r.h)];
		frame.style.transform = `translate(${a.x - 6}px, ${a.y - 6}px)`;
		frame.style.width = `${b.x - a.x + 12}px`;
		frame.style.height = `${b.y - a.y + 12}px`;
	}
	$effect(() => {
		void [over, id];
		select();
	});

	const target = (p?: Project) => {
		if (!p) return camera!.fit(start, { x: 0, y: 0 });
		// room for its name above it
		const r = rectOf(p);
		const { w, h } = camera!.size;
		const view = camera!.fit(r, { x: w * 0.08, y: Math.max(60, h * 0.065) });
		return { ...view, y: view.y - 13 / view.z };
	};

	function mount(el: HTMLElement) {
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const cam = new Camera(world, still, draw);
		camera = cam;
		const resize = new ResizeObserver(() => {
			const { clientWidth: w, clientHeight: h } = el;
			if (!w) return;
			cam.size = { w, h };
			const to = target(open);
			if (there) return cam.jump(to);
			// it comes a little closer as it appears
			cam.jump({ ...to, z: to.z * (still ? 1 : 0.9) });
			if (!still) cam.fly(to);
			there = true;
		});
		resize.observe(el);
		const wheel = (e: WheelEvent) => {
			e.preventDefault();
			const unit = e.deltaMode ? 16 : 1;
			const box = el.getBoundingClientRect();
			// a pinch on a trackpad arrives as a wheel with ctrl
			if (e.ctrlKey || e.metaKey) {
				const by = Math.exp(-e.deltaY * unit * (Math.abs(e.deltaY) > 40 ? 0.002 : 0.01));
				bump(by);
				cam.zoom(by, e.clientX - box.left, e.clientY - box.top);
			} else cam.drag(-(e.shiftKey ? e.deltaY : e.deltaX) * unit, -(e.shiftKey ? 0 : e.deltaY) * unit);
		};
		el.addEventListener('wheel', wheel, { passive: false });
		return () => {
			el.removeEventListener('wheel', wheel);
			resize.disconnect();
			cam.stop();
			camera = null;
		};
	}

	// fingers and mouse: one drags, two zoom
	const down = new Map<number, { x: number; y: number }>();
	let travelled = 0;
	let speed = { x: 0, y: 0, at: 0 };
	let grabbing = $state(false);

	function press(e: PointerEvent) {
		if (!down.size) travelled = 0;
		if (e.button || (e.target as Element).closest('.zoom')) return;
		down.set(e.pointerId, { x: e.clientX, y: e.clientY });
		speed = { x: 0, y: 0, at: e.timeStamp };
	}
	function move(e: PointerEvent) {
		const at = down.get(e.pointerId);
		if (!at || !camera) return;
		const [dx, dy] = [e.clientX - at.x, e.clientY - at.y];
		travelled += Math.hypot(dx, dy);
		if (travelled < 5) return;
		if (!grabbing) {
			grabbing = true;
			sheet.setPointerCapture(e.pointerId);
		}
		if (down.size === 2) {
			const other = [...down].find(([id]) => id !== e.pointerId)![1];
			const box = sheet.getBoundingClientRect();
			const before = Math.hypot(at.x - other.x, at.y - other.y);
			const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
			camera.zoom(after / Math.max(1, before), (e.clientX + other.x) / 2 - box.left, (e.clientY + other.y) / 2 - box.top);
			camera.drag(dx / 2, dy / 2);
		} else camera.drag(dx, dy);
		const dt = Math.max(1, e.timeStamp - speed.at) / 1000;
		speed = { x: speed.x * 0.6 + (dx / dt) * 0.4, y: speed.y * 0.6 + (dy / dt) * 0.4, at: e.timeStamp };
		down.set(e.pointerId, { x: e.clientX, y: e.clientY });
	}
	function lift(e: PointerEvent) {
		if (!down.delete(e.pointerId) || down.size) return;
		if (grabbing && e.timeStamp - speed.at < 60) camera?.throw(speed.x, speed.y);
		// the click comes right after, and must still know it was a drag
		setTimeout(() => (grabbing = false));
	}
	function click(e: MouseEvent) {
		// a click from the keyboard was never a drag
		if (travelled >= 5 && e.detail) {
			e.preventDefault();
			e.stopPropagation();
			return;
		}
		if ((e.target as Element).closest('a, button')) return;
		if (id) leave();
	}

	/** At either end, the number has something to say. */
	function bump(by: number) {
		const stuck = camera?.stuck(by);
		if (!stuck) return false;
		limit = stuck;
		clearTimeout(limiting);
		limiting = setTimeout(() => (limit = null), 1400);
		return true;
	}

	/** The closer you are, the higher it sounds. */
	function zoom(by: number) {
		if (!camera) return;
		if (bump(by)) return sounds.play('drop');
		camera.glide(by);
		sounds.play('grab', Math.round(Math.log2(camera.goal.z) * 3) - 2);
	}

	const home = $derived(localize('/projects', lang));
	const go = (p?: Project) => goto(p ? `${home}/${p.id}` : home, { noScroll: innerWidth >= 960, keepFocus: true });
	function leave() {
		sounds.play('close');
		go();
	}
	function key(e: KeyboardEvent) {
		if (!id || e.metaKey || e.ctrlKey || e.altKey) return;
		if (e.key === 'Escape') return leave();
		const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
		if (!step || innerWidth < 960) return;
		e.preventDefault();
		sounds.play('press');
		go(projects[(projects.findIndex((p) => p.id === id) + step + projects.length) % projects.length]);
	}

	const hover = (to: ProjectId | null) => (e: PointerEvent) => {
		if (e.pointerType === 'touch' || grabbing) return;
		if (to && to !== over) sounds.note(projects.findIndex((p) => p.id === to));
		over = to;
	};

	afterNavigate(({ type }) => {
		stage.show({ kind: 'seat', el: seat, tee: open?.color });
		if (there) camera?.fly(target(open));
		// on a phone the page of a project is its part of the list
		else if (open && type !== 'popstate') document.getElementById(open.id)?.scrollIntoView();
	});
</script>

<svelte:window onkeydown={key} />

<main>
	<div class="side">
		<h1 class="reveal">{t.work.title[0]} <span>{t.work.title[1]}</span></h1>
		<ol class="reveal" style:--delay="40ms">
			{#each projects as project (project.id)}
				<li class={{ open: project.id === id, over: project.id === over }}>
					<a
						class="name"
						href="{home}/{project.id}"
						aria-current={project.id === id ? 'page' : undefined}
						data-sveltekit-noscroll
						data-sveltekit-keepfocus
						data-sound="open"
						onpointerenter={hover(project.id)}
						onpointerleave={hover(null)}
						onfocus={(e) => e.currentTarget.matches(':focus-visible') && (over = project.id)}
						onblur={() => (over = null)}><span>{project.name}</span><span class="count" aria-hidden="true">{project.rows.flat().length}</span></a
					>
					<div class="more" inert={project.id !== id}>
						<div>
							<p>{t.projects[project.id].line}</p>
							<a class="visit" href={project.href} target="_blank" rel="noreferrer" aria-label={t.work.visit(project.host)}>{project.host}<Icon name="out" /></a>
						</div>
					</div>
				</li>
			{/each}
		</ol>
		<a class="seat" bind:this={seat} href={localize('/', lang)} onpointerenter={(e) => e.pointerType !== 'touch' && stage.him?.greet(true)} onpointerleave={() => stage.him?.greet(false)} data-sound="close">{#if stage.missing}<img src={him} alt="" />{/if}<span class={['back', { here: stage.here || stage.missing }]}><Icon name="back" size={14} />{t.nav.home}</span></a>
		<Foot {lang} />
	</div>

	<!-- the canvas. Its links are the same as the ones in the index, so the keyboard only meets those -->
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div
		class={['sheet', { there, grabbing }]}
		bind:this={sheet}
		{@attach mount}
		onpointerdown={press}
		onpointermove={move}
		onpointerup={lift}
		onpointercancel={lift}
		onclickcapture={click}
		ondragstart={(e) => e.preventDefault()}
	>
		<div class="board"><div bind:this={checks}></div></div>
		<div class="layer" bind:this={layer}>
			{#each projects as project, i (project.id)}
				<a
					class="cluster"
					href="{home}/{project.id}"
					tabindex="-1"
					data-sveltekit-noscroll
					style:left="{project.at[0]}px"
					style:top="{project.at[1]}px"
					style:width="{project.at[2]}px"
					data-sound="open"
					onpointerenter={hover(project.id)}
					onpointerleave={hover(null)}><Shots {project} alt={t.projects[project.id].alt} eager={i < 4} /></a
				>
			{/each}
		</div>
		{#each projects as project (project.id)}
			<span class={['label', { lit: project.id === id || project.id === over }]} {@attach label(project.id)} aria-hidden="true"><span>{project.name}</span></span>
		{/each}
		<div class="frame" bind:this={frame} aria-hidden="true"><i></i><i></i><i></i><i></i></div>
		<div class="zoom">
			<button class="press" type="button" aria-label={t.work.out} data-sound="none" onclick={() => zoom(1 / 1.25)}><Icon name="minus" size={16} /></button>
			<button class="press percent" type="button" aria-label="{percent}%, {t.work.fit}" onclick={() => camera?.fly(target(open))}>{limit ? t.work[limit] : `${percent}%`}</button>
			<button class="press" type="button" aria-label={t.work.in} data-sound="none" onclick={() => zoom(1.25)}><Icon name="plus" size={16} /></button>
		</div>
	</div>

	<!-- phones -->
	<div class="stack">
		{#each projects as project (project.id)}
			{const { line, alt } = $derived(t.projects[project.id])}
			<section id={project.id}>
				<h2>{project.name}</h2>
				<p>{line}</p>
				<Shots {project} {alt} />
				<a class="visit" href={project.href} target="_blank" rel="noreferrer" aria-label={t.work.visit(project.host)}>{project.host}<Icon name="out" /></a>
			</section>
		{/each}
		<Foot {lang} />
	</div>
</main>
<noscript>
	<style>
		.sheet {
			display: none !important;
		}
		.stack {
			display: flex !important;
		}
	</style>
</noscript>

<style>
	/* sizes in the column follow its font size, 24px in a window of 1440 by 900 */
	main {
		font-size: 24px;
		font-weight: 500;
		letter-spacing: -0.014em;
	}
	.side {
		display: flex;
		flex-direction: column;
		padding: 28px 24px 0;
	}
	h1 {
		font-size: 1.833em;
		line-height: 1.182;
		letter-spacing: -0.03em;
	}
	h1 span {
		color: var(--color-quiet);
	}
	ol {
		display: flex;
		flex-direction: column;
		margin-top: 1.250em;
	}
	.name {
		position: relative;
		display: flex;
		justify-content: space-between;
		padding: 0.227em 0;
		color: var(--color-soft);
		font-size: 0.917em;
		line-height: 1.364;
	}
	.count {
		opacity: 0.75;
		font-variant-numeric: tabular-nums;
	}
	.open .name,
	.over .name,
	.name:hover {
		color: var(--color-ink);

		.count {
			opacity: 1;
		}
	}
	.more {
		display: none;
	}
	.visit {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		color: var(--color-ink);
	}
	.visit :global(svg) {
		transition: translate var(--time-pop) var(--ease-pop);
	}
	.visit:hover :global(svg) {
		translate: 2px -2px;
	}
	.sheet {
		display: none;
	}

	/* phones: him in the corner, the index, then every project under it */
	.seat {
		position: absolute;
		top: 18px;
		right: 20px;
		width: 74px;
		height: 95px;
	}
	.seat img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		object-position: bottom;
	}
	/* the same tag as on the selections of the home page */
	.back {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		display: flex;
		align-items: center;
		gap: 6px;
		height: 26px;
		padding: 0 9px 0 7px;
		border-radius: 4px;
		background: #0a7cff;
		color: #fff;
		font-size: 15px;
		line-height: 20px;
		letter-spacing: -0.008em;
		white-space: nowrap;
	}
	/* it comes once he sits there, out of his side */
	:global(.js) .back {
		transform-origin: 100% 0;
		transition:
			scale var(--time-pop) var(--ease-pop),
			opacity var(--time-fade);

		&:not(.here) {
			opacity: 0;
			scale: 0.6;
		}
	}
	.back :global(svg) {
		transition: translate var(--time-pop) var(--ease-pop);
	}
	.seat:hover .back :global(svg) {
		translate: -2px 0;
	}
	.seat:active .back.here {
		scale: 0.97;
	}
	.side > :global(footer) {
		order: 9;
		display: none;
	}
	.stack {
		display: flex;
		flex-direction: column;
		gap: 56px;
		padding: 64px 24px max(40px, env(safe-area-inset-bottom));
		font-size: 18px;
	}
	section {
		container-type: inline-size;
		scroll-margin-top: 24px;
		--gap: 6px;
		--round: 8px;
	}
	h2 {
		font-size: 24px;
		line-height: 32px;
		letter-spacing: -0.02em;
	}
	section p {
		margin: 4px 0 16px;
		color: var(--color-caption);
		line-height: 26px;
		text-wrap: pretty;
	}
	section .visit {
		height: 44px;
		margin-top: 6px;
	}

	@media (width < 960px) {
		/* below the tag */
		ol {
			margin-top: 3.300em;
		}
		.name:active {
			color: var(--color-ink);
		}
	}

	@media (width >= 960px) {
		main {
			display: flex;
			height: 100dvh;
			min-height: 540px;
			font-size: clamp(14.500px, min(1.667vw, 2.667vh), 34px);
		}
		.side {
			flex: none;
			width: clamp(300px, 27.200vw, 520px);
			padding: min(64px, 7.100vh, 4.450vw) 4.450vw;
		}
		h1 {
			white-space: nowrap;
		}
		ol {
			margin-top: 1.400em;
		}
		.more {
			display: grid;
			grid-template-rows: 0fr;
			opacity: 0;
			transition:
				grid-template-rows var(--time-move) var(--ease-out),
				opacity var(--time-fade);
		}
		.open .more {
			grid-template-rows: 1fr;
			opacity: 1;
		}
		.more > div {
			min-height: 0;
			overflow: hidden;
			color: var(--color-caption);
			font-size: max(15px, 0.667em);
			line-height: 1.438;
		}
		.more p {
			max-width: 15em;
			margin-top: 0.5em;
			text-wrap: balance;
		}
		.more .visit {
			margin: 0.500em 0 1.500em;
		}
		.seat {
			position: relative;
			top: auto;
			right: auto;
			order: 1;
			width: 4.830em;
			height: 6.170em;
			margin: auto 0 1.350em -0.250em;
		}
		.back {
			top: auto;
			right: auto;
			bottom: 0.500em;
			left: calc(100% + 14px);
			font-size: 16px;
			transform-origin: 0 50% !important;
		}
		.side > :global(footer) {
			display: flex;
		}
		.stack {
			display: none;
		}

		.sheet {
			position: relative;
			display: block;
			flex: 1;
			overflow: hidden;
			background: var(--color-board);
			cursor: grab;
			opacity: 0;
			touch-action: none;
			user-select: none;
			-webkit-user-select: none;
		}
		.sheet.there {
			opacity: 1;
			transition: opacity var(--time-move) var(--ease-out);
		}
		.grabbing,
		.grabbing * {
			cursor: grabbing !important;
		}
		.board,
		.board::after {
			position: absolute;
			inset: 0;
			overflow: hidden;
			pointer-events: none;
		}
		/* the grain stays still, as it does everywhere else */
		.board::after {
			background: var(--grain);
			content: '';
		}
		.board > div {
			position: absolute;
			/* as far out as it can slide: two squares at the closest zoom */
			inset: -360px 0 0 -360px;
			background: repeating-conic-gradient(var(--color-board) 0 25%, var(--color-square) 0 50%) 0 0 / 120px 120px;
			will-change: transform;
		}
		.layer {
			position: absolute;
			top: 0;
			left: 0;
			transform-origin: 0 0;
		}
		.cluster {
			position: absolute;
			display: block;
			container-type: inline-size;
			cursor: pointer;
		}
		.label {
			position: absolute;
			top: 0;
			left: 0;
			color: var(--color-caption);
			font-size: 15px;
			line-height: 20px;
			letter-spacing: -0.005em;
			pointer-events: none;
		}
		.label > span {
			position: absolute;
			bottom: 10px;
			left: 0;
			white-space: nowrap;
		}
		.lit {
			color: var(--color-blue);
		}
		.frame {
			position: absolute;
			top: 0;
			left: 0;
			border: 2px solid var(--color-blue);
			pointer-events: none;
			visibility: hidden;
		}
		i {
			position: absolute;
			width: 10px;
			height: 10px;
			border: 1.500px solid var(--color-blue);
			border-radius: 1px;
			background: #fff;
		}
		i:nth-of-type(odd) {
			left: -6px;
		}
		i:nth-of-type(even) {
			right: -6px;
		}
		i:nth-of-type(-n + 2) {
			top: -6px;
		}
		i:nth-of-type(n + 3) {
			bottom: -6px;
		}
		.zoom {
			position: absolute;
			right: 16px;
			bottom: 16px;
			display: flex;
			align-items: center;
			height: 40px;
			padding: 0 4px;
			border-radius: 10px;
			background: var(--color-page);
			font-size: 15px;
			cursor: default;
		}
		.zoom button {
			display: grid;
			place-items: center;
			min-width: 36px;
			height: 40px;
			color: var(--color-ink);
			cursor: pointer;
		}
		.zoom .percent {
			min-width: 48px;
			white-space: nowrap;
			font-variant-numeric: tabular-nums;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.back,
		.more {
			transition: none !important;
		}
	}
</style>
