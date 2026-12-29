<script lang="ts">
	import type { Game } from './game.svelte.ts';
	let { game }: { game: Game } = $props();
	/** A line breaks between two sentences before it breaks inside one. */
	const text = $derived(game.got!.text.match(/.+?(\.(?= )|$)/g)!);
</script>

<!-- The picture behind this is dark already, except for her and what she's holding up. The words go on the side with more room. -->
<div class={['over', game.got!.left && 'left']} inert={!game.settled}>
	<section><h2>{game.got!.name}</h2><p>{#each text as sentence, i (i)}<span>{sentence.trim()}</span>{' '}{/each}</p><button class="go" onclick={() => game.resume()}>Carry on</button></section>
</div>

<style>
	.over{position:absolute;inset:0;padding:calc(var(--top) + .6em) calc(var(--right) + .8em) calc(var(--bottom) + .6em) calc(var(--left) + .8em);display:grid;align-items:center;justify-items:end}
	.left{justify-items:start}
	section{background:var(--enamel);box-shadow:0 0 0 3px var(--ink),0 0 0 6px var(--amber);padding:1em 1.2em;width:min(50% - 4.4em,20em);max-height:100%;overflow:auto;touch-action:pan-y}
	h2{font-size:1.7em;line-height:1.05;text-wrap:balance}
	p{margin:.45em 0 .9em;text-wrap:balance}
	span{display:inline-block}
	.go{margin-bottom:4px}
</style>
