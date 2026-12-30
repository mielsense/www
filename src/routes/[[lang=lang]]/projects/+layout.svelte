<script lang="ts">
	import { page } from '$app/state';
	import Work from '@/components/Work.svelte';
	import { langOf } from '@/copy';
	import type { ProjectId } from '@/data/projects';

	// one canvas for all of these pages, so going from one to the other only moves the camera
	let { children } = $props();
</script>

<Work lang={langOf(page.url.pathname)} id={page.params.id as ProjectId | undefined} />
{@render children()}
