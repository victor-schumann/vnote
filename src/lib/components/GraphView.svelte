<script lang="ts">
	import {
		forceSimulation,
		forceLink,
		forceManyBody,
		forceCenter,
		forceCollide,
		type SimulationNodeDatum,
		type SimulationLinkDatum
	} from 'd3-force';
	import { zoom, zoomIdentity } from 'd3-zoom';
	import { select } from 'd3-selection';
	import type { GraphData } from '$lib/stores.svelte';

	let {
		data,
		activeNodeId,
		onnodeclick
	}: {
		data: GraphData;
		activeNodeId: string | null;
		onnodeclick: (path: string) => void;
	} = $props();

	interface SimNode extends SimulationNodeDatum {
		id: string;
		title: string;
		linkCount: number;
	}

	interface SimLink extends SimulationLinkDatum<SimNode> {
		source: SimNode | string;
		target: SimNode | string;
	}

	let svgEl: SVGSVGElement | undefined = $state();
	let gEl: SVGGElement | undefined = $state();
	let width = $state(0);
	let height = $state(0);
	let simNodes = $state<SimNode[]>([]);
	let simLinks = $state<SimLink[]>([]);
	let transform = $state('');

	// Not $state — plain reference, not rendered directly
	let activeSim: ReturnType<typeof forceSimulation<SimNode>> | null = null;

	$effect(() => {
		if (!svgEl) return;

		const observer = new ResizeObserver((entries) => {
			const rect = entries[0].contentRect;
			width = rect.width;
			height = rect.height;
			console.log('[GraphView] resize:', { width: rect.width, height: rect.height });
		});
		observer.observe(svgEl.parentElement!);

		return () => observer.disconnect();
	});

	let prevNodeIds = '';
	let prevLinkPairs = '';

	// Create/recreate simulation when graph data or dimensions change
	// Waits for real dimensions (width > 0) before creating
	$effect(() => {
		if (width === 0 || height === 0) return;

		const nodeIds = data.nodes.map((n) => n.id).sort().join(',');
		const linkPairs = data.links.map((l) => `${l.source}-${l.target}`).sort().join(',');

		if (nodeIds === prevNodeIds && linkPairs === prevLinkPairs) return;
		prevNodeIds = nodeIds;
		prevLinkPairs = linkPairs;

		const cx = width / 2;
		const cy = height / 2;

		const nodes: SimNode[] = data.nodes.map((n) => ({
			id: n.id,
			title: n.title,
			linkCount: n.linkCount,
			x: cx + (Math.random() - 0.5) * 50,
			y: cy + (Math.random() - 0.5) * 50
		}));

		const links: SimLink[] = data.links.map((l) => ({
			source: l.source,
			target: l.target
		}));

		console.log('[GraphView] creating simulation:', { nodeCount: nodes.length, linkCount: links.length, cx, cy, width, height });

		if (activeSim) activeSim.stop();

		const sim = forceSimulation<SimNode>(nodes)
			.force(
				'link',
				forceLink<SimNode, SimLink>(links)
					.id((d) => d.id)
					.distance(70)
			)
			.force('charge', forceManyBody().strength(-140).distanceMax(150))
			.force('center', forceCenter(cx, cy))
			.force('collide', forceCollide(25));

		activeSim = sim;

		sim.on('tick', () => {
			simNodes = [...nodes];
			simLinks = [...links];
		});

		return () => {
			sim.stop();
			activeSim = null;
		};
	});

	// Zoom/pan
	$effect(() => {
		if (!svgEl) return;

		const zoomBehavior = zoom<SVGSVGElement, unknown>()
			.scaleExtent([0.1, 4])
			.on('zoom', (event) => {
				transform = event.transform.toString();
			});

		select(svgEl).call(zoomBehavior);

		return () => {
			select(svgEl!).on('.zoom', null);
		};
	});

	function nodeRadius(node: SimNode): number {
		return Math.max(4, Math.min(12, 4 + node.linkCount * 1.5));
	}
</script>

<div class="h-full w-full bg-neutral-950">
	<svg bind:this={svgEl} viewBox="0 0 {width || 1} {height || 1}" class="h-full w-full">
		<g bind:this={gEl} {transform}>
			<!-- Links -->
			{#each simLinks as link}
				{@const src = link.source as SimNode}
				{@const tgt = link.target as SimNode}
				<line
					x1={src.x ?? 0}
					y1={src.y ?? 0}
					x2={tgt.x ?? 0}
					y2={tgt.y ?? 0}
					stroke="#404040"
					stroke-width="1"
				/>
			{/each}

			<!-- Nodes -->
			{#each simNodes as node}
				<g
					transform="translate({node.x ?? 0}, {node.y ?? 0})"
					class="cursor-pointer"
					role="button"
					tabindex={0}
					onclick={() => onnodeclick(node.id)}
					onkeydown={(e) => { if (e.key === 'Enter') onnodeclick(node.id); }}
				>
					<circle
						r={nodeRadius(node)}
						fill={node.id === activeNodeId ? 'var(--color-violet-400)' : '#666'}
						stroke={node.id === activeNodeId ? 'var(--color-violet-500)' : 'none'}
						stroke-width="2"
					/>
					<text
						y={-nodeRadius(node) - 4}
						text-anchor="middle"
						fill="#999"
						font-size="12"
						class="pointer-events-none select-none"
					>
						{node.title}
					</text>
				</g>
			{/each}
		</g>
	</svg>
</div>
