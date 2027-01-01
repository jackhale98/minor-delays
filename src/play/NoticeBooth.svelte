<script lang="ts">
	import Dots from './Dots.svelte';
	import type { Game } from './game.svelte.ts';
	import { parts } from './notice.ts';
	/** Somebody in the booth at home reads out what she hasn't heard yet. Until there's a booth, with somebody in it, it's only a loudspeaker. */
	let { game }: { game: Game } = $props();
	const { art, line, alerts: { fresh: { rows, more, kept } } } = $derived(game);
	const signs = $derived(art.things['alert-signs']!.frames), card = $derived(art.things['pay-card']!.frames.whole!.rows), who = $derived(kept ? art.things['keeper-close']!.frames.talk!.rows : art.things.loudspeaker!.frames.whole!.rows);
</script>

<div class={{ over: true, strip: true, booth: kept }} style:--px="{game.dot}px" inert={!game.settled}>
	<div class={kept ? 'window' : 'speaker'}><Dots rows={who} /></div>
	<section>
		<h2>Attention, passenger.{#if game.alerts.recorded}<small>Recorded {game.alerts.recorded}</small>{/if}</h2>
		<ul>{#each rows as p (p.id)}<li><span class="sign"><Dots rows={signs[p.sign]!.rows} /></span><p>{#each parts(p, line.name) as { words, strong } (words)}{#if strong}<b>{words}</b>{:else}{words}{/if}{/each}</p>{#if p.pays}<span class="pay"><Dots rows={card} /><b>{p.pays}</b></span>{/if}</li>{/each}</ul>
		{#if more}<p class="more">{more} more on the map.</p>{/if}
	</section>
	<button class="go" onclick={() => game.resume()}>Carry on</button>
</div>

<style>
	.strip{position:absolute;inset:auto 0 0;display:flex;align-items:stretch;gap:1em;padding:0 calc(var(--right) + .8em) 0 calc(var(--left) + .6em);border-top:var(--px) solid #10181c;background:linear-gradient(#6d868b,#6d868b) 0 0/100% var(--px) no-repeat,#1d3f49}
	/* Up under the roof, and nobody's there. */
	.speaker{flex:none;align-self:center;width:calc(var(--px)*48);margin:0 calc(var(--px)*4) calc(var(--bottom)) calc(var(--px)*4);line-height:0}
	.speaker :global(svg){width:100%;height:auto}
	/* The front of the booth: glass at one end, painted steel, and a counter along the bottom. */
	.booth{background:linear-gradient(#1d3f49 0 0) 0 100%/100% calc(var(--bottom)) no-repeat,linear-gradient(#e3e6df,#e3e6df) 0 calc(100% - var(--bottom) - var(--px)*5)/100% calc(var(--px)*2) no-repeat,linear-gradient(#b4c6c8,#b4c6c8) 0 calc(100% - var(--bottom))/100% calc(var(--px)*5) no-repeat,linear-gradient(#6d868b,#6d868b) 0 0/100% var(--px) no-repeat,#2a5561}
	.window{flex:none;align-self:end;width:calc(var(--px)*70);height:calc(var(--px)*64);margin:calc(var(--px)*-8) 0 calc(var(--bottom) + var(--px)*5);background:linear-gradient(105deg,transparent 0 58%,#6f97b5 58% 64%,transparent 64% 68%,#6f97b5 68% 70%,transparent 70%) no-repeat,#3f6484;box-shadow:0 0 0 var(--px) #10181c,0 0 0 calc(var(--px)*3) #1d5fae,0 0 0 calc(var(--px)*4) #10181c;display:grid;align-items:end;justify-items:center;line-height:0}
	.window :global(svg){width:calc(var(--px)*64);height:auto}
	section{flex:1;padding:.55em 0 calc(var(--bottom) + var(--px)*8)}
	h2{font-size:1.35em;color:#fff6d6;margin-bottom:.1em}
	small{margin-left:1em;font:700 14px/1 'Barlow Semi Condensed',system-ui,sans-serif;color:#ffb837}
	ul{list-style:none;margin:0;padding:0;max-height:52vh;overflow:auto;touch-action:pan-y}
	li{display:flex;align-items:center;gap:.7em;padding:.35em 0}
	li+li{border-top:var(--px) solid #2a5561}
	.booth li+li{border-color:#1d3f49}
	p{flex:1;color:#dcebe2;font-size:max(13.5px,1.05em);line-height:1.22;text-wrap:balance}
	p b{color:#fff}
	.more{padding:.2em 0 .1em}
	.sign,.pay{flex:none;line-height:0}
	.sign{width:calc(var(--px)*17)}
	.pay{position:relative;width:calc(var(--px)*46);margin:calc(var(--px)*-2) 0}
	.sign :global(svg),.pay :global(svg){width:100%;height:auto}
	.pay b{position:absolute;inset:calc(var(--px)*11) 0 calc(var(--px)*3);display:grid;place-items:center;font-size:calc(var(--px)*12);font-weight:700;line-height:1;color:#123c70}
	.go{align-self:end;flex:none;margin-bottom:calc(var(--bottom) + var(--px)*9)}
</style>
