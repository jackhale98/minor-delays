<script lang="ts">
	import type { Game } from './game.svelte.ts';
	import { count } from './words.ts';
	let { game }: { game: Game } = $props();
	const BULBS = 4, stations = $derived(game.line.stations), last = $derived(stations.length - 1);
	/** Bulbs between stations. A train lights the one nearest to it. */
	const bulbs = $derived(Array.from({ length: last * BULBS + 1 }, (_, i) => i).filter((i) => i % BULBS));
	const lights = $derived(new Map(game.dots.map(({ at, direction }) => {
		let n = Math.round(at * BULBS);
		if (n % BULBS === 0) n += (direction ? n < last * BULBS : n <= 0) ? 1 : -1;
		return [n, direction] as const;
	})));
	const feeds = { looking: 'Looking for the live feed', live: 'Live MBTA trains', timetable: 'On the MBTA timetable' } as const;
	const kind = $derived(game.content.shifts.kinds[game.kind]!);
	/** For testing at any hour: add ?test to the address. */
	/** The stations an alert is about, or the whole line. */
	const trouble = $derived(game.alert && { where: game.alert.stations.length ? game.alert.stations.slice(0, 2).map((i) => stations[i]!.name).join(' and ') : game.line.name, ...game.content.shifts.alerts[game.alert.kind]! });
	const testing = new URLSearchParams(location.search).has('test');
	let hour = $state<'rush' | 'late' | 'owl' | null>(null);
	const hours = [[null, 'Now'], ['rush', 'Rush'], ['late', 'Late'], ['owl', 'No trains']] as const;
</script>

<div class="map">
	<header><h1>Minor Delays</h1>{#if trouble}<p class="alert"><b>{trouble.where}.</b> {trouble.name}.<span>{` ${trouble.text}`}</span></p>{/if}<p>{game.time ? `${game.time}. ` : ''}{feeds[game.feed]}</p></header>
	<div class="enamel" style:--on={game.line.color}>
		<div class="line">
			<div class="track">
				{#each bulbs as i (i)}<i class={{ up: lights.get(i) === 1, down: lights.get(i) === 0 }} style:left="{i / (last * BULBS) * 100}%"></i>{/each}
				{#each stations as s, i (s.id)}<div class={['stop', game.lit.includes(s.id) && 'lit', game.alert?.stations.includes(i) && 'trouble', s.id === game.home && 'home']} style:left="{i / last * 100}%"><span>{s.name}</span><b></b></div>{/each}
			</div>
		</div>
		<p class="key"><span>{game.lit.length} of {stations.length} lit. {count(game.dots.length, 'train')} out</span><span>{kind.name}. {kind.text}</span></p>
	</div>
	{#if testing}<p class="test">Test at another hour: {#each hours as [k, name] (name)}<button aria-pressed={hour === k} onclick={() => { hour = k; game.pretend(k); }}>{name}</button>{/each}</p>{/if}
	<footer>
		<div class="weapons">{#each game.weapons as [id, w] (id)}<button aria-pressed={game.save.weapon === id} onclick={() => game.pick(id)}>{w.name}<small>{w.text}</small></button>{/each}</div>
		<button class="go" onclick={() => game.begin()}>Down to the platform</button>
	</footer>
</div>

<style>
	.map{position:absolute;inset:0;padding:calc(var(--top) + .7em) calc(var(--right) + 1.1em) calc(var(--bottom) + .8em) calc(var(--left) + 1.1em);display:grid;grid-template-rows:auto minmax(min-content,24em) auto auto;align-content:center;gap:.5em;overflow:auto;background:var(--deep);touch-action:auto}
	header{display:flex;justify-content:space-between;align-items:baseline;gap:1em}
	h1{font-size:1.75em;white-space:nowrap}
	.alert{flex:1;color:var(--amber)!important;text-align:center!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
	header p{color:var(--dim);font-size:max(13px,.9em);text-align:right}
	.enamel{display:grid;grid-template-rows:minmax(7.4em,1fr) auto;background:#0b2f39;box-shadow:0 0 0 3px var(--ink),0 0 0 6px #6b5a34;margin:6px}
	.line{position:relative}
	.track{position:absolute;left:4.5%;right:10%;bottom:clamp(1em,24%,5em)}
	.track i{position:absolute;width:7px;height:7px;margin:-3.5px;border-radius:50%;background:#1a4c5a}
	.track i.up{background:#fff3c4;box-shadow:0 0 0 2px var(--amber),0 0 10px 4px #ffb83777;z-index:1}
	.track i.down{background:#d8f0ff;box-shadow:0 0 0 2px var(--line),0 0 10px 4px #2f86ea88;z-index:1}
	.stop{position:absolute;width:0;height:0}
	.stop b{position:absolute;width:15px;height:15px;left:-7.5px;top:-7.5px;border-radius:50%;background:#3c1626;border:3px solid var(--coral)}
	.lit b{background:#fff;border-color:var(--line)}
	.stop span{position:absolute;left:-2px;bottom:12px;transform:rotate(-38deg);transform-origin:0 100%;white-space:nowrap;color:#c497a0;font-size:max(13px,.95em)}
	.lit span{color:#fff}
	.home span{color:var(--amber)}
	.trouble b{animation:flicker 1.6s steps(1) infinite}
	@keyframes flicker{0%,58%,66%,100%{opacity:1}60%,64%{opacity:.25}}
	@media (prefers-reduced-motion:reduce){.trouble b{animation:none}}
	.key{padding:0 1em .4em;color:var(--dim);font-size:max(13px,.85em);line-height:1.2;display:flex;justify-content:space-between;gap:.2em 1.2em}
	.key span:last-child{text-align:right}
	.test{font-size:max(13px,.85em);color:var(--dim)}
	.test button{min-height:32px;padding:0 .7em;color:var(--amber)}
	.test button[aria-pressed=true]{color:var(--tile);box-shadow:inset 0 0 0 2px var(--amber)}
	footer{display:flex;justify-content:space-between;gap:1em;align-items:center;padding-bottom:4px}
	footer .go{white-space:nowrap}
	.weapons{display:flex;gap:.4em}
	.weapons button{background:#0a2932;padding:.3em .7em;min-height:44px;text-align:left;line-height:1.15;max-width:15em;text-wrap:balance}
	.weapons button[aria-pressed=true]{background:#174854;box-shadow:inset 0 0 0 3px var(--amber)}
	.weapons small{display:block;color:#a9c7c3;font-weight:500}
	/* A small phone on its side with the browser's bars showing. */
	@media (max-height:300px){.map{gap:.25em}.weapons small,.alert span{display:none}}
</style>
