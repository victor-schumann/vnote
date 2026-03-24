<script lang="ts">
	import { browser } from '$app/environment';
	import { vault } from '$lib/stores.svelte';
	import {
		isFileSystemAccessSupported,
		openVault,
		restoreVault,
		requestPermission,
		readFile,
		writeFile,
		createFile,
		deleteFile,
		renameFile,
		syncVault,
		createFolder,
		deleteFolder,
		renameFolder,
		readProjectSettings,
		writeProjectSettings
	} from '$lib/fs';
	import { db } from '$lib/db';
	import { parseWikiLinks, resolveTarget, extractTags } from '$lib/utils/wikilinks';
	import {
		createLeaf,
		findLeaf,
		findLeafByTab,
		findFirstLeaf,
		addTab,
		removeTab,
		splitPane,
		splitRoot,
		updateRatio,
		updateTabPath,
		setTabUnsaved,
		collectLeaves
	} from '$lib/panes';
	import type { PaneNode } from '$lib/types';
	import type { TabInfo, SplitDirection } from '$lib/types';
	import FileTree from '$lib/components/FileTree.svelte';
	import GraphView from '$lib/components/GraphView.svelte';
	import CommandPalette from '$lib/components/CommandPalette.svelte';
	import ResizeHandle from '$lib/components/ResizeHandle.svelte';
	import PaneContainer from '$lib/components/PaneContainer.svelte';
	import Settings from '$lib/components/Settings.svelte';
	import AiChat from '$lib/components/AiChat.svelte';

	let commandPaletteOpen = $state(false);
	let settingsOpen = $state(false);
	let needsPermission = $state(false);
	let pendingHandle = $state<FileSystemDirectoryHandle | null>(null);
	let saveTimeouts = new Map<string, ReturnType<typeof setTimeout>>();
	let emptyFolders = $state<string[]>([]);

	// Attempt restore on mount
	$effect(() => {
		if (!browser) return;

		vault.browserSupported = isFileSystemAccessSupported();

		if (!vault.browserSupported) return;

		restoreVault().then((result) => {
			if (result.status === 'granted') {
				loadVault(result.handle);
			} else if (result.status === 'prompt') {
				needsPermission = true;
				pendingHandle = result.handle;
			}
		});
	});

	// Apply theme class to <html>
	$effect(() => {
		const t = vault.theme;
		document.documentElement.classList.toggle('light', t === 'light');
		document.documentElement.classList.toggle('dark', t === 'dark');
	});

	// Apply accent color CSS vars
	$effect(() => {
		const hue = vault.accentColor;
		const root = document.documentElement;
		root.style.setProperty('--color-violet-600', `oklch(0.55 0.15 ${hue})`);
		root.style.setProperty('--color-violet-500', `oklch(0.62 0.14 ${hue})`);
		root.style.setProperty('--color-violet-400', `oklch(0.70 0.12 ${hue})`);
	});

	// Auto-save .vnote project settings
	let saveProjectTimeout: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		const data = {
			settings: {
				theme: vault.theme,
				accentColor: vault.accentColor,
				buttonLabels: vault.buttonLabels,
				restoreSession: vault.restoreSession,
				aiApiUrl: vault.aiApiUrl,
				aiApiKey: vault.aiApiKey,
				aiModel: vault.aiModel,
				aiSystemPrompt: vault.aiSystemPrompt
			},
			workspace: vault.restoreSession
				? {
						paneRoot: cleanPaneRoot(vault.paneRoot),
						activePaneId: vault.activePaneId,
						sidebarOpen: vault.sidebarOpen,
						sidebarWidth: vault.sidebarWidth,
						graphPanelOpen: vault.graphPanelOpen,
						graphPanelWidth: vault.graphPanelWidth,
						aiPanelOpen: vault.aiPanelOpen,
						aiPanelWidth: vault.aiPanelWidth
					}
				: undefined
		};

		if (!vault.handle || vault.loading) return;

		clearTimeout(saveProjectTimeout);
		saveProjectTimeout = setTimeout(() => {
			writeProjectSettings(vault.handle!, data);
		}, 1000);
	});

	async function loadVault(handle: FileSystemDirectoryHandle) {
		vault.handle = handle;
		vault.loading = true;
		needsPermission = false;
		pendingHandle = null;

		try {
			vault.files = await syncVault(handle);

			// Load project settings from .vnote file
			const project = await readProjectSettings(handle);
			if (project) {
				const s = project.settings as Record<string, unknown> | undefined;
				if (s) {
					if (s.theme === 'dark' || s.theme === 'light') vault.theme = s.theme;
					if (typeof s.accentColor === 'number') vault.accentColor = s.accentColor;
					if (typeof s.buttonLabels === 'boolean') vault.buttonLabels = s.buttonLabels;
					if (typeof s.restoreSession === 'boolean') vault.restoreSession = s.restoreSession;
					if (typeof s.aiApiUrl === 'string') vault.aiApiUrl = s.aiApiUrl;
					if (typeof s.aiApiKey === 'string') vault.aiApiKey = s.aiApiKey;
					if (typeof s.aiModel === 'string') vault.aiModel = s.aiModel;
					if (typeof s.aiSystemPrompt === 'string') vault.aiSystemPrompt = s.aiSystemPrompt;
				}

				// Restore workspace if enabled
				if (vault.restoreSession && project.workspace) {
					const w = project.workspace as Record<string, unknown>;
					if (w.paneRoot) vault.paneRoot = w.paneRoot as PaneNode;
					if (w.activePaneId) vault.activePaneId = w.activePaneId as string;
					if (typeof w.sidebarOpen === 'boolean') vault.sidebarOpen = w.sidebarOpen;
					if (typeof w.sidebarWidth === 'number') vault.sidebarWidth = w.sidebarWidth;
					if (typeof w.graphPanelOpen === 'boolean') vault.graphPanelOpen = w.graphPanelOpen;
					if (typeof w.graphPanelWidth === 'number') vault.graphPanelWidth = w.graphPanelWidth;
					if (typeof w.aiPanelOpen === 'boolean') vault.aiPanelOpen = w.aiPanelOpen;
					if (typeof w.aiPanelWidth === 'number') vault.aiPanelWidth = w.aiPanelWidth;

					await rehydrateTabs();
				}
			}

			// Ensure there's an active pane
			if (!vault.activePaneId) {
				const leaf = findFirstLeaf(vault.paneRoot);
				vault.activePaneId = leaf.id;
			}
		} finally {
			vault.loading = false;
		}
	}

	async function rehydrateTabs() {
		if (!vault.handle) return;
		const leaves = collectLeaves(vault.paneRoot);
		const newMap = new Map<string, string>();
		const validPaths = new Set(vault.files.map((f) => f.path));

		for (const leaf of leaves) {
			for (const tab of leaf.tabs) {
				tab.isUnsaved = false;
				if (!validPaths.has(tab.path)) continue;
				if (!newMap.has(tab.path)) {
					try {
						const content = await readFile(vault.handle, tab.path);
						newMap.set(tab.path, content);
					} catch {
						// File unreadable — skip
					}
				}
			}
			// Remove tabs for files that no longer exist
			leaf.tabs = leaf.tabs.filter((t) => validPaths.has(t.path));
			if (leaf.activeTabPath && !leaf.tabs.some((t) => t.path === leaf.activeTabPath)) {
				leaf.activeTabPath = leaf.tabs[0]?.path ?? null;
			}
		}
		vault.tabContents = newMap;
	}

	function cleanPaneRoot(node: PaneNode): PaneNode {
		if (node.type === 'leaf') {
			return {
				...node,
				tabs: node.tabs.map((t) => ({ ...t, isUnsaved: false }))
			};
		}
		return {
			...node,
			children: [cleanPaneRoot(node.children[0]), cleanPaneRoot(node.children[1])]
		};
	}

	async function handleOpenVault() {
		try {
			const handle = await openVault();
			await loadVault(handle);
		} catch (e) {
			// User cancelled picker
			if (e instanceof DOMException && e.name === 'AbortError') return;
			throw e;
		}
	}

	async function handleRegrantPermission() {
		if (!pendingHandle) return;
		const granted = await requestPermission(pendingHandle);
		if (granted) {
			await loadVault(pendingHandle);
		}
	}

	function getOrCreateActivePane(): string {
		if (vault.activePaneId) {
			const leaf = findLeaf(vault.paneRoot, vault.activePaneId);
			if (leaf) return vault.activePaneId;
		}
		const leaf = findFirstLeaf(vault.paneRoot);
		vault.activePaneId = leaf.id;
		return leaf.id;
	}

	async function selectFile(path: string) {
		if (!vault.handle) return;

		// Check if already open in any tab
		const existing = findLeafByTab(vault.paneRoot, path);
		if (existing) {
			vault.activePaneId = existing.id;
			// Set active tab in this pane
			vault.paneRoot = addTab(vault.paneRoot, existing.id, { path, title: '', isUnsaved: false });
			return;
		}

		// Load content
		const content = await readFile(vault.handle, path);
		const file = vault.files.find((f) => f.path === path);
		const title = file?.title ?? path.split('/').pop()!.replace(/\.md$/, '');

		const tab: TabInfo = { path, title, isUnsaved: false };
		const paneId = getOrCreateActivePane();

		vault.paneRoot = addTab(vault.paneRoot, paneId, tab);
		vault.activePaneId = paneId;

		// Store content
		const newMap = new Map(vault.tabContents);
		newMap.set(path, content);
		vault.tabContents = newMap;
	}

	async function saveFile(path: string) {
		if (!vault.handle) return;

		const content = vault.tabContents.get(path);
		if (content === undefined) return;

		await writeFile(vault.handle, path, content);

		const allPaths = vault.files.map((f) => f.path);
		const wikilinks = parseWikiLinks(content);
		const links = wikilinks
			.map((wl) => resolveTarget(wl.target, allPaths))
			.filter((l): l is string => l !== null);
		const tags = extractTags(content);

		const headingMatch = content.match(/^#\s+(.+)$/m);
		const title = headingMatch
			? headingMatch[1].trim()
			: path.split('/').pop()!.replace(/\.md$/, '');

		await db.files.update(path, {
			body: content,
			links: [...new Set(links)],
			tags,
			title,
			modified: Date.now()
		});

		const idx = vault.files.findIndex((f) => f.path === path);
		if (idx >= 0) {
			vault.files[idx] = {
				...vault.files[idx],
				body: content,
				links: [...new Set(links)],
				tags,
				title,
				modified: Date.now()
			};
			vault.files = [...vault.files];
		}

		vault.paneRoot = setTabUnsaved(vault.paneRoot, path, false);
	}

	async function saveCurrentFile() {
		if (!vault.activeFilePath) return;
		await saveFile(vault.activeFilePath);
	}

	function handleAiWriteFile(path: string, content: string) {
		const newMap = new Map(vault.tabContents);
		newMap.set(path, content);
		vault.tabContents = newMap;
		vault.paneRoot = setTabUnsaved(vault.paneRoot, path, true);
		const existing = saveTimeouts.get(path);
		if (existing) clearTimeout(existing);
		saveTimeouts.set(path, setTimeout(() => saveFile(path), 500));
	}

	function handleEditorChange(content: string) {
		const path = vault.activeFilePath;
		if (!path) return;

		const newMap = new Map(vault.tabContents);
		newMap.set(path, content);
		vault.tabContents = newMap;

		vault.paneRoot = setTabUnsaved(vault.paneRoot, path, true);

		// Per-tab debounced save
		const existing = saveTimeouts.get(path);
		if (existing) clearTimeout(existing);
		saveTimeouts.set(
			path,
			setTimeout(() => {
				saveFile(path);
				saveTimeouts.delete(path);
			}, 500)
		);
	}

	async function handleCreateNote(parentPath?: string) {
		if (!vault.handle) return;

		const prefix = parentPath ? `${parentPath}/` : '';
		let n = 1;
		let path = `${prefix}Untitled.md`;
		const existingPaths = new Set(vault.files.map((f) => f.path));
		while (existingPaths.has(path)) {
			path = `${prefix}Untitled ${n}.md`;
			n++;
		}

		await createFile(vault.handle, path);
		await db.files.put({
			path,
			title: path.split('/').pop()!.replace(/\.md$/, ''),
			body: '',
			links: [],
			tags: [],
			modified: Date.now()
		});

		vault.files = await db.files.toArray();
		await selectFile(path);

		// Remove parent from emptyFolders if present
		if (parentPath && emptyFolders.includes(parentPath)) {
			emptyFolders = emptyFolders.filter((f) => f !== parentPath);
		}
	}

	async function handleDeleteNote(path: string) {
		if (!vault.handle) return;

		await deleteFile(vault.handle, path);
		await db.files.delete(path);
		vault.files = await db.files.toArray();

		// Close tab if open
		const pane = findLeafByTab(vault.paneRoot, path);
		if (pane) {
			vault.paneRoot = removeTab(vault.paneRoot, pane.id, path);
		}

		// Clean up tab content
		const newMap = new Map(vault.tabContents);
		newMap.delete(path);
		vault.tabContents = newMap;
	}

	async function handleRenameNote(oldPath: string, newPath: string) {
		if (!vault.handle || oldPath === newPath) return;

		await renameFile(vault.handle, oldPath, newPath);

		// Update DB
		const old = await db.files.get(oldPath);
		if (old) {
			await db.files.delete(oldPath);
			const title = newPath.split('/').pop()!.replace(/\.md$/, '');
			await db.files.put({ ...old, path: newPath, title });
		}

		// Update in-memory files
		const idx = vault.files.findIndex((f) => f.path === oldPath);
		if (idx >= 0) {
			const title = newPath.split('/').pop()!.replace(/\.md$/, '');
			vault.files[idx] = { ...vault.files[idx], path: newPath, title };
			vault.files = [...vault.files];
		}

		// Update tab contents map
		const content = vault.tabContents.get(oldPath);
		if (content !== undefined) {
			const newMap = new Map(vault.tabContents);
			newMap.delete(oldPath);
			newMap.set(newPath, content);
			vault.tabContents = newMap;
		}

		// Update pane tabs
		const title = newPath.split('/').pop()!.replace(/\.md$/, '');
		vault.paneRoot = updateTabPath(vault.paneRoot, oldPath, newPath, title);

		// Update wikilinks across vault
		await updateWikilinksAcrossVault(oldPath, newPath);
	}

	async function handleCreateFolder(parentPath: string) {
		if (!vault.handle) return;

		const prefix = parentPath ? `${parentPath}/` : '';
		let name = 'New Folder';
		let n = 1;
		let folderPath = `${prefix}${name}`;
		while (
			vault.files.some((f) => f.path.startsWith(folderPath + '/')) ||
			emptyFolders.includes(folderPath)
		) {
			name = `New Folder ${n}`;
			folderPath = `${prefix}${name}`;
			n++;
		}

		await createFolder(vault.handle, folderPath);
		emptyFolders = [...emptyFolders, folderPath];
	}

	async function handleDeleteFolder(path: string) {
		if (!vault.handle) return;

		const prefix = path + '/';
		const affected = vault.files.filter((f) => f.path.startsWith(prefix));

		await deleteFolder(vault.handle, path);

		// Close tabs and clean up content for affected files
		for (const f of affected) {
			const pane = findLeafByTab(vault.paneRoot, f.path);
			if (pane) {
				vault.paneRoot = removeTab(vault.paneRoot, pane.id, f.path);
			}
			const newMap = new Map(vault.tabContents);
			newMap.delete(f.path);
			vault.tabContents = newMap;
		}

		await db.files.bulkDelete(affected.map((f) => f.path));
		vault.files = await db.files.toArray();

		// Remove from emptyFolders if tracked, and any subfolders
		emptyFolders = emptyFolders.filter((f) => f !== path && !f.startsWith(path + '/'));
	}

	async function handleRenameFolder(oldPath: string, newPath: string) {
		if (!vault.handle || oldPath === newPath) return;

		const prefix = oldPath + '/';
		const affected = vault.files.filter((f) => f.path.startsWith(prefix));

		await renameFolder(vault.handle, oldPath, newPath);

		// Update DB and in-memory state for each affected file
		for (const f of affected) {
			const newFilePath = newPath + f.path.slice(oldPath.length);
			const title = newFilePath.split('/').pop()!.replace(/\.md$/, '');

			await db.files.delete(f.path);
			await db.files.put({ ...f, path: newFilePath, title });

			// Update tab contents
			const content = vault.tabContents.get(f.path);
			if (content !== undefined) {
				const newMap = new Map(vault.tabContents);
				newMap.delete(f.path);
				newMap.set(newFilePath, content);
				vault.tabContents = newMap;
			}

			// Update pane tabs
			vault.paneRoot = updateTabPath(vault.paneRoot, f.path, newFilePath, title);
		}

		vault.files = await db.files.toArray();

		// Update emptyFolders paths
		emptyFolders = emptyFolders.map((f) => {
			if (f === oldPath) return newPath;
			if (f.startsWith(oldPath + '/')) return newPath + f.slice(oldPath.length);
			return f;
		});
	}

	async function handleMoveFile(oldPath: string, newPath: string) {
		if (!vault.handle || oldPath === newPath) return;

		await renameFile(vault.handle, oldPath, newPath);

		// Update DB
		const old = await db.files.get(oldPath);
		if (old) {
			await db.files.delete(oldPath);
			const title = newPath.split('/').pop()!.replace(/\.md$/, '');
			await db.files.put({ ...old, path: newPath, title });
		}

		// Update in-memory files
		const idx = vault.files.findIndex((f) => f.path === oldPath);
		if (idx >= 0) {
			const title = newPath.split('/').pop()!.replace(/\.md$/, '');
			vault.files[idx] = { ...vault.files[idx], path: newPath, title };
			vault.files = [...vault.files];
		}

		// Update tab contents
		const content = vault.tabContents.get(oldPath);
		if (content !== undefined) {
			const newMap = new Map(vault.tabContents);
			newMap.delete(oldPath);
			newMap.set(newPath, content);
			vault.tabContents = newMap;
		}

		// Update pane tabs
		const title = newPath.split('/').pop()!.replace(/\.md$/, '');
		vault.paneRoot = updateTabPath(vault.paneRoot, oldPath, newPath, title);

		// Remove target folder from emptyFolders if present
		const targetDir = newPath.split('/').slice(0, -1).join('/');
		if (targetDir && emptyFolders.includes(targetDir)) {
			emptyFolders = emptyFolders.filter((f) => f !== targetDir);
		}

		// If source folder is now empty, add it to emptyFolders
		const sourceDir = oldPath.split('/').slice(0, -1).join('/');
		if (sourceDir && !vault.files.some((f) => f.path.startsWith(sourceDir + '/'))) {
			emptyFolders = [...emptyFolders, sourceDir];
		}
	}

	async function updateWikilinksAcrossVault(oldPath: string, newPath: string) {
		if (!vault.handle) return;

		const oldName = oldPath.split('/').pop()!.replace(/\.md$/, '');
		const newName = newPath.split('/').pop()!.replace(/\.md$/, '');
		if (oldName === newName) return;

		const regex = new RegExp(`\\[\\[${escapeRegex(oldName)}(\\|[^\\]]*)?\\]\\]`, 'gi');

		for (const file of vault.files) {
			if (file.path === newPath) continue;
			if (!regex.test(file.body)) continue;

			const newBody = file.body.replace(regex, `[[${newName}$1]]`);
			await writeFile(vault.handle, file.path, newBody);

			// Update DB and in-memory
			await db.files.update(file.path, { body: newBody, modified: Date.now() });
			const idx = vault.files.findIndex((f) => f.path === file.path);
			if (idx >= 0) {
				vault.files[idx] = { ...vault.files[idx], body: newBody, modified: Date.now() };
			}

			// Update tab content if open
			if (vault.tabContents.has(file.path)) {
				const newMap = new Map(vault.tabContents);
				newMap.set(file.path, newBody);
				vault.tabContents = newMap;
			}

			// Reset regex lastIndex for next file
			regex.lastIndex = 0;
		}

		vault.files = [...vault.files];
	}

	function escapeRegex(s: string): string {
		return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	function handleWikilinkClick(target: string) {
		const allPaths = vault.files.map((f) => f.path);
		const resolved = resolveTarget(target, allPaths);
		if (resolved) {
			selectFile(resolved);
		} else {
			const path = `${target}.md`;
			if (vault.handle) {
				createFile(vault.handle, path).then(async () => {
					await db.files.put({
						path,
						title: target,
						body: '',
						links: [],
						tags: [],
						modified: Date.now()
					});
					vault.files = await db.files.toArray();
					selectFile(path);
				});
			}
		}
	}

	function handleCloseTab(paneId: string, path: string) {
		// Save if unsaved
		const pane = findLeaf(vault.paneRoot, paneId);
		if (pane) {
			const tab = pane.tabs.find((t) => t.path === path);
			if (tab?.isUnsaved) {
				saveFile(path);
			}
		}

		vault.paneRoot = removeTab(vault.paneRoot, paneId, path);

		// Clean up content if no longer open anywhere
		if (!findLeafByTab(vault.paneRoot, path)) {
			const newMap = new Map(vault.tabContents);
			newMap.delete(path);
			vault.tabContents = newMap;
		}

		// Clear save timeout
		const timeout = saveTimeouts.get(path);
		if (timeout) {
			clearTimeout(timeout);
			saveTimeouts.delete(path);
		}

		// Ensure activePaneId is still valid
		if (vault.activePaneId === paneId) {
			const leaf = findLeaf(vault.paneRoot, paneId);
			if (!leaf) {
				const first = findFirstLeaf(vault.paneRoot);
				vault.activePaneId = first.id;
			}
		}
	}

	async function handleSplitDrop(
		paneId: string,
		path: string,
		zone: 'center' | 'left' | 'right' | 'top' | 'bottom',
		sourcePaneId?: string
	) {
		if (!vault.handle) return;

		// Load content if not already cached
		if (!vault.tabContents.has(path)) {
			const content = await readFile(vault.handle, path);
			const newMap = new Map(vault.tabContents);
			newMap.set(path, content);
			vault.tabContents = newMap;
		}

		// Dropping a tab on the same pane center is a no-op
		if (zone === 'center' && sourcePaneId === paneId) return;

		// Preserve unsaved state before removing from source
		const sourceLeaf = sourcePaneId ? findLeaf(vault.paneRoot, sourcePaneId) : null;
		const sourceTab = sourceLeaf?.type === 'leaf' ? sourceLeaf.tabs.find((t) => t.path === path) : null;

		// Remove tab from source pane (move semantics for tab drags)
		if (sourcePaneId) {
			vault.paneRoot = removeTab(vault.paneRoot, sourcePaneId, path);
		}

		const file = vault.files.find((f) => f.path === path);
		const title = file?.title ?? path.split('/').pop()!.replace(/\.md$/, '');
		const tab: TabInfo = { path, title, isUnsaved: sourceTab?.isUnsaved ?? false };

		if (zone === 'center') {
			vault.paneRoot = addTab(vault.paneRoot, paneId, tab);
			vault.activePaneId = paneId;
		} else if (outerDropZone && vault.paneRoot.type === 'split') {
			// Root-level split — new pane spans full width/height
			const direction: SplitDirection = (outerDropZone === 'top' || outerDropZone === 'bottom') ? 'vertical' : 'horizontal';
			const newFirst = (outerDropZone === 'top' || outerDropZone === 'left');
			vault.paneRoot = splitRoot(vault.paneRoot, direction, tab, newFirst);
			outerDropZone = null;

			const newLeaf = findLeafByTab(vault.paneRoot, path);
			if (newLeaf) vault.activePaneId = newLeaf.id;
		} else {
			// Leaf-level split
			const directionMap: Record<string, SplitDirection> = {
				left: 'horizontal',
				right: 'horizontal',
				top: 'vertical',
				bottom: 'vertical'
			};
			const direction = directionMap[zone];

			vault.paneRoot = splitPane(vault.paneRoot, paneId, direction, tab);

			if (zone === 'left' || zone === 'top') {
				swapSplitChildren(vault.paneRoot, paneId);
			}

			const newLeaf = findLeafByTab(vault.paneRoot, path);
			if (newLeaf) {
				vault.activePaneId = newLeaf.id;
			}
		}
	}

	function swapSplitChildren(root: import('$lib/types').PaneNode, oldLeafId: string) {
		// Find the split that contains oldLeafId as a direct child
		function findAndSwap(node: import('$lib/types').PaneNode): boolean {
			if (node.type === 'leaf') return false;
			if (
				(node.children[0].type === 'leaf' && node.children[0].id === oldLeafId) ||
				(node.children[1].type === 'leaf' && node.children[1].id === oldLeafId)
			) {
				const tmp = node.children[0];
				node.children[0] = node.children[1];
				node.children[1] = tmp;
				return true;
			}
			return findAndSwap(node.children[0]) || findAndSwap(node.children[1]);
		}
		findAndSwap(root);
		// Trigger reactivity
		vault.paneRoot = { ...vault.paneRoot } as import('$lib/types').PaneNode;
	}

	function handleResizeSplit(splitId: string, delta: number, totalSize: number) {
		const ratioDelta = delta / totalSize;
		// Find current ratio and update
		function findRatio(node: import('$lib/types').PaneNode): number {
			if (node.type === 'leaf') return 0.5;
			if (node.id === splitId) return node.ratio;
			const r = findRatio(node.children[0]);
			if (r !== 0.5) return r;
			return findRatio(node.children[1]);
		}
		const current = findRatio(vault.paneRoot);
		vault.paneRoot = updateRatio(vault.paneRoot, splitId, current + ratioDelta);
	}

	// --- Outer-edge drop (root-level split) ---
	let editorAreaEl: HTMLDivElement | undefined = $state();
	let outerDropZone = $state<'left' | 'right' | 'top' | 'bottom' | null>(null);

	function hasVaultFile(dt: DataTransfer | null | undefined): boolean {
		if (!dt) return false;
		return Array.prototype.includes.call(dt.types, 'application/x-vault-file');
	}

	$effect(() => {
		if (!editorAreaEl) return;
		const el = editorAreaEl;

		function handleDragOver(e: DragEvent) {
			if (!hasVaultFile(e.dataTransfer)) return;
			if (e.shiftKey && vault.paneRoot.type === 'split') {
				const rect = el.getBoundingClientRect();
				const x = (e.clientX - rect.left) / rect.width;
				const y = (e.clientY - rect.top) / rect.height;
				const t = 0.25;
				if (y < t) outerDropZone = 'top';
				else if (y > 1 - t) outerDropZone = 'bottom';
				else if (x < t) outerDropZone = 'left';
				else if (x > 1 - t) outerDropZone = 'right';
				else outerDropZone = null;
			} else {
				outerDropZone = null;
			}
		}

		function handleDrop() {
			outerDropZone = null;
		}

		function handleDragLeave(e: DragEvent) {
			if (e.target === el) outerDropZone = null;
		}

		el.addEventListener('dragover', handleDragOver, { capture: true });
		el.addEventListener('drop', handleDrop, { capture: true });
		el.addEventListener('dragleave', handleDragLeave);

		return () => {
			el.removeEventListener('dragover', handleDragOver, { capture: true });
			el.removeEventListener('drop', handleDrop, { capture: true });
			el.removeEventListener('dragleave', handleDragLeave);
		};
	});

	function handleTabSelect(path: string) {
		// Just switch active tab in the current active pane
		const paneId = vault.activePaneId;
		if (!paneId) return;
		const pane = findLeaf(vault.paneRoot, paneId);
		if (pane && pane.tabs.some((t) => t.path === path)) {
			vault.paneRoot = addTab(vault.paneRoot, paneId, { path, title: '', isUnsaved: false });
		} else {
			selectFile(path);
		}
	}

	// Keyboard shortcuts
	$effect(() => {
		if (!browser) return;

		function handler(e: KeyboardEvent) {
			const mod = e.metaKey || e.ctrlKey;
			if (mod && e.key === 'p') {
				e.preventDefault();
				commandPaletteOpen = !commandPaletteOpen;
			} else if (mod && e.key === 'g') {
				e.preventDefault();
				vault.graphPanelOpen = !vault.graphPanelOpen;
			}
		}

		document.addEventListener('keydown', handler, { capture: true });
		return () => document.removeEventListener('keydown', handler, { capture: true });
	});

	const paletteCommands = $derived([
		{ id: 'save', label: 'Save Current Note', description: 'Save the active file', action: () => saveCurrentFile() },
		{ id: 'new-note', label: 'New Note', description: 'Create a new note', action: () => handleCreateNote() },
		{ id: 'toggle-graph', label: 'Toggle Graph Panel', description: 'Show/hide knowledge graph', action: () => (vault.graphPanelOpen = !vault.graphPanelOpen) },
		{ id: 'toggle-sidebar', label: 'Toggle Sidebar', description: 'Show/hide file tree', action: () => (vault.sidebarOpen = !vault.sidebarOpen) },
		{ id: 'close-tab', label: 'Close Active Tab', description: 'Close the current tab', action: () => {
			if (vault.activePaneId && vault.activeFilePath) handleCloseTab(vault.activePaneId, vault.activeFilePath);
		}},
		{ id: 'settings', label: 'Open Settings', description: 'Open application settings', action: () => (settingsOpen = true) },
	]);
</script>

<!-- Browser support warning -->
{#if !vault.browserSupported}
	<div class="bg-red-900/80 px-4 py-2 text-center text-sm text-red-200">
		Your browser does not support the File System Access API. Vault works best in Chrome or Edge.
	</div>
{/if}

{#if !vault.handle}
	<!-- Landing / Vault picker -->
	<div class="flex h-full flex-col items-center justify-center">
		<div class="text-center">
			<h1 class="mb-2 text-4xl font-bold tracking-tight text-neutral-100">Vault</h1>
			<p class="mb-8 text-neutral-400">A local-first markdown editor</p>

			{#if needsPermission}
				<button
					class="rounded-lg bg-violet-600 px-6 py-3 font-medium text-white transition-colors hover:bg-violet-500"
					onclick={handleRegrantPermission}
				>
					Re-grant file access
				</button>
				<p class="mt-3 text-sm text-neutral-500">Click to restore access to your vault</p>
			{:else}
				<button
					class="rounded-lg bg-violet-600 px-6 py-3 font-medium text-white transition-colors hover:bg-violet-500"
					onclick={handleOpenVault}
					disabled={!vault.browserSupported}
				>
					Open Vault Folder
				</button>
				<p class="mt-3 text-sm text-neutral-500">Select a folder containing your markdown notes</p>
			{/if}
		</div>
	</div>
{:else}
	<!-- Main app layout -->
	<div
		class="flex h-full"
		style="--sidebar-w: {vault.sidebarOpen ? vault.sidebarWidth : 0}px; --graph-w: {vault.graphPanelOpen ? vault.graphPanelWidth : 0}px"
	>
		<!-- Sidebar -->
		{#if vault.sidebarOpen}
			<div class="flex flex-col border-r border-neutral-800 bg-neutral-950" style="width: {vault.sidebarWidth}px; min-width: 180px">
				<!-- Search -->
				<div class="border-b border-neutral-800 p-2">
					<input
						type="text"
						placeholder="Search..."
						bind:value={vault.searchQuery}
						class="w-full rounded bg-neutral-800 px-3 py-1.5 text-sm text-neutral-200 outline-none placeholder:text-neutral-500 focus:ring-1 focus:ring-violet-500"
					/>
				</div>
				<FileTree
					files={vault.searchQuery ? vault.filteredFiles : vault.files}
					activeFilePath={vault.activeFilePath}
					onfileselect={selectFile}
					oncreate={handleCreateNote}
					ondelete={handleDeleteNote}
					onrename={handleRenameNote}
					onfoldercreate={handleCreateFolder}
					onfolderdelete={handleDeleteFolder}
					onfolderrename={handleRenameFolder}
					onmovefile={handleMoveFile}
					{emptyFolders}
				/>
				<!-- Settings gear -->
				<div class="border-t border-neutral-800 p-2">
					<button
						class="flex items-center gap-2 rounded px-2 py-1.5 text-sm text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
						onclick={() => (settingsOpen = true)}
						title="Settings"
					>
						<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
							<path stroke-linecap="round" stroke-linejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
							<path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
						</svg>
						{#if vault.buttonLabels}Settings{/if}
					</button>
				</div>
			</div>

			<ResizeHandle
				onresize={(delta) => {
					vault.sidebarWidth = Math.max(180, Math.min(500, vault.sidebarWidth + delta));
				}}
			/>
		{/if}

		<!-- Editor panes -->
		<div class="flex min-w-0 flex-1 flex-col">
			{#if vault.loading}
				<div class="flex flex-1 items-center justify-center">
					<div class="text-neutral-500">Loading vault...</div>
				</div>
			{:else}
				<!-- Toolbar -->
				<div class="flex items-center gap-2 border-b border-neutral-800 px-3 py-1.5">
					{#if !vault.sidebarOpen}
						<button
							class="rounded p-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
							onclick={() => (vault.sidebarOpen = true)}
							title="Show sidebar"
						>
							☰
						</button>
					{/if}

				</div>

				<div bind:this={editorAreaEl} class="flex-1 overflow-hidden relative">
					<PaneContainer
						pane={vault.paneRoot}
						onchange={handleEditorChange}
						onwikilinkclick={handleWikilinkClick}
						onfileselect={handleTabSelect}
						onclosetab={handleCloseTab}
						onsplitdrop={handleSplitDrop}
						onresizesplit={handleResizeSplit}
						onrename={handleRenameNote}
					/>
					{#if outerDropZone}
						<div class="pointer-events-none absolute inset-0 z-30">
							{#if outerDropZone === 'bottom'}
								<div class="absolute inset-x-0 bottom-0 h-1/2 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
							{:else if outerDropZone === 'top'}
								<div class="absolute inset-x-0 top-0 h-1/2 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
							{:else if outerDropZone === 'left'}
								<div class="absolute inset-y-0 left-0 w-1/2 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
							{:else if outerDropZone === 'right'}
								<div class="absolute inset-y-0 right-0 w-1/2 bg-violet-500/10 border-2 border-violet-500/30 rounded"></div>
							{/if}
						</div>
					{/if}
				</div>
			{/if}
		</div>

		<!-- AI chat panel -->
		{#if vault.aiPanelOpen}
			<ResizeHandle
				onresize={(delta) => {
					vault.aiPanelWidth = Math.max(250, Math.min(600, vault.aiPanelWidth - delta));
				}}
			/>

			<div class="border-l border-neutral-800" style="width: {vault.aiPanelWidth}px">
				<AiChat onwritefile={handleAiWriteFile} />
			</div>
		{/if}

		<!-- Graph panel -->
		{#if vault.graphPanelOpen}
			<ResizeHandle
				onresize={(delta) => {
					vault.graphPanelWidth = Math.max(250, Math.min(600, vault.graphPanelWidth - delta));
				}}
			/>

			<div class="border-l border-neutral-800" style="width: {vault.graphPanelWidth}px">
				<GraphView
					data={vault.graphData}
					activeNodeId={vault.activeFilePath}
					onnodeclick={selectFile}
				/>
			</div>
		{/if}

		<!-- Right tool strip — always at window right edge -->
		<div class="flex w-9 flex-shrink-0 flex-col items-center border-l border-neutral-800 bg-neutral-950 py-2">
			<button
				class="rounded p-1.5 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
				class:text-neutral-100={vault.aiPanelOpen}
				class:bg-neutral-800={vault.aiPanelOpen}
				onclick={() => (vault.aiPanelOpen = !vault.aiPanelOpen)}
				title="Toggle AI chat"
			>
				<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" stroke-linejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
				</svg>
			</button>
			<div class="my-1 w-5 border-t border-neutral-800"></div>
			<button
				class="rounded p-1.5 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
				class:text-neutral-100={vault.graphPanelOpen}
				class:bg-neutral-800={vault.graphPanelOpen}
				onclick={() => (vault.graphPanelOpen = !vault.graphPanelOpen)}
				title="Toggle graph (Ctrl+G)"
			>
				<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
					<circle cx="6" cy="6" r="2" /><circle cx="18" cy="6" r="2" /><circle cx="12" cy="18" r="2" /><path stroke-linecap="round" d="M7.5 7.5L11 16M16.5 7.5L13 16M8 6h8" />
				</svg>
			</button>
		</div>
	</div>

	<!-- Command palette -->
	<CommandPalette
		bind:open={commandPaletteOpen}
		files={vault.files}
		commands={paletteCommands}
		onfileselect={selectFile}
	/>

	<Settings bind:open={settingsOpen} />
{/if}
