<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import poster from '@/assets/him.webp';
	import Badges from '@/components/Badges.svelte';
	import Foot from '@/components/Foot.svelte';
	import Intro from '@/components/Intro.svelte';
	import Play from '@/components/Play.svelte';
	import { localize, type Lang } from '@/copy';
	import { stage } from '@/him/stage.svelte';

	let { lang }: { lang: Lang } = $props();

	let hero: HTMLElement;

	afterNavigate(() => stage.show({ kind: 'home', hero }));
</script>

<div class="hero" bind:this={hero}>
	<div class="board"></div>
	<Play {lang} />
	{#if stage.missing}<img src={poster} alt="" />{/if}
	<noscript><img src={poster} alt="" /></noscript>
</div>

<main>
	<div class="text">
		<Intro {lang} />
		<Badges {lang} />
	</div>
	<Foot {lang} />
</main>

<!-- his soles do the same as the tags next to them, which are the ones for the keyboard and for screen readers -->
{#if stage.soles.length}
	{const [left, right] = $derived(stage.soles)}
	<a class="sole" data-sole="0" data-sound="open" href={localize('/projects', lang)} tabindex="-1" aria-hidden="true" draggable="false" style:left="{left.x}px" style:top="{left.y}px" style:width="{left.size}px"
	></a>
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="sole" data-sole="1" aria-hidden="true" onclick={() => stage.hello()} style:left="{right.x}px" style:top="{right.y}px" style:width="{right.size}px"></div>
{/if}

<style>
	/* phones: him first, then the text */
	.hero {
		position: relative;
		display: grid;
		grid-template-rows: 100%;
		place-items: center;
		height: min(134vw, 74svh);
		pointer-events: none;
	}
	.board {
		position: absolute;
		inset: 0;
		/* him.ts lights up these same squares, so the size is in both */
		--cell: 44px;
		background:
			var(--grain),
			repeating-conic-gradient(var(--color-board) 0 25%, var(--color-square) 0 50%) 0 0 / calc(var(--cell) * 2) calc(var(--cell) * 2);
	}
	.hero img {
		position: relative;
		width: auto;
		max-width: 92%;
		height: 80%;
		object-fit: contain;
	}
	main {
		display: flex;
		flex-direction: column;
		gap: 44px;
		padding: 40px 24px max(28px, env(safe-area-inset-bottom));
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: 1.5em;
		font-size: clamp(18px, 5.100vw, 24px);
	}
	.sole {
		position: absolute;
		z-index: 1;
		aspect-ratio: 1 / 1.080;
		border-radius: 50%;
		translate: -50% -50%;
		cursor: pointer;
	}

	/* everything else: the text on the left half, him on the right one */
	@media (width >= 960px) {
		.hero {
			position: absolute;
			inset: 0 0 auto 50%;
			height: max(100dvh, 560px);
		}
		.board {
			--cell: 60px;
		}
		main {
			justify-content: space-between;
			width: 50%;
			min-height: max(100dvh, 560px);
			padding: min(64px, 7.100vh, 4.450vw) 4.450vw;
			container-type: inline-size;
		}
		.text {
			font-size: clamp(14px, min(4.054cqi, 2.667vh), 36px);
		}
	}

	/* the squares come in from the right once he is drawn */
	:global(.opening) .board {
		visibility: hidden;
	}
	:global(.arriving) .board {
		animation: wipe 0.7s var(--ease-in-out) both;
	}
	@keyframes wipe {
		from {
			clip-path: inset(0 0 0 100%);
		}
		to {
			clip-path: inset(0);
		}
	}
</style>
