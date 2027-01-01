import { amount, fields, list, maybe, number, word } from '../../content/shape.ts';
import { afoot, body, FLAT } from '../boss.ts';
import type { FightContent, Room } from '../content.ts';
import { spawn } from '../growth.ts';
import { clamp, frozen, hit, hurt, noise, say } from '../hits.ts';
import type { Always, Help } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/** The customer, once it's up. */
const boss = (s: Sim): Growth | undefined => (afoot(s) ? body(s.fight) : undefined);
/**
 * The customer: four of them on each other's shoulders in one long coat. Nothing she fires gets through the coat. There are floor polishers about, and each
 * goes up and down its own row: started, it runs to the other end and stops there, pointing back. One that takes the bottom one's feet away brings the whole stack
 * down in a heap and comes back to where it was. The fall does most of the harm, and while it's in a heap is when she can do the rest. Its health is in four parts, and each is a price. At the end of one it's marked down: there's one fewer in the coat, and it
 * goes about things another way. Which growth it is, is the place's boss. The last of its stages is the last price.
 */
export interface Shops { do: 'shops'; /** What the button says. */ button: string; /** Each polisher: where it stops at the left and at the right, its row, and the way it points to start with. */ polishers: [left: number, right: number, y: number, way: number][]; /** How much of its health is left at the end of each price but the last. */ prices: [number, number, number]; /** What runs off each time there's one fewer. */ leaves: string; /** What each of these sounds like: it comes down, it's marked down, its feet go, it pulls its coat, it lines up to run, and does, it goes round, it knocks a polisher back, one gets it, and one's started. */ sounds?: Partial<Record<'falls' | 'marked' | 'trips' | 'pulls' | 'aims' | 'runs' | 'spins' | 'bats' | 'bumps' | 'starts', string>> }

/** What's about to hurt her, or is. `left` is the seconds until it does, and less than nothing is how long it has been. */
export type Danger =
	/** The bag comes down there, or a hand. With `drags` it's pulled back along the floor to it afterwards. */
	| { do: 'slam' | 'slap'; x: number; y: number; reach: number; left: number; of: number; drags?: boolean }
	/** The bag on its way back along the floor, from there to there. `been` is how far it's got. */
	| { do: 'drag'; x: number; y: number; toX: number; toY: number; been: number; left: number; of: number }
	/** The bag goes round and round it, this far out. */
	| { do: 'whirl'; near: number; far: number; lasts: number; left: number; of: number }
	/** It runs from one end of the room to the other. Until `sure` it's still lining up with her. */
	| { do: 'run'; way: number; sure: boolean; left: number; of: number }
	/** It pulls its coat out from under her. */
	| { do: 'yank'; left: number; of: number }
	/** It gets up, or puts its foot down. */
	| { do: 'up' | 'stomp'; x: number; y: number; wide: number; deep: number; left: number; of: number };
/** Where a polisher is, the way it points, and how long until it goes, or how far it's gone. */
export interface Polisher extends At { way: number; ends: [left: number, right: number]; is: 'dead' | 'starts' | 'runs'; left: number; hit: number[]; /** On its way home from whatever it ran into. */ back: boolean; /** Whether it's been into this heap. */ been: boolean }
export interface Shopping extends At {
	/** `walks` between its turns, `turns` in the middle of one, `dizzy` after going round and round, `wobbles` and then it's `down` in a heap, `marked` while there's one fewer, and then it `rises`. */
	is: 'asleep' | 'walks' | 'turns' | 'dizzy' | 'wobbles' | 'down' | 'marked' | 'rises' | 'gone';
	left: number;
	/** How many quarters are off. */
	price: number;
	/** Which of its turns it's on, how far into it, and how many parts of that it's started. */
	turn: number; since: number; done: number;
	dangers: Danger[]; polishers: Polisher[];
	/** The middle of the coat on the floor, once there's only one of them, how long she's been on it, and how long until it minds again. */
	coat: At; on: number; minds: number;
	/** The way it's facing or going, and whether it tripped over its own coat and so won't be down for long. */
	way: number; tripped: boolean;
	/** Whether the last thing it did was put its feet down. */
	stomped: boolean;
	/** How much health it has until something can get at it again. */
	from: number;
	/** How many times it's come down at this price. */
	falls: number;
	/** Which polisher she was last beside, and how much longer she can still start it. */
	by: number; grace: number;
	/** Whether what fell out of the coat is still about, so there's something to shoot at. */
	loose: boolean;
}
export type Doing = Always<Shops, Shopping>;

export const shape = { button: word, polishers: list(list(number, 4), 1), prices: list(amount, 3), leaves: word, sounds: maybe(fields<NonNullable<Shops['sounds']>>({ falls: maybe(word), marked: maybe(word), trips: maybe(word), pulls: maybe(word), aims: maybe(word), runs: maybe(word), spins: maybe(word), bats: maybe(word), bumps: maybe(word), starts: maybe(word) })) };
export const wrong = (c: FightContent, { polishers, leaves }: Shops, r: Room | null): string[] => [...(!r ? ['polishers go in a room, and not along a stretch of line.'] : polishers.flatMap(([left, right, y]) => (left < WALL + 20 || right > r.width - WALL - 20 || left >= right || y < r.top + 6 || y > r.bottom - 4 ? [`its polisher from ${left} to ${right} at ${y} isn't on the floor.`] : []))), ...(c.enemies[leaves] ? [] : [`there's no enemy called "${leaves}".`])];

