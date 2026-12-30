<script lang="ts">
	import { copy, type Lang } from '@/copy';
	import { stage } from '@/him/stage.svelte';
	import { sounds } from '@/sound.svelte';

	let { lang }: { lang: Lang } = $props();

	/** Each one is a picture, and the outlines it was made from. */
	const files = import.meta.glob<string>('../assets/tools/*', { eager: true, query: '?url', import: 'default' });
	const file = (name: string, type: 'webp' | 'svg') => files[`../assets/tools/${name.toLowerCase()}.${type}`];
	const rows = [
		['Svelte', 'TypeScript', 'React', 'Motion', 'GSAP'],
		['Paper', 'Rust', 'Go', 'Hono']
	];
</script>

<div class="badges" role="list" aria-label={copy[lang].tools}>
	{#each rows as row, y (y)}
		<div class="row" role="presentation">
			{#each row as name, x (name)}
				<div class={['badge', { below: y === 1 }]} role="listitem" style:--delay="{140 + (x + y * 5) * 30}ms" onpointerenter={(e) => e.pointerType !== 'touch' && sounds.note(x + y * 5)}>
					<!-- only for the hover, so they wait until he is there -->
					{#if stage.ready || stage.missing}<img class="lines" src={file(name, 'svg')} alt="" />{/if}
					<img class="made" src={file(name, 'webp')} alt={name} />
					<span class="frame" aria-hidden="true"><i></i><i></i><i></i><i></i><b>{name}</b></span>
				</div>
			{/each}
		</div>
	{/each}
</div>

<style>
	.badges {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		padding-top: 0.25em;
	}
	.row {
		display: flex;
		gap: 0.5em;
	}
	.badge {
		position: relative;
		width: 2.167em;
		height: 2.167em;
		animation: pop var(--time-pop) var(--ease-pop) var(--delay) both;
	}
	/* no gaps between them, so the hover never blinks on its way along the row */
	.badge::before {
		position: absolute;
		inset: -0.25em;
		content: '';
	}
	.badge:hover {
		z-index: 1;
	}
	/* the pictures have a margin for their own shadow */
	img {
		position: absolute;
		inset: -3.850%;
		width: 107.700%;
		max-width: none;
		height: 107.700%;
	}
	.lines {
		opacity: 0;
	}
	.frame {
		position: absolute;
		inset: -5px;
		border: 1.500px solid var(--color-blue);
		opacity: 0;
		scale: 1.120;
		pointer-events: none;
	}
	i {
		position: absolute;
		width: 7px;
		height: 7px;
		border: 1.500px solid var(--color-blue);
		border-radius: 1px;
		background: #fff;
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
	b {
		position: absolute;
		bottom: calc(100% + 7px);
		left: 50%;
		padding: 0 7px;
		border-radius: 4px;
		background: var(--color-blue);
		color: #fff;
		font-size: 14px;
		font-weight: 500;
		line-height: 22px;
		letter-spacing: -0.005em;
		white-space: nowrap;
		translate: -50% 0;
	}
	/* the second row has its names under it, so they never cover the first */
	.below b {
		top: calc(100% + 7px);
		bottom: auto;
	}
	@media (hover: hover) {
		.badge:hover {
			.lines + .made {
				opacity: 0;
			}
			.lines {
				opacity: 1;
			}
			.frame {
				opacity: 1;
				scale: 1;
				transition: scale var(--time-move) var(--ease-pop);
			}
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			scale: 0.5;
		}
	}
	:global(.opening) .badge {
		visibility: hidden;
		animation: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.badge {
			animation: none;
		}
		.badge .frame {
			transition: none !important;
		}
	}
</style>
