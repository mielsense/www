<script lang="ts">
	import Contributions from '@/components/site/Contributions.svelte';
	import Preview from '@/components/site/Preview.svelte';
	import { copy, type Lang, type Row } from '@/copy';
	import { commits } from '@/data/activity';
	import github from '@/data/github.json';
	import { site } from '@/data/site';
	import { meadow, mountGarden, MIN_CELL } from '@/garden';

	let { lang }: { lang: Lang } = $props();
	const t = $derived(copy[lang]);

	// real numbers from the daily GitHub sync, never typed by hand
	const stars = new Map(github.repos.map((r) => [r.name, r.stars]));

	/** The small print at the end of a row: "soon", stars, or what the row says itself. */
	const meta = (row: Row) => {
		if (row.card?.soon) return t.cards.soonShort;
		const n = stars.get(row.name);
		return n ? `★ ${n}` : row.meta;
	};
	/** The same, spelled out, at the foot of the row's hover card. */
	const cardMeta = (row: Row) => {
		if (row.card?.soon) return t.cards.soon;
		const n = stars.get(row.name);
		return n ? t.cards.stars(n) : undefined;
	};

	// blocks enter one after another on the first load, gaps closing up down the page
	const delays = [60, 120, 170, 210, 250, 280];
	const onpar = 'https://onpar.design';
	const mountMeadow = (canvas: HTMLCanvasElement) => mountGarden(canvas, meadow);
	const meadowRows = meadow.bottom - meadow.top + 1;
</script>

<svelte:head>
	<title>{t.title}</title>
	<meta name="description" content={t.description} />
</svelte:head>

