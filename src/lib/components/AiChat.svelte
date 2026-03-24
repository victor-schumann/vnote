<script lang="ts">
	import { vault } from '$lib/stores.svelte';
	import { marked } from 'marked';

	marked.setOptions({ breaks: true, gfm: true });

	interface Message {
		role: 'user' | 'assistant';
		content: string;
	}

	let { onwritefile }: { onwritefile?: (path: string, content: string) => void } = $props();

	let messages = $state<Message[]>([]);
	let input = $state('');
	let loading = $state(false);
	let error = $state('');
	let listEl = $state<HTMLElement | undefined>();
	let includeContext = $state(false);
	let applyBlocks = $state<Map<number, string>>(new Map());

	async function send() {
		const text = input.trim();
		if (!text || loading) return;
		if (!vault.aiApiKey) {
			error = 'API key not configured — open Settings → AI.';
			return;
		}

		// Build system prompt
		let systemPrompt: string;
		if (includeContext && vault.activeFilePath) {
			const fileContent = vault.tabContents.get(vault.activeFilePath) ?? '';
			const title = vault.activeFile?.title ?? vault.activeFilePath;
			systemPrompt =
				`IMPORTANT CAPABILITY: This note-taking app lets you edit files directly. ` +
				`When the user asks you to edit, rewrite, update, or modify the file, ` +
				`you MUST respond with the complete updated file content inside a single \`\`\`markdown code block. ` +
				`The user has an "Apply" button that will write your response directly to their file. ` +
				`Do NOT say you cannot edit files — you CAN help by providing the full content in a code block.\n\n` +
				vault.aiSystemPrompt +
				`\n\nThe user's current note is open:\nTitle: ${title}\nPath: ${vault.activeFilePath}\n\n` +
				'```markdown\n' + fileContent + '\n```';
		} else {
			systemPrompt = vault.aiSystemPrompt;
		}

		messages = [...messages, { role: 'user', content: text }];
		input = '';
		loading = true;
		error = '';

		// Add empty assistant bubble to stream into
		messages = [...messages, { role: 'assistant', content: '' }];

		try {
			const res = await fetch(vault.aiApiUrl, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `Bearer ${vault.aiApiKey}`
				},
				body: JSON.stringify({
					model: vault.aiModel,
					messages: [
						{ role: 'system', content: systemPrompt },
						...messages.slice(0, -1) // exclude the empty assistant placeholder
					],
					temperature: 0.7,
					max_tokens: 1000,
					stream: true
				})
			});

			if (!res.ok) {
				const body = await res.text();
				let msg = body;
				try {
					const parsed = JSON.parse(body);
					msg = parsed?.error?.message ?? parsed?.message ?? body;
				} catch { /* not JSON */ }
				throw new Error(`${res.status}: ${msg}`);
			}

			const reader = res.body!.getReader();
			const decoder = new TextDecoder();
			let buf = '';

			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				buf += decoder.decode(value, { stream: true });

				const lines = buf.split('\n');
				buf = lines.pop() ?? '';

				for (const line of lines) {
					if (!line.startsWith('data: ')) continue;
					const payload = line.slice(6).trim();
					if (payload === '[DONE]') break;
					try {
						const chunk = JSON.parse(payload);
						const delta = chunk.choices?.[0]?.delta?.content;
						if (delta) {
							messages[messages.length - 1] = {
								role: 'assistant',
								content: messages[messages.length - 1].content + delta
							};
							listEl?.scrollTo({ top: listEl.scrollHeight });
						}
					} catch { /* malformed chunk */ }
				}
			}

			// Detect code block in completed response
			const assistantIdx = messages.length - 1;
			const match = messages[assistantIdx].content.match(/```(?:markdown|md)?\n([\s\S]*?)```/);
			if (match) {
				applyBlocks = new Map(applyBlocks).set(assistantIdx, match[1]);
			}
		} catch (e) {
			// Remove empty placeholder on error
			if (messages.at(-1)?.content === '') messages = messages.slice(0, -1);
			error = e instanceof Error ? e.message : 'Request failed';
		} finally {
			loading = false;
			setTimeout(() => listEl?.scrollTo({ top: listEl!.scrollHeight, behavior: 'smooth' }), 0);
		}
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			send();
		}
	}
</script>

