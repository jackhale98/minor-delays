<script lang="ts">
	import { tick } from 'svelte';
	import Dots from './Dots.svelte';
	import Drawing from './Drawing.svelte';
	import Tabs from './Tabs.svelte';
	import { LATE } from './downloads.svelte.ts';
	import type { Game } from './game.svelte.ts';
	import type { Ware } from './house.svelte.ts';
	import { count, list, money } from './words.ts';
	let { game }: { game: Game } = $props();
	const KETTLE = $derived(game.art.map.home!.frames.far!.rows.slice(0, 12));
	const special = $derived(game.content.weapons[game.save.weapon]!.special.name);
	/** The powers on offer, with the voice each one comes from. */
	const offers = $derived(game.offers.map((id) => game.power(id, game.level(id) + 1)));
	/** Whether staying on could mean stopping at the very next station. A car that only goes farther says so on its own button. */
	/** Her other platforms are never dark to come home to, whatever the station is. */
	const lights = $derived(game.hereLit || (game.hereHome && game.here !== game.homeName));
	const stopsNext = $derived(!game.trains.cars.length || game.trains.cars.some((car) => !car.to));
	/** What a weapon costs, until it's hers. The card stays the same one, so buying it doesn't lose anybody's place. */
	const unpaid = (id: string) => (game.house.hers(id) ? undefined : game.house.wares.find((w) => w.id === id));
	const dark = $derived(game.line.stations.length - game.lit.length);
	const bag = $derived(game.screen === 'paused' ? game.bag : { powers: [], found: [], gear: [] });
	/** The drawings for the bench. A weapon's is the one with its own id, level as she aims it, with the line round it that it has in her hands. */
	const armDrawing = (id: string) => { const rows = game.art.weapons[id]?.frames.level?.rows; return rows && { rows, outline: 'k' }; };
	const toolDrawing = (id: string | null) => { const rows = game.art.things[game.content.tools[id ?? '']?.thing ?? '']?.frames.whole?.rows; return rows && { rows }; };
	/** The weapon under the row of them: the one she's pressed, or else the one she's carrying. */
	const shown = $derived(game.house.weapons.find(([id]) => id === (game.house.eyed || game.save.weapon)) ?? game.house.weapons[0]!);
	const upgrades = $derived(game.house.wares.filter((w) => w.weapon === shown[0]));
	const uid = $props.id();
	/** Brings the tile that's up into sight, when the row is too long for the screen. */
	function inSight(row: HTMLElement) { const tile = row.querySelector<HTMLElement>('[aria-current]'); if (tile) row.scrollLeft = tile.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2; }
	/** Buys the one that's up. Its button goes, so whoever pressed it is left on its tile. */
	async function take(id: string, button: HTMLElement) {
		const tile = button.closest('.arms')!.querySelector<HTMLElement>('[aria-current]');
		game.house.buy(id);
		if (!game.house.hers(id)) return;
		await tick();
		tile?.focus();
	}
	/** Which part of the bench is up. It's the weapons each time she walks up. */
	let bench = $state('weapons');
	/** Each wears what she's carrying, so both can be seen from either. One with nothing in it isn't there. */
	const benches = $derived([
		{ id: 'weapons', label: 'Weapons', drawing: armDrawing(game.save.weapon), some: game.house.weapons.length },
		{ id: 'tools', label: 'Tools', drawing: toolDrawing(game.save.tool), some: game.house.tools.length }
	].filter((t) => t.some));
</script>

