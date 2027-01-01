<script lang="ts">
	import Dots from './Dots.svelte';
	import type { Game } from './game.svelte.ts';
	import { runsOf, stopsApart, stretchesOf } from '../trains/ways.ts';
	/** The line she's on, end to end: where she is, where home is, what's lit and where there's trouble. It runs the way the trains do on the screen, and a branch runs along above the one it comes off. */
	let { game }: { game: Game } = $props();
	const { line } = $derived(game), { stations } = $derived(line), color = $derived(game.map.system.runs.find((r) => r.route === game.line.id)!.line.colors[0]!), at = $derived(stations.findIndex((s) => s.id === game.trains.standing)),
		/** The nearest platform that's hers, and the one she starts from if two are as near. */
		house = $derived([game.home, ...(game.run?.homes ?? [])].map((id) => stations.findIndex((s) => s.id === id)).filter((i) => i >= 0).reduce((best, i) => (best < 0 || (at >= 0 && stopsApart(line, i, at) < stopsApart(line, best, at)) ? i : best), -1));
	const kettle = $derived(game.art.map.home!.frames.far!.rows), TOP = 16;
	/** A long line's stations stand closer together. */
	const long = $derived(Math.max(...runsOf(line).map((r) => r.length))), step = $derived(long > 16 ? 7 : 9), x = (i: number) => 8 + spots[i]!.at * step, y = (i: number) => TOP - spots[i]!.up * 8;
	const wide = $derived(16 + (long - 1) * step);
	/** How far along each station goes, and how many rows up. The longest way is along the bottom, and the rest line up with it from where they come off. */
	const spots = $derived.by(() => {
		const all: { at: number; up: number }[] = [];
		for (const [up, run] of runsOf(line).toSorted((a, b) => b.length - a.length).entries()) { const meets = run.findIndex((i) => all[i]), off = meets < 0 ? 0 : all[run[meets]!]!.at - meets; for (const [n, i] of run.entries()) all[i] ??= { at: n + off, up }; }
		return all;
	});
</script>

<svg viewBox="0 0 {wide} 23" style:--wide={wide} shape-rendering="crispEdges" role="img" aria-label="{stations[at]?.name}{house < 0 || house === at ? '' : `, ${stopsApart(line, house, at)} from home`}">
	{#each stretchesOf(line) as [a, b] (`${a} ${b}`)}
		{#if y(a) === y(b)}<rect x={x(a)} y={y(a) + 1} width={x(b) - x(a)} height="3" fill={color} />
		{:else}<path d="M{x(a)} {y(a) + 2.5}{y(a) < y(b) ? `H${x(b) - 0.5}V${y(b) + 2}` : `h0.5V${y(b) + 2.5}H${x(b)}`}" fill="none" stroke={color} stroke-width="3" />{/if}
	{/each}
	{#each stations as s, i (s.id)}
		{#if i === at}<rect x={x(i) - 4} y={y(i) - 2} width="9" height="9" fill="#0b0d0c" /><rect x={x(i) - 3} y={y(i) - 1} width="7" height="7" fill="#fff6d6" />
		{:else}<rect x={x(i) - 2} y={y(i)} width="5" height="5" fill={color} /><rect x={x(i) - 1} y={y(i) + 1} width="3" height="3" fill={game.alerts.list.some((a) => a.stations.includes(i)) ? '#ff9d5c' : game.save.lit.includes(s.id) ? '#fff6d6' : '#0b0d0c'} />{/if}
	{/each}
	{#if house >= 0}<Dots rows={kettle} x={x(house) - 7} y={0} inside />{/if}
</svg>

<style>
	svg{display:block;height:auto;width:calc(var(--wide)*1px)}
	@media (min-height:360px){svg{width:calc(var(--wide)*1.5px)}}
	@media (min-height:700px){svg{width:calc(var(--wide)*2px)}}
</style>
