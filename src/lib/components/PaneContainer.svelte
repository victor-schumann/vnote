<script lang="ts">
	import type { PaneNode } from '$lib/types';
	import EditorPane from './EditorPane.svelte';
	import ResizeHandle from './ResizeHandle.svelte';
	import PaneContainer from './PaneContainer.svelte';

	let {
		pane,
		onchange,
		onwikilinkclick,
		onfileselect,
		onclosetab,
		onsplitdrop,
		onresizesplit,
		onrename
	}: {
		pane: PaneNode;
		onchange: (content: string) => void;
		onwikilinkclick: (target: string) => void;
		onfileselect: (path: string) => void;
		onclosetab: (paneId: string, path: string) => void;
		onsplitdrop: (paneId: string, path: string, zone: 'center' | 'left' | 'right' | 'top' | 'bottom', sourcePaneId?: string) => void;
		onresizesplit: (splitId: string, delta: number, totalSize: number) => void;
		onrename?: (oldPath: string, newPath: string) => void;
	} = $props();

	let containerEl: HTMLDivElement | undefined = $state();
</script>

{#if pane.type === 'leaf'}
	<EditorPane
		{pane}
		{onchange}
		{onwikilinkclick}
		{onfileselect}
		{onclosetab}
		{onsplitdrop}
		{onrename}
	/>
{:else}
	<div
		bind:this={containerEl}
		class="flex h-full w-full"
		class:flex-row={pane.direction === 'horizontal'}
		class:flex-col={pane.direction === 'vertical'}
	>
		<div
			class="overflow-hidden"
			style={pane.direction === 'horizontal'
				? `width: ${pane.ratio * 100}%; height: 100%`
				: `height: ${pane.ratio * 100}%; width: 100%`}
		>
			<PaneContainer
				pane={pane.children[0]}
				{onchange}
				{onwikilinkclick}
				{onfileselect}
				{onclosetab}
				{onsplitdrop}
				{onresizesplit}
				{onrename}
			/>
		</div>

		<ResizeHandle
			direction={pane.direction}
			onresize={(delta) => {
				if (!containerEl) return;
				const rect = containerEl.getBoundingClientRect();
				const totalSize = pane.direction === 'horizontal' ? rect.width : rect.height;
				onresizesplit(pane.id, delta, totalSize);
			}}
		/>

		<div
			class="overflow-hidden"
			style={pane.direction === 'horizontal'
				? `width: ${(1 - pane.ratio) * 100}%; height: 100%`
				: `height: ${(1 - pane.ratio) * 100}%; width: 100%`}
		>
			<PaneContainer
				pane={pane.children[1]}
				{onchange}
				{onwikilinkclick}
				{onfileselect}
				{onclosetab}
				{onsplitdrop}
				{onresizesplit}
				{onrename}
			/>
		</div>
	</div>
{/if}
