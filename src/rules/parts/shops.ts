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
 * down in a heap, and only the heap can be hurt. Its health is in four parts, and each is a price. At the end of one it's marked down: there's one fewer in the coat, and it
 * goes about things another way. Which growth it is, is the place's boss. The last of its stages is the last price.
 */
export interface Shops { do: 'shops'; /** What the button says. */ button: string; /** Each polisher: where it is, and the way it points. */ polishers: [x: number, y: number, way: number][]; /** How much of its health is left at the end of each price but the last. */ prices: [number, number, number]; /** What runs off each time there's one fewer. */ leaves: string; /** What each of these sounds like: it comes down, it's marked down, its feet go, it pulls its coat, it lines up to run, and does, it goes round, it knocks a polisher back, one gets it, and one's started. */ sounds?: Partial<Record<'falls' | 'marked' | 'trips' | 'pulls' | 'aims' | 'runs' | 'spins' | 'bats' | 'bumps' | 'starts', string>> }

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
export interface Polisher extends At { way: number; is: 'dead' | 'starts' | 'runs'; left: number; hit: number[] }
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
	/** How much health it had when it came down, which is what it keeps until the next time. It's up again once it's lost half a price, so each takes at least two. */
	from: number;
	/** Which polisher she was last beside, and how much longer she can still start it. */
	by: number; grace: number;
	/** Whether what fell out of the coat is still about, so there's something to shoot at. */
	loose: boolean;
}
export type Doing = Always<Shops, Shopping>;

export const shape = { button: word, polishers: list(list(number, 3), 1), prices: list(amount, 3), leaves: word, sounds: maybe(fields<NonNullable<Shops['sounds']>>({ falls: maybe(word), marked: maybe(word), trips: maybe(word), pulls: maybe(word), aims: maybe(word), runs: maybe(word), spins: maybe(word), bats: maybe(word), bumps: maybe(word), starts: maybe(word) })) };
export const wrong = (c: FightContent, { polishers, leaves }: Shops, r: Room | null): string[] => [...(!r ? ['polishers go in a room, and not along a stretch of line.'] : polishers.flatMap(([x, y]) => (x < ENDS || x > r.width - ENDS || y < r.top + 6 || y > r.bottom - 4 ? [`its polisher at ${x}, ${y} isn't on the floor.`] : []))), ...(c.enemies[leaves] ? [] : [`there's no enemy called "${leaves}".`])];

/** How near the end of the room a polisher stops. */
export const ENDS = 26;
/** How long a polisher takes to get going, how fast it goes, how near she has to be to start it, and how much longer she can after she's gone by. Somebody that's `on` another means that one straight away. */
export const POLISHER = { starts: 0.45, speed: 250, near: 34, grace: 0.35, on: 14, hurts: 6, wide: 20, deep: 12 };
/** For each price: how fast it walks, what she can't walk into, how far to either side and up and down its feet can be caught, how long it's down, how long it waits between turns, and how near it comes to her. */
export const PRICES = [
	{ pace: 30, body: { x: 84, y: 13 }, feet: { x: 62, y: 18 }, heap: 5, rest: 0.6, keeps: 140 },
	{ pace: 46, body: { x: 88, y: 13 }, feet: { x: 62, y: 18 }, heap: 4.6, rest: 0.5, keeps: 120 },
	{ pace: 54, body: { x: 74, y: 12 }, feet: { x: 54, y: 18 }, heap: 4.3, rest: 0.8, keeps: 130 },
	{ pace: 102, body: { x: 15, y: 8 }, feet: { x: 16, y: 12 }, heap: 3.8, rest: 0.4, keeps: 46 }
] as const;
/** Half the width and half the depth of the coat on the floor, once there's only one of them in it, and how far behind it that trails. */
export const COAT = { x: 124, y: 34, trails: 46, minds: 0.35, again: 6, warns: 0.9, trips: 1.5 };
/** How long it takes to get up, and how much of the floor round it isn't safe while it does. */
export const RISES = { warns: 1.1, wide: 92, deep: 44 };
/** How long it's down for at the least, however hard she hits it. */
const DOWN = 1;
/** How long it wobbles, how long it takes to be marked down, and how long what's landed lies there. */
const WOBBLES = 0.5, MARKED = 1.5, LIES = 0.3;
/** The farthest the bag reaches, how wide a strip it's dragged along, how fast, and how fast it goes when it runs, with how much of it is in front of its middle and how deep the strip is. */
export const BAG = { far: 236, deep: 15, speed: 250 }, RUN = { speed: 390, long: 50, deep: 21, sure: 0.65 };

