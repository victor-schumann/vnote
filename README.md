# Vault

A local-first markdown note-taking app with wikilinks, backlinks, and a knowledge graph — all running in the browser with no server.

## Tech Stack

- **SvelteKit 2** + **Svelte 5** (runes)
- **CodeMirror 6** — markdown editor with syntax highlighting
- **Tailwind CSS 4** — styling
- **Dexie** (IndexedDB) — local persistence and full-text indexing
- **D3** — interactive force-directed graph visualization
- **File System Access API** — read/write directly to a local folder (Chrome/Edge)

## Features

- Open any local folder as a vault — files never leave your machine
- `[[wikilinks]]` with auto-resolution and Ctrl+Click navigation
- Backlinks panel showing all notes that link to the current note
- Interactive knowledge graph with force-directed layout
- Command palette (Ctrl+P) for quick file switching
- Auto-save with debounced writes
- File tree with search/filter
- Resizable sidebar and graph panels
- Automatic vault restore on revisit (re-grants file access)

## Getting Started

```sh
npm install
npm run dev
```

## Build

```sh
npm run build
npm run preview
```

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| Ctrl+P | Command palette |
| Ctrl+G | Toggle graph panel |
| Ctrl+Click | Follow wikilink |
| Shift+Drag | Split at root level (full-width/height pane) |
