<script lang="ts">
	import '../app.css';
	import { dev } from '$app/environment';
	import { beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { injectAnalytics } from '@vercel/analytics/sveltekit';
	import favicon from '@/assets/favicon.png';
	import small from '@/assets/favicon-32.png';
	import Him from '@/components/Him.svelte';
	import { copy, langOf, localize } from '@/copy';
	import { byId, type ProjectId } from '@/data/projects';
	import { site } from '@/data/site';
	import { stage } from '@/him/stage.svelte';
	import { answer } from '@/sound.svelte';
	import { theme } from '@/theme.svelte';

	injectAnalytics({ mode: dev ? 'development' : 'production' });

	let { children } = $props();

	const path = $derived(page.url.pathname.replace(/\/$/, '') || '/');
	const lang = $derived(langOf(path));
	const t = $derived(copy[lang]);
	const english = $derived(lang === 'fr' ? path.slice(3) || '/' : path);
	const absolute = (to: string) => site.url + (to === '/' ? '' : to);
	const canonical = $derived(absolute(path));

	const about = $derived.by(() => {
		const id = page.params.id as ProjectId | undefined;
		if (id) return { title: `${byId[id].name} · miel`, description: `${t.projects[id].line}.` };
		if (page.route.id?.includes('/projects')) return { title: `${t.work.title.join(' ').replace('.', '')} · miel`, description: t.work.description };
		return { title: t.title, description: t.description };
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

	// <html lang> is set on the server; switching language in the browser has to keep it in step
	$effect(() => {
		document.documentElement.lang = lang;
	});

	// The browser's own chrome follows the theme the visitor picked, not only their system setting.
	$effect(() => {
		const color = theme.dark ? '#10120f' : '#f5f6f2';
		for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = color;
	});

	// he stays where he is on screen until the next page tells him where to go
	beforeNavigate(({ willUnload, from, to }) => {
		// every project is on the same canvas, so he keeps his seat
		const work = (route?: string | null) => Boolean(route?.includes('/projects'));
		if (!willUnload && !(work(from?.route.id) && work(to?.route.id))) stage.hold();
	});
</script>

<svelte:head>
	<link rel="icon" href={small} type="image/png" sizes="32x32" />
	<link rel="icon" href={favicon} type="image/png" sizes="192x192" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<!-- +error.svelte says what it is itself -->
	{#if !page.error}
		<title>{about.title}</title>
		<meta name="description" content={about.description} />
		<link rel="canonical" href={canonical} />
		<link rel="alternate" hreflang="en" href={absolute(english)} />
		<link rel="alternate" hreflang="fr" href={absolute(localize(english, 'fr'))} />
		<link rel="alternate" hreflang="x-default" href={absolute(english)} />
	{/if}
	<link rel="alternate" type="application/rss+xml" title="@{site.handle} · commits" href="{site.url}/rss.xml" />
	<meta name="author" content={site.name} />
	<meta name="color-scheme" content="light dark" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="miel" />
	<meta property="og:title" content={about.title} />
	<meta property="og:description" content={about.description} />
	<meta property="og:locale" content={lang === 'fr' ? 'fr_FR' : 'en_US'} />
	<meta property="og:url" content={canonical} />
	<meta property="og:image" content="{site.url}/og.png?v=20261230d" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="Mathis builds stuff. His portrait in white outlines on blue, with his face finished inside a selection tagged design engineer." />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:site" content="@{site.handle}" />
	<meta name="twitter:creator" content="@{site.handle}" />
	{@html `<script type="application/ld+json">${person}</script>`}
</svelte:head>

<svelte:document onclick={answer} />

<div class="relative min-h-dvh">
	<Him {lang} />
	<!-- the empty parts of a page belong to him -->
	<div class="pointer-events-none relative *:pointer-events-auto">{@render children()}</div>
</div>
