<script lang="ts">
	import { vault } from '$lib/stores.svelte';

	let { open = $bindable(false) }: { open: boolean } = $props();

	let selectedCategory = $state('general');
	let searchQuery = $state('');

	const categories = [
		{ id: 'general', label: 'General', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z' },
		{ id: 'appearance', label: 'Appearance', icon: 'M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z' },
		{ id: 'shortcuts', label: 'Commands', icon: 'M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25' },
		{ id: 'ai', label: 'AI', icon: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z' }
	];

	interface SettingDef {
		id: string;
		label: string;
		category: string;
	}

	const allSettings: SettingDef[] = [
		{ id: 'restoreSession', label: 'Restore session', category: 'general' },
		{ id: 'theme', label: 'Theme', category: 'appearance' },
		{ id: 'accentColor', label: 'Accent color', category: 'appearance' },
		{ id: 'buttonLabels', label: 'Button labels', category: 'appearance' },
		{ id: 'aiApiUrl', label: 'API endpoint', category: 'ai' },
		{ id: 'aiApiKey', label: 'API key', category: 'ai' },
		{ id: 'aiModel', label: 'Model', category: 'ai' },
		{ id: 'aiSystemPrompt', label: 'System prompt', category: 'ai' }
	];

	const colorPresets = [
		{ name: 'Teal', hue: 175 },
		{ name: 'Blue', hue: 240 },
		{ name: 'Violet', hue: 280 },
		{ name: 'Rose', hue: 350 },
		{ name: 'Amber', hue: 85 },
		{ name: 'Green', hue: 145 }
	];

	const shortcuts = [
		{ keys: 'Ctrl+P', action: 'Command palette' },
		{ keys: 'Ctrl+G', action: 'Toggle graph panel' },
		{ keys: 'Ctrl+Click', action: 'Follow wikilink' },
		{ keys: 'Middle click', action: 'Close tab' },
		{ keys: 'Double click tab', action: 'Rename note' },
		{ keys: 'Drag file', action: 'Move to pane / split' },
		{ keys: 'Shift+Drag', action: 'Root-level split' }
	];

	const filteredSettings = $derived.by(() => {
		const q = searchQuery.toLowerCase();
		const filtered = q
			? allSettings.filter((s) => s.label.toLowerCase().includes(q))
			: allSettings.filter((s) => s.category === selectedCategory);
		return filtered;
	});

	const filteredShortcuts = $derived.by(() => {
		const q = searchQuery.toLowerCase();
		if (!q) return shortcuts;
		return shortcuts.filter((s) => s.keys.toLowerCase().includes(q) || s.action.toLowerCase().includes(q));
	});

	const activeCategory = $derived(
		searchQuery ? null : selectedCategory
	);

	const showShortcuts = $derived(
		searchQuery ? filteredShortcuts.length > 0 : selectedCategory === 'shortcuts'
	);

	const showSettings = $derived(
		searchQuery ? filteredSettings.length > 0 : selectedCategory !== 'shortcuts'
	);

	// Global keydown listener for Escape
	$effect(() => {
		if (!open) return;

		function onKeydown(e: KeyboardEvent) {
			if (e.key === 'Escape') {
				e.stopPropagation();
				open = false;
			}
		}

		document.addEventListener('keydown', onKeydown, { capture: true });
		return () => document.removeEventListener('keydown', onKeydown, { capture: true });
	});

	function handleBackdropClick(e: MouseEvent) {
		if (e.target === e.currentTarget) {
			open = false;
		}
	}
</script>

{#if open}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<!-- svelte-ignore a11y_interactive_supports_focus -->
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
		role="dialog"
		aria-modal="true"
		aria-label="Settings"
		onclick={handleBackdropClick}
	>
		<div class="flex h-[520px] w-[680px] overflow-hidden rounded-lg border border-neutral-700 bg-neutral-900 shadow-2xl">
			<!-- Left sidebar -->
			<div class="flex w-[200px] flex-col border-r border-neutral-700 bg-neutral-950">
				<!-- Search -->
				<div class="p-3">
					<input
						type="text"
						placeholder="Search settings..."
						bind:value={searchQuery}
						class="w-full rounded bg-neutral-800 px-3 py-1.5 text-sm text-neutral-200 outline-none placeholder:text-neutral-500 focus:ring-1 focus:ring-violet-500"
					/>
				</div>
				<!-- Category list -->
				<nav class="flex-1 overflow-y-auto px-2 pb-2">
					{#each categories as cat}
						<button
							class="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm transition-colors {activeCategory === cat.id ? 'bg-neutral-800 text-neutral-100' : 'text-neutral-400 hover:bg-neutral-800/50 hover:text-neutral-200'}"
							onclick={() => { selectedCategory = cat.id; searchQuery = ''; }}
						>
							<svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
								<path stroke-linecap="round" stroke-linejoin="round" d={cat.icon} />
							</svg>
							{cat.label}
						</button>
					{/each}
				</nav>
			</div>

			<!-- Right content -->
			<div class="flex flex-1 flex-col overflow-y-auto">
				<div class="flex items-center justify-between border-b border-neutral-700 px-6 py-4">
					<h2 class="text-lg font-semibold text-neutral-100">
						{#if searchQuery}
							Search results
						{:else}
							{categories.find(c => c.id === selectedCategory)?.label ?? ''}
						{/if}
					</h2>
					<button
						class="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
						onclick={() => open = false}
						title="Close"
					>
						<svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
						</svg>
					</button>
				</div>

				<div class="flex flex-col gap-6 p-6">
					{#if showSettings}
						{#if searchQuery && filteredSettings.length > 0}
							<div class="text-xs font-medium uppercase tracking-wider text-neutral-500">Settings</div>
						{/if}
						{#each filteredSettings as setting}
							{#if setting.id === 'theme'}
								<div class="flex items-center justify-between">
									<div>
										<div class="text-sm font-medium text-neutral-200">Theme</div>
										<div class="text-xs text-neutral-500">Choose between dark and light appearance</div>
									</div>
									<div class="flex overflow-hidden rounded-md border border-neutral-700">
										<button
											class="px-4 py-1.5 text-sm transition-colors {vault.theme === 'dark' ? 'bg-violet-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:text-neutral-200'}"
											onclick={() => vault.theme = 'dark'}
										>
											Dark
										</button>
										<button
											class="px-4 py-1.5 text-sm transition-colors {vault.theme === 'light' ? 'bg-violet-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:text-neutral-200'}"
											onclick={() => vault.theme = 'light'}
										>
											Light
										</button>
									</div>
								</div>
							{:else if setting.id === 'accentColor'}
								<div>
									<div class="flex items-center justify-between">
										<div>
											<div class="text-sm font-medium text-neutral-200">Accent color</div>
											<div class="text-xs text-neutral-500">Customize the UI highlight color</div>
										</div>
										<div class="flex items-center gap-1.5">
											{#each colorPresets as preset}
												<button
													class="h-6 w-6 rounded-full border-2 transition-all {vault.accentColor === preset.hue ? 'scale-110' : 'hover:scale-105'}"
													style="background: oklch(0.55 0.15 {preset.hue}); border-color: {vault.accentColor === preset.hue ? 'var(--color-neutral-200)' : 'transparent'}"
													onclick={() => vault.accentColor = preset.hue}
													title={preset.name}
												></button>
											{/each}
										</div>
									</div>
									<div class="mt-3 flex items-center gap-3">
										<input
											type="range"
											min="0"
											max="360"
											step="1"
											bind:value={vault.accentColor}
											class="accent-color-slider h-2 flex-1 cursor-pointer appearance-none rounded-full"
										/>
										<div
											class="h-5 w-5 shrink-0 rounded-full"
											style="background: oklch(0.55 0.15 {vault.accentColor})"
										></div>
									</div>
								</div>
							{:else if setting.id === 'buttonLabels'}
								<div class="flex items-center justify-between">
									<div>
										<div class="text-sm font-medium text-neutral-200">Button labels</div>
										<div class="text-xs text-neutral-500">Show text labels next to sidebar and toolbar icons</div>
									</div>
									<button
										class="relative h-6 w-11 rounded-full transition-colors {vault.buttonLabels ? 'bg-violet-600' : 'bg-neutral-700'}"
										onclick={() => vault.buttonLabels = !vault.buttonLabels}
										role="switch"
										aria-checked={vault.buttonLabels}
										aria-label="Toggle button labels"
									>
										<span
											class="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform {vault.buttonLabels ? 'translate-x-5' : 'translate-x-0'}"
										></span>
									</button>
								</div>
							{:else if setting.id === 'restoreSession'}
								<div class="flex items-center justify-between">
									<div>
										<div class="text-sm font-medium text-neutral-200">Restore session</div>
										<div class="text-xs text-neutral-500">Reopen tabs and pane layout when opening this vault</div>
									</div>
									<button
										class="relative h-6 w-11 rounded-full transition-colors {vault.restoreSession ? 'bg-violet-600' : 'bg-neutral-700'}"
										onclick={() => vault.restoreSession = !vault.restoreSession}
										role="switch"
										aria-checked={vault.restoreSession}
										aria-label="Toggle session restore"
									>
										<span
											class="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform {vault.restoreSession ? 'translate-x-5' : 'translate-x-0'}"
										></span>
									</button>
								</div>
							{:else if setting.id === 'aiApiUrl'}
								<div>
									<div class="text-sm font-medium text-neutral-200">API endpoint</div>
									<div class="text-xs text-neutral-500 mb-2">OpenAI-compatible chat completions URL</div>
									<input
										type="text"
										bind:value={vault.aiApiUrl}
										class="w-full rounded bg-neutral-800 px-3 py-1.5 text-sm text-neutral-200 outline-none placeholder:text-neutral-500 focus:ring-1 focus:ring-violet-500"
									/>
								</div>
							{:else if setting.id === 'aiApiKey'}
								<div>
									<div class="text-sm font-medium text-neutral-200">API key</div>
									<div class="text-xs text-neutral-500 mb-2">Stored locally in your vault's .vnote file</div>
									<input
										type="password"
										bind:value={vault.aiApiKey}
										placeholder="sk-…"
										class="w-full rounded bg-neutral-800 px-3 py-1.5 text-sm text-neutral-200 outline-none placeholder:text-neutral-500 focus:ring-1 focus:ring-violet-500"
									/>
								</div>
							{:else if setting.id === 'aiModel'}
								<div>
									<div class="text-sm font-medium text-neutral-200">Model</div>
									<div class="text-xs text-neutral-500 mb-2">e.g. glm-4.5, gpt-4o, claude-3-5-sonnet</div>
									<input
										type="text"
										bind:value={vault.aiModel}
										class="w-full rounded bg-neutral-800 px-3 py-1.5 text-sm text-neutral-200 outline-none placeholder:text-neutral-500 focus:ring-1 focus:ring-violet-500"
									/>
								</div>
							{:else if setting.id === 'aiSystemPrompt'}
								<div>
									<div class="text-sm font-medium text-neutral-200">System prompt</div>
									<div class="text-xs text-neutral-500 mb-2">Injected as the system message on every request</div>
									<textarea
										bind:value={vault.aiSystemPrompt}
										rows={4}
										class="w-full resize-y rounded bg-neutral-800 px-3 py-1.5 text-sm text-neutral-200 outline-none placeholder:text-neutral-500 focus:ring-1 focus:ring-violet-500"
									></textarea>
								</div>
							{/if}
						{/each}
					{/if}

					{#if showShortcuts}
						{#if searchQuery && filteredShortcuts.length > 0}
							<div class="text-xs font-medium uppercase tracking-wider text-neutral-500">Commands</div>
						{/if}
						<div class="flex flex-col gap-1">
							{#each filteredShortcuts as shortcut}
								<div class="flex items-center justify-between rounded px-2 py-2 hover:bg-neutral-800/50">
									<span class="text-sm text-neutral-300">{shortcut.action}</span>
									<kbd class="rounded border border-neutral-700 bg-neutral-800 px-2 py-0.5 text-xs text-neutral-400">{shortcut.keys}</kbd>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	.accent-color-slider {
		background: linear-gradient(
			to right,
			oklch(0.55 0.15 0),
			oklch(0.55 0.15 60),
			oklch(0.55 0.15 120),
			oklch(0.55 0.15 180),
			oklch(0.55 0.15 240),
			oklch(0.55 0.15 300),
			oklch(0.55 0.15 360)
		);
	}

	.accent-color-slider::-webkit-slider-thumb {
		-webkit-appearance: none;
		appearance: none;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: white;
		border: 2px solid #666;
		cursor: pointer;
	}

	.accent-color-slider::-moz-range-thumb {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: white;
		border: 2px solid #666;
		cursor: pointer;
	}
</style>
