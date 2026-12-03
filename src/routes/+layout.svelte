<script lang="ts">
	import '../app.css';
	import { dev } from '$app/environment';
	import { beforeNavigate, onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { injectAnalytics } from '@vercel/analytics/sveltekit';
	import favicon from '@/assets/favicon.png';
	import { COLS, GARDEN_ROWS, MIN_CELL, mountGarden } from '@/garden';
	import Preview from '@/components/site/Preview.svelte';
	import PreviewCard from '@/components/site/PreviewCard.svelte';
	import { commits } from '@/data/activity';
	import { copy, langOf } from '@/copy';
	import { site } from '@/data/site';
	import { theme } from '@/theme.svelte';

	injectAnalytics({ mode: dev ? 'development' : 'production' });

	let { children } = $props();

	const path = $derived(page.url.pathname.replace(/\/$/, '') || '/');
	const canonical = $derived(site.url + (path === '/' ? '' : path));
	const lang = $derived(langOf(path));
	const t = $derived(copy[lang]);
	const home = $derived(lang === 'fr' ? '/fr' : '/');

	// The latest commit, from the daily GitHub sync. How long ago is worked out in the visitor's
	// browser: the prerendered page shows the date, so it's never stale.
	const latest = commits[0];
	let now = $state<number | null>(null);
	$effect(() => {
		now = Date.now();
	});
	const ago = $derived.by(() => {
		if (!latest) return '';
		const date = new Date(latest.date);
		if (now === null) return new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' }).format(date);
		const rel = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
		const minutes = Math.round((date.getTime() - now) / 60000);
		if (Math.abs(minutes) < 60) return rel.format(minutes, 'minute');
		const hours = Math.round(minutes / 60);
		if (Math.abs(hours) < 24) return rel.format(hours, 'hour');
		const days = Math.round(hours / 24);
		return Math.abs(days) < 30 ? rel.format(days, 'day') : rel.format(Math.round(days / 30), 'month');
	});

	const person = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'Person',
		name: site.name,
		alternateName: site.handle,
		url: site.url,
		image: `${site.url}/avatar.webp?v=20261001`,
		email: site.email,
		jobTitle: 'Design engineer',
		worksFor: { '@type': 'Organization', name: site.work.name, url: site.work.url },
		sameAs: [site.github, site.x]
	});

	// j and k walk the rows of the lists
	function onKey(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable]')) return;
		if (event.key !== 'j' && event.key !== 'k') return;
		const rows = [...document.querySelectorAll<HTMLAnchorElement>('main a[data-row]')];
		if (rows.length === 0) return;
		event.preventDefault();
		const at = rows.indexOf(document.activeElement as HTMLAnchorElement);
		const next = event.key === 'j' ? Math.min(rows.length - 1, at + 1) : Math.max(0, at === -1 ? 0 : at - 1);
		rows[next].focus({ preventScroll: true });
		// keyboard navigation never waits on motion: the row is simply there
		rows[next].scrollIntoView({ block: 'nearest' });
	}

	// <html lang> is set on the server; switching language in the browser has to keep it in step
	$effect(() => {
		document.documentElement.lang = lang;
	});

	// The browser's own chrome follows the theme the visitor picked, not only their system setting.
	$effect(() => {
		const color = theme.dark ? '#10120f' : '#faf9f6';
		for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = color;
	});

	// Entrances belong to the first page of the visit. From the first navigation on, pages just appear.
	beforeNavigate(() => document.documentElement.classList.add('revealed'));

	// Switching language cross-fades the text; the garden keeps going under it.
	onNavigate((navigation) => {
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});

</script>

