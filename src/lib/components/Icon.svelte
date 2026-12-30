<script lang="ts" module>
	export type IconName = 'back' | 'out' | 'github' | 'x' | 'mail' | 'plus' | 'minus' | 'check' | 'light' | 'sound';
</script>

<script lang="ts">
	let { name, size = 18 }: { name: IconName; size?: number } = $props();
</script>

{#if name === 'github'}
	<svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"
		><path
			d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55v-2.14c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.75 2.69 1.25 3.35.95.1-.74.4-1.25.73-1.53-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.98 10.98 0 0 1 5.75 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.42-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .3.21.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"
		/></svg
	>
{:else if name === 'x'}
	<svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"
		><path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24H16.17l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25H8.08l4.71 6.23zm-1.16 17.52h1.83L7.08 4.13H5.12z" /></svg
	>
{:else if name === 'mail'}
	<svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"
		><path
			d="M4.5 4h15A2.5 2.5 0 0 1 22 6.500v.3l-10 5.900L2 6.800v-.3A2.500 2.500 0 0 1 4.500 4zM2 9.100l9.240 5.450a1.500 1.500 0 0 0 1.520 0L22 9.100v8.400a2.500 2.500 0 0 1-2.500 2.500h-15A2.500 2.500 0 0 1 2 17.500z"
		/></svg
	>
{:else if name === 'light'}
	<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"
		><circle cx="10" cy="10" r="6.7" /><path class="half" d="M10 3.3a6.7 6.7 0 0 1 0 13.4z" fill="currentColor" /></svg
	>
{:else if name === 'sound'}
	<svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
		><path d="M9.5 4 5.8 7.2H3v5.6h2.8L9.5 16z" fill="currentColor" /><path class="near" d="M12.8 7.4a3.7 3.7 0 0 1 0 5.2" /><path class="far" d="M15.3 5a7 7 0 0 1 0 10" /></svg
	>
{:else}
	<svg viewBox="0 0 18 18" width={size} height={size} fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
		>{#if name === 'back'}<path d="M15 9H3M7.5 4.5 3 9l4.5 4.5" />{:else if name === 'plus'}<path d="M9 3.500v11M3.500 9h11" />{:else if name === 'minus'}<path d="M3.500 9h11" />{:else if name === 'check'}<path d="M3.500 9.500l3.750 3.750 7.250-8.250" />{:else}<path d="M5 13l8-8M6.5 5H13v6.500" />{/if}</svg
	>
{/if}

<style>
	svg {
		display: block;
		overflow: visible;
	}
	.half {
		transform-box: view-box;
		transform-origin: 50% 50%;
		transition: rotate var(--time-pop) var(--ease-pop);
	}
	:global(.dark) .half {
		rotate: 180deg;
	}
	.near,
	.far {
		transition:
			opacity var(--time-fade),
			translate var(--time-move) var(--ease-out);
	}
	:global([data-off]) .near,
	:global([data-off]) .far {
		opacity: 0;
		translate: -3px 0;
	}
</style>
