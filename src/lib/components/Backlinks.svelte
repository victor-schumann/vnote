<script lang="ts">
	import type { FileRecord } from '$lib/db';

	let {
		backlinks,
		outgoingLinks,
		activeFilePath,
		onfileselect
	}: {
		backlinks: FileRecord[];
		outgoingLinks: FileRecord[];
		activeFilePath: string | null;
		onfileselect: (path: string) => void;
	} = $props();

	function getSnippet(file: FileRecord, targetPath: string): string {
		if (!targetPath) return '';
		const targetName = targetPath.split('/').pop()?.replace(/\.md$/, '') ?? '';
		const lines = file.body.split('\n');
		const line = lines.find((l) => l.includes(`[[${targetName}`));
		if (!line) return '';
		const trimmed = line.trim();
		return trimmed.length > 120 ? trimmed.slice(0, 120) + '...' : trimmed;
	}
</script>

<div class="bg-neutral-950 p-3 space-y-3">
	<!-- Outgoing links: what this note links to -->
	<div>
		<h3 class="mb-1 text-xs font-semibold uppercase tracking-wider text-neutral-500">
			Links ({outgoingLinks.length})
		</h3>
		{#if outgoingLinks.length > 0}
			<div class="space-y-1">
				{#each outgoingLinks as file}
					<button
						class="block w-full rounded px-2 py-1.5 text-left transition-colors hover:bg-neutral-800"
						onclick={() => onfileselect(file.path)}
					>
						<span class="text-sm font-medium text-neutral-200">{file.title}</span>
					</button>
				{/each}
			</div>
		{:else}
			<p class="text-xs text-neutral-600">This note has no links.</p>
		{/if}
	</div>

	<!-- Incoming links: what links to this note -->
	<div>
		<h3 class="mb-1 text-xs font-semibold uppercase tracking-wider text-neutral-500">
			Backlinks ({backlinks.length})
		</h3>
		{#if backlinks.length > 0}
			<div class="space-y-1">
				{#each backlinks as file}
					<button
						class="block w-full rounded px-2 py-1.5 text-left transition-colors hover:bg-neutral-800"
						onclick={() => onfileselect(file.path)}
					>
						<span class="text-sm font-medium text-neutral-200">{file.title}</span>
						{#if activeFilePath}
							{@const snippet = getSnippet(file, activeFilePath)}
							{#if snippet}
								<p class="mt-0.5 truncate text-xs text-neutral-500">{snippet}</p>
							{/if}
						{/if}
					</button>
				{/each}
			</div>
		{:else}
			<p class="text-xs text-neutral-600">No other files link to this note.</p>
		{/if}
	</div>
</div>