/** How long a polisher takes to get going, how fast it goes, how near she has to be to start it, and how much longer she can after she's gone by. Somebody that's `on` another means that one straight away. */
export const POLISHER = { starts: 0.8, speed: 185, near: 34, grace: 0.35, on: 14, hurts: 6, wide: 20, deep: 12 };
/** For each price: how fast it walks, what she can't walk into, how far to either side and up and down a polisher gets it, which is as far as the coat looks to go, how long it's down, how long it waits between turns, and how near it comes to her. */
export const PRICES = [
	{ pace: 30, body: { x: 84, y: 13 }, feet: { x: 90, y: 30 }, heap: 6.5, rest: 0.6, keeps: 140 },
	{ pace: 46, body: { x: 88, y: 13 }, feet: { x: 92, y: 30 }, heap: 6.2, rest: 0.5, keeps: 120 },
	{ pace: 54, body: { x: 74, y: 12 }, feet: { x: 78, y: 28 }, heap: 6, rest: 0.8, keeps: 130 },
	{ pace: 96, body: { x: 15, y: 8 }, feet: { x: 24, y: 18 }, heap: 6, rest: 1.5, keeps: 46 }
] as const;
/** Half the width and half the depth of the coat on the floor, once there's only one of them in it, and how far behind it that trails. */
export const COAT = { x: 124, y: 34, trails: 46, minds: 0.35, again: 6, warns: 0.9, trips: 1.5 };
/** How long until the heap pulls itself together, and how much of the floor round it isn't safe when it does. It isn't steady on its feet until it's done swinging. */
export const RISES = { warns: 1.1, wide: 92, deep: 44 };
/** How far the heap goes, for a polisher. */
const HEAP = { x: 104, y: 32 };
/** How much of a price a fall takes off, one where it only trips over its coat, and a polisher going into the heap. None of them finishes a price: a fall always leaves the first of these for her to do, and anything else the second. From the third fall on it's the last of these. */
export const WORTH = { falls: 0.42, trips: 0.2, bumps: 0.1, leaves: [0.25, 0.3, 0.18] };
/** How long before its next go the last of them stops puffing and comes after her, how long it's dizzy and then finds its feet, how long it wobbles, how long it takes to be marked down, and how long what's landed lies there. */
const PUFFS = 0.35, DIZZY = 2.2, STEADIES = 0.5, WOBBLES = 0.5, MARKED = 1.5, LIES = 0.3;
/** The farthest the bag reaches, how wide a strip it's dragged along, how fast, and how fast it goes when it runs, with how much of it is in front of its middle and how deep the strip is. */
export const BAG = { far: 236, deep: 15, speed: 250 }, RUN = { speed: 390, long: 50, deep: 21, sure: 0.65 };

/** One thing it does in a turn: how many seconds in, and how long she's warned. `ahead` is for where she's going to be by then. */
type Does = { at: number; do: 'slam'; warns: number; reach: number; ahead?: number; drags?: boolean } | { at: number; do: 'slap'; warns: number; reach: number; ahead?: number } | { at: number; do: 'whirl'; warns: number; lasts: number } | { at: number; do: 'run'; warns: number };
/** What it does at each price, one after another and then round again. */
const TURNS: readonly (readonly Does[])[][] = [
	// All of them: slow, and there's nowhere the bag doesn't reach.
	[
		[{ at: 0, do: 'slam', warns: 1.15, reach: 38 }, { at: 1.15, do: 'slam', warns: 1.1, reach: 38, ahead: 0.4 }],
		[{ at: 0, do: 'slam', warns: 1.1, reach: 38, drags: true }, { at: 1.8, do: 'slam', warns: 1.1, reach: 38 }],
		[{ at: 0, do: 'slam', warns: 1.1, reach: 38, ahead: 0.4 }, { at: 0.85, do: 'slam', warns: 1.1, reach: 38 }, { at: 1.7, do: 'slam', warns: 1.1, reach: 38, drags: true }]
	],
	// Three: round and round, and then it's dizzy.
	[
		[{ at: 0, do: 'slam', warns: 0.85, reach: 36 }, { at: 0.8, do: 'whirl', warns: 1.1, lasts: 2.6 }],
		[{ at: 0, do: 'slam', warns: 0.85, reach: 36, ahead: 0.5 }, { at: 0.6, do: 'slam', warns: 0.85, reach: 36, drags: true }, { at: 2.2, do: 'whirl', warns: 1.1, lasts: 2.8 }]
	],
	// Two: it runs at her.
	[
		[{ at: 0, do: 'run', warns: 1.1 }, { at: 0.4, do: 'run', warns: 1 }, { at: 0.4, do: 'run', warns: 0.95 }],
		[{ at: 0, do: 'slam', warns: 0.9, reach: 34 }, { at: 0.6, do: 'slam', warns: 0.9, reach: 34, ahead: 0.4 }, { at: 1.3, do: 'run', warns: 1 }, { at: 0.4, do: 'run', warns: 0.95 }]
	],
	// One, and it's furious. It wears itself out, though, and stands there puffing for a moment after each go.
	[
		[{ at: 0, do: 'slap', warns: 0.9, reach: 24 }, { at: 0.55, do: 'slap', warns: 0.9, reach: 24, ahead: 0.35 }, { at: 1.1, do: 'slap', warns: 0.9, reach: 24 }],
		[{ at: 0, do: 'slap', warns: 0.9, reach: 24, ahead: 0.35 }, { at: 0.75, do: 'slap', warns: 1.05, reach: 38 }]
	]
];
/** What it does at each price on its way up. */
const UPS: readonly (readonly Does[])[] = [
	[{ at: 0.6, do: 'slam', warns: 1.1, reach: 38 }, { at: 1.6, do: 'slam', warns: 1.1, reach: 38, drags: true }],
	[{ at: 0.5, do: 'slam', warns: 0.95, reach: 38 }, { at: 1.2, do: 'slam', warns: 0.95, reach: 38, ahead: 0.5 }, { at: 1.9, do: 'whirl', warns: 1.1, lasts: 2.6 }],
	[{ at: 0.5, do: 'slam', warns: 0.95, reach: 36 }, { at: 1.2, do: 'slam', warns: 0.95, reach: 36, ahead: 0.5 }, { at: 1.7, do: 'run', warns: 1.1 }, { at: 0.3, do: 'run', warns: 1 }],
	[{ at: 0.6, do: 'slap', warns: 0.9, reach: 26 }, { at: 1.15, do: 'slap', warns: 0.9, reach: 26, ahead: 0.35 }, { at: 1.9, do: 'slap', warns: 1, reach: 38 }]
];
const LAST = PRICES.length - 1;

