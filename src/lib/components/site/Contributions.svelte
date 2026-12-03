<script lang="ts">
	import { copy, type Lang } from '@/copy';

	type Day = { date: string; count: number; level: number };
	type Commit = { repo: string; message: string; date: string; url: string };
	let { days, commits, lang, delay }: { days: Day[]; commits: Commit[]; lang: Lang; delay: number } = $props();
	const t = $derived(copy[lang].graph);

	/** Weeks show on a phone, counted back from today. The rest of the year joins from sm up. */
	const PHONE_WEEKS = 22;

	const asDate = (date: string) => new Date(`${date}T00:00:00Z`);
	const number = $derived(new Intl.NumberFormat(lang));
	const long = $derived(new Intl.DateTimeFormat(lang, { month: 'long', day: 'numeric', timeZone: 'UTC' }));
	const short = $derived(new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' }));
	const total = $derived(days.reduce((n, d) => n + d.count, 0));

	// Sunday-first columns, padded so the first day sits on its weekday
	const pad = $derived(days.length ? asDate(days[0].date).getUTCDay() : 0);
	const weeks = $derived.by(() => {
		const slots: (Day | null)[] = [...Array(pad).fill(null), ...days];
		const out: (Day | null)[][] = [];
		for (let i = 0; i < slots.length; i += 7) out.push(slots.slice(i, i + 7));
		return out;
	});

	let hovered = $state.raw<Day | null>(null);
	const over = (e: PointerEvent) => {
		if (e.pointerType !== 'mouse') return;
		const i = (e.target as HTMLElement).dataset.i;
		hovered = i === undefined ? null : days[+i];
	};
</script>

<section class="reveal flex flex-col gap-4 pt-[72px]" aria-labelledby="contributions" style:--delay="{delay}ms" style:--rise="6px" style:--hl="var(--color-lavender)">
	<h2 id="contributions" class="tabular-nums">
		{#if hovered}
			<span class="text-strong">{number.format(hovered.count)}</span> {t.day(hovered.count, long.format(asDate(hovered.date)))}
		{:else}
			<span class="text-strong">{number.format(total)}</span> {t.total}
		{/if}
	</h2>

	<div class="graph flex gap-[3px]" role="img" aria-label="{number.format(total)} {t.total}" onpointerover={over} onpointerleave={() => (hovered = null)}>
		{#each weeks as week, w (w)}
			<div class={['flex min-w-0 flex-1 flex-col gap-[3px]', w < weeks.length - PHONE_WEEKS && 'max-sm:hidden']}>
				{#each week as day, d (d)}
					{#if day}
						<i class="cell" data-level={day.level} data-i={w * 7 + d - pad} class:on={hovered === day}></i>
					{:else}
						<i class="aspect-square"></i>
					{/if}
				{/each}
			</div>
		{/each}
	</div>

	{#if commits.length}
		<ul class="flex flex-col gap-[6px] pt-2 text-[15px] leading-[21px]">
			{#each commits as commit (commit.url)}
				<li>
					<a href={commit.url} target="_blank" rel="noreferrer" class="row flex items-baseline">
						<span class="name w-[120px] shrink-0 truncate pe-3 text-strong sm:w-[186px]">{commit.repo}</span>
						<span class="note min-w-0 flex-1 truncate">{commit.message}</span>
						<span class="shrink-0 ps-3 tabular-nums">{short.format(new Date(commit.date))}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	/* the lavender of the garden's flowers, rising out of the empty cell's color (app.css) */
	.cell {
		display: block;
		aspect-ratio: 1;
		border-radius: 2px;
		background: var(--color-fill);
	}
	.cell[data-level='1'] {
		background: var(--color-heat-1);
	}
	.cell[data-level='2'] {
		background: var(--color-heat-2);
	}
	.cell[data-level='3'] {
		background: var(--color-heat-3);
	}
	.cell[data-level='4'] {
		background: var(--color-lavender);
	}
	.cell.on {
		outline: 1px solid var(--color-strong);
		outline-offset: 1px;
	}
	.graph {
		cursor: default;
	}
</style>
