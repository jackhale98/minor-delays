<script lang="ts">
	import { onMount } from 'svelte';
	import { arrange, beside, type Box, close, held, type Letters, lettering, type Page, page, type Shape, type Showing, sign as signed, signing, touched, turning, whole } from '../map/layout.ts';
	import { paint } from '../map/paint.ts';
	import type { Choice } from './controls.ts';
	import { type Game, testing as trying } from './game.svelte.ts';
	import { everywhere, says, troubled } from './wall-map.svelte.ts';

	let { game }: { game: Game } = $props();
	const { map, art } = $derived(game), { system } = $derived(map);
	const FONT = '"Barlow Semi Condensed"', SIGNS = '"Pixelify Sans"', pen = document.createElement('canvas').getContext('2d')!;
	let wall: HTMLElement, canvas: HTMLCanvasElement;
	let screen = $state<Page>(page(568, 260, 1)), fonts = $state(0), board = $state(0), button = $state({ width: 0, height: 0 }), slide = $state(0), finger = $state(false), flicker = $state(false);

	const em = $derived(lettering(screen)), big = $derived(signing(screen));
	const written = (size: number, family: string): Letters => { fonts; const { dot } = screen, font = `700 ${size}px ${family}`; return { size: size / dot, wide: (text) => { pen.font = font; return pen.measureText(text).width / dot; } }; };
	const letters = $derived(written(em, FONT)), signs = $derived(written(big, SIGNS));
	const alert = $derived(game.alert && game.content.shifts.alerts[game.alert.kind]!), trouble = $derived(troubled(game.line, game.alert));
	const showing = $derived<Showing>({ up: map.up, home: game.home, lit: new Set(game.save.lit), camp: game.save.camp?.at.station ?? null, trouble });
	/** What the names keep clear of. */
	const busy = $derived.by((): Box[] => { const { dot } = screen; return [{ x: 0, y: 0, w: screen.left + 4 + button.width / dot, h: screen.top + 4 + button.height / dot }]; });
	const shape = $derived(map.up ? close(system, screen, map.up, letters, game.home, screen.height - screen.bottom - (board ? board / screen.dot + 4 : 0), slide) : whole(system, screen));
	const layout = $derived(arrange(system, screen, shape, showing, letters, art, busy));

	/** Stepping from one view to the other. */
	let from: Shape | null = null, was: Shape | null = null, last: string | null | undefined, moving = $state(false);
	$effect.pre(() => { if (last !== undefined && last !== map.up && was && map.turned(0) !== null) { from = was; moving = true; step(performance.now()); } last = map.up; });
	function step(began: number) {
		requestAnimationFrame((now) => {
			const at = map.turned(Math.max(0, now - began));
			if (at === null || !from || !canvas) { moving = false; return; }
			const turned = turning(from, shape, at);
			// A barrier goes by its station's name, and the names aren't up yet.
			show(arrange(system, screen, turned, { ...showing, trouble: new Set() }, letters, art), true);
			step(began);
		});
	}
	const picked = $derived(map.over ?? (map.reading ? map.picked : null));
	function show(on: typeof layout, turning: boolean) {
		was = on.shape;
		paint(system, screen, on, { ...showing, trains: game.dots, picked: turning ? null : picked, reading: map.reading, flicker, moving: turning }, art.palette).show(canvas);
	}
	$effect(() => { if (!moving) show(layout, false); });
	/** The lights at a station with trouble go out for a moment every few seconds. */
	$effect(() => {
		if (!map.flickers(showing.lit, trouble)) return;
		const every = setInterval(() => { flicker = true; setTimeout(() => (flicker = false), 350); }, 2900);
		return () => clearInterval(every);
	});

	onMount(() => {
		const fit = () => { const s = getComputedStyle(wall), px = (v: string) => parseFloat(v) || 0; screen = page(wall.clientWidth, wall.clientHeight, devicePixelRatio || 1, { left: px(s.paddingLeft), right: px(s.paddingRight), top: px(s.paddingTop), bottom: px(s.paddingBottom) }); };
		const seen = new ResizeObserver(fit);
		seen.observe(wall);
		for (const f of [FONT, SIGNS]) void document.fonts.load(`700 16px ${f}`).then(() => fonts++);
		return () => seen.disconnect();
	});

	/** Keeps the picked stop on the screen, on a line too long for it. */
	function follow() { const s = layout.stops.get(map.picked); if (s && shape.reach) slide = Math.min(shape.reach, Math.max(0, s.x + Math.min(slide, shape.reach) - (screen.left + screen.width - screen.right) / 2)); }
	const choose = (id: string | null) => { game.look(() => map.choose(id)); follow(); };
	/** The button stays where it was and says something else, so it gives up the focus. Otherwise the next Enter would be for it. */
	const back = () => { finger = false; game.stepBack(); if (game.screen === 'map') wall.focus({ preventScroll: true }); };
	const push = (dx: number, dy: number) => { (document.activeElement as HTMLElement | null)?.blur?.(); map.push(layout, dx, dy); follow(); };
	/** From a controller. */
	export function menu(choice: Choice) {
		if (choice === 'back') back();
		else if (choice === 'choose') choose(map.over ?? map.picked);
		else push(choice === 'left' ? -1 : choice === 'right' ? 1 : 0, choice === 'up' ? -1 : choice === 'down' ? 1 : 0);
	}
	const KEYS: Record<string, Choice> = { Escape: 'back', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Enter: 'choose', Space: 'choose' };
	/** From a keyboard. Returns whether the key means something here. */
	export function key({ code, repeat }: KeyboardEvent): boolean {
		const choice = KEYS[code], once = choice === 'back' || choice === 'choose';
		// A button with the focus answers for itself.
		if (!choice || (once && repeat) || (choice === 'choose' && document.activeElement instanceof HTMLButtonElement)) return false;
		menu(choice);
		return true;
	}

	/** Where a finger went down, and how far the line had slid by then. */
	let down: { x: number; slide: number; dragged: boolean } | null = null;
	const under = (e: PointerEvent) => { const r = wall.getBoundingClientRect(); return touched(layout, (e.clientX - r.left) / screen.dot, (e.clientY - r.top) / screen.dot); };
	function press(e: PointerEvent) { if (!game.settled || moving) return; wall.setPointerCapture(e.pointerId); down = { x: e.clientX, slide: Math.min(slide, shape.reach), dragged: false }; finger = e.pointerType !== 'mouse'; map.over = under(e); }
	function move(e: PointerEvent) {
		if (moving || (!down && e.pointerType !== 'mouse')) return;
		const by = down ? (down.x - e.clientX) / screen.dot : 0;
		if (down && shape.reach && (down.dragged || Math.abs(by) > 5)) { down.dragged = true; map.over = null; slide = Math.min(shape.reach, Math.max(0, down.slide + by)); } else map.over = under(e);
	}
	function lift(e: PointerEvent) { if (down && !down.dragged) choose(under(e)); down = null; finger = false; }

	const card = $derived(map.reading && !moving ? { name: signed(system.names.get(map.picked)!, beside(layout, screen), signs.wide).join('\n'), text: says({ system, id: map.picked, lit: showing.lit.has(map.picked), trouble: trouble.has(map.picked) ? alert : null }) } : null);
	const colors = (id: string) => { const [a, b] = system.runs.findLast((r) => r.stations.some((s) => s.id === id))!.line.colors; return `--a:${a};--b:${b}`; };
	/** The name of whatever's being pointed at, on a sign that a finger doesn't cover. Up close the names are all there already. */
	const sign = $derived.by(() => { const s = !moving && map.over && (!map.up || finger) ? layout.stops.get(map.over) : null, name = s && system.names.get(s.id)!; return s && { id: s.id, name: name!, ...held(s, name!, screen, signs.wide, busy) }; });
	/** With the feed gone nobody knows about any trouble, and this is where the board says so. */
	const wide = $derived(game.feed === 'live' && !card && (!map.up || map.up === game.line.id) ? everywhere(game.line, game.alert, game.content.shifts.alerts) : '');

	/** For testing at any hour: add ?test to the address. */
	const testing = trying();
	/** Somewhere well out along the line, to try the switchboard on the way back. */
	const OUT = $derived(game.line.stations[(game.line.stations.length - 1) >> 1]!);
	let hour = $state<'rush' | 'late' | 'owl' | null>(null);
	const hours = [[null, 'Now'], ['rush', 'Rush'], ['late', 'Late'], ['owl', 'No trains']] as const;