export const begins = ({ polishers }: Shops): Shopping => ({
	x: 0, y: 0, is: 'asleep', left: 0, price: 0, turn: 0, since: 0, done: 0, dangers: [], polishers: polishers.map(([left, right, y, way]) => ({ x: way > 0 ? left : right, y, way, ends: [left, right], is: 'dead', left: 0, hit: [], back: false, been: false })),
	coat: { x: 0, y: 0 }, on: 0, minds: 0, way: -1, tripped: false, stomped: false, from: 0, falls: 0, by: -1, grace: 0, loose: false
});

/** Whether it's on its feet, so nothing gets through the coat. */
export const upright = ({ is }: Pick<Shopping, 'is'>): boolean => is === 'walks' || is === 'turns' || is === 'dizzy' || is === 'rises' || is === 'marked';
/** Whether its feet can be taken away. It's got to be standing on them, or running. */
const stands = (now: Shopping) => now.is === 'walks' || now.is === 'turns' || now.is === 'dizzy' || (now.is === 'rises' && !!running(now));
const within = (o: At, { x, y }: { x: number; y: number }, at: At): boolean => Math.hypot((at.x - o.x) / x, (at.y - o.y) / y) < 1;
/** Whether somebody's on the coat that's on the floor. */
export const onCoat = (now: Shopping, at: At): boolean => now.price === LAST && within(now.coat, COAT, at);
const whirling = ({ dangers }: Shopping) => dangers.find((d) => d.do === 'whirl' && d.left <= 0) as Extract<Danger, { do: 'whirl' }> | undefined;
const running = ({ dangers }: Shopping) => dangers.find((d) => d.do === 'run') as Extract<Danger, { do: 'run' }> | undefined;
/** How far out from it somewhere is, the way the floor's seen. */
const out = (o: At, at: At) => Math.hypot(at.x - o.x, (at.y - o.y) / FLAT);
/** What the room has that does all this. */
const its = ({ fight }: Sim): Shops => fight.does.find((h): h is Doing => h.part.do === 'shops')!.part;
const sounds = (s: Sim, what: keyof NonNullable<Shops['sounds']>, at: At): void => noise(s, its(s).sounds?.[what], at);
/** How much health is the end of a price. Before the first, that's all of it, and the last ends with none. */
const floor = (s: Sim, e: Growth, price: number): number => e.full * (price < 0 ? 1 : its(s).prices[price] ?? 0);

