<script lang="ts">
	import { page } from '$app/state';
	import Home from '@/components/Home.svelte';
	import { langOf } from '@/copy';
</script>

<Home lang={langOf(page.url.pathname)} />
