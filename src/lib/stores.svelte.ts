import type { FileRecord } from './db';
import type { PaneNode } from './types';
import { createLeaf, findLeaf, findLeafByTab, findFirstLeaf } from './panes';

export interface GraphNode {
	id: string;
	title: string;
	linkCount: number;
}

export interface GraphLink {
	source: string;
	target: string;
}

export interface GraphData {
	nodes: GraphNode[];
	links: GraphLink[];
}

function buildGraphData(files: FileRecord[]): GraphData {
	const nodeSet = new Set(files.map((f) => f.path));
	const linkCountMap = new Map<string, number>();

	const links: GraphLink[] = [];
	for (const file of files) {
		for (const link of file.links) {
			if (nodeSet.has(link)) {
				links.push({ source: file.path, target: link });
				linkCountMap.set(file.path, (linkCountMap.get(file.path) ?? 0) + 1);
				linkCountMap.set(link, (linkCountMap.get(link) ?? 0) + 1);
			}
		}
	}

	const nodes: GraphNode[] = files.map((f) => ({
		id: f.path,
		title: f.title,
		linkCount: linkCountMap.get(f.path) ?? 0
	}));

	return { nodes, links };
}

let _handle = $state<FileSystemDirectoryHandle | null>(null);
let _files = $state<FileRecord[]>([]);
let _searchQuery = $state('');
let _sidebarWidth = $state(260);
let _graphPanelOpen = $state(false);
let _graphPanelWidth = $state(350);
let _browserSupported = $state(true);
let _loading = $state(false);
let _sidebarOpen = $state(true);
let _theme = $state<'dark' | 'light'>('light');
let _buttonLabels = $state(true);
let _accentColor = $state<number>(175);
let _restoreSession = $state(true);
let _aiApiUrl = $state('https://api.z.ai/api/paas/v4/chat/completions');
let _aiApiKey = $state('');
let _aiModel = $state('glm-4.5');
let _aiSystemPrompt = $state('You are a helpful assistant.');
let _aiPanelOpen = $state(false);
let _aiPanelWidth = $state(350);

// Pane tree state
let _paneRoot = $state<PaneNode>(createLeaf());
let _activePaneId = $state<string | null>(null);

// Per-tab content cache
let _tabContents = $state<Map<string, string>>(new Map());

// Derive active pane and active file path from pane tree
let _activePane = $derived.by(() => {
	if (!_activePaneId) return null;
	return findLeaf(_paneRoot, _activePaneId);
});

let _activeFilePath = $derived(_activePane?.activeTabPath ?? null);

let _isUnsaved = $derived.by(() => {
	if (!_activeFilePath) return false;
	const pane = _activePane;
	if (!pane) return false;
	const tab = pane.tabs.find((t) => t.path === _activeFilePath);
	return tab?.isUnsaved ?? false;
});

let _editorContent = $derived(_activeFilePath ? (_tabContents.get(_activeFilePath) ?? '') : '');

let _activeFile = $derived(_files.find((f) => f.path === _activeFilePath) ?? null);

let _filteredFiles = $derived(
	_searchQuery
		? _files.filter(
				(f) =>
					f.title.toLowerCase().includes(_searchQuery.toLowerCase()) ||
					f.path.toLowerCase().includes(_searchQuery.toLowerCase())
			)
		: _files
);

let _backlinks = $derived(
	_activeFilePath ? _files.filter((f) => f.links.includes(_activeFilePath!)) : []
);

let _graphData = $derived(buildGraphData(_files));

