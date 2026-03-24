<script lang="ts">
	import type { FileRecord } from '$lib/db';

	let {
		files,
		activeFilePath,
		searchQuery = '',
		emptyFolders = [],
		onfileselect,
		oncreate,
		ondelete,
		onrename,
		onfoldercreate,
		onfolderdelete,
		onfolderrename,
		onmovefile
	}: {
		files: FileRecord[];
		activeFilePath: string | null;
		searchQuery?: string;
		emptyFolders?: string[];
		onfileselect: (path: string) => void;
		oncreate: (parentPath?: string) => void;
		ondelete?: (path: string) => void;
		onrename?: (oldPath: string, newPath: string) => void;
		onfoldercreate?: (parentPath: string) => void;
		onfolderdelete?: (path: string) => void;
		onfolderrename?: (oldPath: string, newPath: string) => void;
		onmovefile?: (oldPath: string, newPath: string) => void;
	} = $props();

	interface TreeNode {
		name: string;
		path: string;
		children?: TreeNode[];
		file?: FileRecord;
		expanded: boolean;
	}

	let expandedDirs = $state<Set<string>>(new Set());
	let renamingPath = $state<string | null>(null);
	let renameValue = $state('');
	let dropTargetPath = $state<string | null>(null);

	let tree = $derived(buildTree(files));

	function buildTree(files: FileRecord[]): TreeNode[] {
		const root: TreeNode[] = [];

		const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));

		for (const file of sorted) {
			const parts = file.path.split('/');
			let current = root;

			for (let i = 0; i < parts.length; i++) {
				const name = parts[i];
				const fullPath = parts.slice(0, i + 1).join('/');
				const isFile = i === parts.length - 1;

				let existing = current.find((n) => n.name === name);

				if (!existing) {
					existing = {
						name,
						path: fullPath,
						expanded: expandedDirs.has(fullPath),
						...(isFile ? { file } : { children: [] })
					};
					current.push(existing);
				}

				if (!isFile && existing.children) {
					current = existing.children;
				}
			}
		}

		// Inject empty folders into the tree
		for (const folderPath of emptyFolders) {
			const parts = folderPath.split('/');
			let current = root;

			for (let i = 0; i < parts.length; i++) {
				const name = parts[i];
				const fullPath = parts.slice(0, i + 1).join('/');

				let existing = current.find((n) => n.name === name);

				if (!existing) {
					existing = {
						name,
						path: fullPath,
						expanded: expandedDirs.has(fullPath),
						children: []
					};
					current.push(existing);
				}

				if (existing.children) {
					current = existing.children;
				}
			}
		}

		return sortNodes(root);
	}

	function sortNodes(nodes: TreeNode[]): TreeNode[] {
		nodes.sort((a, b) => {
			// Folders first
			if (a.children && !b.children) return -1;
			if (!a.children && b.children) return 1;
			return a.name.localeCompare(b.name);
		});
		for (const node of nodes) {
			if (node.children) sortNodes(node.children);
		}
		return nodes;
	}

	function toggleDir(path: string) {
		if (expandedDirs.has(path)) {
			expandedDirs.delete(path);
		} else {
			expandedDirs.add(path);
		}
		expandedDirs = new Set(expandedDirs);
	}

	let contextMenu = $state<{ x: number; y: number; path: string; kind: 'file' | 'folder' } | null>(null);

	function oncontextmenu(e: MouseEvent, path: string, kind: 'file' | 'folder') {
		e.preventDefault();
		contextMenu = { x: e.clientX, y: e.clientY, path, kind };
	}

	function closeContextMenu() {
		contextMenu = null;
	}

	function startRename(path: string) {
		renamingPath = path;
		const fileName = path.split('/').pop() ?? '';
		renameValue = fileName.replace(/\.md$/, '');
	}

	function commitRename() {
		if (!renamingPath || !onrename) return;
		const newName = renameValue.trim();
		if (!newName) {
			cancelRename();
			return;
		}
		const dir = renamingPath.split('/').slice(0, -1).join('/');
		const newPath = dir ? `${dir}/${newName}.md` : `${newName}.md`;
		if (newPath !== renamingPath) {
			onrename(renamingPath, newPath);
		}
		renamingPath = null;
	}

	function cancelRename() {
		renamingPath = null;
		renameValue = '';
	}

	function onRenameKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			commitRename();
		} else if (e.key === 'Escape') {
			e.preventDefault();
			cancelRename();
		}
	}

	let renamingFolderPath = $state<string | null>(null);
	let renameFolderValue = $state('');

	function startFolderRename(path: string) {
		renamingFolderPath = path;
		renameFolderValue = path.split('/').pop() ?? '';
	}

	function commitFolderRename() {
		if (!renamingFolderPath || !onfolderrename) return;
		const newName = renameFolderValue.trim();
		if (!newName) {
			cancelFolderRename();
			return;
		}
		const parts = renamingFolderPath.split('/');
		parts[parts.length - 1] = newName;
		const newPath = parts.join('/');
		if (newPath !== renamingFolderPath) {
			onfolderrename(renamingFolderPath, newPath);
		}
		renamingFolderPath = null;
	}

	function cancelFolderRename() {
		renamingFolderPath = null;
		renameFolderValue = '';
	}

	function onFolderRenameKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			e.preventDefault();
			commitFolderRename();
		} else if (e.key === 'Escape') {
			e.preventDefault();
			cancelFolderRename();
		}
	}

	function ondragstart(e: DragEvent, path: string, title: string) {
		if (!e.dataTransfer) return;
		e.dataTransfer.setData('application/x-vault-file', path);
		e.dataTransfer.setData('text/plain', title);
		e.dataTransfer.effectAllowed = 'move';
	}

	function onFolderDragover(e: DragEvent, folderPath: string) {
		if (!e.dataTransfer || !onmovefile) return;
		if (!Array.prototype.includes.call(e.dataTransfer.types, 'application/x-vault-file')) return;
		e.preventDefault();
		e.dataTransfer.dropEffect = 'move';
		dropTargetPath = folderPath;
	}

	function onFolderDragleave(e: DragEvent, folderPath: string) {
		if (dropTargetPath === folderPath) {
			dropTargetPath = null;
		}
	}

	function onFolderDrop(e: DragEvent, folderPath: string) {
		dropTargetPath = null;
		if (!e.dataTransfer || !onmovefile) return;
		const filePath = e.dataTransfer.getData('application/x-vault-file');
		if (!filePath) return;
		e.preventDefault();

		const fileName = filePath.split('/').pop()!;
		const newPath = folderPath ? `${folderPath}/${fileName}` : fileName;
		if (newPath !== filePath) {
			onmovefile(filePath, newPath);
		}
	}
