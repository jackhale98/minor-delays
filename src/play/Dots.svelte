<script lang="ts">
	import { art } from '../art/index.ts';
	/** A drawing small enough to stand in a line of words. */
	/** `paint` gives some of its letters another color than the palette's. */
	let { rows, label, x = 0, y = 0, inside = false, paint = {} }: { rows: string[]; label?: string; x?: number; y?: number; inside?: boolean; paint?: Record<string, string> } = $props();
	const wide = $derived(Math.max(...rows.map((r) => r.length)));
	const runs = $derived(rows.flatMap((row, y) => [...row.matchAll(/([^.])\1*/g)].map((m) => ({ x: m.index, y, w: m[0].length, color: paint[m[1]!] ?? art.palette[m[1]!]! }))));
</script>

{#snippet dots()}{#each runs as r (`${r.x} ${r.y}`)}<rect x={x + r.x} y={y + r.y} width={r.w} height="1" fill={r.color} />{/each}{/snippet}
{#if inside}<g>{@render dots()}</g>{:else}<svg viewBox="0 0 {wide} {rows.length}" width={wide} height={rows.length} shape-rendering="crispEdges" role={label ? 'img' : null} aria-label={label} aria-hidden={!label}>{@render dots()}</svg>{/if}
