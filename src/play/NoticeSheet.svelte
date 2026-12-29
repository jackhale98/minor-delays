<script lang="ts">
	import Dots from './Dots.svelte';
	import type { Art } from '../art/check.ts';
	import { parts, type Posted } from './notice.ts';
	/** The sheet pinned to the map: one the T would put up, with the pay taped on by somebody else. */
	let { art, dot, line, posted, recorded, find, close }: { art: Art; dot: number; line: { id: string; name: string; colors: readonly string[] }; posted: Posted[]; /** The day they were recorded, for testing. */ recorded: string; /** Shows her a station on the map. */ find: (station: string) => void; close: () => void } = $props();
	const signs = $derived(art.things['alert-signs']!.frames), card = $derived(art.things['pay-card']!.frames.whole!.rows), hands = $derived(art.tools.hands!.frames);
</script>

{#snippet row(p: Posted)}<span class="sign"><Dots rows={signs[p.sign]!.rows} /></span><span class="text">{#each parts(p, line.name) as { words, strong } (words)}{#if strong}<b>{words}</b>{:else}{words}{/if}{/each}</span>{#if p.pays}<span class="pay"><Dots rows={card} /><b>{p.pays}</b></span>{/if}{/snippet}

<div class="over" style:--px="{dot}px" style:--a={line.colors[0]} style:--b={line.colors[1]}>
	<section>
		<i class="tape"></i><i class="tape right"></i>
		<header><h2>{line.name}</h2><span>{recorded ? `Recorded ${recorded}` : 'Service alerts'}</span></header>
		<!-- One at a station is a button to see it on the map. A finger that's scrolling the sheet doesn't press it. -->
		<ul>{#each posted as p (p.id)}<li>{#if p.at}<button class="row" onclick={() => find(p.at!)}>{@render row(p)}</button>{:else}<div class="row">{@render row(p)}</div>{/if}</li>{/each}</ul>
		<a href="https://www.mbta.com/schedules/{line.id}/alerts" target="_blank" rel="noopener">The real ones are on mbta.com</a>
		<span class="hand"><Dots rows={hands.left!.rows} /></span><span class="hand right"><Dots rows={hands.right!.rows} /></span>
	</section>
	<button class="go" onclick={close}>Carry on</button>
</div>

<style>
	.over{position:absolute;inset:0;display:flex;gap:1em;align-items:end;justify-content:center;padding:calc(var(--top) + var(--px)*8) calc(var(--right) + .8em) calc(var(--px)*13) calc(var(--left) + var(--px)*9);background:#04161bb0;overflow:hidden}
	.go{flex:none;margin:0 0 .3em calc(var(--px)*7)}
	section{position:relative;flex:0 1 33em;max-height:100%;display:flex;flex-direction:column;background:#fff6d6;color:#10181c;box-shadow:inset calc(var(--px)*-1) calc(var(--px)*-1) 0 #a7b0ae,0 0 0 var(--px) #10181c,calc(var(--px)*2) calc(var(--px)*3) 0 var(--px) #04161b}
	header{display:flex;align-items:baseline;justify-content:space-between;gap:1em;padding:.4em calc(var(--px)*13) .45em;background:var(--a);color:#fff;box-shadow:inset 0 calc(var(--px)*-1) 0 var(--b)}
	h2{font-size:1.6em;line-height:1}
	header span{font-weight:700}
	ul{list-style:none;margin:0;padding:0 calc(var(--px)*13);overflow:auto;touch-action:pan-y}
	a{padding:.5em calc(var(--px)*13) .7em;color:#1d5fae;font-size:max(13px,.9em);line-height:1.2}
	.row{display:flex;align-items:center;gap:.8em;width:100%;padding:.55em 0;text-align:left;color:inherit}
	button.row:active{background:#e9dcae}
	/* The same as the link at the bottom: somewhere to go. */
	button .text b{color:#1d5fae;text-decoration:underline}
	li+li{border-top:var(--px) solid #a7b0ae}
	.text{flex:1;font-size:max(13.5px,1.08em);line-height:1.22;text-wrap:balance}
	.sign,.pay{flex:none;line-height:0}
	.sign{width:calc(var(--px)*17)}
	.pay{position:relative;width:calc(var(--px)*46);margin:calc(var(--px)*-2) 0}
	.sign :global(svg),.pay :global(svg){width:100%;height:auto}
	.pay b{position:absolute;inset:calc(var(--px)*11) 0 calc(var(--px)*3);display:grid;place-items:center;font-size:calc(var(--px)*12);font-weight:700;line-height:1;color:#123c70}
	/* She's taken it down to read, and it's hers to put back. */
	.hand{position:absolute;left:calc(var(--px)*-9);top:calc(100% - var(--px)*30);line-height:0;pointer-events:none}
	.hand.right{left:auto;right:calc(var(--px)*-9)}
	.hand :global(svg){width:calc(var(--px)*30);height:auto}
	.tape{position:absolute;top:calc(var(--px)*-5);left:12%;width:calc(var(--px)*26);height:calc(var(--px)*10);background:#d0a870;box-shadow:inset 0 calc(var(--px)*-1) 0 #94693c;z-index:1}
	.tape.right{left:auto;right:12%}
</style>
