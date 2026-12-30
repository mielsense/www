<script lang="ts">
	import { copy, type Lang } from '@/copy';
	import { stage, type Trick } from '@/him/stage.svelte';
	import { sounds } from '@/sound.svelte';

	/**
	 * What you can do with the selections. It is three small squares until you point at it, then a list, and each
	 * line shows what it means on him. A line is ticked once you have done it, and after the last one the list goes.
	 */
	let { lang }: { lang: Lang } = $props();
	const t = $derived(copy[lang].play);
	const tricks: Trick[] = ['resize', 'draw', 'delete'];

	// it opens by itself for a moment, so you see the line being ticked
	let seen = stage.tricks.size;
	let telling = $state(false);
	const over = $derived(stage.tricks.size === tricks.length && !telling);
	$effect(() => {
		if (stage.tricks.size === seen) return;
		seen = stage.tricks.size;
		telling = true;
		const timer = setTimeout(() => (telling = false), 1900);
		return () => clearTimeout(timer);
	});

	function point(trick: Trick, i: number) {
		sounds.note(i);
		stage.him?.hint(trick);
	}
</script>

<!-- all of it is for the mouse, so it is only shown to who has one -->
<div class={['play', { here: stage.here && !over, telling }]} aria-hidden="true">
	<p>{t.title}</p>
	<ul>
		{#each tricks as trick, i (trick)}
			{const done = $derived(stage.tricks.has(trick))}
			<li class={[trick, { done }]} style:--i={i} onpointerenter={() => point(trick, i)} onpointerleave={() => stage.him?.hint(null)}>
				<b><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
					<g>
						{#if done}
							<path stroke-width="2" d="M3.5 8.5l3 3 6-6.75" />
						{:else if trick === 'resize'}
							<path class="out" d="M9.5 3H13v3.5M13 3 8 8" /><path class="in" d="M8 8l-5 5M3 9.5V13h3.5" />
						{:else if trick === 'draw'}
							<path class="plus" d="M8 3.25v9.5M3.25 8h9.5" />
						{:else}
							<path class="lid" d="M2.75 4.25h10.5M6 4V2.75h4V4" /><path d="M4 6.5l.5 6.75h7l.5-6.75" />
						{/if}
					</g>
				</svg></b>
				<span>{t[trick]}</span>
			</li>
		{/each}
	</ul>
</div>

<style>
	.play {
		display: none;
	}
	@media (width >= 960px) and (hover: hover) {
		.play {
			position: absolute;
			top: 24px;
			right: 24px;
			/* over his canvas */
			z-index: 1;
			display: block;
			font-size: 16px;
			font-weight: 500;
			line-height: 24px;
			letter-spacing: -0.008em;
			text-align: right;
			/* selections can end up behind it */
			text-shadow:
				0 0 2px var(--color-board),
				0 0 4px var(--color-board),
				0 0 6px var(--color-board);
			opacity: 0;
			visibility: hidden;
			transition:
				opacity var(--time-move),
				visibility 0s var(--time-move);
		}
	}
	.here {
		opacity: 1;
		visibility: visible;
		transition-delay: 0s;
	}
	/* closed, the title is all there is to point at */
	p {
		position: relative;
		width: fit-content;
		margin-left: auto;
		color: var(--color-soft);
		translate: -40px 0;
		pointer-events: auto;
		transition:
			translate var(--time-pop) var(--ease-pop),
			color var(--time-fade);
	}
	p::before {
		position: absolute;
		inset: -12px -52px -8px -12px;
		content: '';
	}
	ul {
		padding-top: 5px;
	}
	li {
		display: flex;
		flex-direction: row-reverse;
		align-items: center;
		gap: 8px;
		padding: 3px 0;
		color: var(--color-caption);
	}
	li span {
		opacity: 0;
		translate: 8px 0;
		background: linear-gradient(currentColor, currentColor) 0 54% / 0 1.500px no-repeat;
		transition:
			opacity var(--time-fade),
			translate var(--time-move) var(--ease-out),
			background-size var(--time-move) var(--ease-out);
	}
	/* the squares wait in a row next to the title, a third of their size */
	b {
		padding: 4px;
		border-radius: 4px;
		background: var(--c);
		color: #fff;
		scale: 0.333;
		translate: calc(8px - (2 - var(--i)) * 12px) calc(-32px - var(--i) * 30px);
		transition:
			scale var(--time-pop) var(--ease-pop),
			translate var(--time-pop) var(--ease-pop),
			background var(--time-move),
			color var(--time-move);
	}
	svg {
		display: block;
	}
	g {
		opacity: 0;
		transition: opacity var(--time-fade);
	}
	.resize {
		--c: #8b4dff;
	}
	.draw {
		--c: #0a7cff;
	}
	.delete {
		--c: #ff2f6d;
	}

	.play:hover,
	.telling {
		p {
			color: var(--color-ink);
			translate: 0 0;
		}
		ul {
			pointer-events: auto;
		}
		li span {
			opacity: 1;
			translate: 0 0;
			transition-delay: calc(var(--i) * 40ms + 60ms);
		}
		b {
			scale: 1;
			translate: 0 0;
			transition-delay: calc(var(--i) * 40ms), calc(var(--i) * 40ms), 0s, 0s;
		}
		g {
			opacity: 1;
		}
	}

	/* pointing at one plays it */
	path {
		transform-box: view-box;
		transition:
			translate var(--time-pop) var(--ease-pop),
			rotate var(--time-pop) var(--ease-pop);
	}
	.plus {
		transform-origin: 50% 50%;
	}
	.lid {
		transform-origin: 13px 4.250px;
	}
	li:hover {
		color: var(--color-ink);

		.out {
			translate: 1px -1px;
		}
		.in {
			translate: -1px 1px;
		}
		.plus {
			rotate: 90deg;
		}
		.lid {
			rotate: 16deg;
		}
	}

	.done {
		b {
			background: #1fe04f;
			color: #0d0e0d;
		}
		span {
			background-size: 100% 1.500px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.play * {
			transition: none !important;
		}
	}
</style>