/** One thing it does in a turn: how many seconds in, and how long she's warned. `ahead` is for where she's going to be by then. */
type Does = { at: number; do: 'slam'; warns: number; reach: number; ahead?: number; drags?: boolean } | { at: number; do: 'slap'; warns: number; reach: number; ahead?: number } | { at: number; do: 'whirl'; warns: number; lasts: number } | { at: number; do: 'run'; warns: number };
/** What it does at each price, one after another and then round again. */
const TURNS: readonly (readonly Does[])[][] = [
	// All of them: slow, and there's nowhere the bag doesn't reach.
	[
		[{ at: 0, do: 'slam', warns: 1.05, reach: 40 }, { at: 1.15, do: 'slam', warns: 1, reach: 40, ahead: 0.4 }],
		[{ at: 0, do: 'slam', warns: 1, reach: 40, drags: true }, { at: 1.8, do: 'slam', warns: 1, reach: 40 }],
		[{ at: 0, do: 'slam', warns: 1, reach: 40, ahead: 0.4 }, { at: 0.85, do: 'slam', warns: 1, reach: 40 }, { at: 1.7, do: 'slam', warns: 1, reach: 40, drags: true }]
	],
	// Three: round and round, and then it's dizzy.
	[
		[{ at: 0, do: 'slam', warns: 0.85, reach: 36 }, { at: 0.8, do: 'whirl', warns: 1.1, lasts: 2.6 }],
		[{ at: 0, do: 'slam', warns: 0.85, reach: 36, ahead: 0.5 }, { at: 0.6, do: 'slam', warns: 0.85, reach: 36, drags: true }, { at: 2.2, do: 'whirl', warns: 1.1, lasts: 2.8 }]
	],
	// Two: it runs at her.
	[
		[{ at: 0, do: 'run', warns: 1.1 }, { at: 0.4, do: 'run', warns: 1 }, { at: 0.4, do: 'run', warns: 0.95 }],
		[{ at: 0, do: 'slam', warns: 0.8, reach: 34 }, { at: 0.6, do: 'slam', warns: 0.8, reach: 34, ahead: 0.4 }, { at: 1.3, do: 'run', warns: 1 }, { at: 0.4, do: 'run', warns: 0.95 }]
	],
	// One, and it's furious.
	[
		[{ at: 0, do: 'slap', warns: 0.7, reach: 24 }, { at: 0.34, do: 'slap', warns: 0.7, reach: 24, ahead: 0.35 }, { at: 0.68, do: 'slap', warns: 0.7, reach: 24 }],
		[{ at: 0, do: 'slap', warns: 0.7, reach: 24, ahead: 0.35 }, { at: 0.34, do: 'slap', warns: 0.7, reach: 24 }, { at: 1, do: 'slap', warns: 0.85, reach: 38 }]
	]
];
const LAST = PRICES.length - 1;

export const begins = ({ polishers }: Shops): Shopping => ({
	x: 0, y: 0, is: 'asleep', left: 0, price: 0, turn: 0, since: 0, done: 0, dangers: [], polishers: polishers.map(([x, y, way]) => ({ x, y, way, is: 'dead', left: 0, hit: [] })),
	coat: { x: 0, y: 0 }, on: 0, minds: 0, way: -1, tripped: false, stomped: false, from: 0, by: -1, grace: 0, loose: false
});