export const vault = {
	get handle() {
		return _handle;
	},
	set handle(h: FileSystemDirectoryHandle | null) {
		_handle = h;
	},

	get files() {
		return _files;
	},
	set files(f: FileRecord[]) {
		_files = f;
	},

	get activeFilePath() {
		return _activeFilePath;
	},
	set activeFilePath(p: string | null) {
		// Setting activeFilePath directly: find or create appropriate pane
		if (p === null) {
			// Just clear the active pane's active tab
			if (_activePane) {
				// handled by pane operations
			}
			return;
		}
		// Check if already open in some tab
		const existing = findLeafByTab(_paneRoot, p);
		if (existing) {
			_activePaneId = existing.id;
			if (existing.type === 'leaf') {
				existing.activeTabPath = p;
			}
		}
	},

	get editorContent() {
		return _editorContent;
	},
	set editorContent(c: string) {
		if (_activeFilePath) {
			const newMap = new Map(_tabContents);
			newMap.set(_activeFilePath, c);
			_tabContents = newMap;
		}
	},

	get searchQuery() {
		return _searchQuery;
	},
	set searchQuery(q: string) {
		_searchQuery = q;
	},

	get sidebarWidth() {
		return _sidebarWidth;
	},
	set sidebarWidth(w: number) {
		_sidebarWidth = w;
	},

	get graphPanelOpen() {
		return _graphPanelOpen;
	},
	set graphPanelOpen(o: boolean) {
		_graphPanelOpen = o;
	},

	get graphPanelWidth() {
		return _graphPanelWidth;
	},
	set graphPanelWidth(w: number) {
		_graphPanelWidth = w;
	},

	get isUnsaved() {
		return _isUnsaved;
	},
	set isUnsaved(_u: boolean) {
		// isUnsaved is now derived from tab state — no-op for backward compat
	},

	get browserSupported() {
		return _browserSupported;
	},
	set browserSupported(s: boolean) {
		_browserSupported = s;
	},

	get loading() {
		return _loading;
	},
	set loading(l: boolean) {
		_loading = l;
	},

	get sidebarOpen() {
		return _sidebarOpen;
	},
	set sidebarOpen(o: boolean) {
		_sidebarOpen = o;
	},

	get theme(): 'dark' | 'light' {
		return _theme;
	},
	set theme(t: 'dark' | 'light') {
		_theme = t;
	},

	get buttonLabels() {
		return _buttonLabels;
	},
	set buttonLabels(b: boolean) {
		_buttonLabels = b;
	},
	get accentColor() {
		return _accentColor;
	},
	set accentColor(c: number) {
		_accentColor = c;
	},
	get restoreSession() {
		return _restoreSession;
	},
	set restoreSession(v: boolean) {
		_restoreSession = v;
	},

	get aiApiUrl() { return _aiApiUrl; },
	set aiApiUrl(v: string) { _aiApiUrl = v; },
	get aiApiKey() { return _aiApiKey; },
	set aiApiKey(v: string) { _aiApiKey = v; },
	get aiModel() { return _aiModel; },
	set aiModel(v: string) { _aiModel = v; },
	get aiSystemPrompt() { return _aiSystemPrompt; },
	set aiSystemPrompt(v: string) { _aiSystemPrompt = v; },
	get aiPanelOpen() { return _aiPanelOpen; },
	set aiPanelOpen(o: boolean) { _aiPanelOpen = o; },
	get aiPanelWidth() { return _aiPanelWidth; },
	set aiPanelWidth(w: number) { _aiPanelWidth = w; },

	// Pane tree
	get paneRoot() {
		return _paneRoot;
	},
	set paneRoot(p: PaneNode) {
		_paneRoot = p;
	},

	get activePaneId() {
		return _activePaneId;
	},
	set activePaneId(id: string | null) {
		_activePaneId = id;
	},

	get activePane() {
		return _activePane;
	},

	get tabContents() {
		return _tabContents;
	},
	set tabContents(m: Map<string, string>) {
		_tabContents = m;
	},

	// Derived (read-only)
	get activeFile() {
		return _activeFile;
	},
	get filteredFiles() {
		return _filteredFiles;
	},
	get backlinks() {
		return _backlinks;
	},
	get graphData() {
		return _graphData;
	}
};
