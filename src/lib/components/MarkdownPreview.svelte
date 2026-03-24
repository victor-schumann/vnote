<script lang="ts">
	import { renderMarkdown } from '$lib/utils/markdown';

	let {
		content,
		onwikilinkclick
	}: {
		content: string;
		onwikilinkclick: (target: string) => void;
	} = $props();

	const html = $derived(renderMarkdown(content));

	function handleClick(e: MouseEvent) {
		const target = (e.target as HTMLElement).closest('a.wikilink');
		if (!target) return;
		e.preventDefault();
		const dest = target.getAttribute('data-target');
		if (dest) onwikilinkclick(decodeURIComponent(dest));
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="markdown-preview overflow-y-auto p-4 text-sm text-neutral-300" onclick={handleClick}>
	{@html html}
</div>

<style>
	.markdown-preview :global(h1) {
		font-size: 1.5rem;
		font-weight: 700;
		margin: 1rem 0 0.5rem;
	}
	.markdown-preview :global(h2) {
		font-size: 1.25rem;
		font-weight: 600;
		margin: 0.75rem 0 0.4rem;
	}
	.markdown-preview :global(h3) {
		font-size: 1.1rem;
		font-weight: 600;
		margin: 0.6rem 0 0.3rem;
	}
	.markdown-preview :global(h4),
	.markdown-preview :global(h5),
	.markdown-preview :global(h6) {
		font-size: 1rem;
		font-weight: 600;
		margin: 0.5rem 0 0.25rem;
	}
	.markdown-preview :global(p) {
		margin: 0.4rem 0;
		line-height: 1.6;
	}
	.markdown-preview :global(ul) {
		list-style: disc;
		padding-left: 1.5rem;
		margin: 0.4rem 0;
	}
	.markdown-preview :global(ol) {
		list-style: decimal;
		padding-left: 1.5rem;
		margin: 0.4rem 0;
	}
	.markdown-preview :global(li) {
		margin: 0.15rem 0;
	}
	.markdown-preview :global(code) {
		background: var(--color-neutral-800, #262626);
		padding: 0.15rem 0.35rem;
		border-radius: 0.25rem;
		font-size: 0.85em;
	}
	.markdown-preview :global(pre) {
		background: var(--color-neutral-800, #262626);
		padding: 0.75rem;
		border-radius: 0.375rem;
		overflow-x: auto;
		margin: 0.5rem 0;
	}
	.markdown-preview :global(pre code) {
		background: none;
		padding: 0;
	}
	.markdown-preview :global(blockquote) {
		border-left: 3px solid var(--color-neutral-600, #525252);
		padding-left: 0.75rem;
		font-style: italic;
		color: var(--color-neutral-400, #a3a3a3);
		margin: 0.5rem 0;
	}
	.markdown-preview :global(a.wikilink) {
		color: var(--color-violet-400, #a78bfa);
		cursor: pointer;
		text-decoration: none;
	}
	.markdown-preview :global(a.wikilink:hover) {
		text-decoration: underline;
	}
	.markdown-preview :global(a:not(.wikilink)) {
		color: var(--color-violet-400, #a78bfa);
		text-decoration: underline;
	}
	.markdown-preview :global(hr) {
		border: none;
		border-top: 1px solid var(--color-neutral-700, #404040);
		margin: 0.75rem 0;
	}
	.markdown-preview :global(table) {
		width: 100%;
		border-collapse: collapse;
		margin: 0.5rem 0;
	}
	.markdown-preview :global(th),
	.markdown-preview :global(td) {
		border: 1px solid var(--color-neutral-700, #404040);
		padding: 0.35rem 0.5rem;
		text-align: left;
	}
	.markdown-preview :global(th) {
		font-weight: 600;
		background: var(--color-neutral-800, #262626);
	}
	.markdown-preview :global(img) {
		max-width: 100%;
		border-radius: 0.375rem;
	}
</style>
