<script lang="ts">
	import Dots from './Dots.svelte';
	import type { Game } from './game.svelte.ts';
	import Strip from './Strip.svelte';
	let { game }: { game: Game } = $props();
	let board = $state(0), wide = $state(0);
	const KETTLE = $derived(game.art.map.home!.frames.far!.rows.slice(0, 12));
	const dash = $derived({ button: 'dash', name: 'Dash', wait: game.waits.dash } as const);
	/** Whatever she's standing by has a button beside the others, wherever she is. With nothing to fight, it takes the place of the weapon's. */
	const use = $derived(game.near ? [{ button: 'use', name: game.near, at: game.pulls, wait: 0 } as const] : []);
	const pads = $derived(game.safe ? [...use, dash] : [
		...use,
		{ button: 'bait', name: 'Bait', wait: game.waits.bait } as const,
		{ button: 'special', name: game.content.weapons[game.arm]!.special.name, wait: game.waits.special } as const,
		dash
	]);
	/** What she's got for clearing the train that's in, once for both cars if it's the same. */
	const prizes = $derived([...new Map(game.trains.cars.flatMap(({ prize }) => (prize ? [[prize.mark, prize] as const] : []))).values()]);
	/** What a way that's shut says. She's right up against it, so that goes lower down than she is and leaves the padlock to be seen. */
	const shut = $derived(Object.values(game.content.barriers).some(({ says }) => says === game.message));
	/** She's at the bottom of the screen herself, so the hint goes over the wall. The sign has that place to itself. */
	const raised = $derived(!!game.hint && game.above && !game.news && !game.low && !game.trains.board.length && !game.alerts.shuttle);
	/** It's about what's over her head, which is right under a boss's name. */
	const overhead = $derived(!!game.hint && Object.values(game.content.rooms).some(({ does }) => does?.some((d) => d.do === 'glazes' && d.tells?.includes(game.hint))));
	/** It takes the place of the name over a bar, so it isn't on top of what it's about. What somebody says stays, and so does a boss's name, and then it goes under them, unless it's about what's overhead. */
	const named = $derived(!!game.boss && !game.atWindows && overhead && !game.stuck && (!game.voice || game.voice === game.title)), beneath = $derived(raised && !named && !!(game.voice || game.stuck || game.boss)), instead = $derived(named || (raised && !beneath && !!game.title));
	const press = (e: PointerEvent, button: 'bait' | 'special' | 'dash' | 'use') => { e.preventDefault(); if (game.screen !== 'play') return; if (button === 'use') { holding = e.pointerId; game.controls.hold(true); } game.controls.press(button); };
	/** Which thumb is on the button for what's in reach. The button can be gone by the time it's lifted. */
	let holding: number | null = null;
	/** It may have been there all through a menu. */
	$effect(() => { if (game.screen === 'play' && holding !== null) game.controls.hold(true); });
	const lift = (e: PointerEvent) => { if (e.pointerId !== holding) return; holding = null; game.controls.hold(false); };
</script>

<svelte:window onpointerup={lift} onpointercancel={lift} />