</script>

<svelte:window onclick={closeContextMenu} />

<div class="flex h-full flex-col">
	<!-- New note button -->
	<div class="flex items-center gap-1 border-b border-neutral-800 p-2">
		<button
			class="flex-1 rounded bg-neutral-800 px-3 py-1.5 text-left text-sm text-neutral-300 transition-colors hover:bg-neutral-700"
			onclick={() => oncreate()}
		>
			+ Note
		</button>
		{#if onfoldercreate}
			<button
				class="rounded bg-neutral-800 px-3 py-1.5 text-sm text-neutral-300 transition-colors hover:bg-neutral-700"
				onclick={() => onfoldercreate('')}
			>
				+ Folder
			</button>
		{/if}
	</div>

	<!-- File tree -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="flex-1 overflow-y-auto p-1"
		ondragover={(e) => onFolderDragover(e, '')}
		ondragleave={(e) => onFolderDragleave(e, '')}
		ondrop={(e) => onFolderDrop(e, '')}
	>
		{#snippet treeNode(node: TreeNode, depth: number)}
			{#if node.children}
				<!-- Folder -->
				{#if renamingFolderPath === node.path}
					<div
						class="flex items-center px-2 py-1"
						style="padding-left: {depth * 12 + 8}px"
					>
						<!-- svelte-ignore a11y_autofocus -->
						<input
							type="text"
							bind:value={renameFolderValue}
							onkeydown={onFolderRenameKeydown}
							onblur={commitFolderRename}
							autofocus
							class="w-full rounded bg-neutral-800 px-2 py-0.5 text-sm text-neutral-200 outline-none ring-1 ring-violet-500"
						/>
					</div>
				{:else}
					<button
						class="flex w-full items-center gap-1 rounded px-2 py-1 text-left text-sm text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
						class:ring-1={dropTargetPath === node.path}
						class:ring-violet-500={dropTargetPath === node.path}
						style="padding-left: {depth * 12 + 8}px"
						onclick={() => toggleDir(node.path)}
						ondblclick={() => startFolderRename(node.path)}
						oncontextmenu={(e) => oncontextmenu(e, node.path, 'folder')}
						ondragover={(e) => { e.stopPropagation(); onFolderDragover(e, node.path); }}
						ondragleave={(e) => onFolderDragleave(e, node.path)}
						ondrop={(e) => { e.stopPropagation(); onFolderDrop(e, node.path); }}
					>
						<span class="text-xs">{node.expanded ? '▾' : '▸'}</span>
						<span>{node.name}</span>
					</button>
				{/if}
				{#if node.expanded && node.children}
					{#each node.children as child}
						{@render treeNode(child, depth + 1)}
					{/each}
				{/if}
			{:else if node.file}
				<!-- File -->
				{#if renamingPath === node.file.path}
					<div
						class="flex items-center px-2 py-1"
						style="padding-left: {depth * 12 + 8}px"
					>
						<!-- svelte-ignore a11y_autofocus -->
						<input
							type="text"
							bind:value={renameValue}
							onkeydown={onRenameKeydown}
							onblur={commitRename}
							autofocus
							class="w-full rounded bg-neutral-800 px-2 py-0.5 text-sm text-neutral-200 outline-none ring-1 ring-violet-500"
						/>
					</div>
				{:else}
					<button
						class="flex w-full items-center rounded px-2 py-1 text-left text-sm transition-colors hover:bg-neutral-800"
						class:bg-neutral-800={activeFilePath === node.file.path}
						class:text-neutral-100={activeFilePath === node.file.path}
						class:text-neutral-300={activeFilePath !== node.file.path}
						style="padding-left: {depth * 12 + 8}px"
						onclick={() => onfileselect(node.file!.path)}
						ondblclick={() => startRename(node.file!.path)}
						oncontextmenu={(e) => oncontextmenu(e, node.file!.path, 'file')}
						draggable="true"
						ondragstart={(e) => ondragstart(e, node.file!.path, node.file!.title)}
					>
						<span class="truncate">{node.file.title}</span>
					</button>
				{/if}
			{/if}
		{/snippet}

		{#each tree as node}
			{@render treeNode(node, 0)}
		{/each}

		{#if files.length === 0 && emptyFolders.length === 0}
			<p class="p-4 text-center text-sm text-neutral-500">No notes yet</p>
		{/if}
	</div>
</div>

<!-- Context menu -->
{#if contextMenu}
	<div
		class="fixed z-50 min-w-[140px] rounded border border-neutral-700 bg-neutral-900 py-1 shadow-lg"
		style="left: {contextMenu.x}px; top: {contextMenu.y}px"
	>
		{#if contextMenu.kind === 'file'}
			{#if onrename}
				<button
					class="block w-full px-3 py-1.5 text-left text-sm text-neutral-300 hover:bg-neutral-800"
					onclick={() => {
						startRename(contextMenu!.path);
						closeContextMenu();
					}}
				>
					Rename
				</button>
			{/if}
			{#if ondelete}
				<button
					class="block w-full px-3 py-1.5 text-left text-sm text-red-400 hover:bg-neutral-800"
					onclick={() => {
						ondelete?.(contextMenu!.path);
						closeContextMenu();
					}}
				>
					Delete
				</button>
			{/if}
		{:else}
			<button
				class="block w-full px-3 py-1.5 text-left text-sm text-neutral-300 hover:bg-neutral-800"
				onclick={() => {
					oncreate(contextMenu!.path);
					closeContextMenu();
				}}
			>
				New Note Here
			</button>
			{#if onfoldercreate}
				<button
					class="block w-full px-3 py-1.5 text-left text-sm text-neutral-300 hover:bg-neutral-800"
					onclick={() => {
						onfoldercreate?.(contextMenu!.path);
						closeContextMenu();
					}}
				>
					New Subfolder
				</button>
			{/if}
			{#if onfolderrename}
				<button
					class="block w-full px-3 py-1.5 text-left text-sm text-neutral-300 hover:bg-neutral-800"
					onclick={() => {
						startFolderRename(contextMenu!.path);
						closeContextMenu();
					}}
				>
					Rename
				</button>
			{/if}
			{#if onfolderdelete}
				<button
					class="block w-full px-3 py-1.5 text-left text-sm text-red-400 hover:bg-neutral-800"
					onclick={() => {
						onfolderdelete?.(contextMenu!.path);
						closeContextMenu();
					}}
				>
					Delete
				</button>
			{/if}
		{/if}
	</div>
{/if}