/** What a polisher runs into, this moment: its feet, its coat once that's on the floor, or the heap. */
function wide(now: Shopping, y: number): { x: number; wide: number } | null {
	const heap = now.is === 'down', { feet } = PRICES[now.price]!, box = heap ? HEAP : feet, low = now.price === LAST && !heap ? 1 - ((y - now.coat.y) / COAT.y) ** 2 : 0;
	if (low > 0) return { x: now.coat.x, wide: COAT.x * Math.sqrt(low) };
	return Math.abs(y - now.y) > box.y ? null : { x: now.x, wide: box.x };
}
/** What a polisher would do from where it is, if it went now: how long until it meets what it's for, or Infinity if that isn't in its way. */
export function meets(now: Shopping, { x, y, way }: Pick<Polisher, 'x' | 'y' | 'way'>): number {
	const it = wide(now, y), off = it ? (it.x - x) * way : 0;
	return !it || off < -it.wide ? Infinity : Math.max(0, off - it.wide) / POLISHER.speed;
}

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, p = fight.player, e = boss(s);
	if (!frozen(fight)) for (const o of now.polishers) rolls(s, now, o, dt);
	beside(now, p, dt);
	if (now.is === 'gone') return;
	if (!e) {
		if (now.is !== 'asleep') { Object.assign(now, { is: 'gone', dangers: [] }); return; }
		// Until it's up it's a rack, and there's no walking through one.
		if (fight.boss) Object.assign(now, { x: fight.boss.x, y: fight.boss.y });
		return;
	}
	if (now.is === 'asleep') Object.assign(now, { is: 'walks', left: 0.9, from: e.health, x: e.x, y: e.y, coat: { x: e.x, y: e.y } });
	now.loose = fight.growth.some((o) => o !== e && o.health > 0);
	// Whatever she left on it only works while something can get at it, and it takes a heap to get to the end of a price. That's so while everything's stopped as well.
	const end = floor(s, e, now.price), open = now.is === 'down' || now.is === 'dizzy';
	if (!open) { e.rusting = 0; delete e.soaked; }
	e.health = Math.max(e.health, now.is === 'down' ? end : open ? Math.min(now.from, leaves(s, e, now)) : now.from);
	if (open) now.from = Math.min(now.from, e.health);
	if (fight.over || frozen(fight)) { if (fight.over) now.dangers = []; return; }
	const was = { y: now.y, coat: now.coat.y }, coming = now.polishers.filter((o) => o.is !== 'dead' && !o.back && meets(now, o) < Infinity);
	now.left -= dt;
	for (const d of [...now.dangers]) lands(s, now, d, dt);
	if (stands(now) && now.is !== 'rises') moves(s, now, dt);
	if (now.is === 'wobbles') {
		if (now.left <= 0) { Object.assign(now, { is: 'down', left: now.tripped ? COAT.trips : PRICES[now.price]!.heap }); say(s, { type: 'land', x: now.x, y: now.y, size: 60 }); sounds(s, 'falls', now); now.falls++; takes(s, now, e, now.tripped ? WORTH.trips : WORTH.falls); looses(s); }
	} else if (now.is === 'down') {
		if (end && e.health <= end) markdown(s, part, now, e);
		else if (now.left <= 0) rises(now, e);
	} else if (now.is === 'marked') { if (now.left <= 0) rises(now, e); }
	else if (now.is === 'rises') {
		// It's swinging before it's all the way up, so there's always something to get out of the way of before it can be brought down again.
		const all = UPS[now.price]!, run = running(now), to = fight.bait ?? fight.player;
		acts(s, now, all, to, dt);
		if (run) charges(s, now, run, to, dt);
		else if (whirling(now)) { now.x += clamp(to.x - now.x, -56 * dt, 56 * dt); now.y += clamp(to.y - now.y, -40 * dt, 40 * dt); now.x = clamp(now.x, WALL + 64, fight.width - WALL - 64); now.y = clamp(now.y, fight.top + 10, fight.bottom - 8); }
		if (now.done >= all.length && now.left <= 0 && !now.dangers.some((d) => d.left > 0 || d.do === 'whirl' || d.do === 'drag' || d.do === 'run')) Object.assign(now, { is: 'walks', left: now.price === LAST ? PRICES[LAST]!.rest : 0.4 });
	}
	// It never steps out of the way of one that was going to get it, up or down the room.
	if ((stands(now) || now.is === 'rises') && coming.some((o) => !wide(now, o.y))) { now.y = was.y; now.coat.y = was.coat; }
	Object.assign(e, { x: now.x, y: now.y });
	if (fight.boss) Object.assign(fight.boss, { x: now.x, y: now.y });
	if (stands(now) || (now.is === 'rises' && now.left <= 0)) clears(s, now, dt);
}

/** The least that's left of a price before she's done her part of it. */
const leaves = (s: Sim, e: Growth, { price, falls }: Shopping, falling = false): number => { const end = floor(s, e, price); return end + (floor(s, e, price - 1) - end) * WORTH.leaves[falls > 2 ? 2 : falling ? 0 : 1]!; };
/** The fall itself does that much of a price, or a polisher into the heap. */
function takes(s: Sim, now: Shopping, e: Growth, share: number): void {
	const all = floor(s, e, now.price - 1) - floor(s, e, now.price), much = Math.min(all * share, e.health - leaves(s, e, now, share !== WORTH.bumps));
	if (much > 0) hit(s, e, much / HEAPED, { place: true });
}
/** One fewer in the coat. */
function markdown(s: Sim, part: Shops, now: Shopping, e: Growth): void {
	const { fight } = s;
	Object.assign(now, { is: 'marked', left: MARKED, from: e.health, price: now.price + 1, falls: 0, turn: -1, dangers: [], coat: { x: now.x, y: now.y }, on: 0, minds: 1 });
	const { behavior: b } = s.content.enemies[e.kind]!;
	if (fight.boss && b.do === 'boss') fight.boss.stage = b.stages.filter(({ from }) => e.health <= from * e.full + 0.01).length - 1;
	fight.pause = 0.15;
	const way = now.x < fight.width / 2 ? 1 : -1;
	spawn(s, part.leaves, clamp(now.x + way * 70, WALL + 8, fight.width - WALL - 8), clamp(now.y + 6, fight.top + 8, fight.bottom - 4), { stun: 1.1 });
	now.loose = true;
	// Each one gives her something back.
	for (const far of [30, 60]) fight.hearts.push({ x: clamp(now.x - way * far, WALL, fight.width - WALL), y: clamp(now.y + 16, fight.top + 6, fight.bottom - 4), left: 14 });
	say(s, { type: 'drink', x: e.x, y: e.y });
	sounds(s, 'marked', now);
}
/** It pulls itself together. Anybody standing in the middle of that gets knocked out of it. */
function rises(now: Shopping, { health }: Growth): void {
	Object.assign(now, { is: 'rises', left: RISES.warns, from: health, tripped: false, turn: now.turn + 1, since: 0, done: 0 });
	now.dangers = [{ do: 'up', x: now.x, y: now.y, wide: RISES.wide, deep: RISES.deep, left: RISES.warns, of: RISES.warns }];
}
/** If she's already standing there wound up when it comes down, that goes off now. */
function looses({ fight: { player: p } }: Sim): void { if (p.still > 0 && p.charge > 0 && p.dashing <= 0) Object.assign(p, { still: 0, moved: 1 }); }
/** Its feet go from under it. */
function topples(s: Sim, now: Shopping, tripped = false): void {
	Object.assign(now, { is: 'wobbles', left: WOBBLES, dangers: [], tripped, since: 0, done: 0, on: 0, minds: COAT.again });
	for (const o of now.polishers) o.been = false;
	s.fight.pause = 0.12;
	sounds(s, 'trips', now);
}

