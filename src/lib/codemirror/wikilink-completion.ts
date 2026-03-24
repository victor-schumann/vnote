import {
	autocompletion,
	type CompletionContext,
	type CompletionResult,
	type CompletionSource
} from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';

export interface FileEntry {
	path: string;
	title: string;
}

export function wikilinkCompletion(getFiles: () => FileEntry[]): Extension {
	const source: CompletionSource = (context: CompletionContext): CompletionResult | null => {
		const line = context.state.doc.lineAt(context.pos);
		const textBefore = line.text.slice(0, context.pos - line.from);

		// Find the last unclosed `[[`
		const openIdx = textBefore.lastIndexOf('[[');
		if (openIdx === -1) return null;

		const afterOpen = textBefore.slice(openIdx + 2);
		if (afterOpen.includes(']]')) return null;

		// Strip alias part if user typed `|`
		const query = afterOpen.split('|')[0];

		// Require 3+ characters
		if (query.length < 3) return null;

		const files = getFiles();
		const q = query.toLowerCase();

		const matches = files
			.filter((f) => {
				const title = f.title.toLowerCase();
				const basename = f.path
					.split('/')
					.pop()!
					.replace(/\.md$/, '')
					.toLowerCase();
				return title.includes(q) || basename.includes(q);
			})
			.slice(0, 5);

		if (matches.length === 0) return null;

		const from = line.from + openIdx + 2;

		return {
			from,
			to: context.pos,
			options: matches.map((f) => {
				const name = f.path
					.split('/')
					.pop()!
					.replace(/\.md$/, '');
				return {
					label: name,
					detail: f.path !== name + '.md' ? f.path : undefined,
					apply: (view, _completion, from, to) => {
						const after = view.state.doc.sliceString(to, Math.min(to + 2, view.state.doc.length));
						const closingExists = after === ']]';
						const insert = closingExists ? name : name + ']]';
						const cursorPos = from + name.length + (closingExists ? 2 : 2);
						view.dispatch({
							changes: { from, to, insert },
							selection: { anchor: cursorPos }
						});
					}
				};
			}),
			filter: false
		};
	};

	return autocompletion({
		override: [source],
		activateOnTyping: true
	});
}
