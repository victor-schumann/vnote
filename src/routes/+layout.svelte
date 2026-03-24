<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Vault</title>
</svelte:head>

<div class="h-screen w-screen overflow-hidden bg-neutral-950 text-neutral-100">
	{@render children()}
</div>
