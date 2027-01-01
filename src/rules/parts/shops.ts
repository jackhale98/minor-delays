import { fields, list, maybe, more, number, word } from '../../content/shape.ts';
import { afoot, behaves, body, FLAT, type Its } from '../boss.ts';
import type { Afoot, FightContent, Markdown, Room, Swing } from '../content.ts';
import { spawn } from '../growth.ts';
import { clamp, frozen, hit, hurt, noise, say } from '../hits.ts';
import type { Always, Help } from '../parts.ts';
import { beside, parked, type Polisher, type Polishers, rolls, type Row, stall, start } from '../polishers.ts';
import type { Growth, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * The customer: four of them on each other's shoulders in one long coat. Nothing she fires gets through the coat. There are floor polishers about, and each
 * goes up and down its own row: started, it runs to the other end and stops there, pointing back. One that takes the bottom one's feet away brings the whole stack
 * down in a heap and comes back to where it was. The fall does most of the harm, and while it's in a heap is when she can do the rest. Its health is in four parts, and each is a price. At the end of one it's marked down: there's one fewer in the coat, and it
 * goes about things another way. Which growth it is, is the place's boss, and how it goes about things at each price is in that one's file.
 */
export interface Shops extends Polishers { do: 'shops'; /** What the button says. */ button: string; /** What runs off each time there's one fewer. */ leaves: string; /** What each of these sounds like: it comes down, it's marked down, its feet go, it pulls its coat, it lines up to run, and does, it goes round, it knocks a polisher back, one gets it, and one's started. */ sounds?: Partial<Record<'falls' | 'marked' | 'trips' | 'pulls' | 'aims' | 'runs' | 'spins' | 'bats' | 'bumps' | 'starts', string>> }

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
export interface Shopping extends At, Row {
	/** `walks` between its turns, `turns` in the middle of one, `dizzy` after going round and round, `wobbles` and then it's `down` in a heap, `marked` while there's one fewer, and then it `rises`. */
	is: 'asleep' | 'walks' | 'turns' | 'dizzy' | 'wobbles' | 'down' | 'marked' | 'rises' | 'gone';
	left: number;
	/** How many quarters are off. */
	price: number;
	/** Which of its turns it's on, how far into it, and how many parts of that it's started. */
	turn: number; since: number; done: number;
	dangers: Danger[];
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
	/** Whether what fell out of the coat is still about, so there's something to shoot at. */
	loose: boolean;
}
export type Doing = Always<Shops, Shopping>;

export const shape = { button: word, polishers: list(list(number, 4), 1), starts: more, speed: more, leaves: word, sounds: maybe(fields<NonNullable<Shops['sounds']>>({ falls: maybe(word), marked: maybe(word), trips: maybe(word), pulls: maybe(word), aims: maybe(word), runs: maybe(word), spins: maybe(word), bats: maybe(word), bumps: maybe(word), starts: maybe(word) })) };
export const wrong = (c: FightContent, { polishers, leaves }: Shops, r: Room | null): string[] => [...(!r ? ['polishers go in a room, and not along a stretch of line.'] : polishers.flatMap(([left, right, y]) => (left < WALL + 20 || right > r.width - WALL - 20 || left >= right || y < r.top + 6 || y > r.bottom - 4 ? [`its polisher from ${left} to ${right} at ${y} isn't on the floor.`] : []))), ...(c.enemies[leaves] ? [] : [`there's no enemy called "${leaves}".`])];

/** Half the width and half the depth of the coat on the floor, once there's only one of them in it, and how far behind it that trails. */
export const COAT = { x: 124, y: 34, trails: 46 };
/** How long until the heap pulls itself together, and how much of the floor round it isn't safe when it does. It isn't steady on its feet until it's done swinging. */
export const RISES = { warns: 1.1, wide: 92, deep: 44 };
/** How far the heap goes, for a polisher. */
const HEAP = { x: 104, y: 32 };
/** How long before its next go the last of them stops puffing and comes after her, how long it takes to find its feet once it isn't dizzy, how long it wobbles, how long it takes to be marked down, and how long what's landed lies there. */
const PUFFS = 0.35, STEADIES = 0.5, WOBBLES = 0.5, MARKED = 1.5, LIES = 0.3;
/** The farthest the bag reaches, how wide a strip it's dragged along, how fast, and how fast it goes when it runs, with how much of it is in front of its middle and how deep the strip is. */
export const BAG = { far: 236, deep: 15, speed: 250 }, RUN = { speed: 390, long: 50, deep: 21, sure: 0.65 };

/** How many of them there are in the coat, and so how many prices. The last of those is when there's only one. */
export const FOUR = 4, LAST = FOUR - 1;

export const begins = (part: Shops): Shopping => ({
	x: 0, y: 0, is: 'asleep', left: 0, price: 0, turn: 0, since: 0, done: 0, dangers: [], ...parked(part),
	coat: { x: 0, y: 0 }, on: 0, minds: 0, way: -1, tripped: false, stomped: false, from: 0, falls: 0, loose: false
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
/** What the room has that does all this, and how the one that's in it goes about things. */
const its = ({ fight }: Sim): Shops => fight.does.find((h): h is Doing => h.part.do === 'shops')!.part, boss = ({ content, fight }: Sim): Its => behaves(content, fight.boss!.kind), how = (s: Sim): Afoot => boss(s).afoot!, at = (s: Sim, { price }: Pick<Shopping, 'price'>): Markdown => how(s).prices[price]!;
const sounds = (s: Sim, what: keyof NonNullable<Shops['sounds']>, at: At): void => noise(s, its(s).sounds?.[what], at);
/** How much of its health is left at the start of a price, out of 1. */
export const startOf = ({ stages, afoot }: Pick<Its, 'stages' | 'afoot'>, price: number): number => { const all = afoot!.prices; return all[price]!.from ?? stages[all.slice(0, price).filter((p) => p.from === undefined).length]!.from; };
/** How much health is the end of a price. Before the first, that's all of it, and the last ends with none. */
const floor = (s: Sim, e: Growth, price: number): number => (price < LAST ? e.full * startOf(boss(s), price + 1) : 0);

/** What a polisher runs into, this moment: its feet, its coat once that's on the floor, or the heap. */
function wide(s: Sim, now: Shopping, y: number): { x: number; wide: number } | null {
	const heap = now.is === 'down', [x, deep] = at(s, now).feet, box = heap ? HEAP : { x, y: deep }, low = now.price === LAST && !heap ? 1 - ((y - now.coat.y) / COAT.y) ** 2 : 0;
	if (low > 0) return { x: now.coat.x, wide: COAT.x * Math.sqrt(low) };
	return Math.abs(y - now.y) > box.y ? null : { x: now.x, wide: box.x };
}
/** What a polisher would do from where it is, if it went now: how long until it meets what it's for, or Infinity if that isn't in its way. */
export function meets(s: Sim, now: Shopping, { x, y, way }: Pick<Polisher, 'x' | 'y' | 'way'>): number {
	const it = wide(s, now, y), off = it ? (it.x - x) * way : 0;
	return !it || off < -it.wide ? Infinity : Math.max(0, off - it.wide) / its(s).speed;
}

export function step(s: Sim, { part, now }: Doing, dt: number): void {
	const { fight } = s, p = fight.player, e = afoot(s) && body(fight);
	if (!frozen(fight)) for (const o of now.polishers) rolls(s, now, o, part.speed, { knocks: (o) => batted(now, o), met: (o) => caught(s, now, o), comes: () => (running(now)?.left ?? 1) <= 0, bumps: (o) => sounds(s, 'bats', o) }, dt);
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
	const was = { y: now.y, coat: now.coat.y }, coming = now.polishers.filter((o) => o.is !== 'dead' && !o.back && meets(s, now, o) < Infinity);
	now.left -= dt;
	for (const d of [...now.dangers]) lands(s, now, d, dt);
	if (stands(now) && now.is !== 'rises') moves(s, now, dt);
	if (now.is === 'wobbles') {
		if (now.left <= 0) { Object.assign(now, { is: 'down', left: now.tripped ? how(s).pulls.trips : at(s, now).heap }); say(s, { type: 'land', x: now.x, y: now.y, size: 60 }); sounds(s, 'falls', now); now.falls++; takes(s, now, e, now.tripped ? 'trips' : 'falls'); looses(s); }
	} else if (now.is === 'down') {
		if (end && e.health <= end) markdown(s, part, now, e);
		else if (now.left <= 0) rises(now, e);
	} else if (now.is === 'marked') { if (now.left <= 0) rises(now, e); }
	else if (now.is === 'rises') {
		// It's swinging before it's all the way up, so there's always something to get out of the way of before it can be brought down again.
		const all = at(s, now).rises, run = running(now), to = fight.bait ?? fight.player;
		acts(s, now, all, to, dt);
		if (run) charges(s, now, run, to, dt); else if (whirling(now)) walks(s, now, to, dt);
		trails(s, now);
		if (now.done >= all.length && now.left <= 0 && !now.dangers.some((d) => d.left > 0 || d.do === 'whirl' || d.do === 'drag' || d.do === 'run')) Object.assign(now, { is: 'walks', left: now.price === LAST ? at(s, now).rest : 0.4 });
	}
	// It never steps out of the way of one that was going to get it, up or down the room.
	if ((stands(now) || now.is === 'rises') && coming.some((o) => !wide(s, now, o.y))) { now.y = was.y; now.coat.y = was.coat; }
	Object.assign(e, { x: now.x, y: now.y });
	if (fight.boss) Object.assign(fight.boss, { x: now.x, y: now.y });
	if (stands(now) || (now.is === 'rises' && now.left <= 0)) clears(s, now, dt);
}

/** The least that's left of a price before she's done her part of it. */
const leaves = (s: Sim, e: Growth, { price, falls }: Shopping, falling = false): number => { const end = floor(s, e, price); return end + (floor(s, e, price - 1) - end) * how(s).worth.leaves[falls > 2 ? 2 : falling ? 0 : 1]!; };
/** The fall itself does that much of a price, or a polisher into the heap. */
function takes(s: Sim, now: Shopping, e: Growth, by: 'falls' | 'trips' | 'bumps'): void {
	const all = floor(s, e, now.price - 1) - floor(s, e, now.price), { worth, hurts } = how(s), much = Math.min(all * worth[by], e.health - leaves(s, e, now, by !== 'bumps'));
	if (much > 0) hit(s, e, much / hurts, { place: true });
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
	Object.assign(now, { is: 'wobbles', left: WOBBLES, dangers: [], tripped, since: 0, done: 0, on: 0, minds: how(s).pulls.again });
	for (const o of now.polishers) o.been = false;
	s.fight.pause = 0.12;
	sounds(s, 'trips', now);
}

/** The turn it's on. */
const turnOf = (turns: Swing[][], { turn }: Shopping): Swing[] => turns[((turn % turns.length) + turns.length) % turns.length]!;
/** Each thing in a turn, when it's time for it. */
function acts(s: Sim, now: Shopping, all: readonly Swing[], to: At, dt: number): void {
	// One run at a time. The next is counted from when that's over.
	if (!running(now)) now.since += dt;
	while (now.done < all.length && !running(now) && all[now.done]!.at <= now.since) { const next = all[now.done++]!; starts(s, now, next, to); if (next.do === 'run') now.since = 0; }
}
/** It lines up with her, and then it's off to the other end of the room. */
function charges(s: Sim, now: Shopping, run: Extract<Danger, { do: 'run' }>, to: At, dt: number): void {
	const { fight } = s, d = at(s, now).body[0] - 24;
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
/** After her, as near as it likes to be. It keeps still to bring the bag down, but for when it's going round and round. */
function walks(s: Sim, now: Shopping, to: At, dt: number): void {
	const { pace, keeps } = at(s, now), last = now.price === LAST, round = whirling(now), x = to.x - now.x, y = to.y - now.y, far = Math.hypot(x, y), near = round ? 20 : keeps;
	const still = now.dangers.some((d) => d.do === 'drag' || ((d.do === 'slam' || d.do === 'stomp') && d.left > 0 && d.left < 0.55)) || (last && now.is === 'walks' && now.left > PUFFS);
	const fast = (still ? 0 : round ? 56 : pace * (far > BAG.far && !last ? 1.7 : 1)) * (last && now.dangers.some((d) => d.left > 0) ? 0.35 : 1);
	if (Math.abs(x) > near) now.x += Math.sign(x) * Math.min(Math.abs(x) - near, fast * dt);
	if (Math.abs(y) > 2) now.y += Math.sign(y) * Math.min(Math.abs(y), fast * 0.7 * dt);
	if (Math.abs(x) > 6) now.way = Math.sign(x);
}
/** It stays on the floor, and its coat comes along behind it. */
function trails(s: Sim, now: Shopping): void {
	const { fight } = s, last = now.price === LAST, edge = last ? 24 : at(s, now).body[0] - 24;
	now.x = clamp(now.x, WALL + edge, fight.width - WALL - edge);
	now.y = clamp(now.y, fight.top + 10, fight.bottom - 8);
	const c = now.coat, cx = now.x - c.x, cy = now.y - c.y, off = Math.hypot(cx, cy), pull = Math.max(0, off - (last ? COAT.trails : 0));
	if (off) { c.x += cx / off * pull; c.y += cy / off * pull; }
	if (last) c.y = Math.max(c.y, fight.top + COAT.y - 4);
}
/** What it's up to between one danger and the next, and where it goes. */
function moves(s: Sim, now: Shopping, dt: number): void {
	const { fight } = s, p = fight.player, to = fight.bait ?? p, { rest, turns } = at(s, now), { pulls } = how(s), run = running(now);
	now.minds -= dt;
	if (now.price === LAST) {
		now.on = onCoat(now, p) ? now.on + dt : 0;
		if (now.on > pulls.minds && now.minds <= 0 && p.dashing <= 0) {
			// It drops everything else for that.
			Object.assign(now, { is: 'turns', minds: pulls.again, done: 99, dangers: [...now.dangers.filter((d) => d.left <= 0), { do: 'yank', left: pulls.warns, of: pulls.warns }] });
			sounds(s, 'pulls', now);
		}
	}
	if (now.is === 'dizzy') { if (now.left <= 0) Object.assign(now, { is: 'walks', left: STEADIES }); return; }
	const turn = turnOf(turns, now);
	if (now.is === 'walks' && now.left <= 0) { Object.assign(now, { is: 'turns', since: 0, done: close(s, now) ? 99 : 0 }); }
	if (now.is === 'turns') {
		acts(s, now, turn, to, dt);
		if (now.done >= turn.length && now.dangers.every((d) => d.left <= 0 && d.do !== 'drag' && d.do !== 'whirl' && d.do !== 'run')) { Object.assign(now, { is: 'walks', left: now.stomped ? 0.1 : rest, turn: now.turn + (now.stomped ? 0 : 1) }); }
	}
	if (now.dangers.some((d) => d.do === 'yank')) return;
	if (run) charges(s, now, run, to, dt); else walks(s, now, to, dt);
	trails(s, now);
}
/** With her right up against it, it puts its feet down. Never twice running, or she could keep it at that. */
function close(s: Sim, now: Shopping): boolean {
	const d: Danger = { do: 'stomp', x: now.x, y: now.y, wide: at(s, now).body[0] + 24, deep: 40, left: 0.95, of: 0.95 };
	now.stomped = now.price === 0 && !now.stomped && reaches(now, d, s.fight.player);
	if (now.stomped) now.dangers.push(d);
	return now.stomped;
}
function starts(s: Sim, now: Shopping, part: Swing, to: At): void {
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
			for (const o of now.polishers) if (o.is === 'starts' && reaches(now, d, o)) { stall(o); sounds(s, 'bats', o); }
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
		if (d.left < -d.lasts) { ends(); Object.assign(now, { is: 'dizzy', left: how(s).dizzy, turn: now.turn + 1 }); looses(s); }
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
function clears(s: Sim, now: Shopping, dt: number): void {
	const [x, y] = at(s, now).body, body = { x, y }, { fight } = s, p = fight.player;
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
const wasted = (s: Sim, now: Shopping, o: Polisher): boolean => now.is === 'wobbles' || now.is === 'marked' || (now.is === 'rises' && !running(now)) || (now.is === 'down' && meets(s, now, o) < Infinity && (o.been || meets(s, now, o) + its(s).starts > now.left));
/** Whether the bag's just sent one back where it came from. */
function batted(now: Shopping, o: Polisher): boolean { const ring = whirling(now), off = out(now, o); return !!ring && off > ring.near && off < ring.far && (now.x - o.x) * o.way > 0; }
/** Whether one's run into it. Then it takes its feet, or goes into the heap. */
function caught(s: Sim, now: Shopping, o: Polisher): boolean {
	const e = afoot(s) && body(s.fight), it = e && now.is !== 'asleep' && now.is !== 'gone' ? wide(s, now, o.y) : null;
	if (!e || !it || Math.abs(o.x - it.x) > it.wide) return false;
	if (stands(now)) topples(s, now);
	else if (now.is === 'down' && !o.been) { o.been = true; takes(s, now, e, 'bumps'); }
	sounds(s, 'bumps', o);
	return true;
}

/** With no customer up there's nothing to start one for, and it'd only be in the way of something else she could press. */
export const offers = (s: Sim, { now }: Doing): Polisher | null => { const o = now.polishers[now.by]; return s.fight.over || !s.fight.boss || now.is === 'asleep' || now.is === 'gone' || !o || wasted(s, now, o) ? null : o; };
export function pressed(s: Sim, here: Doing): void {
	const o = offers(s, here);
	if (!o) return;
	start(o, here.part);
	here.now.by = -1;
	sounds(s, 'starts', o);
}
/** How long until the bag's next going round, or Infinity if that isn't what's next. */
function whirls(s: Sim, now: Shopping): number {
	const ring = now.dangers.find((d) => d.do === 'whirl'), turn = turnOf(at(s, now).turns, now), on = now.is === 'turns';
	if (ring) return ring.left;
	const next = turn.find((d, i) => d.do === 'whirl' && (!on || i >= now.done));
	return next ? next.at + next.warns + (on ? -now.since : now.left + (now.is === 'dizzy' ? STEADIES : 0)) : Infinity;
}
/** Whether starting that one this moment brings it down. That's what the marks say, so it's never more than it's sure of. */
export function would(s: Sim, now: Shopping, o: Polisher): boolean {
	if (o.is !== 'dead' || !stands(now)) return false;
	const { starts } = its(s), far = meets(s, now, o), takes = far + starts, ring = whirling(now);
	if (far === Infinity) return false;
	// Something's landing on it before it gets going.
	if (now.dangers.some((d) => (d.do === 'slam' || d.do === 'slap' || d.do === 'stomp') && d.left > 0 && d.left <= starts + 0.02 && reaches(now, d, o))) return false;
	// It's under the coat already, inside the bag.
	if (far === 0 && out(now, o) < 65) return true;
	// The bag's in the way for as long as it goes round, which is well out from its feet, and by then it could be nearer or farther.
	return ring ? takes > ring.lasts + ring.left + 0.7 : takes + 0.35 < whirls(s, now);
}
export const worth = (s: Sim, { now }: Doing): boolean => !!now.polishers[now.by] && would(s, now, now.polishers[now.by]!);
/** Beside one that points at it. */
export function helps({ fight }: Sim, { now }: Doing): Help[] {
	if (!stands(now)) return [];
	const p = fight.player, all = now.polishers.filter((o) => o.is === 'dead' && ((now.price === LAST ? now.coat.x : now.x) - o.x) * o.way > 0);
	// It comes after her, so in the end it's in the row she's in.
	return all.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 1).map((o) => ({ x: clamp(o.x - o.way * 4, WALL + 4, fight.width - WALL - 4), y: o.y, left: 30, must: true, close: 22 }));
}

/** Nothing gets through the coat, but for when it's too dizzy to hold that shut, and then only so much of a price. Out of it there's nothing between them and her. */
export const softens = (s: Sim, { now }: Doing, e: Growth): number => (now.is === 'asleep' || e.id !== s.fight.boss?.id ? 1 : now.is === 'down' ? how(s).hurts : now.is === 'dizzy' && e.health > leaves(s, e, now) ? 1 : 0);
/** With nothing out of the coat to shoot at, she holds on to what she's wound up until there is. */
export const hushed = ({ now }: Doing): boolean => !['asleep', 'dizzy', 'down', 'gone'].includes(now.is) && !now.loose;
/** In a heap it's the first thing she aims at, and on its feet it's the last. */
export const aims = ({ fight }: Sim, { now }: Doing, e: Growth): number => (now.is === 'asleep' || e.id !== fight.boss?.id ? 0 : now.is === 'down' || now.is === 'dizzy' ? 1 : now.loose ? -1 : 0);