{#snippet link(href: string, label: string, title: string, text?: string, tint = '')}
	<Preview {href} card={{ title, text, side: 'bottom' }} class="prose-link {tint}">{label}</Preview>
{/snippet}

{#snippet email()}
	<Preview href="mailto:{site.email}" card={{ title: site.email, email: { copy: t.cards.copy, copied: t.cards.copied }, side: 'bottom' }} class="prose-link text-periwinkle"
		>{site.email}</Preview
	>
{/snippet}

{#snippet reecall()}
	{@render link(site.work.url, site.work.name, site.work.name, t.work.rows[0].card?.text, 'text-orange')}
{/snippet}

{#snippet cells(row: Row, n: number | undefined, wide: boolean)}
	{#if n !== undefined}<span class="w-7 shrink-0 tabular-nums sm:w-9">{n}</span>{/if}
	<!-- names are the same in both languages, so they hold still when the language changes -->
	<span
		class={['name vt shrink-0 truncate pe-3 text-strong', wide ? 'w-[120px] sm:w-[186px]' : 'w-[112px] sm:w-[150px]']}
		style:view-transition-name="name-{row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}">{row.name}</span
	>
	<span class="note min-w-0 flex-1 truncate">{row.note}</span>
	{#if meta(row)}<span class={['shrink-0 ps-3 text-[15px] tabular-nums', row.card?.soon && 'text-amber']}>{meta(row)}</span>{/if}
{/snippet}

{#snippet list(rows: Row[], numbered: boolean, delay: number, gap: string)}
	<ul class="flex flex-col {gap}">
		{#each rows as row, i (row.name)}
			<!-- each row a beat after the one above it -->
			<li class="reveal" style:--delay="{delay + (i + 1) * 30}ms" style:--rise="6px">
				{#if row.href}
					<Preview href={row.href} card={{ title: row.name, text: row.card?.text, meta: cardMeta(row), side: 'right' }} row class="row flex items-baseline">
						{@render cells(row, numbered ? i + 1 : undefined, !numbered)}
					</Preview>
				{:else}
					<div class="row flex items-baseline">{@render cells(row, numbered ? i + 1 : undefined, !numbered)}</div>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<main class="flex flex-col">
	<section class="flex flex-col items-center gap-[22px] pt-[72px] text-center sm:pt-[120px]" style:--hl="var(--color-rose)">
		<h1 class="reveal text-[20px] leading-[23px] font-medium tracking-[-0.02em] text-strong" style:--delay="{delays[0]}ms">
			{t.hero.name} <span class="text-subtle">{t.hero.line}</span>
		</h1>
		<a
			href={onpar}
			target="_blank"
			rel="noreferrer"
			class="reveal press rounded-[24px] border border-fill bg-well p-[6px]"
			style:--delay="{delays[0] + 40}ms"
		>
			<!-- the same double card as the meadow's frame below -->
			<span class="flex items-center gap-4 rounded-[18px] border border-hairline bg-screen py-[13px] ps-[14px] pe-[22px] text-start text-[16px] leading-[24px] sm:gap-5">
			<svg class="size-[38px] shrink-0" viewBox="0 0 72 72" aria-hidden="true">
				<rect width="72" height="72" rx="16" fill="#EE2E3F" />
				<rect x="15" y="19" width="32" height="34" rx="3" fill="#FFFFFF" fill-opacity="0.45" />
				<rect x="50" y="13" width="7" height="46" rx="3.5" fill="#FFFFFF" />
			</svg>
			<span class="flex flex-col sm:flex-row sm:gap-5">
				<span class="text-strong">{t.hero.pill}</span>
				<span class="text-rose">onpar.design →</span>
			</span>
			</span>
		</a>
	</section>

	<!-- wider than the column, like a product shot under a hero -->
	<div
		class="reveal relative left-1/2 mt-[64px] w-[min(1008px,calc(100vw-32px))] -translate-x-1/2 rounded-[24px] border border-fill bg-well p-2 sm:mt-[88px]"
		style:--delay="{delays[0] + 80}ms"
		style:--blur="0px"
	>
		<div class="overflow-hidden rounded-[16px] border border-hairline bg-screen">
			<canvas
				{@attach mountMeadow}
				class="block w-full font-mono"
				style:aspect-ratio="{meadow.cols * 0.6} / {meadowRows}"
				style:min-height="{(meadowRows * MIN_CELL) / 0.6}px"
				aria-hidden="true"
			></canvas>
		</div>
	</div>

	<section class="flex flex-col gap-5 pt-[72px] sm:pt-[96px]" style:--hl="var(--color-orange)">
		{#if lang === 'fr'}
			<p class="reveal" style:--delay="{delays[1]}ms">
				<span class="text-strong">Je suis design engineer chez {@render reecall()},</span> où je construis le tableau de bord d’agents vocaux IA qui décrochent et passent
				les appels des clients. Je fais aussi des applications web en freelance et j’étudie l’informatique à Epitech.
			</p>
			<p class="reveal" style:--delay="{delays[1] + 40}ms">
				<span class="text-strong">Svelte, c’est ce que je connais le mieux.</span> Quand une bibliothèque que j’aime n’existe pas pour lui, je la porte. C’est comme
				ça qu’ont commencé evilcharts-sv et coss-sv.
			</p>
		{:else}
			<p class="reveal" style:--delay="{delays[1]}ms">
				<span class="text-strong">I’m a design engineer at {@render reecall()},</span> where I build the dashboard for AI voice agents that answer and place customer
				calls. I also take freelance web apps and study computer science at Epitech.
			</p>
			<p class="reveal" style:--delay="{delays[1] + 40}ms">
				<span class="text-strong">Svelte is what I know best.</span> When a library I like doesn’t exist for it, I port it. That’s how evilcharts-sv and coss-sv
				started.
			</p>
		{/if}
	</section>

	<section class="flex flex-col gap-[14px] pt-[88px]" aria-labelledby="made" style:--hl="var(--color-amber)">
		<h2 id="made" class="reveal" style:--delay="{delays[2]}ms">{t.made.label}</h2>
		{@render list(t.made.rows, true, delays[2], 'gap-[2px]')}
	</section>

	<section class="flex flex-col gap-[14px] pt-[72px]" aria-labelledby="work" style:--hl="var(--color-pink)">
		<h2 id="work" class="reveal" style:--delay="{delays[3]}ms">{t.work.label}</h2>
		{@render list(t.work.rows, false, delays[3], 'gap-2')}
		<p class="reveal pt-[6px]" style:--delay="{delays[3] + 120}ms">{t.work.stack}</p>
	</section>

	<Contributions days={github.contributions} commits={commits.slice(0, 3)} {lang} delay={delays[4]} />

	<section id="contact" class="reveal flex scroll-mt-8 flex-col gap-[17px] pt-[96px] leading-[26.6px]" style:--delay="{delays[5]}ms" aria-labelledby="hello" style:--hl="var(--color-periwinkle)">
		<h2 id="hello">{t.hello}</h2>
		{#if lang === 'fr'}
			<p class="text-strong">
				{@render email()}, ou {@render link(site.cal, 'un appel de 15 minutes sur Cal.com', 'Réserver un appel', t.links.cal)}. Je suis aussi sur
				{@render link(site.github, 'GitHub', `@${site.handle}`)} et {@render link(site.x, 'X', `@${site.handle}`)}, sous le nom {site.handle}.
			</p>
		{:else}
			<p class="text-strong">
				{@render email()}, or {@render link(site.cal, 'a 15 minute call on Cal.com', 'Book a call', t.links.cal)}. I’m also on
				{@render link(site.github, 'GitHub', `@${site.handle}`)} and {@render link(site.x, 'X', `@${site.handle}`)} as {site.handle}.
			</p>
		{/if}
	</section>
</main>
