import type { PaneNode, LeafPane, SplitPane, SplitDirection, TabInfo } from './types';

let nextId = 1;

function genId(): string {
	return `pane-${nextId++}`;
}

export function createLeaf(path?: string, title?: string): LeafPane {
	const tabs: TabInfo[] = [];
	if (path && title) {
		tabs.push({ path, title, isUnsaved: false });
	}
	return {
		type: 'leaf',
		id: genId(),
		tabs,
		activeTabPath: path ?? null
	};
}

export function findLeaf(root: PaneNode, paneId: string): LeafPane | null {
	if (root.type === 'leaf') {
		return root.id === paneId ? root : null;
	}
	return findLeaf(root.children[0], paneId) || findLeaf(root.children[1], paneId);
}

export function findLeafByTab(root: PaneNode, path: string): LeafPane | null {
	if (root.type === 'leaf') {
		return root.tabs.some((t) => t.path === path) ? root : null;
	}
	return findLeafByTab(root.children[0], path) || findLeafByTab(root.children[1], path);
}

export function findFirstLeaf(root: PaneNode): LeafPane {
	if (root.type === 'leaf') return root;
	return findFirstLeaf(root.children[0]);
}

export function addTab(root: PaneNode, paneId: string, tab: TabInfo): PaneNode {
	if (root.type === 'leaf') {
		if (root.id === paneId) {
			// Don't add duplicate
			if (root.tabs.some((t) => t.path === tab.path)) {
				return { ...root, activeTabPath: tab.path };
			}
			return {
				...root,
				tabs: [...root.tabs, tab],
				activeTabPath: tab.path
			};
		}
		return root;
	}
	return {
		...root,
		children: [
			addTab(root.children[0], paneId, tab),
			addTab(root.children[1], paneId, tab)
		] as [PaneNode, PaneNode]
	};
}

export function removeTab(root: PaneNode, paneId: string, path: string): PaneNode {
	if (root.type === 'leaf') {
		if (root.id !== paneId) return root;
		const newTabs = root.tabs.filter((t) => t.path !== path);
		let newActive = root.activeTabPath;
		if (newActive === path) {
			const oldIdx = root.tabs.findIndex((t) => t.path === path);
			newActive = newTabs.length > 0
				? newTabs[Math.min(oldIdx, newTabs.length - 1)].path
				: null;
		}
		return { ...root, tabs: newTabs, activeTabPath: newActive };
	}
	const newChildren: [PaneNode, PaneNode] = [
		removeTab(root.children[0], paneId, path),
		removeTab(root.children[1], paneId, path)
	];
	// Collapse if a child leaf is now empty
	for (let i = 0; i < 2; i++) {
		const child = newChildren[i];
		if (child.type === 'leaf' && child.id === paneId && child.tabs.length === 0) {
			return newChildren[1 - i];
		}
	}
	return { ...root, children: newChildren };
}

export function splitPane(
	root: PaneNode,
	paneId: string,
	direction: SplitDirection,
	newTab: TabInfo
): PaneNode {
	if (root.type === 'leaf') {
		if (root.id !== paneId) return root;
		const newLeaf = createLeaf(newTab.path, newTab.title);
		return {
			type: 'split',
			id: genId(),
			direction,
			children: [root, newLeaf],
			ratio: 0.5
		};
	}
	return {
		...root,
		children: [
			splitPane(root.children[0], paneId, direction, newTab),
			splitPane(root.children[1], paneId, direction, newTab)
		] as [PaneNode, PaneNode]
	};
}

export function splitRoot(
	root: PaneNode,
	direction: SplitDirection,
	newTab: TabInfo,
	newFirst: boolean
): PaneNode {
	const newLeaf = createLeaf(newTab.path, newTab.title);
	return {
		type: 'split',
		id: genId(),
		direction,
		children: newFirst ? [newLeaf, root] : [root, newLeaf],
		ratio: 0.5
	};
}

export function updateRatio(root: PaneNode, splitId: string, ratio: number): PaneNode {
	if (root.type === 'leaf') return root;
	if (root.id === splitId) {
		return { ...root, ratio: Math.max(0.1, Math.min(0.9, ratio)) };
	}
	return {
		...root,
		children: [
			updateRatio(root.children[0], splitId, ratio),
			updateRatio(root.children[1], splitId, ratio)
		] as [PaneNode, PaneNode]
	};
}

export function updateTabPath(root: PaneNode, oldPath: string, newPath: string, newTitle: string): PaneNode {
	if (root.type === 'leaf') {
		const hasTab = root.tabs.some((t) => t.path === oldPath);
		if (!hasTab) return root;
		return {
			...root,
			tabs: root.tabs.map((t) =>
				t.path === oldPath ? { ...t, path: newPath, title: newTitle } : t
			),
			activeTabPath: root.activeTabPath === oldPath ? newPath : root.activeTabPath
		};
	}
	return {
		...root,
		children: [
			updateTabPath(root.children[0], oldPath, newPath, newTitle),
			updateTabPath(root.children[1], oldPath, newPath, newTitle)
		] as [PaneNode, PaneNode]
	};
}

export function collectLeaves(node: PaneNode): LeafPane[] {
	if (node.type === 'leaf') return [node];
	return [...collectLeaves(node.children[0]), ...collectLeaves(node.children[1])];
}

export function setTabUnsaved(root: PaneNode, path: string, isUnsaved: boolean): PaneNode {
	if (root.type === 'leaf') {
		const hasTab = root.tabs.some((t) => t.path === path);
		if (!hasTab) return root;
		return {
			...root,
			tabs: root.tabs.map((t) =>
				t.path === path ? { ...t, isUnsaved } : t
			)
		};
	}
	return {
		...root,
		children: [
			setTabUnsaved(root.children[0], path, isUnsaved),
			setTabUnsaved(root.children[1], path, isUnsaved)
		] as [PaneNode, PaneNode]
	};
}
