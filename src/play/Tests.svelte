<script lang="ts">
	import type { ShiftKind } from '../trains/shift.ts';
	import type { Game } from './game.svelte.ts';
	// For testing: what's on the map with ?test in the address. Whatever's waiting to be tried is always out, and the rest is folded away
	// by what it's for. A thing leaves once it's in the game and easy to get to.
	let { game }: { game: Game } = $props();
	const HOURS: [ShiftKind | null, string][] = [[null, 'Now'], ['rush', 'Rush'], ['late', 'Late'], ['owl', 'No trains']], HOMES = [['first', 'First night'], ['trip', 'First trip home'], ['some', 'A few pieces up'], ['all', 'All of home']] as const;
	const GROUPS = ['Stations', 'Hours', 'Alerts and buses', 'Home', 'Monsters'] as const;
	let open = $state<(typeof GROUPS)[number] | null>(null), hour = $state<ShiftKind | null>(null);
	const boots = $derived(game.gifts.map((t) => game.content.tools[t]!.name.toLowerCase()).join(', '));
</script>

<div class="tests">
	{#if game.passages.length + game.tries.length + game.visits.length}<div class="row"><b>To try</b>{#each game.passages as { id, name } (id)}<button class="try" onclick={() => game.goThrough(id)}>{name}</button>{/each}{#each game.tries as t (t.name)}<button class="try" onclick={() => game.hop(t)}>{t.name}</button>{/each}{#each game.visits as v (v.name)}<button class="try" onclick={() => game.drop(v)}>{v.name}</button>{/each}</div>{/if}
	<div class="row"><b>Switchboard</b>{#each game.switching as { name, at } (at)}<button class="try" onclick={() => game.switchFor(at, 5)}>{name}, 5 minutes</button>{/each}</div>
	<div class="row"><b>Weapon</b>{#each game.arsenal as { id, name } (id)}<button aria-pressed={game.save.weapon === id} onclick={() => game.give(id)}>{name}</button>{/each}</div>
	<div class="row"><b>Tests</b><button onclick={() => location.assign(game.anyRoom)}>Any station or room</button>{#each GROUPS as g (g)}<button aria-expanded={open === g} onclick={() => (open = open === g ? null : g)}>{g}</button>{/each}</div>
	<div class="group" hidden={open !== 'Stations'}>
		<div class="row"><i>With what you'd have by then.</i></div>
		{#each game.places as { id, name, place, boss } (id)}
			<div class="row"><b>{name}</b><button onclick={() => game.visit(id, [], false, 0, true)}>Fight</button><button onclick={() => game.visit(id, [])}>Cleared</button><button onclick={() => game.visit(id, game.gifts)}>Cleared, with {boots}</button>{#if boss}<button onclick={() => game.visit(id, game.gifts, true)}>Boss</button>{/if}{#if place}<i>{place}</i>{/if}</div>
		{/each}
	</div>
	<div class="group row" hidden={open !== 'Hours'}>{#each HOURS as [k, name] (name)}<button aria-pressed={hour === k} onclick={() => { hour = k; game.pretend(k); }}>{name}</button>{/each}</div>
	<div class="group row" hidden={open !== 'Alerts and buses'}>
		<button onclick={() => game.replay()}>Alert: notice</button><button onclick={() => game.replay(true)}>Alert: station</button>
		{#each game.shuttled as { id, name } (id)}<button onclick={() => game.shuttles(false, false, id)}>Alert: shuttle{name}</button><button onclick={() => game.shuttles(true, false, id)}>Shuttle bus{name}</button><button onclick={() => game.shuttles(true, true, id)}>Shuttle bus past lit stations{name}</button>{/each}
	</div>
	<div class="group row" hidden={open !== 'Home'}>{#each HOMES as [so, name] (so)}<button onclick={() => game.settle(so)}>{name}</button>{/each}</div>
	<div class="group row" hidden={open !== 'Monsters'}><button onclick={() => game.tryOut()}>Monsters in a car</button></div>
</div>

<style>
	.tests{pointer-events:auto;flex-basis:100%;display:grid;gap:var(--px);justify-items:start;max-height:calc(100dvh - var(--top) - var(--bottom) - 44px - var(--px)*12);overflow:auto;touch-action:pan-y}
	.row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--px) calc(var(--px)*2);padding:var(--px) calc(var(--px)*3);background:#04161bd0}
	.group{background:#04161bd0}
	[hidden]{display:none}
	b{min-width:4em;color:#ffd76a}
	i{opacity:.75}
	button{min-height:44px;min-width:44px;padding:0 .8em;color:#fff6d6;font-weight:700;white-space:nowrap;background:#1c4a55;box-shadow:0 0 0 1px #6d868b}
	button[aria-expanded=true],button[aria-pressed=true]{background:#3a6b77;box-shadow:0 0 0 2px #ffd76a}
	.try{background:#8a4b12}
</style>
