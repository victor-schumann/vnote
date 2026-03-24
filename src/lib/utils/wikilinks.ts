export interface WikiLink {
	raw: string;
	target: string;
	alias: string | null;
	start: number;
	end: number;
}

const WIKILINK_RE = /\[\[([^\]]+?)\]\]/g;

export function parseWikiLinks(text: string): WikiLink[] {
	const results: WikiLink[] = [];
	let match: RegExpExecArray | null;

	while ((match = WIKILINK_RE.exec(text)) !== null) {
		const inner = match[1];
		const pipeIdx = inner.indexOf('|');
		results.push({
			raw: match[0],
			target: pipeIdx >= 0 ? inner.slice(0, pipeIdx).trim() : inner.trim(),
			alias: pipeIdx >= 0 ? inner.slice(pipeIdx + 1).trim() : null,
			start: match.index,
			end: match.index + match[0].length
		});
	}

	return results;
}

export function resolveTarget(target: string, allPaths: string[]): string | null {
	const normalised = target.toLowerCase().replace(/\.md$/, '');

	// Exact basename match (without extension)
	const matches = allPaths.filter((p) => {
		const basename = p.split('/').pop()!.replace(/\.md$/, '').toLowerCase();
		return basename === normalised;
	});

	if (matches.length === 0) return null;
	if (matches.length === 1) return matches[0];

	// Prefer shortest path on ambiguity
	return matches.sort((a, b) => a.length - b.length)[0];
}

export function extractTags(text: string): string[] {
	const tagRe = /(?:^|\s)#([\w-]+)/g;
	const tags: string[] = [];
	let match: RegExpExecArray | null;

	while ((match = tagRe.exec(text)) !== null) {
		tags.push(match[1]);
	}

	return [...new Set(tags)];
}