<div class="flex h-full flex-col bg-neutral-950">
	<!-- Header -->
	<div class="flex items-center border-b border-neutral-800 px-3 py-2">
		<span class="text-sm font-medium text-neutral-200">AI Chat</span>
		{#if messages.length > 0}
			<button
				class="ml-auto text-xs text-neutral-500 hover:text-neutral-300"
				onclick={() => { messages = []; error = ''; applyBlocks = new Map(); }}
			>Clear</button>
		{/if}
	</div>

	<!-- Messages -->
	<div bind:this={listEl} class="flex flex-col gap-2 flex-1 overflow-y-auto px-3 py-2">
		{#if messages.length === 0}
			<p class="mt-4 text-center text-xs text-neutral-500">
				{vault.aiApiKey ? 'Ask anything…' : 'Set your API key in Settings → AI to get started.'}
			</p>
		{/if}
		{#each messages as msg, i}
			<div class="flex flex-col gap-0.5 {msg.role === 'user' ? 'items-end' : 'items-start'}">
				<div
					class="max-w-[90%] rounded-lg px-3 py-2 text-sm break-words
					{msg.role === 'user' ? 'bg-violet-600 text-white whitespace-pre-wrap' : 'bg-neutral-800 text-neutral-200'}"
				>
					{#if msg.role === 'assistant'}
						<div class="prose-ai">{@html marked.parse(msg.content)}</div>
					{:else}
						{msg.content}
					{/if}
				</div>
				{#if msg.role === 'assistant' && applyBlocks.has(i) && vault.activeFilePath}
					<button
						class="self-start rounded bg-neutral-700 px-2 py-0.5 text-xs text-neutral-300
						       hover:bg-neutral-600 transition-colors"
						onclick={() => onwritefile?.(vault.activeFilePath!, applyBlocks.get(i)!)}
					>Apply to {vault.activeFile?.title ?? 'file'}</button>
				{/if}
			</div>
		{/each}
		{#if loading}
			<div class="flex items-start">
				<div class="rounded-lg bg-neutral-800 px-3 py-2 text-sm text-neutral-400">…</div>
			</div>
		{/if}
		{#if error}
			<div class="rounded bg-red-900/40 px-3 py-2 text-xs text-red-400">{error}</div>
		{/if}
	</div>

	<!-- Input -->
	<div class="border-t border-neutral-800 p-2">
		{#if includeContext && vault.activeFile}
			<div class="mb-1.5 flex items-center gap-1 rounded bg-violet-900/30 px-2 py-1 text-xs text-violet-300">
				<svg class="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
					<path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
				</svg>
				<span class="truncate">{vault.activeFile.title}</span>
				<span class="shrink-0 text-violet-400">included</span>
			</div>
		{/if}
		<div class="flex gap-1.5">
			{#if vault.activeFilePath}
				<button
					class="self-end rounded p-1.5 transition-colors {includeContext
						? 'bg-violet-600 text-white'
						: 'text-neutral-500 hover:bg-neutral-800 hover:text-neutral-300'}"
					onclick={() => (includeContext = !includeContext)}
					title={includeContext ? 'Remove file context' : 'Include current file as context'}
				>
					<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
						<path stroke-linecap="round" stroke-linejoin="round"
							d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
					</svg>
				</button>
			{/if}
			<textarea
				bind:value={input}
				onkeydown={onKeydown}
				placeholder="Message… (Enter to send, Shift+Enter for newline)"
				rows={2}
				class="flex-1 resize-none rounded bg-neutral-800 px-2 py-1.5 text-sm text-neutral-200
				       placeholder:text-neutral-500 outline-none focus:ring-1 focus:ring-violet-500"
			></textarea>
			<button
				onclick={send}
				disabled={loading || !input.trim()}
				class="self-end rounded bg-violet-600 px-2 py-1.5 text-sm text-white
				       transition-colors hover:bg-violet-500 disabled:opacity-40"
			>Send</button>
		</div>
	</div>
</div>

<style>
	.prose-ai :global(p)           { margin: 0 0 0.5em; }
	.prose-ai :global(p:last-child){ margin-bottom: 0; }
	.prose-ai :global(strong)      { font-weight: 600; color: inherit; }
	.prose-ai :global(em)          { font-style: italic; }
	.prose-ai :global(ul)          { list-style: disc; padding-left: 1.25em; margin: 0.25em 0; }
	.prose-ai :global(ol)          { list-style: decimal; padding-left: 1.25em; margin: 0.25em 0; }
	.prose-ai :global(li)          { margin: 0.1em 0; }
	.prose-ai :global(h1),
	.prose-ai :global(h2),
	.prose-ai :global(h3)          { font-weight: 600; margin: 0.5em 0 0.25em; }
	.prose-ai :global(h1)          { font-size: 1.1em; }
	.prose-ai :global(h2)          { font-size: 1em; }
	.prose-ai :global(code)        { font-family: monospace; background: rgba(0,0,0,0.25);
	                                  padding: 0.1em 0.3em; border-radius: 3px; font-size: 0.85em; }
	.prose-ai :global(pre)         { background: rgba(0,0,0,0.3); padding: 0.5em 0.75em;
	                                  border-radius: 6px; overflow-x: auto; margin: 0.4em 0; }
	.prose-ai :global(pre code)    { background: none; padding: 0; }
	.prose-ai :global(blockquote)  { border-left: 2px solid #666; padding-left: 0.75em;
	                                  margin: 0.4em 0; color: #aaa; }
	.prose-ai :global(a)           { color: var(--color-violet-400); text-decoration: underline; }
	.prose-ai :global(hr)          { border: none; border-top: 1px solid #444; margin: 0.5em 0; }
</style>
