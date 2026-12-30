<script lang="ts">
	import Word from '@/components/Word.svelte';
	import { localize, type Lang } from '@/copy';
	import { projects } from '@/data/projects';
	import { site } from '@/data/site';
	import { stage } from '@/him/stage.svelte';

	let { lang }: { lang: Lang } = $props();

	const work = $derived(localize('/projects', lang));

	// over "cool stuff" he tries on the colour of every project, and the words follow
	let trying = $state(-1);
	const outfit = $derived(projects[Math.max(0, trying) % projects.length]);
	let timer: ReturnType<typeof setInterval> | undefined;

	function tryOn(on: boolean) {
		clearInterval(timer);
		trying = on ? 0 : -1;
		stage.him?.wear(on ? projects[0].color : null);
		if (!on) return;
		timer = setInterval(() => {
			trying++;
			stage.him?.wear(outfit.color);
		}, 420);
	}
	$effect(() => () => clearInterval(timer));
</script>

{#snippet design()}<Word drawing="design" color="#2f62ff" night="#7d9bff">design</Word>{/snippet}
{#snippet engineer()}<Word drawing="engineer" color="#0c9c56" night="#3ecf85" step={1}>engineer</Word>{/snippet}
{#snippet reecall()}<Word drawing="voice" color="#7547c9" night="#b493f5" step={3} href={site.work.url} onhover={(on) => stage.him?.nod(on)}>Reecall</Word>{/snippet}
{#snippet epitech()}<Word drawing="school" color="#1570c9" night="#6bb1f5" step={5} href="https://www.epitech.eu/">Epitech</Word>{/snippet}
{#snippet stuff(label: string)}<Word drawing="cards" color={outfit.ink[0]} night={outfit.ink[1]} step={4} href={work} onhover={tryOn}>{label}</Word>{/snippet}
{#snippet build(label: string)}<Word quiet drawing="build" color="#f0195a" night="#ff5c8d" step={2} onhover={(on) => on && stage.him?.fidget()}>{label}</Word>{/snippet}

<div class={['intro', lang]}>
	{#if lang === 'fr'}
		<h1 class="reveal">Je suis Mathis, un {@render design()} {@render engineer()} <span>qui aime {@render build('construire')} des trucs.</span></h1>
		<p class="reveal" style:--delay="40ms">Je suis design engineer chez {@render reecall()}, où on fait <br />des agents téléphoniques IA et la plateforme <br />pour les créer, les lancer et les suivre.</p>
		<p class="reveal" style:--delay="80ms">À côté, je construis {@render stuff('des trucs cool')} : des bibliothèques <br />Svelte, des apps macOS, et benky, une plateforme <br />pour apprendre, pour les étudiants.</p>
		<p class="reveal" style:--delay="120ms">Je suis aussi freelance, et en dernière année <br />de master à {@render epitech()}.</p>
	{:else}
		<h1 class="reveal">I’m Mathis, a {@render design()} {@render engineer()} <span>who likes to {@render build('build')} stuff.</span></h1>
		<p class="reveal" style:--delay="40ms">I’m a design engineer at {@render reecall()}, where we <br />make AI phone agents and the platform <br />to build, run and monitor them.</p>
		<p class="reveal" style:--delay="80ms">On the side, I build {@render stuff('cool stuff')}: Svelte libraries, macOS <br />apps, and benky, a learning platform for students.</p>
		<p class="reveal" style:--delay="120ms">I also freelance, and I’m in my last year <br />of a master’s at {@render epitech()}.</p>
	{/if}
</div>

<style>
	/* every size here follows the font size of the column, see Home.svelte */
	.intro {
		display: flex;
		flex-direction: column;
		gap: 1em;
		color: var(--color-caption);
		font-weight: 500;
		line-height: 1.417;
		letter-spacing: -0.018em;
	}
	h1 {
		margin-bottom: 0.273em;
		color: var(--color-ink);
		font-size: 1.833em;
		line-height: 1.182;
		letter-spacing: -0.03em;
	}
	h1 span {
		display: block;
		color: var(--color-quiet);
	}
	/* the lines are set by hand where there is room for them */
	br {
		display: none;
	}
	p {
		text-wrap: pretty;
	}
	@media (width < 600px) {
		h1,
		h1 span {
			text-wrap: balance;
		}
	}
	@media (width >= 960px) {
		.intro {
			white-space: nowrap;
		}
		br {
			display: inline;
		}
		/* French takes more room to say the same */
		.fr h1 {
			font-size: 1.550em;
		}
		.fr p {
			font-size: 0.960em;
		}
	}
</style>
