export type SplitDirection = 'horizontal' | 'vertical';

export interface TabInfo {
	path: string;
	title: string;
	isUnsaved: boolean;
}

export interface LeafPane {
	type: 'leaf';
	id: string;
	tabs: TabInfo[];
	activeTabPath: string | null;
}

export interface SplitPane {
	type: 'split';
	id: string;
	direction: SplitDirection;
	children: [PaneNode, PaneNode];
	ratio: number;
}

export type PaneNode = LeafPane | SplitPane;
