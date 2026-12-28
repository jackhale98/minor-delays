<script lang="ts">
	import type { Game } from './game.svelte.ts';
	import { count, list } from './words.ts';
	let { game }: { game: Game } = $props();
	/** The powers on offer, with the voice each one comes from. */
	const offers = $derived(game.offers.map((id) => { const p = game.content.powers[id]!, level = game.level(id); return { id, text: p.text, name: level ? `${p.name} ${'I'.repeat(level + 1)}` : p.name, voice: game.content.voices[p.voice]! }; }));
	/** Whether staying on could mean stopping at the very next station. A car that only goes farther says so on its own button. */
	const stopsNext = $derived(!game.cars.length || game.cars.some((car) => !car.to));
	const dark = $derived(game.line.stations.length - game.lit.length);
</script>

<div class="over" inert={!game.settled}>
	{#if game.screen === 'weapons'}
		<section>
			<h2>Workbench</h2>
			{#if game.purse.length}<p>You have {list(game.purse)}.</p>{/if}
			<div class="cards two">
				{#each game.weapons as [id, w] (id)}
					<button style:--v={game.save.weapon === id ? 'var(--amber)' : 'var(--edge)'} aria-pressed={game.save.weapon === id} onclick={() => game.pick(id)}><h3>{w.name}</h3>{w.text}</button>
				{/each}
			</div>
			<div class="row"><button class="go alt" onclick={() => game.resume()}>Back</button></div>
		</section>
	{:else if game.screen === 'paused'}
		<section>
			<h2>Paused</h2>
			{#if game.onPlatform}<p>The next train will wait two minutes.</p>{/if}
			<p class="keys">{game.safe ? 'Arrow keys to move, Space to dash, F to use things.' : `Arrow keys to move, Space to dash, K for ${game.content.weapons[game.save.weapon]!.special.name}, L for bait.`}</p>
			<div class="row">
				<button class="go" onclick={() => game.resume()}>Carry on</button>
				<button class="go alt" onclick={() => game.hush()}>Sound {game.save.quiet ? 'on' : 'off'}</button>
				{#if game.begun}<button class="go alt" onclick={() => (game.away ? game.giveUp() : game.quit())}>{game.away ? 'Give up, go home' : 'Start over'}</button>{/if}
			</div>
		</section>
	{:else if game.screen === 'choose'}
		<section>
			<h2>{game.from === 'wait' ? 'You held the platform' : game.from === 'aboard' ? 'On board' : game.here}</h2>
			<p>{game.found} Take a power.</p>
			<div class="cards">
				{#each offers as { id, name, text, voice } (id)}
					<button style:--v={voice.color} onclick={() => game.choose(id)}><small>{voice.name}</small><h3>{name}</h3>{text}</button>
				{/each}
			</div>
		</section>
	{:else if game.screen === 'fork'}
		<section>
			<h2>{game.here}</h2>
			<p>{game.hereAlert ? `Alert: ${game.hereAlert.toLowerCase()}.` : game.hereHome ? 'The kettle’s on.' : game.hereLit ? 'The lights are on.' : 'The platform is dark.'}{game.next ? game.ride && stopsNext ? ` Next stop ${game.next}, ${game.ride}.` : '' : ' Last stop.'}{game.arrives && stopsNext ? ` The real train gets there at ${game.arrives}.` : ''}</p>
			{#if game.pockets.length}<p>On you: {list(game.pockets)}.</p>{/if}
			<div class="row">
				<button class={['go', game.hereLit && !game.hereHome && 'alt']} onclick={() => game.getOff()}>{game.aboard ? 'Get off' : 'Climb up'}{game.hereLit ? '' : ' and fight'}</button>
				{#each game.cars as car (car.at)}<button class={['go', 'car', (!game.hereLit || game.hereHome) && 'alt']} onclick={() => game.onward(car.at)}>{#if car.picture}<img src={car.picture.src} alt="" style:width="{car.picture.width}px">{/if}<span>{car.name}<small>{car.load}</small></span>{#if car.finds || car.to}<span><small>{car.finds ?? ''}</small>{#if car.to}<small>To {car.to}</small>{/if}</span>{/if}</button>
				{:else}{#if game.next}<button class={['go', (!game.hereLit || game.hereHome) && 'alt']} onclick={() => game.onward()}>Walk on to {game.next}</button>{/if}{/each}
			</div>
		</section>
	{:else if game.screen === 'lit'}
		<section>
			<h2>{game.here} is running again</h2>
			<p>{dark ? `${dark} still dark.` : `Every station on the ${game.line.name} is lit.`}</p>
			<div class="row"><button class="go" onclick={() => game.resume()}>Carry on</button></div>
		</section>
	{:else if game.screen === 'read' && game.page}
		<article>
			<h2>{game.page.name}</h2>
			{#if game.page.opened}<p class="opened">Opened {game.page.opened}</p>{/if}
			<p>{game.page.note}</p>
			{#each game.page.facts as fact (fact)}<p>{fact}</p>{/each}
			<div class="row"><button class="go" onclick={() => (game.page!.shelved ? game.browse() : game.resume())}>Put it back</button><a href={game.page.source} target="_blank" rel="noopener">Read more</a></div>
		</article>
	{:else if game.screen === 'books'}
		<section>
			<h2>Books</h2>
			{#if !game.shelf.length}<p>Nothing on the shelf yet.</p>{/if}
			<div class="row">
				{#each game.shelf as { id, name } (id)}<button class="go alt" onclick={() => game.open(id)}>{name}</button>{/each}
				<button class="go" onclick={() => game.resume()}>Back</button>
			</div>
		</section>
	{:else if game.screen === 'skip'}
		<section>
			<h2>Skip the wait</h2>
			<p>{game.skips} left.</p>
			<div class="row">
				{#each game.skippable as t (t.trip)}<button class="go" onclick={() => game.skipTo(t.trip)}>{t.to}, {t.when}</button>{/each}
				<button class="go alt" onclick={() => game.resume()}>Back</button>
			</div>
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
			<div class="row"><button class="go" disabled={game.reloading} onclick={() => game.reload()}>Reload</button><button class="go alt" onclick={() => game.later()}>Later</button></div>
		</section>
	{:else if game.screen === 'end'}
		<section>
			<h2>{game.ended.home ? 'Home' : game.ended.trains ? 'The last train brings you home' : 'You walk home by the tracks'}</h2>
			<p>{game.ended.cleared.length ? `${list(game.ended.cleared)} lit. ` : ''}{count(game.ended.stops, 'stop')}, {game.ended.killed} burned back.</p>
			{#if game.ended.kept.length}<p>You kept {list(game.ended.kept)}{game.ended.lost ? ', and lost the rest' : ''}.</p>{/if}
			<div class="row"><button class="go" onclick={() => game.quit()}>Back to {game.homeName}</button></div>
		</section>
	{/if}
</div>

<style>
	.over{position:absolute;inset:0;padding:calc(var(--top) + .6em) calc(var(--right) + .8em) calc(var(--bottom) + .6em) calc(var(--left) + .8em);display:grid;place-items:center;background:#04161bb0;touch-action:auto}
	section{background:var(--enamel);box-shadow:0 0 0 3px var(--ink),0 0 0 6px var(--edge);padding:1em 1.2em;width:min(100%,44em);max-height:100%;overflow:auto}
	h2{font-size:1.7em;text-wrap:balance}
	section>p{margin:.35em 0 .7em}
	/* A stand-in for the paper itself, until it's drawn. */
	article{background:#f3e9cf;color:#231c12;box-shadow:0 0 0 3px var(--ink);padding:1em 1.3em;width:min(100%,34em);max-height:100%;overflow:auto}
	article p{margin:.5em 0 0}
	article .opened{font-weight:700}
	article a{color:inherit;align-self:center}
	.row{display:flex;flex-wrap:wrap;gap:.7em;margin-top:.9em;padding-bottom:4px}
	.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.7em}
	.two{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:.6em}
	.cards [aria-pressed=true]{outline:3px solid var(--amber)}
	.cards button{background:#0a2932;text-align:left;padding:.8em .8em .7em;min-height:7em;box-shadow:inset 0 5px 0 var(--v);display:flex;flex-direction:column}
	.cards small{color:var(--v)}
	.car{padding:.4em .5em;text-align:left}
	.car img{display:block;image-rendering:pixelated;margin-bottom:.3em}
	.car span{display:flex;justify-content:space-between;align-items:baseline;gap:1em}
	.car small{font-weight:400}
	.cards h3{font-size:1.2em;margin:.15em 0 .3em}
	.cards button:hover,.cards button:focus-visible{background:#11414d}
	@media (pointer:coarse){.keys{display:none}}
</style>
