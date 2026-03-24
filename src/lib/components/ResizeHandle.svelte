<script lang="ts">
	import type { SplitDirection } from '$lib/types';

	let {
		onresize,
		direction = 'horizontal'
	}: {
		onresize: (delta: number) => void;
		direction?: SplitDirection;
	} = $props();

	let dragging = $state(false);
	let startPos = $state(0);

	const isVertical = $derived(direction === 'vertical');

	function onpointerdown(e: PointerEvent) {
		dragging = true;
		startPos = isVertical ? e.clientY : e.clientX;
		(e.target as HTMLElement).setPointerCapture(e.pointerId);
	}

	function onpointermove(e: PointerEvent) {
		if (!dragging) return;
		const current = isVertical ? e.clientY : e.clientX;
		const delta = current - startPos;
		startPos = current;
		onresize(delta);
	}

	function onpointerup() {
		dragging = false;
	}
</script>

{#if isVertical}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="h-1 shrink-0 cursor-row-resize bg-neutral-800 transition-colors hover:bg-neutral-600"
		class:bg-neutral-600={dragging}
		role="separator"
		aria-orientation="horizontal"
		tabindex={-1}
		{onpointerdown}
		{onpointermove}
		{onpointerup}
	></div>
{:else}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="w-1 shrink-0 cursor-col-resize bg-neutral-800 transition-colors hover:bg-neutral-600"
		class:bg-neutral-600={dragging}
		role="separator"
		aria-orientation="vertical"
		tabindex={-1}
		{onpointerdown}
		{onpointermove}
		{onpointerup}
	></div>
{/if}
