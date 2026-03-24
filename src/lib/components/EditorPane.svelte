<script module lang="ts">
	// Persists backlinks toggle state per pane across component re-mounts
	const backlinkToggleMap = new Map<string, Set<string>>();
	const previewToggleMap = new Map<string, Set<string>>();
</script>

<script lang="ts">
	import type { LeafPane } from '$lib/types';
	import { vault } from '$lib/stores.svelte';
	import Editor from './Editor.svelte';
	import Backlinks from './Backlinks.svelte';
	import MarkdownPreview from './MarkdownPreview.svelte';
	import ResizeHandle from './ResizeHandle.svelte';

	let {
		pane,
		onchange,
		onwikilinkclick,
		onfileselect,
		onclosetab,
		onsplitdrop,
		onrename
	}: {
		pane: LeafPane;
		onchange: (content: string) => void;
		onwikilinkclick: (target: string) => void;
		onfileselect: (path: string) => void;
		onclosetab: (paneId: string, path: string) => void;
		onsplitdrop: (paneId: string, path: string, zone: 'center' | 'left' | 'right' | 'top' | 'bottom', sourcePaneId?: string) => void;
		onrename?: (oldPath: string, newPath: string) => void;
	} = $props();

	let dropZone = $state<'center' | 'left' | 'right' | 'top' | 'bottom' | null>(null);
	let isDraggingOver = $state(false);
	let dragEnterCount = $state(0);
	let paneEl: HTMLDivElement | undefined = $state();
	let renamingTabPath = $state<string | null>(null);
	let renameValue = $state('');
	// Module-level map persists toggle state across component re-mounts caused by pane tree updates
	let backlinksVersion = $state(0);
	function getBacklinksSet(): Set<string> {
		if (!backlinkToggleMap.has(pane.id)) backlinkToggleMap.set(pane.id, new Set());
		return backlinkToggleMap.get(pane.id)!;
	}
	const showBacklinks = $derived.by(() => {
		backlinksVersion; // reactive dependency
		const path = pane.activeTabPath;
		const set = getBacklinksSet();
		const result = path ? set.has(path) : false;
		console.log('[Backlinks] showBacklinks derived:', { paneId: pane.id, activeTabPath: path, setContents: [...set], result });
		return result;
	});

	let previewVersion = $state(0);
	function getPreviewSet(): Set<string> {
		if (!previewToggleMap.has(pane.id)) previewToggleMap.set(pane.id, new Set());
		return previewToggleMap.get(pane.id)!;
	}
	const showPreview = $derived.by(() => {
		previewVersion;
		const path = pane.activeTabPath;
		const set = getPreviewSet();
		return path ? set.has(path) : false;
	});
	const showRightPanel = $derived(showBacklinks || showPreview);
	let rightPanelWidth = $state(288);
	function onRightPanelResize(delta: number) {
		rightPanelWidth = Math.max(200, Math.min(600, rightPanelWidth - delta));
	}

	const isActive = $derived(vault.activePaneId === pane.id);
	const content = $derived(pane.activeTabPath ? (vault.tabContents.get(pane.activeTabPath) ?? '') : '');
	// Files that link TO this note (incoming)
	const paneBacklinks = $derived.by(() => {
		const path = pane.activeTabPath;
		if (!path) return [];
		const result = vault.files.filter((f) => f.links.includes(path));
		console.log('[Backlinks] incoming (links TO this):', { activeTabPath: path, matchingFiles: result.map(f => f.path) });
		return result;
	});
	// Files that this note links TO (outgoing)
	const paneOutgoingLinks = $derived.by(() => {
		const path = pane.activeTabPath;
		if (!path) return [];
		const currentFile = vault.files.find((f) => f.path === path);
		if (!currentFile) return [];
		const result = currentFile.links
			.map((link) => vault.files.find((f) => f.path === link))
			.filter((f): f is NonNullable<typeof f> => f != null);
		console.log('[Backlinks] outgoing (this links TO):', { activeTabPath: path, matchingFiles: result.map(f => f.path) });
		return result;
	});

	function hasVaultFile(dt: DataTransfer | null | undefined): boolean {
		if (!dt) return false;
		return Array.prototype.includes.call(dt.types, 'application/x-vault-file');
	}

	function activatePane() {
		vault.activePaneId = pane.id;
	}

	function selectTab(path: string) {
		activatePane();
		const leaf = pane;
		if (leaf.activeTabPath !== path) {
			onfileselect(path);
		}
	}

	function closeTab(e: MouseEvent, path: string) {
		e.stopPropagation();
		onclosetab(pane.id, path);
	}

	function onmiddleclick(e: MouseEvent, path: string) {
		if (e.button === 1) {
			e.preventDefault();
			onclosetab(pane.id, path);
		}
	}

	function startTabRename(path: string) {
		if (!onrename) return;
		renamingTabPath = path;
		const fileName = path.split('/').pop() ?? '';
		renameValue = fileName.replace(/\.md$/, '');
	}

	function commitTabRename() {
		if (!renamingTabPath || !onrename) return;
		const newName = renameValue.trim();
		if (!newName) {
			cancelTabRename();
			return;
		}
		const dir = renamingTabPath.split('/').slice(0, -1).join('/');
		const newPath = dir ? `${dir}/${newName}.md` : `${newName}.md`;
		if (newPath !== renamingTabPath) {
			onrename(renamingTabPath, newPath);
		}
		renamingTabPath = null;
	}

	function cancelTabRename() {
		renamingTabPath = null;
		renameValue = '';
	}

	function onTabRenameKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			commitTabRename();
		} else if (e.key === 'Escape') {
			e.preventDefault();
			cancelTabRename();
		}
	}

	function getDropZone(e: DragEvent): 'center' | 'left' | 'right' | 'top' | 'bottom' {
		if (!paneEl) return 'center';
		const rect = paneEl.getBoundingClientRect();
		const x = (e.clientX - rect.left) / rect.width;
		const y = (e.clientY - rect.top) / rect.height;
		const edgeThreshold = 0.25;

		if (x < edgeThreshold) return 'left';
		if (x > 1 - edgeThreshold) return 'right';
		if (y < edgeThreshold) return 'top';
		if (y > 1 - edgeThreshold) return 'bottom';
		return 'center';
	}

	// Use capture-phase event listeners so we intercept drag events BEFORE
	// CodeMirror (a child element) can handle them in the bubble phase.
	$effect(() => {
		if (!paneEl) return;
		const el = paneEl;

		function handleDragEnter(e: DragEvent) {
			if (!hasVaultFile(e.dataTransfer)) return;
			e.preventDefault();
			dragEnterCount++;
			isDraggingOver = true;
		}

		function handleDragOver(e: DragEvent) {
			if (!hasVaultFile(e.dataTransfer)) return;
			// Must preventDefault on every dragover to remain a valid drop target
			e.preventDefault();
			e.stopPropagation();
			if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
			dropZone = getDropZone(e);
		}

		function handleDragLeave(e: DragEvent) {
			dragEnterCount--;
			if (dragEnterCount <= 0) {
				dragEnterCount = 0;
				isDraggingOver = false;
				dropZone = null;
			}
		}

		function handleDrop(e: DragEvent) {
			if (!hasVaultFile(e.dataTransfer)) return;
			e.preventDefault();
			e.stopPropagation();
			const path = e.dataTransfer?.getData('application/x-vault-file');
			const sourcePaneId = e.dataTransfer?.getData('application/x-vault-source-pane') || undefined;
			isDraggingOver = false;
			dragEnterCount = 0;
			if (!path) {
				dropZone = null;
				return;
			}
			const zone = dropZone ?? 'center';
			dropZone = null;
			onsplitdrop(pane.id, path, zone, sourcePaneId);
		}

		// Capture phase = fires before any child handlers (including CodeMirror)
		el.addEventListener('dragenter', handleDragEnter, { capture: true });
		el.addEventListener('dragover', handleDragOver, { capture: true });
		el.addEventListener('dragleave', handleDragLeave, { capture: true });
		el.addEventListener('drop', handleDrop, { capture: true });

		return () => {
			el.removeEventListener('dragenter', handleDragEnter, { capture: true });
			el.removeEventListener('dragover', handleDragOver, { capture: true });
			el.removeEventListener('dragleave', handleDragLeave, { capture: true });
			el.removeEventListener('drop', handleDrop, { capture: true });
		};
	});
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={paneEl}
	class="flex h-full flex-col relative {isActive ? 'ring-1 ring-violet-500/30' : ''}"
	onclick={activatePane}
