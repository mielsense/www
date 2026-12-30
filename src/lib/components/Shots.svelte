<script lang="ts">
	import type { Project } from '@/data/projects';

	/** The screens of a project, laid out in its rows. They fill whatever width they are given. */
	let { project, alt, eager = false }: { project: Project; alt: string; eager?: boolean } = $props();
</script>

<div class="shots">
	{#each project.rows as row, y (y)}
		<div class="row">
			{#each row as { src, w, h }, x (src)}
				<div class="shot" style:flex="{w} 1 0" style:aspect-ratio="{w} / {h}">
					<img {src} width={w} height={h} alt={x + y ? '' : alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable="false" />
				</div>
			{/each}
		</div>
	{/each}
</div>

<style>
	.shots,
	.row {
		display: flex;
		gap: var(--gap, 1.220cqi);
	}
	.shots {
		flex-direction: column;
	}
	.shot {
		position: relative;
		min-width: 0;
		overflow: hidden;
		border-radius: var(--round, 1.220cqi);
		/* until its picture is there */
		background: var(--color-edge);
	}
	/* a faint edge, for the screens as light as the page */
	.shot::after {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 1px var(--color-edge);
		content: '';
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