/** Each thing in a turn, when it's time for it. */
function acts(s: Sim, now: Shopping, all: readonly Does[], to: At, dt: number): void {
	// One run at a time. The next is counted from when that's over.
	if (!running(now)) now.since += dt;
	while (now.done < all.length && !running(now) && all[now.done]!.at <= now.since) { const next = all[now.done++]!; starts(s, now, next, to); if (next.do === 'run') now.since = 0; }
}
/** It lines up with her, and then it's off to the other end of the room. */
function charges(s: Sim, now: Shopping, run: Extract<Danger, { do: 'run' }>, to: At, dt: number): void {
	const { fight } = s, d = PRICES[now.price]!.body.x - 24;
	if (run.left > 0) {
		if (!run.sure) { run.way = to.x < now.x ? -1 : 1; if (run.left <= RUN.sure) run.sure = true; }
		now.way = run.way;
		if (!run.sure) now.y = clamp(now.y + clamp(to.y - now.y, -110 * dt, 110 * dt), fight.top + 10, fight.bottom - 8);
		return;
	}
	now.x += run.way * RUN.speed * dt;
	if (now.x >= WALL + d && now.x <= fight.width - WALL - d) return;
	now.x = clamp(now.x, WALL + d, fight.width - WALL - d);
	now.dangers = now.dangers.filter((o) => o !== run);
	say(s, { type: 'land', x: now.x + run.way * 30, y: now.y, size: 20 });
}
/** What it's up to between one danger and the next, and where it goes. */
function moves(s: Sim, now: Shopping, dt: number): void {
	const { fight } = s, p = fight.player, to = fight.bait ?? p, { pace, rest, keeps } = PRICES[now.price]!, run = running(now);
	now.minds -= dt;
	if (now.price === LAST) {
		now.on = onCoat(now, p) ? now.on + dt : 0;
		if (now.on > COAT.minds && now.minds <= 0 && p.dashing <= 0) {
			// It drops everything else for that.
			Object.assign(now, { is: 'turns', minds: COAT.again, done: 99, dangers: [...now.dangers.filter((d) => d.left <= 0), { do: 'yank', left: COAT.warns, of: COAT.warns }] });
			sounds(s, 'pulls', now);
		}
	}
	if (now.is === 'dizzy') { if (now.left <= 0) Object.assign(now, { is: 'walks', left: STEADIES }); return; }
	const turns = TURNS[now.price]!, turn = turns[((now.turn % turns.length) + turns.length) % turns.length]!;
	if (now.is === 'walks' && now.left <= 0) { Object.assign(now, { is: 'turns', since: 0, done: close(s, now) ? 99 : 0 }); }
	if (now.is === 'turns') {
		acts(s, now, turn, to, dt);
		if (now.done >= turn.length && now.dangers.every((d) => d.left <= 0 && d.do !== 'drag' && d.do !== 'whirl' && d.do !== 'run')) { Object.assign(now, { is: 'walks', left: now.stomped ? 0.1 : rest, turn: now.turn + (now.stomped ? 0 : 1) }); }
	}
	if (now.dangers.some((d) => d.do === 'yank')) return;
	if (run) charges(s, now, run, to, dt);
	else {
		// It keeps still to bring the bag down, but for when it's going round and round.
		const still = now.dangers.some((d) => (d.do === 'slam' || d.do === 'stomp') && d.left > 0 && d.left < 0.55) || now.dangers.some((d) => d.do === 'drag'), x = to.x - now.x, y = to.y - now.y, far = Math.hypot(x, y), near = whirling(now) ? 20 : keeps;
		const fast = (still || (now.price === LAST && now.is === 'walks' && now.left > PUFFS) ? 0 : whirling(now) ? 56 : pace * (far > BAG.far && now.price < LAST ? 1.7 : 1)) * (now.price === LAST && now.dangers.some((d) => d.left > 0) ? 0.35 : 1);
		if (Math.abs(x) > near) now.x += Math.sign(x) * Math.min(Math.abs(x) - near, fast * dt);
		if (Math.abs(y) > 2) now.y += Math.sign(y) * Math.min(Math.abs(y), fast * 0.7 * dt);
		if (Math.abs(x) > 6) now.way = Math.sign(x);
	}
	const edge = now.price === LAST ? 24 : PRICES[now.price]!.body.x - 24;
	now.x = clamp(now.x, WALL + edge, fight.width - WALL - edge);
	now.y = clamp(now.y, fight.top + 10, fight.bottom - 8);
	// The coat comes along behind it.
	const c = now.coat, cx = now.x - c.x, cy = now.y - c.y, off = Math.hypot(cx, cy), pull = Math.max(0, off - (now.price === LAST ? COAT.trails : 0));
	if (off) { c.x += cx / off * pull; c.y += cy / off * pull; }
	if (now.price === LAST) c.y = Math.max(c.y, fight.top + COAT.y - 4);
}
/** With her right up against it, it puts its feet down. Never twice running, or she could keep it at that. */
function close(s: Sim, now: Shopping): boolean {
	const d: Danger = { do: 'stomp', x: now.x, y: now.y, wide: PRICES[0].body.x + 24, deep: 40, left: 0.95, of: 0.95 };
	now.stomped = now.price === 0 && !now.stomped && reaches(now, d, s.fight.player);
	if (now.stomped) now.dangers.push(d);
	return now.stomped;
}
function starts(s: Sim, now: Shopping, part: Does, to: At): void {
	const { fight } = s, p = fight.player, { warns } = part;
	if (part.do === 'run') { now.dangers.push({ do: 'run', way: to.x < now.x ? -1 : 1, sure: false, left: warns, of: warns }); sounds(s, 'aims', now); return; }
	if (part.do === 'whirl') { now.dangers.push({ do: 'whirl', near: 100, far: 146, lasts: part.lasts, left: warns, of: warns }); sounds(s, 'spins', now); return; }
	const on = p.still > 0 || to !== p ? 0 : (part.ahead ?? 0) * 82, x = to.x + p.dx * on, y = to.y + p.dy * on * 0.86, far = Math.min(1, BAG.far / (Math.hypot(x - now.x, y - now.y) || 1));
	now.dangers.push({ do: part.do, x: clamp(now.x + (x - now.x) * far, WALL, fight.width - WALL), y: clamp(now.y + (y - now.y) * far, fight.top + 6, fight.bottom - 2), reach: part.reach, left: warns, of: warns, ...('drags' in part && part.drags && { drags: true }) });
}

