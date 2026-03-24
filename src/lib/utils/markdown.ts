import { marked } from 'marked';

marked.setOptions({ async: false });

export function renderMarkdown(text: string): string {
	// Convert [[wikilinks]] to clickable anchors before parsing
	const withLinks = text.replace(
		/\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g,
		(_, target, alias) =>
			`<a class="wikilink" data-target="${encodeURIComponent(target.trim())}">${alias?.trim() ?? target.trim()}</a>`
	);

	return marked.parse(withLinks, { async: false }) as string;
}
