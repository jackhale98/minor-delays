<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Wardrobe } from '../art/wear.ts';
	import { Sprites } from '../drawing/sprites.ts';
	import { type Crawler, edge, RULES, ways as distances } from '../rules/switchboard.ts';
	import { alongOf, runsOf } from '../trains/ways.ts';
	import type { Choice } from './controls.ts';
	import Dots from './Dots.svelte';
	import type { Game } from './game.svelte.ts';
	import type { Lamp } from './switches.ts';
	import { aimed, near, widths } from './widths.ts';
	import { keepClean } from './words.ts';

	// A rough one, in plain shapes and the monsters she already knows. It answers three things at a glance. The train to look after is
	// green, and so are its way, its flag and its line at the top. The next trains to where she's standing are on the sign that stands
	// there, and each has the same number on the line. Every other train is only a shape.
	let { game }: { game: Game } = $props();
	const { board, stations, here, line, lit, dot, wears, art } = untrack(() => ({ board: game.switchboard.switches!, stations: game.line.stations, here: game.line.stations.findIndex((s) => s.id === game.run!.at.station), line: game.line, lit: new Set(game.save.lit), dot: Math.max(1, game.dot), wears: game.world.lines.get(game.line.id)!.places[0]?.wears ?? {}, art: game.art }));
	// Where the line forks there's a branch and then the next, side by side with a gap between, and the trunk after them. A branch that isn't beside the trunk is joined to it by a line over the top.
	const runs = runsOf(line), along = alongOf(line), GAP = 0.7, gaps = board.line.map((_, i) => GAP * board.line.slice(1, i + 1).filter(([a], n) => a !== board.line[n]![1]).length);
	/** Everywhere a station is, in stretches from the left. It's in more than one place where a branch is joined on, and the first is where the most track is. */
	const posts = stations.map((_, s) => { const all = board.line.flatMap(([a, b], i) => (a === s ? [i + gaps[i]!] : b === s ? [i + 1 + gaps[i]!] : [])), many = (x: number) => all.filter((o) => o === x).length; return [...new Set(all)].sort((a, b) => many(b) - many(a)); });
	/** The ends of the line, where trains turn around. */
	const ENDS = [...new Set(runs.flatMap((run) => [run[0]!, run.at(-1)!]))];
	const count = board.line.length, long = count + gaps.at(-1)!, C = art.palette, KETTLE = art.map.home!.frames.far!.rows.slice(0, 12), CARD = art.things['fare-card']!.frames.whole!.rows.slice(1).map((r) => r.slice(0, 12)), house = stations.findIndex((s) => s.id === game.home), wardrobe = new Wardrobe(art), sprites = new Sprites(art), JOB = '#5fe08c', WAY = '#2c8a55', EMPTY = { k: '#2b5560', u: '#0b2b34', w: '#0b2b34', o: '#0b2b34' };
	/** What's asked of her now: which trains, where each is going and how long that takes. */
	interface Goal { trains: { n: number; /** What's painted on its front, or nothing if nobody's said. */ name: string; to: number }[]; left: number; last: boolean; worth: number }
	let page: HTMLElement, canvas: HTMLCanvasElement, slots = $state<HTMLElement>(), sign = $state<HTMLElement>(), box = $state({ x: 0, y: 0, w: 0, h: 0, width: 0, height: 0 }), at = $state(board.line.findIndex((_, i) => board.line.some(([a]) => a === here) ? board.line[i]![0] === here : board.line[i]![1] === here)), keys = $state(false), fuses = $state(3), dark = $state<boolean[]>([]), goal = $state<Goal | null>(null), roads = $state<{ trains: { n: number; to: number }[]; left: number; worth: number }[]>([]), over = $state<'kept' | 'missed' | null>(null);

	/** Everything's measured in the game's own pixels, which are `dot` of the page's. */
	const middle = $derived(box.y + 34), low = $derived(Math.round(box.y + box.h - 14));
	/** How wide each stretch is, and after them one that a gap goes by. The ones near the trains she's looking after have more of the room, and `by` is how near each is. */
	let wide = $state.raw(board.line.map(() => 0)), by = board.line.map(() => 0);
	/** Where each stretch starts. */
	const begins = (wide: number[]) => board.line.map((_, i) => box.x + wide.slice(0, i).reduce((a, b) => a + b, 0) + gaps[i]! * (wide[count] ?? 0)), starts = $derived(begins(wide));
	/** What's under a thumb is as it was a moment ago, when she aimed. The line can move over as a round starts. */
	let under = $state.raw(board.line.map(() => 0));
	const aims = $derived(begins(under)), seen: { at: number; is: number[] }[] = [];
	/** Gives the room to these, a little at a time. With none it stays as it was. */
	function make(room: readonly Lamp[], t: number, dt: number) {
		const to = room.length ? near(board.line, room) : by;
		by = by.map((n, i) => (Math.abs(to[i]! - n) < 2e-3 ? to[i]! : n + (to[i]! - n) * Math.min(1, dt * 7)));
		const now = widths(by, box.w * dot, gaps.at(-1)).map((w) => w / dot);
		let off = 0;
		if (now.length !== wide.length || now.some((w, i) => Math.abs((off += w - wide[i]!)) > 0.2)) seen.push({ at: t, is: (wide = now) });
		under = aimed(seen, t);
	}
	const LANE = 13, asks = $derived(game.switchboard.asking.length), asked = $derived(asks || game.switchboard.choices.length || roads.length), one = $derived(goal?.trains.length === 1 ? goal.trains[0]! : null);

	function press(on: number) { if (game.settled && !asked) board.cut(on); }
	const turn = () => { const i = game.switchboard.awaited.findIndex((a) => a.mine), other = game.switchboard.awaited[(i + 1) % game.switchboard.awaited.length]; if (other) game.switchboard.awaits(other.service); };
	/** Which way she's going, if that's what it asks, and otherwise one of the two. What's been tapped before they were on screen for long enough to see isn't a choice. */
	let shown = 0;
	$effect(() => { if (asks || asked) { shown = performance.now(); which = 0; } });
	const take = (n: number) => { if (performance.now() - shown < 450) return; if (asks) game.switchboard.goes(game.switchboard.asking[n]!); else game.switchboard.take(n); };
	export function menu(choice: Choice) {
		if (choice === 'use') return;
		keys = true;
		if (choice === 'back') game.switchboard.putDown();
		else if (asked) { if (choice === 'choose') take(which); else which = (which + (choice === 'right' || choice === 'down' ? 1 : -1) + asked) % asked; }
		else if (choice === 'choose') press(at);
		else if (choice === 'left' || choice === 'right') at = Math.min(count - 1, Math.max(0, at + (choice === 'right' ? 1 : -1)));
		else turn();
	}
	let which = $state(0);
	const KEYS: Record<string, Choice> = { Escape: 'back', KeyP: 'back', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Enter: 'choose', Space: 'choose', KeyF: 'choose' };
	export function key({ code, repeat }: KeyboardEvent): boolean {
		const choice = KEYS[code];
		if (!choice || (repeat && choice !== 'left' && choice !== 'right')) return !!choice;
		menu(choice);
		return true;
	}

	/** What she's being told, until she's done it. */
	let tip = $state<'turn' | 'rider' | null>(null), tipped = 0;
	/** What the train she's on earns if it's clean, if it's one that comes here. */
	const earns = $derived((one && game.switchboard.awaited.find((a) => a.n === one!.n)?.worth?.says) ?? '');
	/** How the round that's just ended went, while it's being said. */
	const how = $derived(game.switchboard.result ? (game.switchboard.result.clean ? 'kept' : 'missed') : over);
	/** Which way back from a switch that's shut. */
	const BACK = ['0111100', '0000010', '0000010', '0100010', '1111100', '0100000'];
	/** The jump something makes when its switch is thrown, to the right. */
	const HOP = ['...kkkkk.....', '..kTTTTTk....', '.kTTkkkTTk...', 'kTTk.kkkTTkkk', 'kTTk.kTTTTTTk', 'kkkk..kTTTTk.', '.......kTTk..', '........kk...'];
	/** Little things that fly off when something happens, the arcs between two that went in a row, how many that made, and where one's just turned back. */
	let bits: { x: number; y: number; vx: number; vy: number; left: number; color: string }[] = [], arcs: { from: [number, number]; to: [number, number]; left: number }[] = [], counts: { x: number; n: number; left: number }[] = [], turns: { x: number; left: number }[] = [], drops: { train: string; held: number; x: number; y: number; vx: number; vy: number; left: number }[] = [], flash = new Map<string, number>(), ended = 0, caught = false;
	const place = (on: number, along: number) => starts[on]! + along * wide[on]!, across = (x: number) => { const on = gaps.findLastIndex((gap, i) => i + gap <= x + 1e-6); return place(on, x - on - gaps[on]!); }, post = (station: number) => across(posts[station]![0]!);
	/** Where one that hasn't set out is waiting. */
	const waits = (l: Lamp) => l.from ?? (l.direction ? runs[l.run]![0]! : runs[l.run]!.at(-1)!);
	const lane = (l: Lamp) => middle + (l.direction ? LANE : -LANE), body = (l: Lamp) => Math.min(13, Math.max(8, Math.round(wide[l.on]! * 0.36)));
	/** Where a train goes on its way to a station, one leg after another if it's joined on over the top, and the stations where it is. */
	function path(l: Lamp, to: number): [number, number][] { const run = runs[l.run]!, way = along[l.run]!, on = way.indexOf(l.on), end = run.indexOf(to), legs: [number, number][] = []; for (const i of l.direction ? way.slice(on, end) : way.slice(end, on + 1).reverse()) { const [a, b] = l.direction ? [place(i, 0), place(i, 1)] : [place(i, 1), place(i, 0)], last = legs.at(-1); if (last && Math.abs(last[1] - a) < 0.01) last[1] = b; else legs.push([a, b]); } return legs; }
	function crossed(l: Lamp, to: number): number[] { const run = runs[l.run]!, on = along[l.run]!.indexOf(l.on), end = run.indexOf(to); return run.slice(Math.min(on + 1, end), Math.max(on + 1, end) + 1).filter((s) => posts[s]!.length > 1); }
	/** Where to draw a train, so its nose gets to a station when it does. */
	const train = (l: Lamp) => place(l.on, l.at) - body(l) * (l.direction ? l.at : l.at - 1);
	function burst(x: number, y: number, n: number, color: string, up = 22) { for (let i = 0; i < n; i++) bits.push({ x, y, vx: (i / n - 0.5) * 60, vy: -up * (0.5 + ((i * 7) % 5) / 5), left: 0.5, color }); }
	/** Numbers three wide and five high. */
	const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
	const does = (c: { kind: string }) => board.board.kinds[c.kind]!.does?.do;
	/** Something on the page, in the game's pixels. */
	const spot = (node?: HTMLElement) => { const { left = 0, top = 0, right = 0, bottom = 0 } = node?.getBoundingClientRect() ?? {}, p = page.getBoundingClientRect(); return { left: (left - p.left) / dot, right: (right - p.left) / dot, top: (top - p.top) / dot, bottom: (bottom - p.top) / dot }; };
	/** How much room each of the cuts she has left takes. */
	const LEFT = 10;

	function paint(g: CanvasRenderingContext2D, t: number, dt: number) {
		const { state, lamps } = board, off = !lamps.some((l) => !l.parked), calm = game.map.calm, beat = calm ? 0 : Math.floor(t * 5) % 2, { job } = state, number = new Map(game.switchboard.awaited.map((a) => [a.service, a.n]));
		const block = (color: string, x: number, y: number, w: number, h: number) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
		// The line over the top, from the end of each branch that isn't beside the trunk to where it's joined on.
		const joins = (color: string, only?: number) => { for (const [s, [to, ...others]] of posts.entries()) if (only === undefined || only === s) for (const from of others) { const [a, b] = [to!, from].map((x) => Math.round(across(x))).sort((a, b) => a - b) as [number, number]; for (const y of [-27, -24]) block(color, a, middle + y, b - a, 1); } };
		const digits = (n: number, color: string, x: number, y: number, big = 1) => [...String(n)].forEach((d, j) => [...DIGITS[Number(d)]!].forEach((on, i) => { if (on === '1') block(color, x + (j * 4 + (i % 3)) * big, y + Math.floor(i / 3) * big, big, big); }));
		const held = spot(slots), hung = spot(sign), slot = (n: number): [number, number] => [held.left + n * LEFT, held.top];
		make((job ? job.trains.filter((t) => !t.in) : state.roads.flatMap((j) => j.trains)).flatMap((t) => lamps.filter((l) => l.id === t.train)), t, calm ? 1 : dt);
		for (const h of board.news()) {
			if (h.type === 'kept' || h.type === 'missed') { over = h.type; ended = 1.6; }
			if (h.type === 'waits' && state.fuses < 1) flash.set('spent', 0.35);
			// It holds on for a moment, to be seen, and then it's off.
			if (h.type === 'eased') drops.push({ train: h.train, held: 0.7, x: 0, y: 0, vx: 0, vy: -90, left: 1.2 });
			// One of a few is in.
			if (h.type === 'in') { const l = lamps.find((l) => l.id === h.train); if (l) burst(l.parked ? place(waits(l), 0) : train(l), l.parked ? middle + 28 : lane(l), 10, JOB, 40); }
			if (!('at' in h)) continue;
			const x = Math.round(place(h.on, h.at)), by = 'train' in h ? lamps.find((l) => l.id === h.train) : undefined;
			if (h.type === 'gone') {
				caught = true;
				burst(x, middle, 6 + h.n, h.n > 1 ? C.y! : C.h!, 18 + h.n * 6);
				if (h.n > 1) { const last = counts.at(-1); if (last && h.n > 2) { arcs.push({ from: [last.x, middle], to: [x, middle], left: 0.25 }); counts.pop(); } counts.push({ x, n: h.n, left: 1.1 }); flash.set('chain', 0.12); }
				// The third gives the cut back, and it goes back where it's kept.
				if (h.n % RULES.free === 0) { const [a, b] = slot(Math.min(RULES.most - 1, Math.floor(state.fuses - 0.01))); arcs.push({ from: [x, middle], to: [a + 4, b + 10], left: 0.3 }); flash.set('back', 0.4); }
			}
			if (h.type === 'shaken') burst(x, middle + (by?.direction ? LANE : -LANE), 8, C.p!, 40);
			if (h.type === 'boarded') { flash.set(h.train, 0.45); burst(x, middle, 4, C.P!); }
			// The first one off may not be the last. Once she's cut under it again, she knows.
			if (h.type === 'shaken' && game.tip('rider')) { if (tip === 'rider') { game.tipped('rider'); tip = null; } else if (state.trains[h.train]!.now) { tip = 'rider'; tipped = 0; } }
			if (h.type === 'turned') { turns.push({ x, left: 0.6 }); if (tip === 'turn') { game.tipped('turn'); tip = null; } }
			if (h.type === 'dried') burst(x, middle, 4, C.G!, 10);
		}
		block('#06222a', 0, 0, box.width, box.height);
		/** Where the sign's post comes down to her station, around a corner if the sign's off to one side. */
		if (sign) { const x = post(here), under = Math.min(hung.right - 4, Math.max(hung.left + 4, x)); block('#2b3a3a', under - 1, hung.bottom - 1, 2, 5); block('#2b3a3a', Math.min(under, x) - 1, hung.bottom + 3, Math.abs(under - x) + 2, 2); block('#2b3a3a', x - 1, hung.bottom + 3, 2, middle - 26 - hung.bottom); }
		const ends = off ? 0.5 : edge(state, lamps), marked = (job?.trains ?? []).flatMap((t) => (t.in ? [] : lamps.filter((l) => l.id === t.train))), its = new Set(marked.map((l) => l.on));
		for (let i = 0; i < count; i++) {
			const x = place(i, 0), out = off || state.dark[i]! > 0, w = place(i, 1) - x;
			block(out ? '#030d11' : (flash.get('chain') ?? 0) > 0 && !calm ? '#1d4a57' : '#0d3039', x + 1, middle - 22, w - 2, 44);
			// The one a train she's looking after is on. It can be drawn half over the next.
			if (its.has(i)) block(JOB, x + 2, middle + 22, w - 4, 2);
			// They're only dots where there are buses and no trains.
			for (const y of [-LANE, LANE]) for (const r of [-3, 3]) for (const [a, long] of board.closed[i] ? Array.from({ length: Math.ceil((w - 4) / 8) }, (_, n) => [n * 8 + 2, 3] as const) : [[0, w - 2] as const]) block(out ? '#10242a' : '#3b5a62', x + 1 + a, middle + y + r, long, 1);
			// The third rail, thicker where there's no getting out of the dark in time.
			block(out ? '#1d3f49' : C.A!, x + 1, middle, w - 2, 1);
			block(out ? '#2a5561' : C.Y!, x + w * ends, middle, w * (1 - 2 * ends), 2);
			// Nothing gets in while it's dark.
			if (out && !off) for (const e of [x + 2, x + w - 4]) for (let y = -20; y < 20; y += 6) block('#7fa8b0', e, middle + y, 2, 3);
		}
		joins('#3b5a62');
		// The way each train she's looking after still has to go, and its flag. With a choice of rounds, all of them.
		const ways = [...new Map((job ? [job] : state.roads).flatMap((j) => j.trains.filter((t) => !t.in).map((t) => [t.train, { train: t.train, to: j.last ? here : t.to }]))).values()];
		for (const j of ways) {
			const l = lamps.find((l) => l.id === j.train);
			if (!l) continue;
			const y = lane(l), step = l.direction ? 1 : -1, legs = path(l, j.to);
			for (const [n, [p, b]] of legs.entries()) { const a = n ? p : train(l), from = Math.min(a, b), far = Math.abs(b - a); if ((b - a) * step > 0) { block(WAY, from, y - 4, far, 9); for (let x = a + (n ? 2 : 14) * step + ((calm ? 0 : t * 14) % 8) * step; (b - x) * step > 3; x += 8 * step) for (let k = 0; k < 3; k++) { block(JOB, x + k * step, y - 2 + k, 1, 1); block(JOB, x + k * step, y + 2 - k, 1, 1); } } }
			// Over the top as well, if it's on a branch that isn't beside where its flag is.
			if (legs.length > 1 || (legs[0] && Math.abs(legs[0][1] - post(j.to)) > 1)) for (const s of crossed(l, j.to)) joins(WAY, s);
		}
		for (const [i, s] of stations.entries()) for (const p of posts[i]!) { const x = across(p), mark = i === here; block(C.k!, x - 2, middle - 23, 4, 46); block(mark ? C.a! : lit.has(s.id) ? C.w! : C.G!, x - 1, middle - (mark ? 26 : 22), 2, mark ? 50 : 44); if (mark) block(C.a!, x - 4, middle - 28, 8, 3); }
		for (const { to: end } of ways) { const b = post(end), side = b > place(count - 1, 0.9) ? 11 : 0, wave = beat ? 1 : 0; block(C.k!, b - 2, middle - 35, 4, 14); block(C.w!, b - 1, middle - 34, 2, 13); block(C.k!, b - side, middle - 35, 11, 9); block(JOB, b + 1 - side, middle - 34, 9, 7); block(C.k!, b + (side ? -10 : 7), middle - 32 + wave, 3, 3); }
		// Home, by the same kettle as on the sign and the map.
		if (house >= 0 && house !== here && !asked) KETTLE.forEach((row, y) => [...row].forEach((c, x) => { if (C[c]) block(C[c], post(house) - Math.floor(row.length / 2) + x, middle + 23 + y, 1, 1); }));

		// Those on the sign that haven't set out are side by side on a siding under the end of the line, or under where the buses take over, out of the way of one that has.
		const yard = lamps.filter((l) => l.parked).sort((a, b) => (number.get(a.id) ?? 9) - (number.get(b.id) ?? 9)), queue = (l: Lamp) => yard.filter((o) => o.direction === l.direction && waits(o) === waits(l)).indexOf(l) * 11 + (waits(l) === house ? 19 : 6);
		for (const l of yard) for (const r of [-3, 3]) block('#3b5a62', post(waits(l)) + (l.direction ? 0 : -queue(l) - 6), middle + 28 + r, queue(l) + 6, 1);
		const plows = state.picks.some((id) => board.board.picks[id]!.does.do === 'plow');
		const grows = (x: number, y: number, big = 1) => { block(C.k!, x - 1, y - 1, 5 * big + 2, 5 * big + 2); block(C.P!, x, y, 5 * big, 5 * big); for (const eye of [1, 3]) block(C.k!, x + eye * big, y + big, big, big); }, hers = game.switchboard.awaited.find((a) => a.mine)?.service, seats = new Map<string, [number, number]>();
		for (const l of lamps.toSorted((a, b) => +ways.some((j) => j.train === a.id) - +ways.some((j) => j.train === b.id) || +!!number.get(a.id) - +!!number.get(b.id))) {
			const x = Math.round(l.parked ? post(waits(l)) + (l.direction ? 1 : -1) * queue(l) : train(l)), y = l.parked ? middle + 28 : lane(l), its = ways.some((j) => j.train === l.id), n = number.get(l.id), a = state.trains[l.id], out = off || state.dark[l.on]! > 0, way = l.direction ? 1 : -1, half = body(l), long = its ? half : l.parked ? 4 : n ? half - 2 : 5, hit = (flash.get(l.id) ?? 0) > 0;
			if (its) block(hit ? C.P! : JOB, x - long - 2, y - 7, long * 2 + 4, 14);
			block(C.k!, x - long - 1, y - 5, long * 2 + 2, 10);
			block(its ? C.w! : n ? '#5d767b' : '#29464e', x - long, y - 4, long * 2, 8);
			if (its || (n && !l.parked)) block(hit ? C.P! : its ? JOB : '#8aa3a8', x + way * long - (way > 0 ? 0 : 2), y - 2, 2, 4);
			if (its) for (const w of n ? [-half + 2, half - 4] : [-half + 2, -2, half - 4]) block(out ? C.k! : C.u!, x + w, y - 2, 3, 3);
			// What any other train's got on its front, once she's picked that.
			if (plows && !its && !l.parked) for (let i = 0; i < 4; i++) block(i ? C.Y! : C.k!, x + way * (long + 1 + i) - (way < 0 ? 1 : 0), y - 4 + i, 1, 9 - i);
			// The number it has on the sign.
			if (n) { block(C.k!, x - 4, y - 5, 9, 11); block(its ? JOB : l.parked ? C.Y! : C.a!, x - 3, y - 4, 7, 9); digits(n, C.k!, x - 1, y - 2); }
			// What's aboard, along the side away from the rail. Hers has it on show the whole time, because there's less of it with every other one that's clean.
			if ((its || l.id === hers) && a) for (let i = 0, all = Math.max(a.now, a.was); i < all; i++) { const bx = (!l.parked ? x - half + 1 : l.direction ? x - 3 : x + 4 - all * 6) + i * 6, by = l.direction || l.parked ? y + 8 : y - 13; if (i === a.now) seats.set(l.id, [bx, by]); if (i < a.now) grows(bx, by - (beat && i % 2 ? 1 : 0)); else { block(C.k!, bx - 1, by - 1, 7, 7); block('#1d3f49', bx, by, 5, 5); } }
		}
		for (const d of drops) {
			// With her train off this board, it comes off the sign, under what hers is worth.
			if (d.held > 0) { const seat = seats.get(d.train); [d.x, d.y] = seat ?? [hung.right - 12, hung.bottom + 2]; if (!seat) d.vy = 0; if ((d.held -= dt) <= 0) { game.switchboard.fell(); burst(d.x + 2, d.y + 2, 8, C.p!, 40); } else if (!calm) d.x += Math.floor(t * 20) % 2; } else { d.left -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 220 * dt; }
			if (d.left > 0.25 || beat || calm) grows(d.x, d.y, d.held > 0 ? 1 : 2);
		}
		drops = drops.filter((d) => d.left > 0);
		for (const [id, left] of flash) flash.set(id, left - dt);
		if ((ended -= dt) <= 0) over = null;
		const fars = new Map(marked.map((l) => [l.id, distances(board.line, l.on, l.at)])), after = (c: Crawler) => marked.find((l) => l.id === c.to) ?? marked[0];
		/** Which end of its stretch it's making for, and the next one past that, on the way to the train it's after. */
		const near = (c: Crawler) => { const [a, b] = board.line[c.on]!, l = after(c), far = l && fars.get(l.id)!; return !l || (c.on === l.on ? c.at <= l.at : far!.get(b)! <= far!.get(a)!) ? 1 : -1; }, beyond = (c: Crawler) => { const end = board.line[c.on]![near(c) > 0 ? 1 : 0], far = fars.get(after(c)?.id ?? ''), most = (i: number) => Math.min(...board.line[i]!.map((s) => far?.get(s) ?? 0)); return board.line.flatMap((s, i) => (i !== c.on && s.includes(end) ? [i] : [])).sort((a, b) => most(a) - most(b))[0] ?? -1; };
		/** The stretches one that's astride a station has hold of, and which side of it each is. Where the line forks there are two on one side. */
		const holdsOn = (node: number) => board.line.flatMap(([a, b], i) => (a === node ? { i, way: 1 } : b === node ? { i, way: -1 } : []));
		for (const c of state.growth) {
			const kind = does(c), out = off || state.dark[c.on]! > 0, sheet = wardrobe.of(c.kind, wears[c.kind]), { frames } = sheet.sheet, walks = 1 + (Math.floor(t * 7 + c.id) % (frames.move4 ? 4 : 2)), toward = near(c), left = (c.back > 0 && !c.over ? -toward : toward) < 0, x = Math.round(place(c.on, c.at));
			const rests = kind === 'dart' && !c.asleep && !c.dart, stands = kind === 'straddle' && c.node !== null, name = c.asleep > 0 ? (frames.asleep ? 'asleep' : 'move1') : c.dart > 0 ? 'rush1' : c.starved > 0 ? 'hurt' : rests ? 'move1' : stands ? 'poised' : `move${walks}`, of = (dim: boolean) => sprites.growth(sheet, [name, `${name}1`].find((n) => frames[n]) ?? 'move1', left, dim ? 'dim' : 'plain'), s = of(c.asleep > 0 || (out && !stands)), top = middle + 5 + s.y + (stands ? 2 : 0);
			// Something's coming up here, and the marks close in until it has.
			if (c.asleep > 0) { const d = 5 + Math.round(Math.min(1, c.asleep / RULES.nap) * 9); for (const s of [-1, 1]) { block(C.P!, x + s * d, middle - 5, 1, 11); block(C.P!, x + s * (d - 1), middle - 5, 1, 1); block(C.P!, x + s * (d - 1), middle + 5, 1, 1); } }
			// One that's lying in what it lives on, water or its own light, and there's less of that all the time.
			const trick = board.board.kinds[c.kind]!.does, dried = rests && trick?.do === 'dart' ? Math.min(1, c.age / trick.lasts) : 0;
			if (rests) { const wide = Math.round(17 * (1 - dried)), [pool, shine] = game.content.enemies[c.kind]?.swims ? [C.u!, C.T!] : ['#5f5a2c', C.Y!]; block(pool, x - wide, middle + 4, wide * 2, 3); block(pool, x - wide + 3, middle + 3, Math.max(0, wide * 2 - 6), 5); block(shine, x - wide + 4, middle + 4, Math.max(0, wide - 5), 1); }
			// The big one takes current from both sides, for as long as there is any.
			if (stands && !c.asleep) for (const { i, way } of holdsOn(c.node!)) if (!state.dark[i]) for (let j = 0; j < 4; j++) block(j % 2 === beat ? C.y! : C.a!, place(i, way > 0 ? 0 : 1) + way * (8 + j * 3), middle - 1 - (j % 2), 2, 2);
			g.drawImage(s.image, x + s.x, top);
			// The color goes out of one that's drying up, from the top down, and out of the side of the big one that has no power.
			const { width: w, height: h } = s.image, gone = (sx: number, sy: number, sw: number, sh: number) => { if (sw > 0 && sh > 0) g.drawImage(of(true).image, sx, sy, sw, sh, x + s.x + sx, top + sy, sw, sh); };
			if (dried) gone(0, 0, w, Math.round(h * dried));
			if (stands && !c.asleep) for (const side of [-1, 1]) { const all = holdsOn(c.node!).filter((o) => o.way === side), each = h / all.length; for (const [n, o] of all.entries()) if (state.dark[o.i]! > 0) gone(side < 0 ? 0 : -s.x, Math.round(n * each), side < 0 ? -s.x : w + s.x, Math.round(each)); }
		}
		turns = turns.filter((c) => (c.left -= dt) > 0);
		for (const { x, left } of turns) { block(C.k!, x - 2, middle - 18 - (0.6 - left) * 8, 4, 10); block(C.w!, x - 1, middle - 17 - (0.6 - left) * 8, 2, 5); block(C.w!, x - 1, middle - 11 - (0.6 - left) * 8, 2, 2); }
		arcs = arcs.filter((a) => (a.left -= dt) > 0);
		for (const { from: [ax, ay], to: [bx, by] } of arcs) { const n = Math.max(3, Math.round(Math.hypot(bx - ax, by - ay) / 4)); for (let i = 0; i <= n; i++) block(i % 2 ? C.w! : C.y!, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n - 4 + ((i * 5 + Math.floor(t * 30)) % 7) - 3, 3, 2); }
		bits = bits.filter((b) => (b.left -= dt) > 0);
		for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 120 * dt; block(b.color, b.x, b.y, 2, 2); }
		counts = counts.filter((c) => (c.left -= dt) > 0);
		for (const { x, n, left } of counts) { const big = Math.min(4, 1 + Math.ceil(n / 2)), y = middle - 14 - big * 3 - (1.1 - left) * 10, a = x - String(n).length * 2 * big; digits(n, C.k!, a + 1, y + 1, big); digits(n, n >= RULES.free ? C.w! : C.y!, a, y, big); }

		/** What she'd best do first, until she's done it: cut under the first handful, and then shut the way in front of one that's nearly there. */
		const awake = state.growth.filter((c) => !c.asleep && !does(c) && !c.back), hint = !job || state.dark.some((d) => d > 0) ? -1 : !state.jobs && !state.row && !caught && !state.hot.some(Boolean) ? state.growth.map((c) => c.on).sort((a, b) => state.growth.filter((c) => c.on === b).length - state.growth.filter((c) => c.on === a).length)[0] ?? -1 : game.tip('turn') && state.jobs < 4 ? awake.map((c) => ({ on: beyond(c), to: near(c) > 0 ? 1 - c.at : c.at })).find(({ on, to }) => to < 0.3 && !state.hot[on] && !state.growth.some((o) => o.on === on))?.on ?? -1 : -1;
		// Whatever's coming turns back from the one that blinks, if it's shut.
		const comes = hint < 0 || state.growth.some((c) => c.on === hint) ? undefined : awake.find((c) => beyond(c) === hint);
		if (comes && !tip) { tip = 'turn'; tipped = 0; }
		if (comes) { const way = board.line[comes.on]![near(comes) > 0 ? 1 : 0] === board.line[hint]![0] ? 1 : -1, a = place(hint, way > 0 ? 0 : 1); BACK.forEach((row, y) => [...row].forEach((on, i) => { if (on === '1') { const px = a - way * (3 + (6 - i) * 2); block(C.k!, px - 1, middle - 21 + y * 2, 4, 4); } })); BACK.forEach((row, y) => [...row].forEach((on, i) => { if (on === '1') block(C.w!, a - way * (3 + (6 - i) * 2), middle - 20 + y * 2, 2, 2); })); }
		// Long enough to read, and gone with the train it was about.
		if (tip && ((tipped += dt) > 4 && (tip === 'turn' ? !comes : !job))) { if (tip === 'rider') game.tipped('rider'); tip = null; }
		// The big one holds on by two at once, so the two switches are joined for as long as it does.
		if (!asked) for (const c of state.growth) if (does(c) === 'straddle' && c.node !== null && !c.asleep && holdsOn(c.node).length > 1) for (const { i } of holdsOn(c.node)) { const end = Math.round(place(i, 0.5)), mid = Math.round(place(c.on, c.at)), way = Math.sign(mid - end), from = Math.min(end, mid), far = Math.abs(end - mid), dead = state.dark[i]! > 0; block(C.k!, from - 1, low - 23, far + 2, 4); block(C.k!, end - 2, low - 23, 4, 9); block(dead ? C.j! : C.y!, from, low - 22, far, 2); block(dead ? C.j! : C.y!, end - 1, low - 22, 2, 7); if (!dead) block(C.w!, mid - way * Math.floor((calm ? 0.5 : (t * 1.5) % 1) * far), low - 22, 2, 2); }
		if (!asked) for (let i = 0; i < count; i++) {
			// Its switch. The lamp's amber when it's ready, and fills back up while it cools. Shutting an empty stretch doesn't take a cut.
			const x = place(i, 0), w = place(i, 1) - x, cx = Math.round(x + w / 2), out = off || state.dark[i]! > 0, hot = state.hot[i]!, holds = state.growth.some((c) => (c.node === null ? c.on === i : board.line[i]!.includes(c.node))), ready = !hot && !off && (state.fuses >= 1 || !holds), thrown = state.waits.includes(i), side = Math.min(8, Math.floor((w - 1) / 2)), hole = side < 6 ? 1 : 2;
			if (its.has(i)) block(JOB, cx - side - 1, low - 16, side * 2 + 2, 26);
			if (hint === i && Math.floor(t * 3) % 2) block(C.y!, cx - side - 2, low - 17, side * 2 + 4, 28);
			block(C.k!, cx - side, low - 15, side * 2, 22);
			block(ready || thrown ? C.Q! : C.j!, cx - side + 1, low - 14, side * 2 - 2, 20);
			// What pressing it does to whatever's lying there: it's off over the next stretch.
			const sets = state.growth.find((c) => c.on === i && does(c) === 'dart' && !c.asleep && !c.dart);
			if (sets && !off) { const way = near(sets); HOP.forEach((row, y) => [...row].forEach((on, j) => { if (on !== '.') block(on === 'k' ? C.k! : C.T!, cx + way * (j - 6) - (way < 0 ? 1 : 0), low - 27 + y, 1, 1); })); }
			block(C.k!, cx - hole, low - 11, hole * 2, 14);
			// One she's pressed too soon is half way down until it can go.
			block(ready || thrown ? C.w! : C.G!, cx - hole * 2, out ? low - 2 : thrown ? low - 7 : low - 11, hole * 4, 4);
			if (hot && !off) { const part = 1 - Math.min(1, hot / (RULES.dark + RULES.cool)); block(C.k!, cx - side + 1, low + 8, side * 2 - 2, 2); block(C.o!, cx - side + 1, low + 8, Math.floor((side * 2 - 2) * part), 2); } else if (!off) block(C.a!, cx - side + 1, low + 8, side * 2 - 2, 2);
			if (keys && at === i) { for (const [a, b, c, d] of [[x, middle - 24, w, 1], [x, middle + 23, w, 1], [x, middle - 24, 1, 48], [x + w - 1, middle - 24, 1, 48]] as const) block(C.w!, a, b, c, d); block(C.w!, cx - side - 1, low - 17, side * 2 + 2, 1); }
		}
		// The cuts she has left, as switches that are up. One on its way back climbs until it is.
		for (let n = 0; n < RULES.most; n++) { const part = Math.min(1, Math.max(0, state.fuses - n)), up = part >= 1, none = (flash.get('spent') ?? 0) > 0, [x, y] = slot(n); block(none ? C.P! : (flash.get('back') ?? 0) > 0 && up ? C.y! : C.k!, x, y, 9, 13); block(up ? C.Q! : '#12333d', x + 1, y + 1, 7, 11); block(C.k!, x + 3, y + 2, 3, 9); block(up ? C.w! : part ? C.o! : C.G!, x + 2, y + 9 - Math.floor(part * 7), 5, 2); }

		if (Math.floor(state.fuses) !== fuses) fuses = Math.floor(state.fuses);
		if (state.dark.some((d, i) => d > 0 !== !!dark[i])) dark = state.dark.map((d) => d > 0);
		// Hers ticks along with the sign.
		const left = job ? Math.max(0, Math.ceil((job.last && game.switchboard.awaited.find((a) => a.mine)?.left) || job.left)) : 0, now = job && { trains: job.trains.filter((t) => !t.in).map((t) => ({ n: number.get(t.train) ?? 0, name: board.numbers[t.train] ?? '', to: job.last ? here : t.to })), left, last: job.last, worth: job.worth }, same = (a: { n: number; name: string; to: number }, b?: typeof a) => a.n === b?.n && a.name === b.name && a.to === b.to;
		if (!now ? goal : goal?.left !== left || goal.last !== now.last || goal.trains.length !== now.trains.length || !now.trains.every((t, i) => same(t, goal!.trains[i]))) goal = now;
		if (state.roads.length !== roads.length || state.roads.some((j, i) => Math.ceil(j.left) !== roads[i]!.left)) roads = state.roads.map((j) => ({ trains: j.trains.map((t) => ({ n: number.get(t.train) ?? 0, to: t.to })), left: Math.ceil(j.left), worth: j.worth }));
	}

	onMount(() => {
		const g = canvas.getContext('2d')!, fit = () => {
			const s = getComputedStyle(page), px = (v: string) => parseFloat(v) || 0, em = px(s.fontSize), left = px(s.paddingLeft) + 14, right = px(s.paddingRight) + 14, top = Math.max(px(s.paddingTop) + 72, sign ? spot(sign).bottom * dot : 0) + em * 1.1, bottom = px(s.paddingBottom) + 6, buttons = 54;
			const width = Math.ceil(page.clientWidth / dot), height = Math.ceil(page.clientHeight / dot), h = Math.floor((page.clientHeight - top - bottom) / dot);
			// Whatever's left over goes above it and between it and the switches, as long as there's room for what it asks under the trains that haven't set out.
			const over = Math.max(0, Math.min(Math.floor((h - 84) / 2), h - 77 - Math.ceil(buttons / dot)));
			box = { x: Math.round(left / dot), y: Math.round(top / dot) + over, w: Math.floor((page.clientWidth - left - right) / dot), h: h - over, width, height };
			Object.assign(canvas, { width, height });
			g.imageSmoothingEnabled = false;
		};
		const looks = new ResizeObserver(fit);
		looks.observe(page);
		let frame = 0, was = performance.now();
		const go = (now: number) => { paint(g, now / 1000, Math.min(0.1, (now - was) / 1000)); was = now; frame = requestAnimationFrame(go); };
		frame = requestAnimationFrame(go);
		return () => { looks.disconnect(); cancelAnimationFrame(frame); };
	});
	const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
	/** About how much room there is between two names, in the page's pixels. */
	const flags = $derived([...new Set(goal ? goal.trains.map((t) => t.to) : roads.flatMap((r) => r.trains.map((t) => t.to)))]);
	const size = (i: number) => stations[i]!.name.length * 6.5, sideOf = (i: number) => (runs.some((run) => run[0] === i) ? 0 : posts[i]![0] === long ? 1 : 0.5), from = (i: number) => post(i) * dot - sideOf(i) * size(i), apart = (i: number, j: number) => Math.max(from(i) - from(j) - size(j), from(j) - from(i) - size(i));
	/** Where the marked train's going, and then the ends of the line, if there's room for them beside it. Where she is, is on the sign. */
	const names = $derived([...flags, ...ENDS].reduce<number[]>((all, i) => (all.some((j) => apart(i, j) < 8) || (i === here && !flags.includes(i)) ? all : [...all, i]), []).map((i) => ({ i, name: stations[i]!.name, x: post(i) * dot, side: ['start', 'middle', 'end'][sideOf(i) * 2] })));