/** One of its dangers, a moment on. */
function lands(s: Sim, now: Shopping, d: Danger, dt: number): void {
	const { fight } = s, p = fight.player, before = d.left, by = `${fight.boss!.kind}/${d.do}`, ends = () => { now.dangers = now.dangers.filter((o) => o !== d); }, here = reaches(now, d, p);
	d.left -= dt;
	if (d.left > 0) return;
	if (d.do === 'slam' || d.do === 'slap' || d.do === 'up' || d.do === 'stomp') {
		if (before > 0) {
			say(s, { type: 'land', x: d.x, y: d.y, size: 'reach' in d ? d.reach : 46 });
			if (here) hurt(s, d, by);
			// One that's still starting up is knocked out again.
			for (const o of now.polishers) if (o.is === 'starts' && reaches(now, d, o)) { Object.assign(o, { is: 'dead', left: 0 }); sounds(s, 'bats', o); }
			if (d.do === 'slam' && d.drags) now.dangers.push({ do: 'drag', x: d.x, y: d.y, toX: now.x + Math.sign(d.x - now.x) * 40, toY: now.y, been: 0, left: 0.6, of: 0.6 });
		}
		// Where it's being dragged back from, it stays until it is.
		if (d.left < -LIES) ends();
	} else if (d.do === 'drag') {
		const far = Math.hypot(d.toX - d.x, d.toY - d.y);
		if (here) hurt(s, { x: p.x, y: p.y - 1 }, by);
		d.been = Math.min(far, d.been + BAG.speed * dt);
		if (d.been >= far) ends();
	} else if (d.do === 'whirl') {
		if (before > 0) say(s, { type: 'dash', x: now.x, y: now.y });
		if (here) hurt(s, now, by);
		if (d.left < -d.lasts) { ends(); Object.assign(now, { is: 'dizzy', left: DIZZY, turn: now.turn + 1 }); looses(s); }
	} else if (d.do === 'run') {
		if (before > 0) { say(s, { type: 'dash', x: now.x, y: now.y }); sounds(s, 'runs', now); }
		if (here) hurt(s, now, by);
	} else {
		ends();
		say(s, { type: 'dash', x: now.coat.x, y: now.coat.y });
		now.coat = { x: now.x, y: now.y };
		// With nobody on it there's nothing to pull against.
		if (here) { hurt(s, now, by); Object.assign(now, { is: 'walks', left: 0.5 }); } else topples(s, now, true);
	}
}
/** How far along a line a spot is, and how far off it. */
const along = (d: Extract<Danger, { do: 'drag' }>, at: At) => { const far = Math.hypot(d.toX - d.x, d.toY - d.y) || 1, x = (d.toX - d.x) / far, y = (d.toY - d.y) / far; return { far, on: (at.x - d.x) * x + (at.y - d.y) * y, off: Math.abs((at.x - d.x) * y - (at.y - d.y) * x) }; };
/** Whether one of them gets somebody there, this moment. */
function reaches(now: Shopping, d: Danger, at: At): boolean {
	if (d.do === 'slam' || d.do === 'slap') return out(d, at) < d.reach;
	if (d.do === 'up' || d.do === 'stomp') return within(d, { x: d.wide, y: d.deep }, at);
	if (d.do === 'drag') { const { on, off } = along(d, at); return off < BAG.deep && Math.abs(on - d.been) < BAG.deep + 4; }
	if (d.do === 'whirl') { const off = out(now, at); return off > d.near && off < d.far; }
	if (d.do === 'run') return Math.abs(at.y - now.y) < RUN.deep && (at.x - now.x) * d.way < RUN.long && (at.x - now.x) * d.way > -RUN.long;
	return onCoat(now, at);
}
/** The seconds until one of them gets to a spot, less than nothing while it's there, and Infinity if it won't. */
export function reached(now: Shopping, d: Danger, at: At): number {
	if (d.do === 'drag') { const { far, on, off } = along(d, at); return off > BAG.deep + 1 || on < d.been - BAG.deep - 4 || on > far + BAG.deep ? Infinity : Math.max(0, d.left) + Math.max(0, on - BAG.deep - d.been) / BAG.speed; }
	if (d.do === 'run') { const on = (at.x - now.x) * d.way; return Math.abs(at.y - now.y) > RUN.deep + 1 || on < -RUN.long ? Infinity : Math.max(0, d.left) + Math.max(0, on - RUN.long) / RUN.speed; }
	return !reaches(now, d, at) || (d.do !== 'whirl' && d.left <= 0) ? Infinity : d.left;
}
export const soon = (_: Sim, { now }: Doing, at: At): number => Math.min(Infinity, ...now.dangers.map((d) => reached(now, d, at)));

