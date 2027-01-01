<script lang="ts">
	import type { Game } from './game.svelte.ts';
	// For testing: what to put in the car.
	let { game }: { game: Game } = $props();
	const picks = $derived(game.test.trying!), shells = $derived(game.test.shellsFor(picks.kind)), twists = $derived(game.test.twistsFor(picks.kind));
</script>

<div class="over" inert={!game.settled}>
	<section>
		<div class="row">
			{#each game.test.kinds as { id, name } (id)}<button class="go alt" aria-pressed={picks.kind === id} onclick={() => game.test.tryOut({ kind: id, wears: 0, twist: null })}>{name}</button>{/each}
		</div>
		{#if shells.length}
			<div class="row"><span>Wears</span>{#each shells as { name }, i (name)}<button class="go alt" aria-pressed={picks.wears === i} onclick={() => game.test.tryOut({ wears: i })}>{name}</button>{/each}</div>
		{/if}
		{#if twists.length}
			<div class="row"><span>Twist</span>{#each [{ id: null, name: 'None' }, ...twists] as { id, name } (id)}<button class="go alt" aria-pressed={picks.twist === id} onclick={() => game.test.tryOut({ twist: id })}>{name}</button>{/each}</div>
		{/if}
		<div class="row">
			<span>How many</span>{#each [1, 2, 4] as n (n)}<button class="go alt" aria-pressed={picks.count === n} onclick={() => game.test.tryOut({ count: n })}>{n}</button>{/each}
			<button class="go alt" aria-pressed={picks.crowd} onclick={() => game.test.tryOut({ crowd: !picks.crowd })}>In a crowd</button>
			<button class="go end" onclick={() => game.resume()}>Fight</button><button class="go alt" onclick={() => game.quit()}>Home</button>
		</div>
	</section>
</div>

<style>
	.over{position:absolute;inset:0;padding:calc(var(--top) + .5em) calc(var(--right) + .6em) calc(var(--bottom) + .5em) calc(var(--left) + .6em);display:grid;place-items:center;background:#04161bb0}
	section{background:var(--enamel);box-shadow:0 0 0 3px var(--ink),0 0 0 6px var(--edge);padding:.6em .8em;width:min(100%,50em);max-height:100%;overflow:auto;touch-action:pan-y}
	.row{display:flex;flex-wrap:wrap;align-items:center;gap:.4em;margin-bottom:.5em}
	.row span{width:5em}
	.row .go{padding:.2em .7em;min-height:36px}
	.go[aria-pressed=true]{outline:3px solid var(--amber);outline-offset:-3px}
	.row:last-child{margin:0}
	.end{margin-left:auto}
	@media (pointer:coarse){.row .go{min-height:44px}}
	@media (max-height:280px){.over{padding-top:calc(var(--top) + 6px);padding-bottom:calc(var(--bottom) + 6px)}section{padding:.35em .6em}.row{gap:3px .35em;margin-bottom:3px}}
</style>
