<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { art } from '../art/index.ts';
	import { type Clack, FULL, RULES } from '../rules/switchboard.ts';
	import type { Choice } from './controls.ts';
	import Dots from './Dots.svelte';
	import type { Game } from './game.svelte.ts';
	import type { Lamp } from './switches.ts';

	// A rough one, in plain shapes, to find out whether it's fun.
	let { game }: { game: Game } = $props();
	const { board, stations, here, lit, dot } = untrack(() => ({ board: game.switches!, stations: game.line.stations, here: game.line.stations.findIndex((s) => s.id === game.run!.at.station), lit: new Set(game.save.lit), dot: Math.max(1, game.dot) })), count = board.line.length, C = art.palette, KETTLE = art.map.home!.frames.far!.rows.slice(0, 12), house = stations.findIndex((s) => s.id === game.home);
	let page: HTMLElement, canvas: HTMLCanvasElement, box = $state({ x: 0, y: 0, w: 0, h: 0, width: 0, height: 0 }), at = $state(here < count ? here : count - 1), keys = $state(false), fuses = $state(3), dark = $state<boolean[]>([]);

	/** Everything's measured in the game's own pixels, which are `dot` of the page's. */
	const wide = $derived(box.w / count), middle = $derived(Math.round(box.y + box.h * 0.36)), low = $derived(Math.round(box.y + box.h - 15));
	const LANE = 13;

	function press(on: number) { if (game.settled && !game.closed) board.cut(on); }
	const turn = () => { const other = game.awaited.find((a) => !a.mine); if (other) game.awaits(other.service); };
	export function menu(choice: Choice) {
		keys = true;
		if (choice === 'back') game.putDown();
		else if (choice === 'choose') press(at);
		else if (choice === 'left' || choice === 'right') at = Math.min(count - 1, Math.max(0, at + (choice === 'right' ? 1 : -1)));
		else turn();
	}
	const KEYS: Record<string, Choice> = { Escape: 'back', KeyP: 'back', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Enter: 'choose', Space: 'choose', KeyF: 'choose' };
	export function key({ code, repeat }: KeyboardEvent): boolean {
		const choice = KEYS[code];
		if (!choice || (repeat && choice !== 'left' && choice !== 'right')) return !!choice;
		menu(choice);
		return true;
	}

	/** Little things that fly off when something happens, and how long each has been going. */
	let bits: { x: number; y: number; vx: number; vy: number; left: number; color: string }[] = [], seen: Clack[] = [], flash = new Map<string, number>();
	const place = (on: number, along: number) => box.x + (on + along) * wide;
	const lane = (l: Lamp) => middle + (l.direction ? LANE : -LANE);
	function burst(x: number, y: number, n: number, color: string, up = 22) { for (let i = 0; i < n; i++) bits.push({ x, y, vx: (i / n - 0.5) * 60, vy: -up * (0.5 + ((i * 7) % 5) / 5), left: 0.5, color }); }

	function paint(g: CanvasRenderingContext2D, t: number, dt: number) {
		const { state, lamps, mine } = board, off = game.closed, beat = game.map.calm ? 0 : Math.floor(t * 5) % 2;
		const block = (color: string, x: number, y: number, w: number, h: number) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
		if (state.happened !== seen) for (const h of (seen = state.happened)) if (h.type === 'arrived') { flash.set('here', 0.35); burst(place(here, 0), middle, 5, C.P!); } else if ('at' in h) {
			const x = place(h.on, h.at);
			if (h.type === 'starved') burst(x, middle, 6, C.h!);
			if (h.type === 'shaken') burst(x, middle, 6, C.p!, 40);
			if (h.type === 'boarded') flash.set(h.train!, 0.35);
			if (h.type === 'taken') burst(x, middle, 4, C.w!);
		}
		block('#06222a', 0, 0, box.width, box.height);
		for (let i = 0; i < count; i++) {
			const x = place(i, 0), out = off || state.dark[i]! > 0, hot = state.hot[i]!, w = place(i + 1, 0) - x;
			block(out ? '#081418' : '#123540', x + 1, middle - 24, w - 2, 48);
			for (const y of [-LANE, LANE]) for (const r of [-3, 3]) block(out ? '#14292f' : C.G!, x + 1, middle + y + r, w - 2, 1);
			// The third rail, down the middle.
			block(out ? '#1d3f49' : C.a!, x + 1, middle, w - 2, 1);
			if (!out) block(C.A!, x + 1, middle + 1, w - 2, 1);
			// Its switch. The lamp's amber when it's ready, and fills back up while it cools.
			const cx = Math.round(x + w / 2), ready = !hot && !off && fuses >= 1;
			block(C.k!, cx - 8, low - 15, 16, 22);
			block(ready ? C.Q! : C.j!, cx - 7, low - 14, 14, 20);
			block(C.k!, cx - 2, low - 11, 4, 14);
			block(ready ? C.w! : C.G!, cx - 4, out ? low - 2 : low - 11, 8, 4);
			if (hot && !off) { const part = 1 - hot / (RULES.dark + RULES.cool); block(C.k!, cx - 7, low + 8, 14, 2); block(C.o!, cx - 7, low + 8, 14 * part, 2); } else if (!off) block(C.a!, cx - 7, low + 8, 14, 2);
			if (keys && at === i) { for (const [a, b, c, d] of [[x, middle - 26, w, 1], [x, middle + 25, w, 1], [x, middle - 26, 1, 52], [x + w - 1, middle - 26, 1, 52]] as const) block(C.w!, a, b, c, d); block(C.w!, cx - 9, low - 17, 18, 1); }
		}
		for (const [i, s] of stations.entries()) { const x = place(i, 0), mark = i === here; block(C.k!, x - 2, middle - 25, 4, 50); block(mark ? ((flash.get('here') ?? 0) > 0 ? C.P! : C.y!) : lit.has(s.id) ? C.w! : C.G!, x - 1, middle - (mark ? 28 : 24), 2, mark ? 56 : 48); if (mark) block(C.y!, x - 4, middle - 31, 8, 4); }
		// Home, by the same kettle as on the sign and the map.
		if (house >= 0) KETTLE.forEach((row, y) => [...row].forEach((c, x) => { if (C[c]) block(C[c], place(house, 0) - Math.floor(row.length / 2) + x, middle + 27 + y, 1, 1); }));
		for (const l of lamps) {
			const x = Math.round(place(l.on, l.at)), y = lane(l), its = l.id === mine, t = state.trains[l.id], out = off || state.dark[l.on]! > 0, way = l.direction ? 1 : -1, long = its ? 11 : 8, hit = (flash.get(l.id) ?? 0) > 0;
			if (t?.pull && !out) for (let i = 0; i < 4; i++) block(C.y!, x - 9 + ((i * 5 + beat * 3) % 18), middle + (l.direction ? 3 : -4) + (i % 2), 1, 2);
			block(C.k!, x - long - 1, y - 5, long * 2 + 2, 10);
			block(l.parked ? '#1d3f49' : its ? C.w! : '#6d868b', x - long, y - 4, long * 2, 8);
			if (its) block(C.u!, x - long, y + 2, long * 2, 2);
			block(hit ? C.P! : its ? C.w! : '#6d868b', x + way * long - (way > 0 ? 0 : 2), y - 2, 2, 4);
			for (let i = 0; i < (its ? 4 : 3); i++) block(out ? C.k! : C.a!, x - long + 2 + i * 5, y - 2, 3, 2);
			// What's aboard, along the side away from the rail.
			if (l.row && t) for (let i = 0; i < FULL; i++) { const bx = x - 11 + i * 4, by = l.direction ? y + 7 : y - 10; block(i < t.now ? (its ? C.P! : C.p!) : its ? '#1d3f49' : '#0000', bx, by - (i < t.now && beat && i % 2 ? 1 : 0), 3, 3); }
		}
		for (const [id, left] of flash) flash.set(id, left - dt);
		for (const c of state.growth) {
			const x = Math.round(place(c.on, c.at)), y = middle, still = off || c.asleep > 0, weak = c.starved > 0;
			if (still) { block(C.d!, x - 2, y - 2, 5, 4); block(C.p!, x - 1, y - 1, 3, 2); continue; }
			block(C.k!, x - 4, y - 4, 9, 8);
			block(weak && beat ? C.h! : C.P!, x - 3, y - 3 + (weak ? 1 : 0), 7, weak ? 4 : 6);
			block(C.d!, x - 3, y + 3, 1, 1 + beat); block(C.d!, x, y + 3, 1, 2 - beat); block(C.d!, x + 3, y + 3, 1, 1 + beat);
			block(C.k!, x - 1, y - 1, 1, 2); block(C.k!, x + 2, y - 1, 1, 2);
		}
		bits = bits.filter((b) => (b.left -= dt) > 0);
		for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 120 * dt; block(b.color, b.x, b.y, 2, 2); }
		const n = Math.floor(state.fuses * 8) / 8;
		if (n !== fuses) fuses = n;
		if (state.dark.some((d, i) => d > 0 !== !!dark[i])) dark = state.dark.map((d) => d > 0);
	}

	onMount(() => {
		const g = canvas.getContext('2d')!, fit = () => {
			const s = getComputedStyle(page), px = (v: string) => parseFloat(v) || 0, em = px(s.fontSize), left = px(s.paddingLeft) + 14, right = px(s.paddingRight) + 14, top = px(s.paddingTop) + 58 + em * 1.6, bottom = px(s.paddingBottom) + 6;
			const width = Math.ceil(page.clientWidth / dot), height = Math.ceil(page.clientHeight / dot);
			box = { x: Math.round(left / dot), y: Math.round(top / dot), w: Math.floor((page.clientWidth - left - right) / dot), h: Math.floor((page.clientHeight - top - bottom) / dot), width, height };
			Object.assign(canvas, { width, height });
		};
		const looks = new ResizeObserver(fit);
		looks.observe(page);
		let frame = 0, was = performance.now();
		const go = (now: number) => { paint(g, now / 1000, Math.min(0.1, (now - was) / 1000)); was = now; frame = requestAnimationFrame(go); };
		frame = requestAnimationFrame(go);
		return () => { looks.disconnect(); cancelAnimationFrame(frame); };
	});
	/** Only the ends and where she is have room for their names. */
	const names = $derived([0, count].filter((i) => Math.abs(i - here) > 1).concat(here).map((i) => ({ i, name: stations[i]!.name, x: (box.x + i * wide) * dot, side: i === 0 ? 'start' : i === count ? 'end' : 'middle' })));
