<script lang="ts">
	import { page } from '$app/state';
	import Icon from '@/components/Icon.svelte';
	import { copy, swap, type Lang } from '@/copy';
	import { site } from '@/data/site';
	import { stage } from '@/him/stage.svelte';
	import { sounds } from '@/sound.svelte';
	import { theme } from '@/theme.svelte';

	let { lang }: { lang: Lang } = $props();
	const t = $derived(copy[lang]);

	function mail(e: MouseEvent) {
		e.preventDefault();
		stage.hello();
	}
</script>

<footer class="reveal" style:--delay="200ms">
	<div>
		<a class="press" href={site.github} target="_blank" rel="noreferrer me" aria-label="GitHub"><Icon name="github" size={22} /></a>
		<a class="press" href={site.x} target="_blank" rel="noreferrer me" aria-label="X"><Icon name="x" size={20} /></a>
		<a class="press" href="mailto:{site.email}" data-sound="none" onclick={mail} aria-label={t.tags.hello}><Icon name={stage.copied ? 'check' : 'mail'} size={23} /></a>
	</div>
	<div>
		<a class="press lang" href={swap(page.url.pathname)} hreflang={t.other.lang} lang={t.other.lang} aria-label={t.other.aria}><span class="roll">{#each t.other.label as letter, i (i)}<span>{letter}</span>{/each}</span></a>
		<button class="press" type="button" data-sound="none" onclick={() => theme.toggle()} aria-label={t.nav.lights(theme.dark)}><Icon name="light" size={20} /></button>
		<button class="press" type="button" data-sound="none" onclick={() => sounds.toggle()} aria-label={t.nav.sound(sounds.on)} data-off={sounds.on ? undefined : ''}><Icon name="sound" size={20} /></button>
	</div>
</footer>

<style>
	footer {
		--reach: 11px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 24px;
	}
	@media (960px <= width < 1200px) {
		footer {
			--reach: 7px;
		}
	}
	div {
		display: flex;
		align-items: center;
		/* what you can press reaches all the way to the next one */
		margin: 0 calc(-1 * var(--reach));
	}
	a,
	button {
		display: grid;
		place-items: center;
		height: 44px;
		padding: 0 var(--reach);
		color: var(--color-ink);
		cursor: pointer;
		font-size: 16px;
		font-weight: 500;
	}
	a :global(svg),
	button :global(svg) {
		transition: scale var(--time-pop) var(--ease-pop);
	}
	a:hover :global(svg),
	button:hover :global(svg) {
		scale: 1.140;
	}
	/* the letters roll over into the colours of the flag. The ones that come in are the shadows of the ones that go */
	.lang {
		--one: #2f62ff;
		--two: #e0184f;
	}
	:global(.dark) .lang {
		--one: #7d9bff;
		--two: #ff5c8d;
	}
	.roll {
		overflow-y: clip;
	}
	.roll span {
		display: inline-block;
		text-shadow: 0 24px 0 var(--one);
	}
	.roll span + span {
		text-shadow: 0 24px 0 var(--two);
	}
	.lang:is(:hover, :focus-visible) .roll span {
		translate: 0 -24px;
		transition: translate var(--time-pop) var(--ease-pop);
	}
	.lang:is(:hover, :focus-visible) .roll span + span {
		transition-delay: 60ms;
	}
	button:hover:not([data-off]) :global(.near) {
		animation: ring 0.5s var(--ease-out);
	}
	button:hover:not([data-off]) :global(.far) {
		animation: ring 0.5s var(--ease-out) 90ms;
	}
	@keyframes ring {
		40% {
			translate: 2.500px 0;
			opacity: 0.5;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.roll span {
			transition: none !important;
		}
		a :global(svg),
		button :global(svg) {
			scale: none !important;
			animation: none !important;
			transition: none;
		}
	}
</style>
