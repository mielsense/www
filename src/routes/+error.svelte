<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Floor from '@/components/Floor.svelte';
	import Icon from '@/components/Icon.svelte';
	import { copy, langOf, localize } from '@/copy';
	import { stage } from '@/him/stage.svelte';

	const lang = $derived(langOf(page.url.pathname));
	const t = $derived(page.status === 404 ? copy[lang].missing : copy[lang].broken);

	// this page was never finished, so he stays a drawing here, asleep in an empty selection
	let seat: HTMLElement;
	let text = $state<HTMLElement>();
	afterNavigate(() => stage.show({ kind: 'seat', el: seat, asleep: true }));
</script>

<svelte:head>
	<title>{page.status} · miel</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	{#if page.status === 404}<Floor quiet={text} />{/if}
	<div class="frame" aria-hidden="true">
		<div class="seat" bind:this={seat}></div>
		<i></i><i></i><i></i><i></i>
		<span>{page.status}</span>
	</div>
	<div bind:this={text}>
		<h1>{t.title}</h1>
		<p>{t.text}</p>
		<a class="press" href={localize('/', lang)}><Icon name="back" />{copy[lang].goHome}</a>
	</div>
</main>

<style>
	main {
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		min-height: 100dvh;
		padding: 48px 24px;
		text-align: center;
	}
	.frame {
		position: relative;
		margin-bottom: 72px;
		padding: 20px;
		border: 2px solid var(--color-blue);
	}
	.seat {
		width: min(250px, 58vw);
		aspect-ratio: 830 / 1060;
		max-height: 44svh;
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
	.frame span {
		position: absolute;
		top: calc(100% + 10px);
		left: 50%;
		padding: 3px 9px;
		border-radius: 4px;
		background: #0a7cff;
		color: #fff;
		font-size: 15px;
		font-weight: 500;
		line-height: 20px;
		translate: -50% 0;
	}
	h1 {
		font-size: 31px;
		line-height: 38px;
		letter-spacing: -0.024em;
	}
	p {
		margin: 8px 0 24px;
		color: var(--color-caption);
		text-wrap: balance;
	}
	a {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		height: 44px;
		padding: 0 8px;
	}
</style>
