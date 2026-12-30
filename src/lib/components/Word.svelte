<script lang="ts" module>
	export type Drawing = 'design' | 'engineer' | 'build' | 'voice' | 'cards' | 'school';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { sounds } from '@/sound.svelte';

	/**
	 * A word that has something to show. Its colour changes the instant it is hovered, then its drawing
	 * opens in front of it. The note it plays goes up along the page.
	 */
	let {
		drawing,
		color,
		night = color,
		href,
		step = 0,
		quiet = false,
		onhover,
		children
	}: {
		drawing: Drawing;
		color: string;
		night?: string;
		href?: string;
		step?: number;
		/** keeps the colour of the line it is in */
		quiet?: boolean;
		onhover?: (on: boolean) => void;
		children: Snippet;
	} = $props();

	const external = $derived(href?.startsWith('http'));

	function enter(event: PointerEvent) {
		if (event.pointerType === 'touch') return;
		sounds.note(step);
		onhover?.(true);
	}
	const leave = () => onhover?.(false);
</script>

{#snippet inside()}<span class="slot" aria-hidden="true"
		><span class="drawing">
			{#if drawing === 'design'}
				<svg viewBox="0 0 24 24"
					><path class="draw" pathLength="1" d="M4 19C4 9 20 15 20 5" /><path class="draw" pathLength="1" d="M4 19V9M20 5v10" stroke-width="1.3" /><rect class="knob" x="1.8" y="16.8" width="4.4" height="4.4" rx="1" /><rect
						class="knob"
						x="17.8"
						y="2.8"
						width="4.4"
						height="4.4"
						rx="1"
					/></svg
				>
			{:else if drawing === 'engineer'}
				<svg viewBox="0 0 24 24"><path class="open" d="M8 6.5 2.5 12 8 17.5" /><path class="draw" pathLength="1" d="M13.8 5 10.2 19" /><path class="shut" d="M16 6.5 21.5 12 16 17.5" /></svg>
			{:else if drawing === 'build'}
				<svg viewBox="0 0 24 24"
					><rect class="brick" style="--x: -12px; --y: -14px; --d: 0s" x="2.5" y="12.8" width="8.7" height="8.7" rx="2" /><rect
						class="brick"
						style="--x: 14px; --y: -16px; --d: 50ms"
						x="12.8"
						y="12.8"
						width="8.7"
						height="8.7"
						rx="2"
					/><rect class="brick" style="--x: 4px; --y: -22px; --d: 100ms" x="7.6" y="2.5" width="8.7" height="8.7" rx="2" /></svg
				>
			{:else if drawing === 'voice'}
				<svg viewBox="0 0 24 24"
					>{#each [[1.5, 6, 12, 0.1], [6.2, 2, 20, 0.42], [10.9, 4, 16, 0.25], [15.6, 1, 22, 0.56], [20.3, 7, 10, 0.33]] as [x, y, height, d] (x)}<rect
							class="bar"
							style="--d: -{d}s"
							{x}
							{y}
							width="2.8"
							{height}
							rx="1.4"
						/>{/each}</svg
				>
			{:else if drawing === 'cards'}
				<svg viewBox="0 0 24 24"><rect class="fan" style="--r: -16deg" x="4" y="3.5" width="12" height="16" rx="3" opacity=".35" /><rect class="fan" style="--r: 12deg" x="8" y="4" width="12" height="16" rx="3" /></svg>
			{:else}
				<svg viewBox="0 0 24 24"
					><path class="draw" pathLength="1" d="M12 4 1.8 9 12 14l10.200-5z" /><path class="draw" pathLength="1" d="M6 11.300v5.200c3.500 3 8.500 3 12 0v-5.200" /><path class="draw" pathLength="1" d="M22.200 9v6" /></svg
				>
			{/if}
		</span></span
	>{@render children()}{/snippet}

{#if href}
	<a class={['word', { quiet }]} {href} style:--hue={color} style:--hue-night={night} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined} onpointerenter={enter} onpointerleave={leave}
		>{@render inside()}</a
	>
{:else}
	<span class={['word', { quiet }]} role="presentation" style:--hue={color} style:--hue-night={night} onpointerenter={enter} onpointerleave={leave}>{@render inside()}</span>
{/if}

<style>
	.word {
		color: var(--color-ink);
		white-space: nowrap;
	}
	.quiet {
		color: inherit;
	}
	.slot {
		display: inline-block;
		width: 0;
		height: 0.86em;
		vertical-align: -0.09em;
		transition: width var(--time-move) var(--ease-out);
	}
	.drawing {
		display: block;
		width: 0.9em;
		height: 100%;
		opacity: 0;
		scale: 0.3;
		rotate: -24deg;
		transition:
			opacity var(--time-fade),
			scale var(--time-fade),
			rotate var(--time-fade);
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.9;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	rect {
		transform-box: fill-box;
		transform-origin: center;
	}
	.draw {
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
	}
	.knob {
		scale: 0;
		fill: var(--color-page);
	}
	.open {
		translate: 5px 0;
	}
	.shut {
		translate: -5px 0;
	}
	.brick {
		fill: currentColor;
		stroke: none;
		translate: var(--x) var(--y);
		rotate: 40deg;
	}
	.bar {
		fill: currentColor;
		stroke: none;
	}
	.fan {
		fill: currentColor;
		stroke: none;
		transform-origin: 50% 100%;
	}

	/* a touch screen has no hover, so there a tap only follows the link */
	@media (hover: hover) {
		.word:hover {
			color: var(--hue);

			.slot {
				width: 1.12em;
			}
			.drawing {
				opacity: 1;
				scale: 1;
				rotate: 0deg;
				transition:
					opacity var(--time-fade),
					scale var(--time-pop) var(--ease-pop),
					rotate var(--time-pop) var(--ease-pop);
			}
			.draw {
				stroke-dashoffset: 0;
				transition: stroke-dashoffset var(--time-pop) var(--ease-out) 0.05s;
			}
			.knob {
				scale: 1;
				transition: scale var(--time-pop) var(--ease-pop) 0.18s;
			}
			.open,
			.shut {
				translate: 0 0;
				transition: translate var(--time-pop) var(--ease-pop) 0.04s;
			}
			.brick {
				translate: 0 0;
				rotate: 0deg;
				transition:
					translate var(--time-pop) var(--ease-pop) var(--d),
					rotate var(--time-pop) var(--ease-pop) var(--d);
			}
			.bar {
				animation: talk 0.62s ease-in-out var(--d) infinite alternate;
			}
			.fan {
				rotate: var(--r);
				transition: rotate var(--time-pop) var(--ease-pop) 0.05s;
			}
		}
		:global(.dark) .word:hover {
			color: var(--hue-night);
		}
	}

	@keyframes talk {
		from {
			scale: 1 0.28;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.word * {
			transition: none !important;
			animation: none !important;
		}
	}
</style>