>
	<!-- Tab bar -->
	{#if pane.tabs.length > 0}
		<div class="flex items-center border-b border-neutral-800 bg-neutral-950 overflow-x-auto">
			{#each pane.tabs as tab}
				{#if renamingTabPath === tab.path}
					<div class="flex items-center border-r border-neutral-800 px-1 py-1">
						<!-- svelte-ignore a11y_autofocus -->
						<input
							type="text"
							bind:value={renameValue}
							onkeydown={onTabRenameKeydown}
							onblur={commitTabRename}
							autofocus
							class="w-32 rounded bg-neutral-800 px-2 py-0.5 text-sm text-neutral-200 outline-none ring-1 ring-violet-500"
						/>
					</div>
				{:else}
					<button
						class="group flex items-center gap-1.5 border-r border-neutral-800 px-3 py-1.5 text-sm whitespace-nowrap transition-colors"
						class:bg-neutral-900={tab.path === pane.activeTabPath}
						class:text-neutral-200={tab.path === pane.activeTabPath}
						class:text-neutral-500={tab.path !== pane.activeTabPath}
						class:hover:bg-neutral-800={tab.path !== pane.activeTabPath}
						onclick={() => selectTab(tab.path)}
						ondblclick={() => startTabRename(tab.path)}
						onmousedown={(e) => onmiddleclick(e, tab.path)}
						draggable="true"
						ondragstart={(e) => {
							if (!e.dataTransfer) return;
							e.dataTransfer.effectAllowed = 'move';
							e.dataTransfer.setData('application/x-vault-file', tab.path);
							e.dataTransfer.setData('application/x-vault-source-pane', pane.id);
						}}
					>
						<span class="truncate max-w-[150px]">{tab.title}</span>
						{#if tab.isUnsaved}
							<span class="text-xs text-neutral-500">●</span>
						{/if}
						<span
							class="ml-1 rounded p-0.5 text-xs text-neutral-600 opacity-0 transition-opacity hover:bg-neutral-700 hover:text-neutral-300 group-hover:opacity-100"
							onclick={(e) => closeTab(e, tab.path)}
							role="button"
							tabindex={-1}
						>✕</span>
					</button>
				{/if}
			{/each}
			<div class="flex-1"></div>
			<button
				class="flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors mr-1"
				class:bg-neutral-800={showPreview}
				class:text-neutral-200={showPreview}
				class:text-neutral-500={!showPreview}
				class:hover:bg-neutral-800={!showPreview}
				onclick={(e) => {
				e.stopPropagation();
				const path = pane.activeTabPath;
				if (!path) return;
				const set = getPreviewSet();
				if (set.has(path)) set.delete(path);
				else set.add(path);
				previewVersion++;
			}}
				title="Preview"
			>
				<svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
					<path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
				</svg>
				{#if vault.buttonLabels}Preview{/if}
			</button>
			<button
				class="flex items-center gap-1.5 rounded px-2 py-1 text-xs transition-colors mr-1"
				class:bg-neutral-800={showBacklinks}
				class:text-neutral-200={showBacklinks}
				class:text-neutral-500={!showBacklinks}
				class:hover:bg-neutral-800={!showBacklinks}
				onclick={(e) => {
				e.stopPropagation();
				const path = pane.activeTabPath;
				if (!path) return;
				const set = getBacklinksSet();
				const wasOn = set.has(path);
				if (wasOn) set.delete(path);
				else set.add(path);
				backlinksVersion++;
			}}
				title="Backlinks"
			>
				<svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101" />
					<path stroke-linecap="round" stroke-linejoin="round" d="M10.172 13.828a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.102 1.101" />
				</svg>
				{#if vault.buttonLabels}Backlinks{/if}
			</button>
		</div>
	{/if}

	<!-- Editor + right panel area -->
	{#if pane.activeTabPath}
		<div class="flex flex-1 overflow-hidden">
			<!-- Editor -->
			<div class="flex-1 overflow-hidden">
				<Editor
					{content}
					{onchange}
					{onwikilinkclick}
					files={vault.files.map(f => ({ path: f.path, title: f.title }))}
					colorTheme={vault.theme}
				/>
			</div>

			<!-- Right panel: preview and/or backlinks -->
			{#if showRightPanel}
				<ResizeHandle direction="horizontal" onresize={onRightPanelResize} />
				<div class="flex flex-col overflow-hidden bg-neutral-950 shrink-0" style:width="{rightPanelWidth}px">
					{#if showPreview}
						<div class="min-h-0 overflow-y-auto" class:flex-1={true}>
							<MarkdownPreview {content} {onwikilinkclick} />
						</div>
					{/if}
					{#if showPreview && showBacklinks}
						<div class="border-t border-neutral-800"></div>
					{/if}
					{#if showBacklinks}
						<div class="overflow-y-auto" class:flex-1={!showPreview} class:max-h-[50%]={showPreview}>
							<Backlinks
								backlinks={paneBacklinks}
								outgoingLinks={paneOutgoingLinks}
								activeFilePath={pane.activeTabPath}
								onfileselect={onfileselect}
							/>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	{:else}
		<div class="flex flex-1 items-center justify-center text-neutral-500">
			<p class="text-sm">No tabs open — drag a file here</p>
		</div>
	{/if}

	<!-- Drop zone overlay (visual only, pointer-events-none since capture handlers do the work) -->
	{#if isDraggingOver}
		<div class="pointer-events-none absolute inset-0 z-20">
			{#if dropZone === 'center' || !dropZone}
				<div class="absolute inset-0 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
			{:else if dropZone === 'left'}
				<div class="absolute inset-y-0 left-0 w-1/2 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
			{:else if dropZone === 'right'}
				<div class="absolute inset-y-0 right-0 w-1/2 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
			{:else if dropZone === 'top'}
				<div class="absolute inset-x-0 top-0 h-1/2 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
			{:else if dropZone === 'bottom'}
				<div class="absolute inset-x-0 bottom-0 h-1/2 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
			{/if}
		</div>
	{/if}
</div>