<svelte:head>
	<link rel="icon" href={favicon} type="image/png" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<link rel="canonical" href={canonical} />
	<link rel="alternate" hreflang="en" href={site.url} />
	<link rel="alternate" hreflang="fr" href="{site.url}/fr" />
	<link rel="alternate" hreflang="x-default" href={site.url} />
	<link rel="alternate" type="application/rss+xml" title="@{site.handle} · commits" href="{site.url}/rss.xml" />
	<meta name="author" content={site.name} />
	<meta name="color-scheme" content="light dark" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="miel" />
	<meta property="og:title" content="@miel | portfolio" />
	<meta name="twitter:title" content="@miel | portfolio" />
	<meta property="og:description" content={t.description} />
	<meta property="og:locale" content={lang === 'fr' ? 'fr_FR' : 'en_US'} />
	<meta property="og:url" content={canonical} />
	<meta property="og:image" content="{site.url}/og.png?v=20261120" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="ASCII cats swimming over the words miel and Mathis, design engineer, with the start of his intro." />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:image" content="{site.url}/og.png?v=20261120" />
	<meta name="twitter:image:alt" content="ASCII cats swimming over the words miel and Mathis, design engineer, with the start of his intro." />
	<meta name="twitter:site" content="@mielsense" />
	<meta name="twitter:creator" content="@mielsense" />
	{@html `<script type="application/ld+json">${person}</script>`}
</svelte:head>

<svelte:window onkeydown={onKey} />

<!-- outside the column, so the card's fixed position matches the links it points at -->
<PreviewCard />

<div class="mx-auto flex min-h-dvh max-w-[672px] flex-col px-4">
	<!-- centered on the hero's axis: the wordmark, a hairline, then the links -->
	<header class="reveal flex items-center justify-center gap-4 pt-4 text-[14px] leading-[18px] tracking-normal" style:--rise="0px" style:--duration="400ms">
		<a href={home} class="vt flex min-h-11 items-center text-[15px] font-medium tracking-[-0.01em] text-strong" style:view-transition-name="wordmark" aria-current={path === home ? 'page' : undefined}>miel</a>
		<span class="h-3 w-px bg-(--color-panel-edge)" aria-hidden="true"></span>
		<nav class="flex items-center gap-4">
			<a href={t.other.href} hreflang={t.other.lang} lang={t.other.lang} aria-label={t.other.aria} data-sveltekit-noscroll class="press flex min-h-11 items-center hover:text-strong">{t.other.label}</a>
			<a href="{home}#contact" class="press flex min-h-11 items-center hover:text-strong">{t.contact}</a>
			<button type="button" class="press flex size-11 cursor-pointer items-center justify-center -mx-4 hover:text-strong" aria-label={t.theme.aria(theme.dark)} onclick={(event) => theme.toggle({ x: event.clientX, y: event.clientY })}
				><span class="moon size-3 rounded-full border-[1.5px] border-current" aria-hidden="true"></span></button
			>
		</nav>
	</header>

	{@render children()}

	<footer class="reveal mt-auto" style:--delay="300ms" style:--rise="0px" style:--blur="0px">
		<!-- the whole width of the window, cropped to its middle on phones -->
		<div class="vt pointer-events-none relative left-1/2 mt-[100px] w-screen -translate-x-1/2 px-[22px] sm:mt-[140px]" style:view-transition-name="garden">
			<!-- as tall as the garden's rows at the width's cell size, so nothing shifts when it draws -->
			<canvas
				{@attach mountGarden}
				class="block w-full font-mono"
				style:aspect-ratio="{COLS * 0.6} / {GARDEN_ROWS}"
				style:min-height="{(GARDEN_ROWS * MIN_CELL) / 0.6}px"
				aria-hidden="true"
			></canvas>
		</div>
		<div class="flex items-baseline justify-between gap-6 pt-7 pb-8 text-[13px] leading-4 tracking-normal">
			<p>{site.name}, {new Date().getFullYear()}</p>
			{#if latest}
				<Preview href={latest.url} card={{ title: latest.repo, text: latest.message, side: 'bottom' }} class="hover:text-strong">{t.lastCommit(ago)}</Preview>
			{/if}
		</div>
	</footer>
</div>

<style>
	/* a disc half filled with the text color: the theme toggle */
	.moon {
		background: linear-gradient(90deg, currentColor 50%, transparent 50%);
	}
</style>
