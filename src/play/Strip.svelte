<script lang="ts">
	import { art } from '../art/index.ts';
	import { home, map } from '../content/index.ts';
	import Dots from './Dots.svelte';
	import type { Game } from './game.svelte.ts';
	/** The line she's on, end to end: where she is, where home is, what's lit and where there's trouble. It runs the way the trains do on the screen. */
	let { game }: { game: Game } = $props();
	const { stations } = $derived(game.line), color = $derived(map.runs.find((r) => r.route === game.line.id)!.line.colors[0]!), at = $derived(stations.findIndex((s) => s.id === game.standing)), house = $derived(stations.findIndex((s) => s.id === home.station));
	const kettle = art.map.home!.frames.far!.rows, TOP = 16;
	/** A long line's stations stand closer together. */
	const step = $derived(stations.length > 16 ? 7 : 9), x = (i: number) => 8 + i * step;
	const wide = $derived(16 + (stations.length - 1) * step);
</script>

<svg viewBox="0 0 {wide} 23" style:--wide={wide} shape-rendering="crispEdges" role="img" aria-label="{stations[at]?.name}{house < 0 || house === at ? '' : `, ${Math.abs(house - at)} from home`}">
	<rect x={x(0)} y={TOP + 1} width={wide - 16} height="3" fill={color} />
	{#each stations as s, i (s.id)}
		{#if i === at}<rect x={x(i) - 4} y={TOP - 2} width="9" height="9" fill="#0b0d0c" /><rect x={x(i) - 3} y={TOP - 1} width="7" height="7" fill="#fff6d6" />
		{:else}<rect x={x(i) - 2} y={TOP} width="5" height="5" fill={color} /><rect x={x(i) - 1} y={TOP + 1} width="3" height="3" fill={game.alert?.stations.includes(i) ? '#ff9d5c' : game.save.lit.includes(s.id) ? '#fff6d6' : '#0b0d0c'} />{/if}
	{/each}
	{#if house >= 0}<Dots rows={kettle} x={x(house) - 7} y={0} inside />{/if}
</svg>

<style>
	svg{display:block;height:auto;width:calc(var(--wide)*1px)}
	@media (min-height:360px){svg{width:calc(var(--wide)*1.5px)}}
	@media (min-height:700px){svg{width:calc(var(--wide)*2px)}}
</style>