</script>

<div class="map" style:--px="{screen.dot}px" style:--big="{big}px">
	<!-- The keys and the controller come through App.svelte, as they do for the rest of the game. -->
	<div class="wall" role="application" aria-label="Map" tabindex="-1" bind:this={wall} style:cursor={map.over ? 'pointer' : ''} onpointerdown={press} onpointermove={move} onpointerup={lift} onpointercancel={() => { down = null; finger = false; map.over = null; }} onpointerleave={() => { if (!down) map.over = map.up ? null : map.over; }}>
		<canvas bind:this={canvas} style:width="{screen.width * screen.dot}px" style:height="{screen.height * screen.dot}px"></canvas>
		{#if !moving}{#each layout.names as n (n.id)}{#if sign?.id !== n.id || map.up}<span class={{ name: true, lit: n.lit, on: map.up && picked === n.id }} style:font-size="{em}px" style:transform="translate({Math.round(n.x * screen.dot)}px,{Math.round(n.y * screen.dot)}px)">{n.lines.join('\n')}</span>{/if}{/each}{/if}
	</div>
	<!-- It's always here, or a screen reader wouldn't notice what's put in it. -->
	<div class="tags" aria-live="polite">{#if sign}<span class="enamel tag" style="{colors(sign.id)};left:{Math.round(sign.x * screen.dot)}px;top:{Math.round(sign.y * screen.dot)}px">{sign.name}</span>{/if}</div>
	<div class="top"><button class="steel" bind:offsetWidth={button.width} bind:offsetHeight={button.height} onclick={back}>{map.up ? 'Whole map' : 'Close'}</button>
		{#if testing}{#each hours as [k, name] (name)}<button class="steel" aria-pressed={hour === k} onclick={() => { hour = k; game.pretend(k); }}>{name}</button>{/each}<button class="steel" onclick={() => game.tryOut()}>Monsters</button><button class="steel" onclick={() => game.switchAt(game.home)}>Switchboard</button><button class="steel" onclick={() => game.switchAt(OUT.id)}>Switchboard, {OUT.name}</button>
			{#each [['first', 'First night'], ['trip', 'First trip home'], ['some', 'A few pieces up'], ['all', 'All of home']] as const as [so, name] (so)}<button class="steel" onclick={() => game.settle(so)}>{name}</button>{/each}
			{#each game.places as { id, name, boss } (id)}<button class="steel" onclick={() => game.visit(id, [])}>{name}</button><button class="steel" onclick={() => game.visit(id, game.gifts)}>{name}, {game.gifts.map((t) => game.content.tools[t]!.name.toLowerCase()).join(', ')}</button>{#if boss}<button class="steel" onclick={() => game.visit(id, game.gifts, true)}>{name} boss</button>{/if}{/each}{/if}</div>
	{#if map.up || game.feed !== 'live'}
		<div class={['board', !map.up && 'far']} bind:offsetHeight={board}>
			{#if game.feed !== 'live'}<p class="wide source">On the timetable</p>{/if}
			{#if map.up === game.line.id}
				{#if game.closed}<p class="wide">Last train gone.{game.first ? ` First train ${game.first}` : ''}</p>{/if}
				{#each game.ways as { to, when } (to)}<p><b>{to}</b><span>{when}</span></p>{/each}
			{/if}
		</div>
	{/if}
	<div class={['card', layout.card === null && 'high']} aria-live="polite" style:left={layout.card === null ? null : `${Math.round(layout.card * screen.dot)}px`} style:max-width={layout.card === null ? `${Math.round(beside(layout, screen) * screen.dot)}px` : null}>{#if card}<h2 class="enamel" style={colors(map.picked)}>{card.name}</h2>{#if card.text}<p class="paper">{card.text}</p>{/if}{/if}</div>
	{#if wide}<p class="paper slip">{wide}</p>{/if}
</div>

<style>
	/* Everything's built from the map's own pixels, which are --px across. */
	.map{position:absolute;inset:0;--ink:#10181c;--in:calc(var(--px)*4)}
	.wall{position:absolute;inset:0;overflow:hidden;touch-action:none;outline:none;padding:var(--top) var(--right) var(--bottom) var(--left)}
	canvas{position:absolute;left:0;top:0;image-rendering:pixelated}
	.name{position:absolute;left:0;top:0;white-space:pre;line-height:1;pointer-events:none;color:#e3e6df;font-weight:600}
	.lit{color:var(--ink);font-weight:700}
	.on{color:#fff;font-weight:700}
	.enamel{padding:calc(var(--px)*4) calc(var(--px)*8) calc(var(--px)*5);color:#fff;font:700 var(--big)/1 "Pixelify Sans",sans-serif;white-space:pre;
		background:linear-gradient(#fff6d6 0 0) center calc(var(--px)*2)/calc(100% - var(--px)*4) var(--px) no-repeat,linear-gradient(#fff6d6 0 0) center calc(100% - var(--px)*3)/calc(100% - var(--px)*4) var(--px) no-repeat,var(--a);
		box-shadow:inset calc(var(--px)*-1) calc(var(--px)*-1) 0 var(--b),0 var(--px) 0 var(--ink),0 calc(var(--px)*-1) 0 var(--ink),var(--px) 0 0 var(--ink),calc(var(--px)*-1) 0 0 var(--ink)}
	.tag{position:absolute;transform:translate(-50%,-50%);pointer-events:none}
	.steel{position:relative;min-height:44px;min-width:44px;padding:0 1em calc(var(--px)*2);color:#fff6d6;font-weight:700;white-space:nowrap;margin:var(--px);
		--dot:linear-gradient(var(--ink) 0 0);background:var(--dot) calc(var(--px)*2) calc(var(--px)*3)/var(--px) var(--px) no-repeat,var(--dot) calc(100% - var(--px)*2) calc(var(--px)*3)/var(--px) var(--px) no-repeat,var(--dot) calc(var(--px)*2) calc(100% - var(--px)*4)/var(--px) var(--px) no-repeat,var(--dot) calc(100% - var(--px)*2) calc(100% - var(--px)*4)/var(--px) var(--px) no-repeat,#3a6b77;
		box-shadow:inset 0 var(--px) 0 #6d868b,inset 0 calc(var(--px)*-2) 0 #2a5561,0 var(--px) 0 var(--ink),0 calc(var(--px)*-1) 0 var(--ink),var(--px) 0 0 var(--ink),calc(var(--px)*-1) 0 0 var(--ink)}
	.steel:active,.steel[aria-pressed=true]{padding:calc(var(--px)*2) 1em 0;box-shadow:inset 0 calc(var(--px)*3) 0 #2a5561,0 var(--px) 0 var(--ink),0 calc(var(--px)*-1) 0 var(--ink),var(--px) 0 0 var(--ink),calc(var(--px)*-1) 0 0 var(--ink)}
	.top{position:absolute;left:calc(var(--left) + var(--px)*3);right:calc(var(--right) + var(--px)*3);top:calc(var(--top) + var(--px)*3);display:flex;flex-wrap:wrap;pointer-events:none}
	.top>*{pointer-events:auto}
	/* The same board as the platform's. */
	.board{position:absolute;left:calc(var(--left) + var(--in));bottom:calc(var(--bottom) + var(--in));display:grid;grid-template-columns:auto auto;column-gap:1em;padding:calc(var(--px)*3) calc(var(--px)*5);background:var(--ink);color:var(--amber);font-variant-numeric:tabular-nums;font-size:max(15px,1em);line-height:1.2;white-space:nowrap;border:var(--px) solid #2a5561;box-shadow:0 0 0 var(--px) #6d868b,0 0 0 calc(var(--px)*2) var(--ink)}
	/* On the whole map it's out over the water, where there are no stops. */
	.board.far{left:auto;right:calc(var(--right) + var(--in))}
	.board p{display:contents}
	.board span{text-align:right}
	.board .wide{display:block;grid-column:1/-1}
	.source{color:#8a9a94;font-size:max(13px,.85em)}
	.card{position:absolute;right:calc(var(--right) + var(--px)*5);bottom:calc(var(--bottom) + var(--px)*5);margin-left:auto;pointer-events:none}
	.card.high{left:auto;bottom:auto;top:calc(var(--top) + var(--px)*5)}
	/* The sign's at the right, away from the names on the slope. */
	.card h2{position:relative;width:fit-content;margin-left:auto;text-align:center}
	.paper{position:relative;width:fit-content;max-width:26em;margin:0 var(--in) 0 auto;padding:var(--in) calc(var(--px)*6) calc(var(--px)*5);background:#fff6d6;color:var(--ink);font-size:max(13px,.92em);line-height:1.16;text-wrap:pretty;box-shadow:inset calc(var(--px)*-1) calc(var(--px)*-1) 0 #a7b0ae,var(--px) var(--px) 0 #0c2830}
	/* Trouble along the whole line, small, where a card would be. */
	.slip{position:absolute;right:calc(var(--right) + var(--px)*5);bottom:calc(var(--bottom) + var(--px)*5);max-width:14em;margin:0;font-size:max(13px,.8em);pointer-events:none}
</style>