/** There's no walking through it on its feet. She's put out beside it by the shortest way there's floor for. */
function clears({ fight }: Sim, now: Shopping, dt: number): void {
	const { body } = PRICES[now.price]!, p = fight.player;
	if (p.dashing > 0 || (running(now)?.left ?? 1) <= 0 || !within(now, body, p)) return;
	let best = { x: p.x, y: p.y }, near = Infinity;
	for (let i = 0; i < 32; i++) {
		const a = i / 16 * Math.PI, to = { x: now.x + Math.cos(a) * body.x, y: now.y + Math.sin(a) * body.y }, d = Math.hypot(to.x - p.x, to.y - p.y);
		if (d < near && to.x > WALL && to.x < fight.width - WALL && to.y > fight.top + 4 && to.y < fight.bottom - 1) { best = to; near = d; }
	}
	const go = Math.min(1, 190 * dt / (near || 1));
	if (near < Infinity) { p.x += (best.x - p.x) * go; p.y += (best.y - p.y) * go; }
}

/** Whether one that she started now would be wasted. Then there's no starting it. It's the one in its row that's into the heap, or anything while it's getting up. */
const wasted = (now: Shopping, o: Polisher): boolean => now.is === 'wobbles' || now.is === 'marked' || (now.is === 'rises' && !running(now)) || (now.is === 'down' && meets(now, o) < Infinity && (o.been || meets(now, o) + POLISHER.starts > now.left));
/** One polisher, a moment on. */
function rolls(s: Sim, now: Shopping, o: Polisher, dt: number): void {
	const { fight, content } = s, [left, right] = o.ends;
	if (o.is === 'dead') return;
	if (o.is === 'starts') {
		if ((o.left -= dt) <= 0) Object.assign(o, { is: 'runs', hit: [], back: false });
		// It's only in the way of something that's running.
		const run = running(now);
		if (run && run.left <= 0) caught(s, now, o);
		return;
	}
	o.x += o.way * POLISHER.speed * dt;
	for (const e of [...fight.growth]) if (e.id !== fight.boss?.id && e.health > 0 && !o.hit.includes(e.id) && !content.enemies[e.kind]!.rooted && Math.abs(e.x - o.x) < POLISHER.wide + 4 && Math.abs(e.y - o.y) < POLISHER.deep + 4) { o.hit.push(e.id); hit(s, e, POLISHER.hurts, { place: true, pushX: o.way * 180 }); }
	const ring = whirling(now), off = out(now, o);
	// The bag sends it back where it came from.
	if (ring && off > ring.near && off < ring.far && (now.x - o.x) * o.way > 0) { o.way = -o.way; sounds(s, 'bats', o); say(s, { type: 'land', x: o.x, y: o.y, size: 12 }); }
	else if (!o.back) caught(s, now, o);
	if (o.way > 0 ? o.x < right : o.x > left) return;
	// There's always one at each end. If it was the last at the other it goes straight back.
	const goes = o.way, lone = !now.polishers.some((a) => a !== o && (a.is === 'runs' ? a.way !== goes : a.way === goes));
	Object.assign(o, { x: goes > 0 ? right : left, way: -goes, hit: [], back: false, ...(!lone && { is: 'dead', left: 0 }) });
	if (lone) sounds(s, 'bats', o);
}
/** If it's run into it, it takes its feet, or goes into the heap, and then comes back the way it came. */
function caught(s: Sim, now: Shopping, o: Polisher): void {
	const e = boss(s), it = wide(now, o.y);
	if (!e || now.is === 'asleep' || now.is === 'gone' || !it || Math.abs(o.x - it.x) > it.wide) return;
	if (stands(now)) topples(s, now);
	else if (now.is === 'down' && !o.been) { o.been = true; takes(s, now, e, WORTH.bumps); }
	sounds(s, 'bumps', o);
	if (o.is === 'runs') Object.assign(o, { way: -o.way, back: true });
}

