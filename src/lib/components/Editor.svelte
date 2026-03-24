<script lang="ts">
	import { EditorView, keymap, lineNumbers } from '@codemirror/view';
	import { EditorState, Compartment } from '@codemirror/state';
	import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
	import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
	import { oneDark } from '@codemirror/theme-one-dark';
	import { closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
	import { bracketMatching, indentOnInput } from '@codemirror/language';
	import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
	import { untrack } from 'svelte';
	import { wikilinkPlugin } from '$lib/codemirror/wikilink-plugin';
	import { extractWikilinkAtPos } from '$lib/codemirror/wikilink-plugin';
	import { solarizedLight } from '$lib/codemirror/solarized-light';
	import { wikilinkCompletion, type FileEntry } from '$lib/codemirror/wikilink-completion';

	let {
		content,
		onchange,
		onwikilinkclick,
		files = [],
		colorTheme = 'dark'
	}: {
		content: string;
		onchange: (content: string) => void;
		onwikilinkclick?: (target: string) => void;
		files?: FileEntry[];
		colorTheme?: 'dark' | 'light';
	} = $props();

	let container: HTMLDivElement | undefined = $state();
	let view: EditorView | undefined = $state();
	let internalUpdate = false;

	const themeCompartment = new Compartment();

	function getThemeExtension(t: 'dark' | 'light') {
		return t === 'dark' ? oneDark : solarizedLight;
	}

	const baseTheme = EditorView.theme({
		'&': {
			height: '100%',
			fontSize: '14px'
		},
		'.cm-scroller': {
			overflow: 'auto',
			fontFamily: '"JetBrains Mono", "Fira Code", monospace'
		},
		'.cm-content': {
			padding: '16px 0'
		},
		'.cm-wikilink': {
			color: 'var(--color-violet-400)',
			textDecoration: 'underline',
			textDecorationColor: 'color-mix(in srgb, var(--color-violet-400) 30%, transparent)',
			cursor: 'pointer'
		},
		'.cm-tooltip-autocomplete': {
			borderRadius: '6px',
			border: '1px solid #404040',
			fontSize: '13px'
		},
		'.cm-tooltip-autocomplete ul li[aria-selected]': {
			background: 'color-mix(in srgb, var(--color-violet-600) 20%, transparent)'
		}
	});

	const wikilinkClickHandler = EditorView.domEventHandlers({
		click(event: MouseEvent, editorView: EditorView) {
			if (!(event.metaKey || event.ctrlKey)) return false;
			const pos = editorView.posAtCoords({ x: event.clientX, y: event.clientY });
			if (pos === null) return false;
			const doc = editorView.state.doc.toString();
			const target = extractWikilinkAtPos(doc, pos);
			if (target && onwikilinkclick) {
				event.preventDefault();
				onwikilinkclick(target);
				return true;
			}
			return false;
		}
	});

	$effect(() => {
		if (!container) return;

		const initialContent = untrack(() => content);
		const initialTheme = untrack(() => colorTheme);

		const updateListener = EditorView.updateListener.of((update) => {
			if (update.docChanged) {
				internalUpdate = true;
				onchange(update.state.doc.toString());
			}
		});

		const state = EditorState.create({
			doc: initialContent,
			extensions: [
				lineNumbers(),
				history(),
				indentOnInput(),
				bracketMatching(),
				closeBrackets(),
				highlightSelectionMatches(),
				wikilinkCompletion(() => files),
				keymap.of([...completionKeymap, ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap]),
				markdown({ base: markdownLanguage }),
				themeCompartment.of(getThemeExtension(initialTheme)),
				baseTheme,
				EditorView.lineWrapping,
				wikilinkPlugin,
				wikilinkClickHandler,
				updateListener
			]
		});

		view = new EditorView({ state, parent: container });

		return () => {
			view?.destroy();
			view = undefined;
		};
	});

	// Reconfigure theme without recreating editor
	$effect(() => {
		const t = colorTheme;
		if (view) {
			view.dispatch({ effects: themeCompartment.reconfigure(getThemeExtension(t)) });
		}
	});

	// Sync external content changes (file switch)
	$effect(() => {
		// Access content to track it
		const c = content;

		if (internalUpdate) {
			internalUpdate = false;
			return;
		}

		if (view && c !== view.state.doc.toString()) {
			view.dispatch({
				changes: { from: 0, to: view.state.doc.length, insert: c }
			});
		}
	});
</script>

<div bind:this={container} class="h-full w-full overflow-hidden"></div>