{#snippet price({ price: { cents, zone }, hers, enough, stubs }: Ware)}
	<span class={['price', !hers && enough && 'enough']}>{#if hers}Yours{:else if cents}{money(cents)}{:else}Zone {zone}+ {#each stubs as stub, i (i)}<i class={{ stub }}>{stub}</i>{/each}{/if}</span>
{/snippet}
<!-- They stay in reach when there's nothing to press, so buying one doesn't leave a keyboard or a controller nowhere. -->
{#snippet wares(some: Ware[], locked = false)}
	{#each some as w (w.id)}
		<button class={['ware', locked && 'locked']} aria-label={w.says} aria-disabled={locked || w.hers || !w.enough} onclick={() => game.house.buy(w.id)}><h3>{w.name}</h3>{w.text}{@render price(w)}</button>
	{/each}
{/snippet}

{#snippet art(drawing: { rows: string[]; outline?: string } | undefined)}
	<span class="art" aria-hidden="true">{#if drawing}<Drawing {...drawing} />{/if}</span>
{/snippet}

<!-- A small tile for each weapon, and under the row the one that's up, joined to its tile. -->
{#snippet arms()}
	<div class="arms">
		<div class="tiles" role="group" aria-label="Weapons" {@attach inSight}>
			{#each game.house.weapons as [id, w] (id)}
				{const drawing = $derived(armDrawing(id))}
				<button class="tile" aria-current={id === shown[0] ? 'true' : undefined} aria-pressed={game.house.hers(id) ? game.save.weapon === id : undefined} aria-label={unpaid(id)?.says} aria-controls="{uid}-arm" onclick={() => game.house.eye(id)}><span class="art" aria-hidden="true">{#if drawing}<Drawing {...drawing} small />{/if}</span><span class="name">{w.name}</span></button>
			{/each}
		</div>
		<div class="chosen" id="{uid}-arm" role="region" aria-labelledby="{uid}-name">
			<div class="head" aria-live="polite">
				<div><h3 id="{uid}-name">{shown[1].name}</h3><p>{shown[1].text}</p></div>
				{#if unpaid(shown[0])}
					{const sale = $derived(unpaid(shown[0])!)}
					<button class="go buy" aria-label={`Buy. ${sale.says}`} aria-disabled={!sale.enough} onclick={(e) => take(shown[0], e.currentTarget)}>Buy {@render price(sale)}</button>
				{/if}
			</div>
			{#if upgrades.length}<div class="cards">{@render wares(upgrades, !game.house.hers(shown[0]))}</div>{/if}
		</div>
	</div>
{/snippet}

<div class="over" inert={!game.settled}>
	{#if game.screen === 'weapons'}
		<section class="tabbed">
			<header><h2>Workbench</h2><b>{game.house.cash}</b><button class="go alt" onclick={() => game.resume()}>Back</button></header>
			<Tabs tabs={benches} on={bench} pick={(id) => (bench = id)} label="Workbench">
				{#snippet panel(part)}
					{#if part === 'weapons'}
						{@render arms()}
					{:else if part === 'tools'}
						<div class="cards two">
							{#each game.house.tools as [id, t] (id)}
								<button class="ware carry" aria-pressed={game.save.tool === id} onclick={() => game.house.bring(id)}>{@render art(toolDrawing(id))}<h3>{t.name}</h3><span>{t.text}</span></button>
							{/each}
						</div>
					{/if}
				{/snippet}
			</Tabs>
		</section>
	{:else if game.screen === 'machine'}
		<section>
			<header><h2>Fare machine</h2><p class="stubs">{#each game.house.tickets as [zone, n] (zone)}<span aria-label={`${count(n, 'ticket')}, zone ${zone}`}><i class="stub">{zone}</i>{#if n > 1} ×{n}{/if}</span>{:else}No tickets{/each}</p><button class="go alt" onclick={() => game.resume()}>Back</button></header>
			<div class="cards four">{@render wares(game.house.wares.filter((w) => w.price.tickets))}</div>
		</section>
	{:else if game.screen === 'paused'}
		<section>
			<header><h2>Paused</h2>
				<button class="go" onclick={() => game.resume()}>Carry on</button>
				<button class="go alt" onclick={() => game.hush()}>Sound {game.save.quiet ? 'on' : 'off'}</button>
				{#if game.begun}<button class="go alt" onclick={() => (game.away ? game.giveUp() : game.quit())}>{game.away ? 'Give up, go home' : 'Try again'}</button>{/if}
				{#if game.save.lit.length}<button class="go alt" onclick={() => game.askAnew()}>New game</button>{/if}
			</header>
			{#if game.trains.onPlatform}<p>The next train will wait two minutes.</p>{/if}
			<div class="bag">
				<div>
					<div class="money">
						{#if game.away}<div><h3>Found this trip</h3><ul>{#each bag.found as thing (thing)}<li>{thing}</li>{:else}<li>Nothing yet</li>{/each}</ul></div>{/if}
						<div><h3>{game.away ? 'Safe at home' : 'Yours to spend'}</h3><ul><li>{game.house.cash}</li>{#if game.house.tickets.length}<li class="stubs">{#each game.house.tickets as [zone, n] (zone)}<span aria-label={`${count(n, 'ticket')}, zone ${zone}`}><i class="stub">{zone}</i>{#if n > 1} ×{n}{/if}</span>{/each}</li>{/if}</ul></div>
					</div>
					{#if bag.powers.length || game.away}<h3>Powers</h3><ul>{#each bag.powers as { id, name, text, voice } (id)}<li style:--v={voice.color}><b>{name}</b> {text}</li>{:else}<li>None yet</li>{/each}</ul>{/if}
				</div>
				<div><h3>Gear</h3><ul>{#each bag.gear as { name, text } (name)}<li><b>{name}</b> {text}</li>{/each}</ul></div>
			</div>
			<p class="keys">{game.safe ? 'Arrow keys to move, Space to dash, F to use things.' : `Arrow keys to move, Space to dash, K for ${special}, L for bait, F to use things.`}</p>
			<p class="fine">{game.save.reports ? 'The game sends a report of each trip, to help balance it. It never says who played.' : 'The game isn’t sending reports of your trips.'} <button onclick={() => game.tell()}>{game.save.reports ? 'Turn that off' : 'Send them'}</button></p>
		</section>
	{:else if game.screen === 'anew'}
		<section>
			<h2>Start a new game?</h2>
			<p>{game.save.lit.length > 1 ? `Your ${game.save.lit.length} stations go` : `${game.homeName} goes`} dark, and everything you’ve found or bought is gone. You can’t get it back.</p>
			<div class="row"><button class="go" onclick={() => game.askAnew(false)}>Back</button><button class="go alt" onclick={() => game.startAnew()}>New game</button></div>
		</section>
	{:else if game.screen === 'choose'}
		<section>
			<h2>{game.from === 'wait' ? 'You held the platform' : game.from === 'aboard' ? 'On board' : game.here}</h2>
			<p>{#if game.took}Got {game.took}. Take {game.more > 1 ? game.more : 'one'} more.{:else}{game.found} Take {game.more > 1 ? `${game.more} powers` : 'a power'}.{/if}</p>
			<!-- A new set comes in, so it doesn't look as if nothing happened. -->
			{#key game.more}
				<div class={{ cards: true, four: offers.length > 3, next: game.took }}>
					{#each offers as { id, name, text, voice } (id)}
						<button style:--v={voice.color} onclick={() => game.choose(id)}><small>{voice.name}</small><h3>{name}</h3>{text}</button>
					{/each}
				</div>
			{/key}
		</section>
	{:else if game.screen === 'fork'}
		<section class={{ home: game.hereHome }}>
			<h2>{game.here}{#if game.hereHome}<span class="sign"><Dots rows={KETTLE} label="" /> Home</span>{/if}</h2>
			<p>{game.hereAlert ? game.hereAlert : game.hereHome && game.homely ? game.homely : lights ? 'The lights are on.' : 'The platform is dark.'}{game.next ? game.aboard && stopsNext ? ` Next stop ${game.next}${game.ride && `, ${game.ride}`}.${game.nextAlert ? ` ${game.nextAlert}` : ''}` : '' : game.last ? ' Last stop.' : ''}</p>
			{#if game.pockets.length}<p>{game.hereHome ? `Get off and you keep it all: ${list(game.pockets)}.` : `On you: ${list(game.pockets)}.`}</p>{/if}
			<div class="row">
				<button class={['go', lights && !game.hereHome && 'alt']} onclick={() => game.getOff()}>{game.aboard ? 'Get off' : 'Climb up'}{lights ? '' : ' and fight'}{game.hereHome ? ', home' : ''}</button>
				{#each game.trains.cars as car (car.at)}<button class={['go', 'car', (!lights || game.hereHome) && 'alt']} onclick={() => game.onward(car.at)}>{#if car.picture}<img src={car.picture.src} alt="" style:width="{car.picture.width}px">{/if}<span>{car.name}<small>{car.load}</small></span>{#if car.finds || car.to}<span><small>{car.finds ?? ''}</small>{#if car.to}<small>To {car.to}</small>{/if}</span>{/if}</button>
				{:else}{#each game.onFoot as { id, name } (id)}<button class={['go', (!lights || game.hereHome) && 'alt']} onclick={() => game.onward(undefined, id)}>Walk on to {name}</button>{/each}{/each}
			</div>
		</section>
	{:else if game.screen === 'lit'}
		<section>
			<h2>{game.content.rooms[game.run?.fight?.room ?? '']?.says ?? `${game.here} is running again`}</h2>
			<p>{dark ? `${dark} still dark.` : `Every station on the ${game.line.name} is lit.`}</p>
			{#if game.leftHere}<p>Somebody left things here.</p>{/if}
			<div class="row"><button class="go" onclick={() => game.resume()}>Carry on</button></div>
		</section>
	{:else if game.screen === 'books'}
		<section class="tabbed">
			<header><h2>Books</h2><button class="go alt" onclick={() => game.resume()}>Back</button></header>
			<Tabs tabs={game.house.shelf.map(({ id, name, colors }) => ({ id, label: name, colors }))} on={game.house.shelfOn} pick={(id) => (game.house.shelfOn = id)} label="Lines">
				{#snippet panel(line)}
					<div class="books">
						{#each game.house.shelf.find((l) => l.id === line)!.books as { id, name } (id)}<button class="go alt" onclick={() => game.house.open(id)}>{name}</button>{/each}
					</div>
				{/snippet}
			</Tabs>
		</section>
	{:else if game.screen === 'skip'}
		<section>
			<h2>Skip the wait</h2>
			<p>{game.trains.skips} left.</p>
			<div class="row">
				{#each game.trains.skippable as t (t.trip)}<button class="go" onclick={() => game.trains.skipTo(t.trip)}>{t.to}, {t.when}{#if t.homeward} <Dots rows={KETTLE} label="Toward home" />{/if}</button>{/each}
				<button class="go alt" onclick={() => game.resume()}>Back</button>
			</div>
		</section>
	{:else if game.screen === 'walk' && game.walk}
		<section>
			{#if game.walk.all.length > 1}
				<h2>Walk to</h2>
				{#each game.walk.all.filter((w) => w.when) as { id, to, when } (id)}<p>The next train to {to}: {when}.</p>{/each}
			{:else}{#each game.walk.all as { id, to, homeward, when } (id)}
				<h2>Walk to {to}?{#if homeward} <Dots rows={KETTLE} label="Toward home" />{/if}</h2>
				{#if when}<p>The next train there: {when}.</p>{/if}
			{/each}{/if}
			<!-- Walk is second, clear of the thumb that was steering her there. -->
			<div class="row"><button class="go alt" onclick={() => game.resume()}>Stay</button>{#each game.walk.all as { id, to, homeward } (id)}<button class="go" onclick={() => game.setOff(id)}>{#if game.walk.all.length > 1}{to}{#if homeward} <Dots rows={KETTLE} label="Toward home" />{/if}{:else}Walk{/if}</button>{/each}</div>
		</section>
	{:else if game.screen === 'stairs'}
		<section>
			<h2>Up the stairs</h2>
			<div class="row"><button class="go alt" onclick={() => game.resume()}>Stay</button><button class="go" onclick={() => game.goUp(true)}>Shuttle bus</button><button class="go" onclick={() => game.goUp(false)}>{game.upstairs}</button></div>
		</section>
	{:else if game.screen === 'bus'}
		<section>
			<h2>Shuttle bus</h2>
			<div class="row"><button class="go alt" onclick={() => game.resume()}>Stay</button>{#each game.alerts.buses as { way, by, to, homeward } (`${way} ${by}`)}<button class="go" onclick={() => game.catch(way, by)}>{to}{#if homeward} <Dots rows={KETTLE} label="Toward home" />{/if}</button>{/each}</div>
		</section>
	{:else if game.screen === 'camp'}
		<section>
			<h2>Camp</h2>
			<p>{game.kept ? 'You can close the game. The tent will still be here.' : 'Your browser won’t save this. Leave the page open.'}</p>
			<div class="row"><button class="go" onclick={() => game.resume()}>Carry on</button></div>
		</section>
	{:else if game.screen === 'version'}
		<section>
			<h2>New version</h2>
			<div class="row"><button class="go" disabled={game.downloads.reloading} onclick={() => game.downloads.reload()}>Reload</button><button class="go alt" onclick={() => game.downloads.later()}>Later</button></div>
		</section>
	{:else if game.screen === 'late' && game.downloads.late}
		<section>
			<h2>{LATE}</h2>
			{#if game.downloads.back || game.downloads.late === 'failed'}<div class="row">{#if game.downloads.late === 'failed'}<button class="go" disabled={game.downloads.asking || game.downloads.reloading} onclick={() => game.downloads.tryAgain()}>Try again</button>{/if}{#if game.downloads.back}<button class="go alt" onclick={game.downloads.back}>Back</button>{/if}</div>{/if}
		</section>
	{:else if game.screen === 'end'}
		<section>
			<h2>{game.ended.home ? 'Home' : !game.ended.left ? (game.ended.dark ? `${game.ended.dark} is still dark` : 'Somebody gets the lights') : game.ended.trains ? 'The last train brings you home' : 'You walk home by the tracks'}</h2>
			{#if game.ended.left || game.ended.cleared.length || game.ended.killed}<p>{game.ended.cleared.length ? `${list(game.ended.cleared)} lit. ` : ''}{game.ended.left ? `${count(game.ended.stops, 'stop')}, ` : ''}{game.ended.killed} burned back.</p>{/if}
			{#if game.ended.kept.length}<p>You kept {list(game.ended.kept)}{game.ended.lost ? ', and lost the rest' : ''}.</p>{/if}
			{#if game.ended.still}<p>{game.ended.still}</p>{/if}
			<div class="row"><button class="go" onclick={() => game.quit()}>{game.ended.dark === game.homeName ? 'Try again' : game.ended.dark ? 'Back home' : `Back to ${game.homeName}`}</button></div>
		</section>
	{/if}
</div>

<style>
	.over{position:absolute;inset:0;padding:calc(var(--top) + .6em) calc(var(--right) + .8em) calc(var(--bottom) + .6em) calc(var(--left) + .8em);display:grid;place-items:center;background:#04161bb0}
	section{background:var(--enamel);box-shadow:0 0 0 3px var(--ink),0 0 0 6px var(--edge);padding:1em 1.2em;width:min(100%,44em);max-height:100%;overflow:auto;touch-action:pan-y}
	h2{font-size:1.7em;text-wrap:balance}
	section>p{margin:.35em 0 .7em}
	.bag{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.7em 1.6em;margin-top:.8em}
	.bag h3{margin:0 0 .3em;color:var(--dim);font-size:.9em}
	.money{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.7em;margin-bottom:.8em}
	.bag ul{margin:0;padding:0;list-style:none;line-height:1.3}
	.bag li+li{margin-top:.35em}
	.bag b{color:var(--v,var(--amber))}
	.bag .stubs{justify-content:flex-start}
	.home{box-shadow:0 0 0 3px var(--ink),0 0 0 6px var(--amber)}
	.sign{display:inline-flex;align-items:center;gap:.35em;margin-left:.6em;padding:.1em .5em;background:var(--amber);color:var(--ink);font-size:.7em;vertical-align:middle}
	.home .go:not(.alt){background:var(--amber);color:var(--ink);box-shadow:0 4px 0 #8a5a10;font-size:1.15em;padding-inline:1.6em}
	.row{display:flex;flex-wrap:wrap;gap:.7em;margin-top:.9em;padding-bottom:4px}
	.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.7em}
	.two{grid-template-columns:repeat(2,minmax(0,1fr))}
	.four{grid-template-columns:repeat(4,minmax(0,1fr))}
	header{display:flex;align-items:center;gap:1em}
	header h2,header .go{flex:none}
	header h2{margin-right:auto}
	header b{font-size:1.2em;color:var(--amber)}
	/* The head stays put and what's under the tabs does the scrolling. */
	.tabbed{display:flex;flex-direction:column;overflow:hidden;padding-block:.7em}
	.tabbed header{flex:none;padding-bottom:4px}
	.books{display:grid;grid-template-columns:repeat(auto-fill,minmax(7.2em,1fr));gap:.5em;padding-bottom:4px}
	.books .go{padding:.3em .4em;line-height:1.15;text-wrap:balance}
	/* The row slides sideways once there are more than fit. It lies over the top edge of what's under it, so the tile that's up can open into it. */
	.tiles{position:relative;z-index:1;display:flex;align-items:stretch;gap:.4em;overflow-x:auto;touch-action:pan-x;margin-bottom:-2px}
	.tile{position:relative;flex:1 0 5.6em;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:.05em;min-height:44px;margin-bottom:4px;padding:.2em .3em .15em;border:2px solid transparent;background:#174854;font-weight:700;line-height:1.05}
	.tile .art{display:grid;place-items:center;min-height:34px}
	.tile .name{font-size:max(12px,.85em);text-wrap:balance}
	.tile[aria-current]{margin-bottom:0;padding-bottom:calc(.15em + 4px);border-color:var(--tile);border-bottom-color:#0a2932;background:#0a2932}
	/* A frame and a tick on the one she's carrying. The frame stays open at the bottom where the tile is joined to what's under it. */
	.tile[aria-pressed=true]{box-shadow:inset 0 0 0 3px var(--amber)}
	.tile[aria-current][aria-pressed=true]{box-shadow:inset 0 3px var(--amber),inset 3px 0 var(--amber),inset -3px 0 var(--amber)}
	.tile[aria-pressed=true]::after{content:"";position:absolute;top:.4em;right:.55em;width:.35em;height:.7em;border:solid var(--amber);border-width:0 .2em .2em 0;transform:rotate(45deg)}
	.tile:focus-visible{outline-offset:-5px}
	.chosen{border:2px solid var(--tile);background:#0a2932;padding:.2em .5em .4em}
	.head{display:flex;align-items:center;justify-content:space-between;gap:.8em}
	/* The name and what it does share a line while there's room. */
	.head>div{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:.7em}
	.head h3{font-size:1.2em}
	.head p{line-height:1.2;text-wrap:balance}
	.buy{flex:none;display:flex;align-items:center;gap:.4em;padding-block:.2em}
	.chosen .buy .price{margin:0;padding:0;color:inherit}
	.buy[aria-disabled=true]{opacity:.55}
	.chosen .cards{margin-top:.35em;gap:.5em}
	.chosen .cards .ware{padding:.5em .6em .4em;line-height:1.15}
	.chosen .cards .ware h3{margin:.1em 0 .2em}
	.chosen .price{padding-top:.2em}
	/* The weapons want all the height there is. */
	.tabbed>:global([role=tablist]){margin-top:.4em}
	.chosen .cards .ware{background:#123c46}
	.chosen .cards .ware.locked{--v:var(--edge);opacity:.55}
	.chosen .cards .locked .price{color:var(--dim)}
	/* Her drawing on the left, and the words beside it. */
	.cards .carry{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-rows:auto auto 1fr;column-gap:.7em;align-content:start}
	.carry>*{grid-column:2}
	.carry .art{grid-area:1/1/-1/2;align-self:center;justify-self:center;display:grid;justify-items:center;width:5.2em;min-width:max-content}
	/* A tick on the one she's carrying, as well as the color round it. */
	.cards .carry[aria-pressed=true]::after{content:"";position:absolute;top:.6em;right:.5em;width:.4em;height:.8em;border:solid var(--amber);border-width:0 .22em .22em 0;transform:rotate(45deg)}
	.carry h3{padding-right:1em}
	@media (max-height:300px){
		.tabbed{padding:.6em .9em}
		.books{grid-template-columns:repeat(auto-fill,minmax(6.6em,1fr));gap:.45em}
		.cards .carry{column-gap:.5em;padding:.5em .5em .4em}
		.chosen{padding:.25em .4em .4em}
		.carry .art{width:4.4em}
		/* No room for a title above the tabs, so they go beside Back and say which screen it is. */
		.tabbed:has(> :global([role=tablist])){display:grid;grid-template:auto minmax(0,1fr)/minmax(0,1fr) auto;column-gap:.6em}
		.tabbed > :global([role=tablist]){grid-area:1/1;align-self:start;margin:0}
		.tabbed:has(> :global([role=tablist])) header{grid-area:1/2;align-self:start;gap:.6em}
		.tabbed:has(> :global([role=tablist])) h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
		.tabbed > :global([role=tablist] ~ div){grid-area:2/1/3/3}
	}
	.stubs span{white-space:nowrap}
	.stubs i{margin-right:.15em}
	.stubs{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.2em .5em}
	/* A ticket: filled if she has it, and an empty place if she doesn't. */
	i{font-style:normal}
	.price i,.stub{display:inline-grid;place-items:center;min-width:1.7em;height:1.35em;padding:0 .25em;border:1px solid var(--edge);font-size:.9em;font-weight:700;line-height:1}
	.price .stub,.stub{background:var(--amber);border-color:var(--amber);color:var(--ink)}
	.cards [aria-pressed=true]{outline:3px solid var(--amber)}
	.cards button{background:#0a2932;text-align:left;padding:.8em .8em .7em;min-height:7em;box-shadow:inset 0 5px 0 var(--v);display:flex;flex-direction:column}
	.next{animation:next .3s ease-out}
	@keyframes next{from{opacity:0;transform:translateX(2em)}}
	@media (prefers-reduced-motion:reduce){.next{animation:none}}
	.cards .ware{--v:var(--edge);min-height:0;padding:.6em .6em .5em;line-height:1.2;text-wrap:balance}
	.cards .ware[aria-pressed=true],.cards .ware:has(.enough){--v:var(--amber)}
	.cards .ware h3{font-size:1.05em}
	.price{display:flex;align-items:center;gap:.3em;margin-top:auto;padding-top:.35em;font-weight:700;color:var(--dim)}
	.enough{color:var(--amber)}
	[aria-disabled=true]{cursor:default}
	.cards small{color:var(--v)}
	.car{padding:.4em .5em;text-align:left}
	.car img{display:block;image-rendering:pixelated;margin-bottom:.3em}
	.car span{display:flex;justify-content:space-between;align-items:baseline;gap:1em}
	.car small{font-weight:400}
	.cards h3{font-size:1.2em;margin:.15em 0 .3em}
	.four button{padding:.8em .6em .7em}
	.cards.four h3{font-size:1em}
	.cards button:hover,.cards button:focus-visible{background:#11414d}
	section>.fine{margin:.9em 0 0;color:var(--dim);font-size:max(12px,.8em);line-height:1.35}
	.fine button{min-height:0;padding:.7em .3em;margin:-.7em 0;background:none;color:var(--tile);font-size:1em;font-weight:400;text-decoration:underline;box-shadow:none}
	@media (pointer:coarse){.keys{display:none}}
</style>
