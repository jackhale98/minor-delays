<script lang="ts">
	import type { Game } from './game.svelte.ts';
	import { HOURS, NONE, powersIn, SPARE, USUAL, WAY } from './look.ts';
	import { say } from './trial.ts';
	// For looking at rooms: which one, and how. The page's address follows along, so it can be sent to somebody.
	let { game }: { game: Game } = $props();
	const look = $derived(game.test.looking!), stations = $derived(game.test.stationsOf(look.room));
	// Which powers "The usual" came to, since it doesn't say.
	const usual = $derived(look.power === USUAL ? game.bag.powers.map((p) => p.name).join(', ') : '');
</script>

{#snippet pick(name: string, now: string, all: readonly { id: string; name: string }[], choose: (id: string) => void)}
	<label><span>{name}</span><select value={now} onchange={(e) => choose(e.currentTarget.value)}>{#each all as { id, name } (id)}<option value={id}>{name}</option>{/each}</select></label>
{/snippet}

<div class="over" inert={!game.settled}>
	<section>
		<label><span>Station</span><select value={game.test.spot} onchange={(e) => game.test.goLook(e.currentTarget.value)}>{#each game.test.spots as { name, all } (name)}<optgroup label={name}>{#each all as { id, name } (id)}<option value={id}>{name}</option>{/each}</optgroup>{/each}</select></label>
		{@render pick('Room', look.room, game.test.roomsOf(game.test.spot), (room) => game.test.lookAt({ room }))}
		{#if stations.length && (game.test.spot === WAY || game.test.spot === SPARE)}{@render pick('After', look.at, stations, (at) => game.test.lookAt({ at }))}{/if}
		{@render pick('Sky', look.hour, [{ id: '', name: 'As it is now' }, ...HOURS.map((id) => ({ id, name: say(id) }))], (hour) => game.test.lookAt({ hour: hour as typeof look.hour }))}
		{@render pick('Weapon', look.weapon || game.save.weapon, Object.entries(game.content.weapons).map(([id, { name }]) => ({ id, name })), (weapon) => game.test.lookAt({ weapon }))}
		{@render pick('Growth', look.growth, [{ id: '', name: 'As in the game' }, { id: NONE, name: 'None' }, ...game.test.kinds], (growth) => game.test.lookAt({ growth }))}
		{@render pick('Power', look.power ?? '', [{ id: USUAL, name: 'The usual' }, { id: '', name: 'None' }, ...powersIn(game.content)], (power) => game.test.lookAt({ power }))}
		{#if game.test.lots.length}{@render pick('Loose', look.loose ?? '', [{ id: '', name: 'As in the game' }, ...game.test.lots], (loose) => game.test.lookAt({ loose }))}{/if}
		<div class="row">{#if usual}<p>{usual}</p>{:else if look.power && look.power !== USUAL}<p>{game.power(look.power, 1).text}</p>{/if}<button class="go" onclick={() => game.resume()}>Look</button></div>
	</section>
</div>

<style>
	.over{position:absolute;inset:0;padding:calc(var(--top) + .5em) calc(var(--right) + .6em) calc(var(--bottom) + .5em) calc(var(--left) + .6em);display:grid;place-items:center;background:#04161bb0}
	section{background:var(--enamel);box-shadow:0 0 0 3px var(--ink),0 0 0 6px var(--edge);padding:.6em .8em;width:min(100%,44em);max-height:100%;overflow:auto;touch-action:pan-y;display:grid;grid-template-columns:repeat(2,1fr);gap:.5em 1em}
	label{display:flex;align-items:center;gap:.5em}
	label span{width:4.5em}
	select{flex:1;font:inherit;font-size:max(1em,16px);min-height:44px;padding:0 .5em;background:var(--ink);color:inherit;border:0;border-radius:0}
	.row{display:flex;align-items:center;justify-content:flex-end;gap:1em;grid-column:1/-1}
	p{flex:1;margin:0}
	@media (max-height:280px){.over{padding-top:calc(var(--top) + 6px);padding-bottom:calc(var(--bottom) + 6px)}section{padding:.35em .6em;gap:4px .8em}}
</style>
