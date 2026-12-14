<script lang="ts">
	import Preview from '@/components/site/Preview.svelte';
	import { copy, type Lang, type Row } from '@/copy';
	import { site } from '@/data/site';
	import { bees, readHoney } from '@/bees';
	import { meadow, MIN_CELL } from '@/garden';
	import { mountGarden } from '@/paint';

	// stars are real numbers from the daily GitHub sync (see +layout.server.ts), never typed by hand
	let { lang, stars }: { lang: Lang; stars: Record<string, number> } = $props();
	const t = $derived(copy[lang]);

	/** The small print at the end of a row: "soon", stars, or what the row says itself. */
	const meta = (row: Row) => {
		if (row.card?.soon) return t.cards.soonShort;
		const n = stars[row.name];
		return n ? `★ ${n}` : row.meta;
	};
	/** The same, spelled out, at the foot of the row's hover card. */
	const cardMeta = (row: Row) => {
		if (row.card?.soon) return t.cards.soon;
		const n = stars[row.name];
		return n ? t.cards.stars(n) : undefined;
	};

	// blocks enter one after another on the first load, gaps closing up down the page
	const delays = [60, 120, 170, 210, 250, 280];
	const onpar = 'https://onpar.design';
	// the meadow is a little game: catch the bees for honey, click anywhere else to plant a flower
	let honey = $state(0);
	$effect(() => {
		honey = readHoney();
	});
	const mountMeadow = (canvas: HTMLCanvasElement) => mountGarden(canvas, meadow, bees((total) => (honey = total)));
	const meadowRows = meadow.bottom - meadow.top + 1;
	// the tool logos live in one cached sprite (static/logos.svg); all are 16px squares but Motion's wordmark-wide mark
	const logoWidth: Record<string, number> = { Motion: 31 };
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
	{#if meta(row)}<span class={['shrink-0 ps-3 tabular-nums', row.card?.soon && 'text-amber']}>{meta(row)}</span>{/if}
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
	<section class="flex flex-col items-center pt-[72px] text-center sm:pt-[120px]" style:--hl="var(--color-rose)">
		<h1 class="reveal text-strong" style:--delay="{delays[0]}ms">
			{t.hero.name} <span class="text-subtle">{t.hero.line}</span>
			<!-- the current project, read as the end of the sentence rather than boxed apart -->
			<span class="block text-subtle">
				{t.hero.now}
				<a href={onpar} target="_blank" rel="noreferrer" class="prose-link ms-[3px] text-rose"
					><svg class="me-[7px] inline size-[18px] -translate-y-px align-[-3px]" viewBox="0 0 72 72" aria-hidden="true">
						<rect width="72" height="72" rx="18" fill="#EE2E3F" />
						<rect x="15" y="19" width="32" height="34" rx="3" fill="#FFFFFF" fill-opacity="0.45" />
						<rect x="50" y="13" width="7" height="46" rx="3.5" fill="#FFFFFF" />
					</svg>onpar</a
				>.
			</span>
		</h1>
	</section>

	<!-- wider than the column, like a product shot under a hero -->
	<div
		class="reveal relative left-1/2 mt-[64px] w-[min(1008px,calc(100vw-32px))] -translate-x-1/2 rounded-[24px] border border-fill bg-well p-2 sm:mt-[88px]"
		style:--delay="{delays[0] + 80}ms"
		style:--blur="0px"
	>
		<div class="relative overflow-hidden rounded-[16px] border border-hairline bg-screen">
			<p class="pointer-events-none absolute top-3 right-4 max-w-[60%] text-right font-mono text-[12px] leading-4 tracking-normal text-subtle sm:text-[13px]" aria-hidden="true">
				{#if honey}<span class="text-amber">{t.meadow.honey(honey)}</span>{:else}{t.meadow.hint}{/if}
			</p>
			<canvas
				{@attach mountMeadow}
				class="block w-full cursor-pointer"
				style:aspect-ratio="{meadow.cols * 0.6} / {meadowRows}"
				style:min-height="{(meadowRows * MIN_CELL) / 0.6}px"
				aria-hidden="true"
			></canvas>
		</div>
	</div>

	<section class="flex flex-col gap-5 pt-[72px] sm:pt-[96px]" style:--hl="var(--color-orange)">
		{#if lang === 'fr'}
			<p class="reveal" style:--delay="{delays[1]}ms">
				<span class="text-strong">Je suis design engineer chez {@render reecall()},</span> la plateforme d’IA vocale en temps réel avec laquelle les entreprises créent et font
				tourner leurs agents téléphoniques. J’y façonne des interfaces soignées et j’affine les IA derrière. Je suis aussi freelance et j’étudie l’informatique à Epitech.
			</p>
			<p class="reveal" style:--delay="{delays[1] + 40}ms">
				<span class="text-strong">Svelte, c’est ce que je connais le mieux.</span> Quand une bibliothèque que j’aime n’existe pas pour lui, je la porte. C’est comme
				ça qu’ont commencé evilcharts-sv et coss-sv.
			</p>
		{:else}
			<p class="reveal" style:--delay="{delays[1]}ms">
				<span class="text-strong">I’m a design engineer at {@render reecall()},</span> the real-time voice AI platform companies use to build and run their phone agents.
				I craft its interfaces and tune the AI behind them. I also freelance and study computer science at Epitech.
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
	</section>

	<section class="flex flex-col gap-[14px] pt-[72px]" aria-labelledby="stack" style:--hl="var(--color-lavender)">
		<h2 id="stack" class="reveal" style:--delay="{delays[4]}ms">{t.stack.label}</h2>
		<ul class="reveal flex flex-wrap gap-x-5 gap-y-1" style:--delay="{delays[4] + 30}ms" style:--rise="6px">
			{#each t.stack.tools as tool (tool)}
				<li class="inline-flex items-center gap-2">
					<svg class="h-4 shrink-0 text-strong" style:width="{logoWidth[tool] ?? 16}px" fill="currentColor" aria-hidden="true"><use href="/logos.svg#{tool.toLowerCase()}" /></svg>{tool}
				</li>
			{/each}
			<li>{t.stack.more}</li>
		</ul>
	</section>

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