/** Whether it's on its feet, so nothing gets through the coat. */
export const upright = ({ is }: Pick<Shopping, 'is'>): boolean => is === 'walks' || is === 'turns' || is === 'dizzy' || is === 'rises' || is === 'marked';
/** Whether its feet can be taken away. It's got to be standing on them. */
const stands = ({ is }: Shopping) => is === 'walks' || is === 'turns' || is === 'dizzy';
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

/** What a polisher would do from where it is, if it went now: how long until it meets what it's for, or Infinity if that isn't in its way. */
export function meets(now: Shopping, { x, y, way }: Polisher): number {
	const { feet } = PRICES[now.price]!, last = now.price === LAST, o = last ? now.coat : now, wide = last ? COAT.x * Math.sqrt(Math.max(0, 1 - ((y - o.y) / COAT.y) ** 2)) : feet.x, off = (o.x - x) * way;
	return Math.abs(y - o.y) > (last ? COAT.y : feet.y) || off < -wide ? Infinity : Math.max(0, off - wide) / POLISHER.speed;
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
	if (fight.over || frozen(fight)) { if (fight.over) now.dangers = []; return; }
	// Whatever she left on it only works while it's down.
	if (now.is !== 'down') { e.rusting = 0; delete e.soaked; e.health = Math.max(e.health, now.from); }
	const end = floor(s, e, now.price), half = (end + floor(s, e, now.price - 1)) / 2, least = now.is === 'down' && now.from > half + 1 ? half : end;
	if (e.health < least) e.health = least;
	now.left -= dt;
	for (const d of [...now.dangers]) lands(s, now, d, dt);
	if (stands(now)) moves(s, now, dt);
	if (now.is === 'wobbles') {
		if (now.left <= 0) { Object.assign(now, { is: 'down', left: now.tripped ? COAT.trips : PRICES[now.price]!.heap }); say(s, { type: 'land', x: now.x, y: now.y, size: 60 }); sounds(s, 'falls', now); looses(s); }
	} else if (now.is === 'down') {
		if (end && e.health <= end) markdown(s, part, now, e);
		else if (now.left <= 0 || (e.health <= least && e.health > 0 && now.left < (now.tripped ? COAT.trips : PRICES[now.price]!.heap) - DOWN)) rises(now, e);
	} else if (now.is === 'marked') { if (now.left <= 0) rises(now, e); }
	else if (now.is === 'rises' && now.left <= 0) Object.assign(now, { is: 'walks', left: 0.45, turn: now.turn + 1 });
	Object.assign(e, { x: now.x, y: now.y });
	if (fight.boss) Object.assign(fight.boss, { x: now.x, y: now.y });
	if (stands(now)) clears(s, now, dt);
}

