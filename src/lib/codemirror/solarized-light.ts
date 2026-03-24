import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';

const solarizedLightTheme = EditorView.theme(
	{
		'&': { backgroundColor: '#fdf6e3', color: '#657b83' },
		'.cm-content': { caretColor: '#657b83' },
		'.cm-cursor, .cm-dropCursor': { borderLeftColor: '#657b83' },
		'.cm-activeLine': { backgroundColor: '#eee8d522' },
		'.cm-selectionMatch': { backgroundColor: '#ddd6c1' },
		'&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
			backgroundColor: '#ddd6c1'
		},
		'.cm-gutters': {
			backgroundColor: '#eee8d5',
			color: '#93a1a1',
			borderRight: '1px solid #d3cbb8'
		},
		'.cm-activeLineGutter': { backgroundColor: '#ddd6c1' }
	},
	{ dark: false }
);

const solarizedLightHighlight = HighlightStyle.define([
	{ tag: tags.keyword, color: '#859900' },
	{ tag: tags.atom, color: '#d33682' },
	{ tag: tags.number, color: '#d33682' },
	{ tag: tags.string, color: '#2aa198' },
	{ tag: tags.regexp, color: '#cb4b16' },
	{ tag: tags.comment, color: '#93a1a1', fontStyle: 'italic' },
	{ tag: tags.definition(tags.variableName), color: '#268bd2' },
	{ tag: tags.variableName, color: '#657b83' },
	{ tag: tags.function(tags.variableName), color: '#268bd2' },
	{ tag: tags.typeName, color: '#b58900' },
	{ tag: tags.className, color: '#b58900' },
	{ tag: tags.propertyName, color: '#268bd2' },
	{ tag: tags.operator, color: '#657b83' },
	{ tag: tags.punctuation, color: '#657b83' },
	{ tag: tags.heading, color: '#cb4b16', fontWeight: 'bold' },
	{ tag: tags.link, color: '#2aa198', textDecoration: 'underline' },
	{ tag: tags.emphasis, fontStyle: 'italic' },
	{ tag: tags.strong, fontWeight: 'bold' },
	{ tag: tags.strikethrough, textDecoration: 'line-through' },
	{ tag: tags.url, color: '#2aa198' },
	{ tag: tags.meta, color: '#dc322f' }
]);

export const solarizedLight = [solarizedLightTheme, syntaxHighlighting(solarizedLightHighlight)];
