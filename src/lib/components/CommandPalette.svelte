<script lang="ts">
	import type { FileRecord } from '$lib/db';

	interface Command {
		id: string;
		label: string;
		description?: string;
		action: () => void;
	}

	let {
		open = $bindable(false),
		files,
		commands = [],
		onfileselect
	}: {
		open: boolean;
		files: FileRecord[];
		commands?: Command[];
		onfileselect: (path: string) => void;
	} = $props();

	let query = $state('');
	let selectedIndex = $state(0);
	let inputEl: HTMLInputElement | undefined = $state();

	interface PaletteItem {
		type: 'command' | 'file';
		id: string;
		label: string;
		description?: string;
	}

	let filtered = $derived.by(() => {
		const q = query.toLowerCase();
		const cmdItems: PaletteItem[] = commands
			.filter((c) => !q || c.label.toLowerCase().includes(q) || (c.description?.toLowerCase().includes(q) ?? false))
			.map((c) => ({ type: 'command' as const, id: c.id, label: c.label, description: c.description }));
		const fileItems: PaletteItem[] = files
			.filter((f) => !q || f.title.toLowerCase().includes(q) || f.path.toLowerCase().includes(q))
			.map((f) => ({ type: 'file' as const, id: f.path, label: f.title, description: f.path }));
		return [...cmdItems, ...fileItems];
	});

	$effect(() => {
		if (open) {
			query = '';
			selectedIndex = 0;
			setTimeout(() => inputEl?.focus(), 10);
		}
	});

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			selectedIndex = Math.min(selectedIndex + 1, filtered.length - 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			selectedIndex = Math.max(selectedIndex - 1, 0);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			selectItem(selectedIndex);
		} else if (e.key === 'Escape') {
			open = false;
		}
	}

	function selectItem(index: number) {
		const item = filtered[index];
		if (!item) return;
		if (item.type === 'command') {
			const cmd = commands.find((c) => c.id === item.id);
			if (cmd) cmd.action();
		} else {
			onfileselect(item.id);
		}
		open = false;
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-[15vh]"
		onclick={() => (open = false)}
		onkeydown={() => {}}
		role="presentation"
	>
		<div
			class="w-full max-w-lg overflow-hidden rounded-lg border border-neutral-700 bg-neutral-900 shadow-2xl"
			onclick={(e) => e.stopPropagation()}
			onkeydown={onkeydown}
			role="dialog"
			tabindex={-1}
		>
			<div class="border-b border-neutral-800 p-3">
				<input
					bind:this={inputEl}
					bind:value={query}
					type="text"
					placeholder="Type a command or search notes..."
					class="w-full bg-transparent text-sm text-neutral-100 outline-none placeholder:text-neutral-500"
				/>
			</div>

			<div class="max-h-72 overflow-y-auto py-1">
				{#if filtered.length === 0}
					<p class="px-3 py-6 text-center text-sm text-neutral-500">No results found</p>
				{:else}
					{#each filtered as item, i}
						<button
							class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors"
							class:bg-neutral-800={i === selectedIndex}
							class:text-white={i === selectedIndex}
							class:text-neutral-300={i !== selectedIndex}
							onclick={() => selectItem(i)}
							onmouseenter={() => (selectedIndex = i)}
						>
							{#if item.type === 'command'}
								<span class="rounded bg-violet-600/20 px-1.5 py-0.5 text-[10px] font-medium text-violet-400">CMD</span>
							{/if}
							<span class="truncate font-medium">{item.label}</span>
							{#if item.description}
								<span class="ml-auto truncate text-xs text-neutral-500">{item.description}</span>
							{/if}
						</button>
					{/each}
				{/if}
			</div>
		</div>
	</div>
{/if}