/** One fewer in the coat. */
function markdown(s: Sim, part: Shops, now: Shopping, e: Growth): void {
	const { fight } = s;
	Object.assign(now, { is: 'marked', left: MARKED, from: e.health, price: now.price + 1, turn: -1, dangers: [], coat: { x: now.x, y: now.y }, on: 0, minds: 1 });
	const { behavior: b } = s.content.enemies[e.kind]!;
	if (fight.boss && b.do === 'boss') fight.boss.stage = b.stages.filter(({ from }) => e.health <= from * e.full + 0.01).length - 1;
	fight.pause = 0.15;
	const way = now.x < fight.width / 2 ? 1 : -1;
	spawn(s, part.leaves, clamp(now.x + way * 70, WALL + 8, fight.width - WALL - 8), clamp(now.y + 6, fight.top + 8, fight.bottom - 4), { stun: 1.1 });
	now.loose = true;
	// What she has for the last of them is what she brought to it.
	if (now.price < LAST) fight.hearts.push({ x: clamp(now.x - way * 30, WALL, fight.width - WALL), y: clamp(now.y + 16, fight.top + 6, fight.bottom - 4), left: 14 });
	say(s, { type: 'drink', x: e.x, y: e.y });
	sounds(s, 'marked', now);
}
/** It pulls itself together. Anybody standing in the middle of that gets knocked out of it. */
function rises(now: Shopping, { health }: Growth): void {
	Object.assign(now, { is: 'rises', left: RISES.warns, from: health, tripped: false });
	now.dangers = [{ do: 'up', x: now.x, y: now.y, wide: RISES.wide, deep: RISES.deep, left: RISES.warns, of: RISES.warns }];
}
/** If she's already standing there wound up when it comes down, that goes off now. */
function looses({ fight: { player: p } }: Sim): void { if (p.still > 0 && p.charge > 0 && p.dashing <= 0) Object.assign(p, { still: 0, moved: 1 }); }
/** Its feet go from under it. */
function topples(s: Sim, now: Shopping, tripped = false): void {
	Object.assign(now, { is: 'wobbles', left: WOBBLES, dangers: [], tripped, since: 0, done: 0, on: 0, minds: COAT.again });
	s.fight.pause = 0.12;
	sounds(s, 'trips', now);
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
	if (now.is === 'dizzy') { if (now.left <= 0) Object.assign(now, { is: 'walks', left: 0.5 }); return; }
	const turns = TURNS[now.price]!, turn = turns[((now.turn % turns.length) + turns.length) % turns.length]!;
	if (now.is === 'walks' && now.left <= 0) { Object.assign(now, { is: 'turns', since: 0, done: close(s, now) ? 99 : 0 }); }
	if (now.is === 'turns') {
		// One run at a time. The next is counted from when that's over.
		if (!run) now.since += dt;
		while (now.done < turn.length && !running(now) && turn[now.done]!.at <= now.since) { const next = turn[now.done++]!; starts(s, now, next, to); if (next.do === 'run') now.since = 0; }
		if (now.done >= turn.length && now.dangers.every((d) => d.left <= 0 && d.do !== 'drag' && d.do !== 'whirl' && d.do !== 'run')) { Object.assign(now, { is: 'walks', left: now.stomped ? 0.1 : rest, turn: now.turn + (now.stomped ? 0 : 1) }); }
	}
	if (now.dangers.some((d) => d.do === 'yank')) return;
	if (run) {
		const d = PRICES[now.price]!.body.x - 24;
		if (run.left > 0) {
			if (!run.sure) { run.way = to.x < now.x ? -1 : 1; if (run.left <= RUN.sure) run.sure = true; }
			now.way = run.way;
			if (!run.sure) now.y += clamp(to.y - now.y, -110 * dt, 110 * dt);
		} else {
			now.x += run.way * RUN.speed * dt;
			if (now.x < WALL + d || now.x > fight.width - WALL - d) { now.dangers = now.dangers.filter((o) => o !== run); say(s, { type: 'land', x: now.x + run.way * 30, y: now.y, size: 20 }); }
		}
	} else {
		// It keeps still to bring the bag down, but for when it's going round and round.
		const still = now.dangers.some((d) => (d.do === 'slam' || d.do === 'stomp') && d.left > 0 && d.left < 0.55) || now.dangers.some((d) => d.do === 'drag'), x = to.x - now.x, y = to.y - now.y, far = Math.hypot(x, y), near = whirling(now) ? 20 : keeps;
		const fast = (still ? 0 : whirling(now) ? 56 : pace * (far > BAG.far && now.price < LAST ? 1.7 : 1)) * (now.price === LAST && now.dangers.some((d) => d.left > 0) ? 0.35 : 1);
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
		if (d.left < -d.lasts) { ends(); Object.assign(now, { is: 'dizzy', left: 1.8, turn: now.turn + 1 }); }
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

/** One polisher, a moment on. */
function rolls(s: Sim, now: Shopping, o: Polisher, dt: number): void {
	const { fight, content } = s;
	if (o.is === 'dead') return;
	if (o.is === 'starts') {
		if ((o.left -= dt) <= 0) Object.assign(o, { is: 'runs', hit: [] });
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
	else caught(s, now, o);
	if ((o.way > 0 && o.x >= fight.width - ENDS) || (o.way < 0 && o.x <= ENDS)) Object.assign(o, { x: o.way > 0 ? fight.width - ENDS : ENDS, way: -o.way, is: 'dead', left: 0, hit: [] });
}
/** Whether it has its feet, or its coat. */
function caught(s: Sim, now: Shopping, o: Polisher): void {
	if (!stands(now)) return;
	const { feet } = PRICES[now.price]!;
	if (now.price === LAST ? !onCoat(now, o) && !within(now, { x: feet.x + 8, y: feet.y + 6 }, o) : Math.abs(o.x - now.x) > feet.x || Math.abs(o.y - now.y) > feet.y) return;
	sounds(s, 'bumps', o);
	topples(s, now);
}

/** Which polisher she can start from where she is. It's still that one for a moment after she's gone by, or nearer to another, so a press that's late does what it was for. */
function beside(now: Shopping, p: At, dt: number): void {
	const near = now.polishers.map((o, i) => ({ i, d: o.is === 'dead' ? Math.hypot(o.x - p.x, (o.y - p.y) * 1.2) : Infinity })).sort((a, b) => a.d - b.d)[0]!, had = now.polishers[now.by]?.is === 'dead';
	if (near.d < POLISHER.near && (near.i === now.by || near.d < POLISHER.on || !had)) Object.assign(now, { by: near.i, grace: POLISHER.grace });
	else if ((now.grace -= dt) <= 0 || !had) now.by = -1;
}
/** With no customer up there's nothing to start one for, and it'd only be in the way of something else she could press. */
export const offers = ({ fight }: Sim, { now }: Doing): At | null => (fight.over || now.is === 'asleep' || now.is === 'gone' ? null : now.polishers[now.by] ?? null);
export function pressed(s: Sim, { now }: Doing): void {
	const o = now.polishers[now.by];
	if (!o) return;
	Object.assign(o, { is: 'starts', left: POLISHER.starts });
	now.by = -1;
	sounds(s, 'starts', o);
}
/** Whether starting that one now would bring it down, near enough. */
function would(now: Shopping, o: Polisher): boolean {
	if (o.is !== 'dead' || !stands(now)) return false;
	const takes = meets(now, o) + POLISHER.starts, ring = now.dangers.find((d) => d.do === 'whirl'), run = running(now);
	if (ring) return ring.left <= 0 ? takes > ring.lasts + ring.left && takes < Infinity : takes < ring.left;
	return run ? takes < Infinity && (now.x - o.x) * run.way < 0 : takes < 2.4;
}
export const worth = (_: Sim, { now }: Doing): boolean => !!now.polishers[now.by] && would(now, now.polishers[now.by]!);
/** Beside one that points at it. */
export function helps({ fight }: Sim, { now }: Doing): Help[] {
	if (!stands(now)) return [];
	const p = fight.player, all = now.polishers.filter((o) => o.is === 'dead' && ((now.price === LAST ? now.coat.x : now.x) - o.x) * o.way > 0);
	// It comes after her, so in the end it's in the row she's in.
	return all.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 1).map((o) => ({ x: clamp(o.x - o.way * 4, WALL + 4, fight.width - WALL - 4), y: o.y, left: 30, must: true, close: 22 }));
}

/** Nothing gets through the coat, and out of it there's nothing between them and her. */
export const softens = ({ fight }: Sim, { now }: Doing, e: Growth): number => (now.is === 'asleep' || e.id !== fight.boss?.id ? 1 : now.is === 'down' ? 2 : 0);
/** With nothing out of the coat to shoot at, she holds on to what she's wound up until there is. */
export const hushed = ({ now }: Doing): boolean => !['asleep', 'down', 'gone'].includes(now.is) && !now.loose;
/** In a heap it's the first thing she aims at, and on its feet it's the last. */
export const aims = ({ fight }: Sim, { now }: Doing, e: Growth): number => (now.is === 'asleep' || e.id !== fight.boss?.id ? 0 : now.is === 'down' ? 1 : now.loose ? -1 : 0);