<div class={['hud', game.low && 'low', game.off && 'off', game.boss && !game.atWindows && 'faces']} style:--sign="{wide}px">
	{#if game.aloud}
		<div class="board"><p class="wide aloud" aria-live="polite">{game.aloud}</p></div>
	{:else if game.closed}
		<div class="board"><p class="wide">Last train gone.{game.first ? ` First train ${game.first}` : ''}</p></div>
	{:else if game.high && game.safe}
		<!-- There's something to see where the board would be. -->
	{:else if game.trains.board.length || game.alerts.shuttle}
		<div class="board" bind:offsetHeight={board} bind:offsetWidth={wide}><p class={['wide source', prizes.length && 'two']}><span>{#if prizes.length}<b class="won">{#each prizes as p (p.mark)}<b role="img" aria-label={p.says}>{#if p.growth}<i></i>{/if}{p.mark}</b>{/each}</b>{/if}{game.trains.source}</span><Strip {game} /></p>{#each game.trains.board as row (row.trip)}<p class={{ later: !row.here }}><b class="to"><b class={['track', row.right ? 'below' : 'above']}><i class={{ way: true, right: row.right }}></i></b>{row.to}{#if row.homeward}<Dots rows={KETTLE} label="Toward home" />{/if}</b><span>{row.when}</span><span>{row.here ? (row.number ? `Train ${row.number}` : '') : row.load}</span><span>{row.cargo}</span></p>{#if row.trip === game.trains.beside}<p class="wide cars">{#each game.trains.cars as car (car.at)}<span><b>{car.name}</b> {car.load}</span>{/each}</p>{/if}{/each}{#if game.alerts.shuttle}<p class="wide trouble">{game.alerts.shuttle}</p>{/if}{#if game.safe && game.alerts.warning}<p class="wide trouble">{game.alerts.warning}</p>{/if}</div>
	{:else if game.title || game.voice}
		<div class={['top', game.boss && 'boss', game.atWindows && 'under']}><p class={{ voice: game.voice || game.stuck, gone: instead }} aria-live="polite">{game.voice || game.stuck || game.title}</p>{#if game.title}<div class={['bar', game.stuck && 'stuck']} style:--line={game.colors?.[0]}><i style:width="{game.progress * 100}%"></i></div>{/if}</div>
	{/if}
	{#each game.doors as door}<i class={['doors', door.side, door.open && 'open', door.held && 'held']} aria-hidden="true"></i>{/each}
	<!-- Never over the last thing on the board. -->
	{#if game.message}<p class={['message', game.sided && 'under']} style:top={shut ? '62%' : game.trains.board.length ? `max(35%,${board + 12}px)` : null}>{game.message}</p>{/if}
	{#if game.plan && !game.news}<p class="hint plan">{game.plan.name}{#if game.plan.cost}<b class={{ enough: game.plan.ready }}>{game.plan.cost}</b>{:else if game.plan.wants}<span>{game.plan.wants}</span>{/if}</p>
	{:else if game.news || game.hint}<p class={['hint', raised && 'raised', beneath && 'beneath', instead && 'instead']}>{game.news || game.hint}</p>{/if}
	<button class="pause" aria-label="Pause" onclick={() => game.pause()}></button>
	{#if game.trains.skippable.length}<button class="skip" aria-label="Skip the wait, {game.trains.skips} left" onclick={() => game.trains.skip()}>Skip the wait{#each { length: game.trains.skips }}<i></i>{/each}</button>{/if}
	{#if game.switchboard.switchable}<button class="skip board-out" onclick={() => game.switchboard.takeOut()}>Switchboard</button>{/if}
	<div class={['pads', game.sweeping && 'clear']}>
		{#each pads as { button, name, wait, ...more } (button)}
			<button class={['pad', button, !wait && 'ready', wait > 0 && game.halted && 'halted', button === 'use' && !game.safe && 'above', button === 'use' && (game.early ? 'early' : game.quiet && 'quiet')]} onpointerdown={(e) => press(e, button)}><i style:height="{wait * 100}%"></i><span>{name}{#if 'at' in more && more.at}<em>{more.at}</em>{/if}{#if button === 'dash' && game.dashes.most > 1}<small>{#each { length: game.dashes.most }, i}<b class={{ left: i < game.dashes.now }}></b>{/each}</small>{/if}</span></button>
		{/each}
	</div>
</div>

<style>
	/* The board isn't in the pixel type, where a 5 passes for an 8. */
	.hud{position:absolute;inset:var(--top) var(--right) var(--bottom) var(--left);pointer-events:none}
	button{pointer-events:auto}
	.top{position:absolute;top:.6em;left:10em;right:5em;text-align:center;font-family:"Pixelify Sans",sans-serif;font-weight:700;line-height:1.1}
	/* Some ceilings are as pale as the words, and some cars are pale all over. */
	.top p{width:fit-content;margin:0 auto;padding:.1em .6em .2em;background:#04161bd9}
	/* On a plate as well, or it's lost on a window with bars across it. */
	.bar{width:13em;height:6px;background:#2b3a3a;outline:3px solid #04161b;margin:.35em auto 0}
	.bar i{display:block;height:100%;background:var(--line)}
	/* Going nowhere, with a light at the end of it like a train's at a signal. */
	.stuck{background:#3a2a10}
	.stuck i{position:relative;background:var(--amber)}
	.stuck i::after{content:"";position:absolute;right:-6px;top:-3px;width:6px;height:12px;background:var(--amber);animation:waits .28s steps(2,jump-none) infinite alternate}
	/* Whatever the train has to say goes up on the sign. */
	.top .voice{background:#0b0d0c;color:var(--amber)}
	/* A boss is behind its own name, so that's on a plate with its health. */
	.boss p{width:14em;padding:.1em 0 1em;background:#04161b}
	.boss .bar{margin-top:-.8em;background:#2b3a3a}
	.top.under{top:auto;bottom:.6em;left:0;right:0}
	.under p{width:fit-content;min-width:14em;white-space:nowrap}
	.under p:not(.voice){background:none}
	/* It hangs from the top of the screen, so a doorway shows under it. */
	.board{position:absolute;top:0;left:50%;transform:translateX(-50%);display:grid;grid-template-columns:repeat(4,auto);column-gap:1.1em;width:max-content;background:#0b0d0c;border:solid #2b3a3a;border-width:0 3px 3px;padding:.3em .7em;color:var(--amber);font-variant-numeric:tabular-nums;line-height:1.3;white-space:nowrap}
	/* Clear of the pause button. */
	.off .board{left:auto;right:calc(1.2em + 44px);transform:none}
	.board p{display:contents}
	.board .wide{display:block;grid-column:1/-1}
	/* It's read out in full, on as many lines as it needs. */
	.board .aloud{width:17.5em;white-space:normal;text-wrap:balance}
	.board .later>*{color:#a27727}
	.board .cars{display:flex;justify-content:space-between;gap:1.6em}
	/* It's as wide as the trains above it, on two lines if it has to be, so "Skip the wait" is never over the end of it. */
	.board .trouble{width:0;min-width:100%;white-space:normal;text-wrap:balance;color:#ff9d5c;font-size:max(12px,.85em)}
	.board:has(.trouble){min-width:24em}
	.board .source{display:flex;justify-content:space-between;align-items:end;gap:1.2em;color:#8a9a94;font-size:max(12px,.85em)}
	.board .to{display:flex;align-items:center;gap:.4em}
	.way{width:.45em;height:.75em;background:currentColor;clip-path:polygon(100% 0,100% 100%,0 50%)}
	/* Which edge it comes to: the platform's yellow line is over the arrow, or under it. */
	.track{position:relative}
	.track.above::before,.track.below::before{content:"";position:absolute;left:-.1em;right:-.1em;top:0;height:2px;background:#ffd23f}
	.track.below::before{top:auto;bottom:0}
	.track .way{display:block;height:.55em;margin-top:.2em}
	.track.below .way{margin:0 0 .2em}
	.way.right{clip-path:polygon(0 0,100% 50%,0 100%)}
	/* Above where the times come from, in the empty corner by the strip, so the sign stays the size it was. */
	.board .two{line-height:1.05}
	.won{display:flex;gap:.7em;color:var(--tile);font-weight:600}
	.won i{display:inline-block;width:.55em;height:.55em;margin-right:.3em;background:var(--coral)}
	.message{position:absolute;inset:35% 0 auto;width:fit-content;max-width:80%;margin:0 auto;padding:.05em .5em .15em;background:#04161bd9;text-align:center;text-wrap:balance;font:700 1.7em/1.1 "Pixelify Sans",sans-serif}
	/* Doors that open are across the middle, and so is whatever's in them. This is at the front of the floor, over the hint. */
	.under{inset:auto calc(14.2em/1.7) calc(3.1em/1.7) calc(1em/1.7);max-width:none}
	.hint{position:absolute;left:1em;right:14.2em;bottom:.8em;width:fit-content;max-width:26em;margin:0 auto;background:#04161bd9;padding:.35em .8em;text-align:center;text-wrap:balance}
	/* It would be over the train and its doors, so it goes by her health, clear of the sign. */
	.low .hint{top:3.2em;right:auto;bottom:auto;left:.5em;margin:0;max-width:clamp(6em,50% - var(--sign) / 2 - 1em,11em);text-align:left}
	/* Everything on the floor matters while there's a boss, so it goes over the wall, under the name of what she has to watch. */
	.faces .hint{inset:calc(3.1em + 6px) 5em auto 10em}
	.hint.raised{inset:.8em 5em auto 10em}
	.hint.raised.beneath{top:calc(3.1em + 6px)}
	.hint.raised.instead{top:.25em}
	.faces .hint.instead{inset:0 5em auto 10em;padding:.1em .8em}
	.top .gone{visibility:hidden}
	.plan{display:flex;align-items:baseline;gap:.7em}
	.plan b,.plan span{color:var(--dim)}
	.plan .enough{color:var(--amber)}
	/* Doors she can't see, at the edge they're past: two leaves and the lamp over them, and whatever's in the way. */
	.doors{position:absolute;top:28%;width:28px;height:28px;border:3px solid var(--ink);border-top:6px solid var(--amber);background:linear-gradient(90deg,var(--tile) 9px,var(--ink) 0 10px,var(--ink) 12px,var(--tile) 0);box-shadow:0 0 0 2px var(--ink);animation:lamp .28s steps(2,jump-none) infinite alternate}
	.doors.left{left:14px}
	.doors.right{right:14px}
	.doors::before{content:"";position:absolute;top:4px;width:8px;height:14px;background:var(--amber)}
	.doors.left::before{right:calc(100% + 5px);clip-path:polygon(100% 0,100% 100%,0 50%)}
	.doors.right::before{left:calc(100% + 5px);clip-path:polygon(0 0,100% 50%,0 100%)}
	.doors.open{background:linear-gradient(90deg,var(--tile) 3px,var(--ink) 0 19px,var(--tile) 0);animation:none}
	.doors.held::after{content:"";position:absolute;left:6px;bottom:0;width:10px;height:14px;background:var(--coral)}
	@keyframes lamp{from{border-top-color:#8a5a1a}}
	@keyframes waits{from{background:#8a5a1a}}
	/* App.svelte keeps you clear of these, so change BUTTONS and STACK there if they reach farther. */
	.pads{position:absolute;right:1.1em;bottom:1em;width:12.2em;height:10.4em}
	.pad{position:absolute;border-radius:50%;background:#0d3540c4;border:3px solid #4d7f86;display:grid;place-items:center;overflow:hidden;font-weight:700;line-height:1;touch-action:none}
	.halted span{opacity:.4}
	.pad i{position:absolute;inset:auto 0 0;background:#04161bb8}
	.pad span{position:relative}
	/* What's running along the floor shows through. */
	.clear .pad{background:#0d354040}
	.clear .pad i{background:#04161b40}
	.clear span{text-shadow:0 0 3px #04161b,0 0 3px #04161b}
	/* Where that is. */
	.pad em{display:block;margin:.15em -.7em 0;font-size:.72em;font-style:normal;line-height:1;text-wrap:balance}
	/* How many dashes she has left. */
	.pad small{position:absolute;top:100%;left:0;right:0;display:flex;justify-content:center;gap:4px;padding-top:4px}
	.pad b{width:6px;height:6px;background:var(--ink)}
	.pad .left{background:var(--amber)}
	.ready{border-color:var(--amber)}
	.dash{width:5.6em;height:5.6em;right:0;bottom:0}
	.special{width:4.8em;height:4.8em;right:6.2em;bottom:.3em}
	/* The only one that's filled in, because it comes and goes. */
	.use{width:6em;height:4.8em;right:6.2em;bottom:.3em;border-radius:2.4em;padding:0 .8em;text-align:center;background:var(--amber);color:var(--ink);animation:up .18s steps(3)}
	/* Its word's dark, so it stays filled in. */
	.clear .use{background:color-mix(in srgb,var(--amber) 85%,transparent)}
	.clear .use span{text-shadow:none}
	/* In the corner between the other two, clear of the back of the bus. */
	.use.above{width:5.5em;height:4.4em;right:5.45em;bottom:8.8em}
	/* Nothing has to be done with it now, so it's like the rest of them until it does. */
	.use:is(.quiet,.early),.clear .use:is(.quiet,.early){background:#0d3540c4;color:inherit;animation:none}
	/* The way out goes somewhere else while there's still something to fight, so a thumb on its way to what the room does never takes it. */
	.use.early{width:5.2em;height:3.2em;right:-.3em;bottom:11em;padding:0 .3em}
	@keyframes up{from{transform:scale(.4)}}
	@media (prefers-reduced-motion:reduce){.use,.doors,.stuck i::after{animation:none}}
	.bait{width:4.5em;height:4.5em;right:1.6em;bottom:6em}
	.pause{position:absolute;right:.7em;top:.6em;width:44px;height:44px;background:#0d3540c4;display:grid;place-items:center}
	.pause::before{content:"";width:14px;height:16px;border:solid var(--tile);border-width:0 5px}
	.skip.board-out{top:calc(.6em + 100px)}
	.skip i{display:inline-block;width:.5em;height:.5em;margin-left:.4em;background:var(--amber)}
	.skip{position:absolute;right:.7em;top:calc(.6em + 52px);padding:0 .9em;min-height:44px;background:#0d3540c4}
</style>
