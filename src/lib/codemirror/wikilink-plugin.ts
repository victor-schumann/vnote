import {
	ViewPlugin,
	Decoration,
	MatchDecorator,
	type DecorationSet,
	type EditorView,
	type ViewUpdate
} from '@codemirror/view';

const wikilinkDeco = Decoration.mark({ class: 'cm-wikilink' });

const wikilinkMatcher = new MatchDecorator({
	regexp: /\[\[([^\]]+?)\]\]/g,
	decoration: () => wikilinkDeco
});

class WikilinkHighlighter {
	decorations: DecorationSet;

	constructor(view: EditorView) {
		this.decorations = wikilinkMatcher.createDeco(view);
	}

	update(update: ViewUpdate) {
		this.decorations = wikilinkMatcher.updateDeco(update, this.decorations);
	}
}

export const wikilinkPlugin = ViewPlugin.fromClass(WikilinkHighlighter, {
	decorations: (v) => v.decorations
});

export function extractWikilinkAtPos(
	doc: string,
	pos: number
): string | null {
	const re = /\[\[([^\]|]+?)(?:\|[^\]]*?)?\]\]/g;
	let match: RegExpExecArray | null;

	while ((match = re.exec(doc)) !== null) {
		if (pos >= match.index && pos <= match.index + match[0].length) {
			return match[1].trim();
		}
	}

	return null;
}