/** Which polisher she can start from where she is. It's still that one for a moment after she's gone by, or nearer to another, so a press that's late does what it was for. */
function beside(now: Shopping, p: At, dt: number): void {
	const near = now.polishers.map((o, i) => ({ i, d: o.is === 'dead' ? Math.hypot(o.x - p.x, (o.y - p.y) * 1.2) : Infinity })).sort((a, b) => a.d - b.d)[0]!, had = now.polishers[now.by]?.is === 'dead';
	if (near.d < POLISHER.near && (near.i === now.by || near.d < POLISHER.on || !had)) Object.assign(now, { by: near.i, grace: POLISHER.grace });
	else if ((now.grace -= dt) <= 0 || !had) now.by = -1;
}
/** With no customer up there's nothing to start one for, and it'd only be in the way of something else she could press. */
export const offers = ({ fight }: Sim, { now }: Doing): At | null => (fight.over || now.is === 'asleep' || now.is === 'gone' || !now.polishers[now.by] || wasted(now, now.polishers[now.by]!) ? null : now.polishers[now.by]!);
export function pressed(s: Sim, { now }: Doing): void {
	const o = now.polishers[now.by];
	if (!o || wasted(now, o)) return;
	Object.assign(o, { is: 'starts', left: POLISHER.starts });
	now.by = -1;
	sounds(s, 'starts', o);
}
/** How long until the bag's next going round, or Infinity if that isn't what's next. */
function whirls(now: Shopping): number {
	const ring = now.dangers.find((d) => d.do === 'whirl'), turns = TURNS[now.price]!, turn = turns[((now.turn % turns.length) + turns.length) % turns.length]!, on = now.is === 'turns';
	if (ring) return ring.left;
	const next = turn.find((d, i) => d.do === 'whirl' && (!on || i >= now.done));
	return next ? next.at + next.warns + (on ? -now.since : now.left + (now.is === 'dizzy' ? STEADIES : 0)) : Infinity;
}
/** Whether starting that one this moment brings it down. That's what the marks say, so it's never more than it's sure of. */
export function would(now: Shopping, o: Polisher): boolean {
	const takes = meets(now, o) + POLISHER.starts, ring = whirling(now), next = whirls(now);
	if (o.is !== 'dead' || !stands(now) || takes === Infinity) return false;
	// Something's landing on it before it gets going.
	if (now.dangers.some((d) => (d.do === 'slam' || d.do === 'slap' || d.do === 'stomp') && d.left > 0 && d.left <= POLISHER.starts + 0.02 && reaches(now, d, o))) return false;
	// It's under the coat already, inside the bag.
	if (meets(now, o) === 0 && out(now, o) < 65) return true;
	// The bag's in the way for as long as it goes round, which is well out from its feet, and by then it could be nearer or farther.
	return ring ? takes > ring.lasts + ring.left + 0.7 : takes + 0.35 < next;
}
export const worth = (_: Sim, { now }: Doing): boolean => !!now.polishers[now.by] && would(now, now.polishers[now.by]!);
/** Beside one that points at it. */
export function helps({ fight }: Sim, { now }: Doing): Help[] {
	if (!stands(now)) return [];
	const p = fight.player, all = now.polishers.filter((o) => o.is === 'dead' && ((now.price === LAST ? now.coat.x : now.x) - o.x) * o.way > 0);
	// It comes after her, so in the end it's in the row she's in.
	return all.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 1).map((o) => ({ x: clamp(o.x - o.way * 4, WALL + 4, fight.width - WALL - 4), y: o.y, left: 30, must: true, close: 22 }));
}

/** How many times over a heap's hurt. */
const HEAPED = 1.2;
/** Nothing gets through the coat, but for when it's too dizzy to hold that shut, and then only so much of a price. Out of it there's nothing between them and her. */
export const softens = (s: Sim, { now }: Doing, e: Growth): number => (now.is === 'asleep' || e.id !== s.fight.boss?.id ? 1 : now.is === 'down' ? HEAPED : now.is === 'dizzy' && e.health > leaves(s, e, now) ? 1 : 0);
/** With nothing out of the coat to shoot at, she holds on to what she's wound up until there is. */
export const hushed = ({ now }: Doing): boolean => !['asleep', 'dizzy', 'down', 'gone'].includes(now.is) && !now.loose;
/** In a heap it's the first thing she aims at, and on its feet it's the last. */
export const aims = ({ fight }: Sim, { now }: Doing, e: Growth): number => (now.is === 'asleep' || e.id !== fight.boss?.id ? 0 : now.is === 'down' || now.is === 'dizzy' ? 1 : now.loose ? -1 : 0);