</script>

<div class="page" bind:this={page}>
	<canvas bind:this={canvas} style:width="{box.width * dot}px" style:height="{box.height * dot}px"></canvas>
	{#each names as { i, name, x, side } (i)}<span class={['name', side, flags.includes(i) && 'goal']} style:left="{x}px" style:bottom="calc(100% - {(middle - (flags.includes(i) ? 36 : long > count ? 30 : 26)) * dot}px)">{name}</span>{/each}
	{#if !asked}{#each { length: count }, i}
		<button class="stretch" aria-label="{stations[board.line[i]![0]]!.name} to {stations[board.line[i]![1]]!.name}{dark[i] ? ', dark' : ''}" tabindex="-1" style:left="{aims[i]! * dot}px" style:width="{under[i]! * dot}px" style:top="{(middle - 26) * dot}px" onpointerdown={(e) => { e.preventDefault(); keys = false; at = i; press(i); }} onclick={(e) => { if (!e.detail) press(i); }}></button>
	{/each}{/if}
	<div class={['top', posts[here]![0]! * 2 > long && 'turned']}>
		<button class="close" onclick={() => game.switchboard.putDown()}>Close</button>
		<div class="sign" bind:this={sign}>
			<p class="where"><b>{stations[here]!.name}</b><span>{game.trains.source}</span></p>
			{#if game.closed}<p>Last train gone.{game.first ? ` First train ${game.first}` : ''}</p>{/if}
			{#each game.switchboard.awaited as a (a.service)}
				<button class={['train', a.mine && 'mine', a.mine && game.switchboard.warned && !game.switchboard.result && 'soon']} aria-pressed={a.mine} onclick={() => game.switchboard.awaits(a.service)}><i class={['n', goal?.trains.some((t) => t.n === a.n) && 'now']}>{a.n}</i><span class="to"><i class={{ way: true, right: a.direction }}></i>{a.to}{#if a.homeward}<Dots rows={KETTLE.slice(0, 11)} label="Toward home" />{/if}</span><span>{a.when}</span><small class={{ all: a.prize }}>{(a.prize ?? (a.mine && game.switchboard.result ? null : a.worth))?.mark}</small></button>
			{/each}
		</div>
		<div class={['job', !goal && how, !goal && !how && (asks || !asked) && 'none']}>
			{#if goal}
				<p>{one ? keepClean({ ...one, last: goal.last }) : 'Keep both trains clean'}</p>
				<p class="big">{#if one}<b>{stations[one.to]!.name}</b>{/if}<span class={{ nearly: goal.last && goal.left <= 10 }}>{clock(goal.left)}</span></p>
				<p class={{ tip }}>{tip ? game.tip(tip) : earns}</p>
			{:else if game.switchboard.result}<p class="big"><b>{stations[here]!.name}</b><span class="nearly">{clock(0)}</span></p>
			{:else if how}<p class="big"><b>{how === 'kept' ? 'Clean' : 'Not clean'}</b></p>{#if game.news}<p>{game.news}</p>{/if}
			{:else if asked && !asks}<p class="big"><b>{game.switchboard.choices.length > 2 ? 'Leave one out' : 'Pick one'}</b></p>{/if}
		</div>
		<div class="right">
			<div class="fuses" bind:this={slots} role="img" aria-label="{fuses} of {RULES.most} ready" style:width="{RULES.most * LEFT * dot}px" style:height="{13 * dot}px"></div>
			{#if game.switchboard.marks}<div class={['cards', game.switchboard.marks.won && 'won']} role="img" aria-label="{game.switchboard.marks.on} of {game.switchboard.marks.of}">{#each { length: game.switchboard.marks.of }, i}<span class="card" style:width="{12 * dot}px" style:height="{8 * dot}px"><Dots rows={CARD} paint={i < game.switchboard.marks.on ? {} : EMPTY} /></span>{/each}</div>{/if}
			<p class={['row', over]}><b>{game.switchboard.clean.now}</b> in a row</p>
			{#if game.switchboard.clean.best}<p class="row">Best {game.switchboard.clean.best}</p>{/if}
		</div>
	</div>
	{#if game.switchboard.result}
		<div class={['result', !game.switchboard.result.clean && 'not']} role="status"><p>{game.switchboard.result.clean ? 'Clean' : 'Not clean'}</p>{#if game.switchboard.result.says}<span>{game.switchboard.result.says}</span>{/if}{#if game.news}<span>{game.news}</span>{/if}</div>
	{:else if asked}
		<div class="picks">{#if asks}{#each game.switchboard.asking as a, i (`${a.way} ${a.by}`)}<button class={['pick', 'bound', keys && which === i && 'at']} onclick={() => take(i)}><i class={{ way: true, right: a.way }}></i><b>{a.to}</b><span>{a.when}</span></button>{/each}{:else}{#each game.switchboard.choices as c, i (c.name)}<button class={['pick', keys && which === i && 'at']} onclick={() => take(i)}><b>{c.name}</b><span>{c.text}</span></button>{:else}{#each roads as r, i (i)}<button class={['pick', keys && which === i && 'at']} onclick={() => take(i)}><b class="road">{r.trains.length > 1 ? 'Both trains' : `${r.trains[0]!.n ? `Train ${r.trains[0]!.n}` : 'Train'} to ${stations[r.trains[0]!.to]!.name}`}<i>{clock(r.left)}</i></b><span>Counts as {r.worth}.</span></button>{/each}{/each}{/if}</div>
	{/if}
</div>

<style>
	.page{position:absolute;inset:0;overflow:hidden;background:#06222a;padding:var(--top) var(--right) var(--bottom) var(--left);touch-action:none}
	canvas{position:absolute;left:0;top:0;image-rendering:pixelated}
	.stretch{position:absolute;bottom:0;touch-action:none}
	.top{position:absolute;left:calc(var(--left) + 8px);right:calc(var(--right) + 8px);top:calc(var(--top) + 5px);display:flex;gap:9px;align-items:flex-start}
	.close{background:#174854;box-shadow:inset 0 -3px 0 #0a2a32;padding:0 .6em;font-weight:700;height:44px;flex:none}
	.sign{flex:none;width:15.2em;background:#0b0d0c;border:2px solid #2b3a3a;padding:1px 4px 2px;color:var(--amber);font-size:max(13px,.9em);line-height:1.2;font-variant-numeric:tabular-nums;white-space:nowrap}
	.where{display:flex;justify-content:space-between;align-items:baseline;gap:.6em}
	.where b{font-weight:700}
	.where span{color:#8a9a94;font-size:max(11px,.82em);font-weight:500}
	.train{display:grid;grid-template-columns:auto 1fr auto 2.6em;gap:0 .45em;align-items:center;width:100%;text-align:left;color:#c08a35;line-height:16px;touch-action:manipulation}
	.n{font-style:normal;font-weight:700;font-size:12px;line-height:14px;width:13px;text-align:center;background:var(--amber);color:var(--ink)}
	.n.now{background:#5fe08c}
	.to{display:flex;align-items:center;gap:.35em}
	.way{flex:none;width:.45em;height:.7em;background:currentColor;clip-path:polygon(100% 0,100% 100%,0 50%)}
	.way.right{clip-path:polygon(0 0,100% 50%,0 100%)}
	.train small{font-size:max(11px,.8em);text-align:right;color:#6e7b77}
	.train .all{color:var(--tile)}
	.mine{color:#ffd58a;background:#2a2413}
	.soon{animation:soon 1s steps(2,jump-none) infinite}
	.soon small{animation:mark 1s steps(2,jump-none) infinite}
	@keyframes soon{to{background:var(--amber);color:var(--ink)}}
	@keyframes mark{to{color:var(--ink)}}
	.job{flex:1;min-height:44px;border-left:5px solid #5fe08c;padding:0 0 0 .55em;line-height:1.2;color:#bfe9cd}
	.job p{white-space:nowrap}
	.job .big{display:flex;gap:.5em;align-items:baseline;font-size:1.2em;color:#5fe08c;font-variant-numeric:tabular-nums;white-space:normal;line-height:1.05}
	.big span{font-weight:700;color:var(--tile)}
	/* The last ten seconds of the wait. */
	.nearly{font-size:1.7em;line-height:.8}
	.job .tip{color:var(--amber);white-space:normal;text-wrap:balance}
	.none{border-color:transparent}
	.missed{border-color:var(--coral)}
	.missed .big{color:var(--coral)}
	.right{flex:none;text-align:right;line-height:1.15}
	.fuses{margin-left:auto}
	.cards{display:flex;justify-content:flex-end;gap:2px;margin:3px 0 1px}
	.card :global(svg){display:block;width:100%;height:100%}
	.won{animation:won .3s steps(2,jump-none) 6 alternate}
	@keyframes won{to{transform:translateY(-3px);filter:brightness(1.5)}}
	.row{color:#8fb3b0;font-size:max(12px,.85em);white-space:nowrap}
	.row b{color:var(--tile)}
	.row.kept b{color:var(--ink);background:#5fe08c;padding:0 .35em}
	.row.missed b{color:var(--ink);background:var(--coral);padding:0 .35em}
	/* On the far half of the line the sign goes on that side too, to be over her station. */
	.turned .job{order:1}
	.turned .sign{order:2}
	.turned .right{order:3}
	.name{position:absolute;font-weight:600;line-height:1;white-space:nowrap;color:#6c908f;font-size:max(12px,.8em)}
	.middle{transform:translateX(-50%)}
	.end{transform:translateX(-100%)}
	.goal{color:#5fe08c;font-weight:700;font-size:max(13px,.9em);background:#06222a;padding:0 .2em}
	.picks{position:absolute;left:calc(var(--left) + 8px);right:calc(var(--right) + 8px);bottom:calc(var(--bottom) + 6px);display:flex;gap:10px;justify-content:center}
	.pick{flex:1;max-width:19em;min-height:52px;padding:.35em .8em;background:#174854;box-shadow:inset 0 -3px 0 #0a2a32;display:grid;gap:.1em;text-align:left;align-content:center;line-height:1.2}
	.pick b{color:var(--amber)}
	/* Which way she's going, on the side that is on the board. */
	.bound{display:flex;align-items:center;gap:.5em;min-height:clamp(52px,15vh,58px);max-width:22em;font-variant-numeric:tabular-nums}
	.bound b{font-size:1.5em;line-height:1.05;flex:1}
	.bound .way{color:var(--amber);font-size:1.3em}
	.pick .road{color:#5fe08c;display:flex;justify-content:space-between}
	.road i{font-style:normal;color:var(--tile);font-variant-numeric:tabular-nums}
	.at{outline:3px solid var(--tile)}
	.result{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--bottom) + 10px);min-width:16em;padding:.3em 1.4em .55em;display:grid;justify-items:center;background:#5fe08c;color:var(--ink);font-weight:600;line-height:1.25;white-space:nowrap}
	.result p{font:700 2.1em/1.05 "Pixelify Sans",sans-serif}
	.not{background:var(--coral)}
	@media (prefers-reduced-motion:reduce){.won{animation:none}.soon,.soon small{animation:none;background:var(--amber);color:var(--ink)}}
</style>
