<script lang="ts">
	import Home from '@/components/site/Home.svelte';

	let { data } = $props();
</script>

<Home lang="en" stars={data.stars} />