</script>

<div class="page" bind:this={page}>
	<canvas bind:this={canvas} style:width="{box.width * dot}px" style:height="{box.height * dot}px"></canvas>
	{#each names as { i, name, x, side } (i)}<span class={['name', side, i === here && 'here']} style:left="{x}px" style:bottom="calc(100% - {(middle - 33) * dot}px)">{name}</span>{/each}
	{#each { length: count }, i}
		<button class="stretch" aria-label="{stations[i]!.name} to {stations[i + 1]!.name}{dark[i] ? ', dark' : ''}" tabindex="-1" style:left="{(box.x + i * wide) * dot}px" style:width="{wide * dot}px" style:top="{(middle - 30) * dot}px" onpointerdown={(e) => { e.preventDefault(); keys = false; at = i; press(i); }} onclick={(e) => { if (!e.detail) press(i); }}></button>
	{/each}
	<div class="top">
		<button class="close" onclick={() => game.putDown()}>Close</button>
		{#if game.closed}<p class="train shut">Last train gone.{game.first ? ` First train ${game.first}` : ''}</p>{/if}
		{#each game.awaited.toSorted((a, b) => a.direction - b.direction) as a (a.direction)}
			<button class={['train', a.mine && 'mine', a.mine && game.warned && 'soon']} aria-pressed={a.mine} onclick={() => game.awaits(a.service)}>
				<b class="to"><i class={{ way: true, right: a.direction }}></i>{a.to}{#if a.homeward}<Dots rows={KETTLE} label="Toward home" />{/if}</b><span>{a.when}</span>
				<small class="got">{a.prize?.says ?? ' '}</small><small class="aboard" aria-label="{a.aboard} aboard">{#each { length: FULL }, n}<i class={{ on: n < a.aboard }}></i>{/each}</small>
			</button>
		{/each}
		{#if !game.closed}<div class="fuses" aria-label="{Math.floor(fuses)} ready">{#each { length: RULES.most }, n}<i><b style:height="{Math.min(1, Math.max(0, fuses - n)) * 100}%" class={{ whole: fuses >= n + 1 }}></b></i>{/each}</div>{/if}
	</div>
	{#if game.source && !game.closed}<p class="source">{game.source}</p>{/if}
</div>

<style>
	.page{position:absolute;inset:0;overflow:hidden;background:#06222a;padding:var(--top) var(--right) var(--bottom) var(--left);touch-action:none}
	canvas{position:absolute;left:0;top:0;image-rendering:pixelated}
	.stretch{position:absolute;bottom:0;touch-action:none}
	.top{position:absolute;left:calc(var(--left) + 8px);right:calc(var(--right) + 8px);top:calc(var(--top) + 8px);display:flex;gap:8px;align-items:stretch;height:48px}
	.close{background:#174854;box-shadow:inset 0 -3px 0 #0a2a32;padding:0 .9em;font-weight:700}
	.train{display:grid;grid-template-columns:auto auto;align-content:center;justify-content:space-between;column-gap:.9em;flex:1;max-width:17em;padding:0 .7em;background:#0b0d0c;border:3px solid #2b3a3a;color:var(--amber);text-align:left;line-height:1.15;font-variant-numeric:tabular-nums;white-space:nowrap;opacity:.62}
	.train>span{text-align:right}
	.to{display:flex;align-items:center;gap:.4em}
	.way{width:.45em;height:.75em;background:currentColor;clip-path:polygon(100% 0,100% 100%,0 50%)}
	.way.right{clip-path:polygon(0 0,100% 50%,0 100%)}
	.mine{opacity:1;border-color:var(--amber)}
	.shut{display:block;max-width:none;flex:none;align-self:center;line-height:2.2;opacity:1}
	.soon{animation:soon 1s steps(2,jump-none) infinite}
	@keyframes soon{to{background:var(--amber);color:var(--ink)}}
	.got{color:var(--tile);font-size:max(11px,.78em)}
	.aboard{display:flex;gap:2px;justify-content:flex-end;align-items:center}
	.aboard i{width:7px;height:7px;background:#2b3a3a}
	.aboard .on{background:var(--coral)}
	.fuses{display:flex;gap:4px;margin-left:auto;align-items:center}
	.fuses i{position:relative;width:13px;height:30px;background:var(--ink);border:2px solid #2a5561}
	.fuses b{position:absolute;inset:auto 0 0;background:#6e5a2c}
	.fuses .whole{background:var(--amber)}
	.source{position:absolute;right:calc(var(--right) + 8px);top:calc(var(--top) + 58px);color:#8a9a94;font-size:max(12px,.85em);line-height:1.3}
	.name{position:absolute;font-weight:600;line-height:1;white-space:nowrap;color:#8fb3b0;font-size:max(12px,.85em)}
	.middle{transform:translateX(-50%)}
	.end{transform:translateX(-100%)}
	.here{color:#ffd23f;font-weight:700}
	@media (prefers-reduced-motion:reduce){.soon{animation:none;background:var(--amber);color:var(--ink)}}
</style>
