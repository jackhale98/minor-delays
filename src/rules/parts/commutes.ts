import { amount, fields, list, maybe, more, share, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { bring, climbIn, CLIMBS, crowd, farOut, ringOut, roomy } from '../growth.ts';
import { aloft, missed } from '../habits.ts';
import { apart, frozen, noise, say } from '../hits.ts';
import { shutIn } from '../key.ts';
import { type Always, type Help, type Noises, rests } from '../parts.ts';
import { random } from '../random.ts';
import type { Growth, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';
import { gather, leave, type Side, stand, type Waiter } from '../waiting.ts';

/**
 * Trains that end here, on a platform with a track along each edge. One along the back stops with its doors at `back`, and one along the front with
 * them at `front`, so they're at opposite ends. A sign says which the next one's coming to, and `warns` seconds later it's there with its doors
 * open. The first time the sign's right, the second time it's wrong, and after that it `lies` this often. There are `waiting` others about, and
 * `knows` seconds after the sign says anything they go and stand where the train's really coming to. It `stands` for so many seconds and goes back
 * the way it came. The next is announced `every` seconds after that, `sooner` by that much for each there's been, and `starts` is how long before the first.
 *
 * Everybody gets off at once, so whoever's within `rush` of one of its doors as they open is swept out into the middle and loses what she's charged.
 * It doesn't hurt. The floor's marked there `lamp` seconds before, when the light of the train is on the rails.
 *
 * The nests that are nearer to it than to where the other one stops are open for as long as it's in, or all of them if there aren't any. Then
 * whatever hits them counts `times` over. Shut, it only counts for `shut` of what it would. Once there have been `wears` trains their doors have had
 * it, and any that opens stays open. So nobody's there all night.
 *
 * Any nest spits all round now and then. An open one does it every so many seconds, with one of them straight at her, and the first that long after it's opened. `rings` says
 * how many, for the first train, the second and so on, and the last of them goes for any after that. So the end that pays is the dangerous one.
 *
 * `off` is how many get off to go for her, again for each train in turn, and there are more with every minute from home. The kinds in `later` come as
 * well, one off every train from that one on, but never more of them about than two trains bring. None of those get off while there are `most` about
 * already. `cases` of the kind that `carries` always do, if there are that many nests, and those make straight for the nearest that's open. One that gets there `mends` that share of what the nest's lost since the
 * last train went, and what's in `wakes` comes out of it, all charged up. The nest's charged as well, and goes on spitting at her with its door shut
 * until the next train's in. It's never put back to where it was, so however slow she is she gets there. One she's padlocked takes nothing and lets
 * nothing out, so they go to another, or wait at it until it's free.
 */
export interface Commutes { do: 'commutes'; back: number[]; front: number[]; starts: number; every: number; sooner: number; warns: number; knows: number; stands: number; lies: number; waiting: number; rush: number; lamp: number; off: number[]; perMinute: number; most: number; carries: string; cases: number; mends: number; times: number; shut: number; wears: number; later: { from: number; enemy: string }[]; rings: number[]; wakes: { enemy: string; many: number; twist?: string }; /** What she's told as the first of those gets off, and once the sign's had her at the wrong end twice. */ hint?: string; tells?: string; sounds?: Noises & { mends?: string } }
/** The seconds until its doors open, less than nothing since they have. How many there have been, the side it's coming to and the one the sign says, and how many have come to the same one. How many are still to get off, which of the `later` kinds are, and until the next does. Who's waiting, or null until she's come in. What's just been mended, and how long ago. */
export interface Commute { left: number; turn: number; side: Side; said: Side; same: number; cases: number; off: number; big: string[]; next: number; crowd: Waiter[] | null; mended?: { id: number; ago: number; /** Where whoever brought it was. */ x: number; y: number }; /** How much each nest had when the last train went. */ had: [id: number, health: number][]; /** The ones that are open, and the ones that have had one of those since the last train opened its doors. */ open: number[]; charged: number[]; fooled: number; /** Whether she's been told about them. */ shown?: true }
export type Doing = Always<Commutes, Commute>;

export const shape = {
	back: list(more, 1), front: list(more, 1), starts: more, every: more, sooner: amount, warns: more, knows: amount, stands: more, lies: share, waiting: whole, rush: more, lamp: more, off: list(whole, 1), perMinute: amount, most: more, carries: word, cases: whole, mends: share, times: more, shut: share, wears: whole, later: list(fields<Commutes['later'][number]>({ from: whole, enemy: word })), rings: list(more, 1), wakes: fields<Commutes['wakes']>({ enemy: word, many: whole, twist: maybe(word) }), hint: maybe(word), tells: maybe(word),
	sounds: maybe(fields<NonNullable<Commutes['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), mends: maybe(word) }))
};
/** How long it takes to come in and stop, and to be gone again. */
export const TRAIN = { comes: 1.7, goes: 1.5 };
/** How far in from the edge they get off, how long between two of them, and how near a nest is close enough. */
const OFF = { top: 8, bottom: 5, apart: 0.28, into: 4 };
/** How many times she's at the wrong one because of the sign before she's told. */
const FOOLED = 2;
/** How far to each side of the middle of its doors is still that end of the platform, and how far in from the other edge is out of the way. */
const END = { wide: 100, in: 24 };
/** How long the doors have been open before the first of them's out. */
const FIRST = 0.3;
/** How hard it sweeps her along, and for how long she's off her feet. The same for growth, but for what's rooted. */
const RUSH = { her: 300, lasts: 0.7, it: 300 };
/** How far along the platform she can see on any phone. */
const SEES = 170;
/** The soonest the sign ever says there's another one coming after the last has gone. */
const SOONEST = 0.5;
/** How far off an open one spits at her from. It's about as far as she can shoot, and never further than she can see on a small phone. */
const SHOOTS = 186;
/** How long a nest takes to spit. */
const SPITS = 0.3;
/** How long a nest shows that it's had one. */
export const MENDED = 1;

export const wrong = (c: FightContent, part: Commutes, r: Room | null): string[] => {
	if (!r) return ['trains that end somewhere stop in a room, and not along a stretch of line.'];
	const kind = c.enemies[part.carries], { twist } = part.wakes;
	return [
		...[...part.later.map((l) => l.enemy), part.wakes.enemy].filter((id) => !c.enemies[id]).map((id) => `"${id}" comes with its trains, and there's no content/enemies/${id}.json.`),
		...(twist && !c.twists[twist] ? [`what comes out of its nests is "${twist}", and there's no content/twists/${twist}.json.`] : []),
		...(kind ? [] : [`"${part.carries}" gets off its trains, and there's no content/enemies/${part.carries}.json.`]),
		...(kind && !(kind.harmless && !kind.rooted && 'speed' in kind.behavior) ? [`${part.carries} has to be harmless and able to walk, since all it does is get to a nest.`] : []),
		...([...part.back, ...part.front].some((x) => x < WALL + 20 || x > r.width - WALL - 20) ? ['its train\'s doors are past the end of the platform.'] : []),
		...(part.warns < part.knows + TRAIN.comes ? ['whoever\'s waiting has to know before the train\'s in sight.'] : [])
	];
};

/** What it lets in waits as well, when everything's stopped. */
export const waits = true;
/** The strip along that edge that they'll all come out over, from when there's a light on the rails. */
export const soon = (s: Sim, { part, now }: Doing, at: { x: number; y: number }): number => (now.turn && !rests(s.fight) && now.left <= part.lamp && now.left > 0 && covers(s, part, now.side, at) ? now.left : Infinity);
/** To somebody who goes by the sign it's the side that says, until then. */
export const seems = (s: Sim, here: Doing, at: { x: number; y: number }): number => { const { part, now } = here; return now.left > part.lamp && announced(here) && covers(s, part, now.said, at) ? now.left : soon(s, here, at); };
const covers = ({ fight }: Sim, part: Commutes, side: Side, { x, y }: { x: number; y: number }): boolean => doorsOf(part, side).some((d) => Math.hypot(x - d, y - edgeOf(fight, side)) < part.rush);
/** Which of the two places a train stops is nearer to there. */
function nearer({ fight }: Sim, part: Commutes, at: { x: number; y: number }): Side { const off = (side: Side) => Math.min(...doorsOf(part, side).map((x) => Math.hypot(at.x - x, at.y - edgeOf(fight, side)))); return off(-1) < off(1) ? -1 : 1; }
/** Where its doors are, and the edge they're on. */
export const doorsOf = (part: Commutes, side: Side): number[] => (side < 0 ? part.back : part.front);
export const edgeOf = ({ top, bottom }: { top: number; bottom: number }, side: Side): number => (side < 0 ? top : bottom);
export const begins = ({ starts, warns }: Commutes): Commute => ({ left: starts + warns, turn: 0, side: 1, said: 1, same: 0, cases: 0, off: 0, big: [], next: 0, crowd: null, had: [], open: [], charged: [], fooled: 0 });

/** Whether the sign's up, and whether they've all had time to see which side it's really coming to. */
export const announced = ({ part, now }: Doing): boolean => now.turn > 0 && now.left <= part.warns && now.left > -part.stands;
const known = ({ part, now }: Doing): number => (announced({ part, now }) ? part.warns - part.knows - now.left : -1);
/** How far it has to go before it's stopped, out of 1, and whether it's on its way out. Null while it's nowhere near. */
export function rolls({ part, now }: Doing): number | null {
	if (!now.turn || now.left > TRAIN.comes || now.left < -part.stands - TRAIN.goes) return null;
	return now.left > 0 ? (now.left / TRAIN.comes) ** 2 : now.left > -part.stands ? 0 : ((-part.stands - now.left) / TRAIN.goes) ** 2;
}
const nests = ({ fight, content }: Sim): Growth[] => fight.growth.filter((e) => e.nest && e.health > 0 && content.enemies[e.kind]!.rooted);

/** What a list says for this train, counting from the first. */
const nth = (all: number[], turn: number): number => all[Math.min(turn, all.length) - 1]!;
const tally = (s: Sim): [number, number][] => nests(s).map((e) => [e.id, e.health]);

/** The sign says a side. The first time it's right and the second it's wrong, so she's seen both. It never comes to the same one three times running. */
function announce(s: Sim, { part, now }: Doing): void {
	const { run, fight } = s, side: Side = now.same >= 2 || random(run) < 0.5 ? (now.side < 0 ? 1 : -1) : now.side, lies = now.turn === 0 ? false : now.turn === 1 ? true : random(run) < part.lies;
	Object.assign(now, { turn: now.turn + 1, same: side === now.side ? now.same + 1 : 1, side, said: lies ? -side : side, cases: Math.min(part.cases, nests(s).length), off: Math.round(nth(part.off, now.turn + 1) + farOut(s) * part.perMinute), big: part.later.filter((l) => l.from <= now.turn + 1).map((l) => l.enemy), next: FIRST });
	noise(s, part.sounds?.warns, fight.player);
}
/** How many of a kind there are, with any on their way. */
const about = ({ fight }: Sim, kind: string): number => fight.growth.filter((e) => e.kind === kind).length + fight.coming.filter((e) => e.kind === kind).length;
/** Whoever's next gets off, the ones with something to carry first. */
function getOff(s: Sim, { part, now }: Doing): void {
	const { fight } = s, i = now.cases + now.big.length + now.off + now.turn, doors = doorsOf(part, now.side), x = doors[i % doors.length]!, y = now.side < 0 ? fight.top + OFF.top : fight.bottom - OFF.bottom;
	if (now.cases) { now.cases--; fight.coming.push({ kind: part.carries, x, y, left: CLIMBS }); }
	else if (now.big.length) { const kind = now.big.shift()!; if (fits(s, { part, now }) && about(s, kind) < part.later.filter((l) => l.enemy === kind && l.from <= now.turn).length * 2) fight.coming.push({ kind, x, y, left: CLIMBS }); }
	else { now.off--; if (fits(s, { part, now })) climbIn(s, x, y, [], false); }
	now.next = OFF.apart;
}
/** Whether there's room for anybody but a carrier. */
const fits = (s: Sim, { part }: Doing): boolean => roomy(s) && crowd(s, [...s.fight.growth.filter((e) => !e.nest && e.kind !== part.carries), ...s.fight.coming]) < part.most;

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight } = s, { player: p } = fight, done = rests(fight) || !!fight.over;
	if (!now.crowd) Object.assign(now, { crowd: rests(fight) ? [] : gather(s, part.waiting), had: tally(s) });
	const others = now.crowd!;
	if (now.mended && (now.mended.ago += dt) > MENDED) delete now.mended;
	// Once it's over none of them's announced, but one that's in sight comes in and goes, with nobody getting off.
	if (done) { now.crowd = leave(others, dt); if (now.left > TRAIN.comes || !now.turn) return; }
	if (frozen(fight)) return;
	const was = now.left, at = (t: number) => was > t && now.left <= t;
	now.left -= dt;
	if (!done) {
		if (at(part.warns)) announce(s, here);
		if (at(TRAIN.comes)) noise(s, part.sounds?.comes, { x: p.x, y: now.side < 0 ? fight.top : fight.bottom });
		if (at(0)) {
			say(s, { type: 'opens', x: p.x, y: now.side < 0 ? fight.top : fight.bottom });
			sweeps(s, here);
			const all = nests(s), its = now.turn < part.wears ? all.filter((e) => nearer(s, part, e) === now.side) : [];
			Object.assign(now, { open: (its.length ? its : all).map((e) => e.id), charged: [] });
			for (const e of all) if (now.open.includes(e.id)) e.second = nth(part.rings, now.turn);
			if (now.said !== now.side && nearer(s, part, p) === now.said && ++now.fooled === FOOLED && part.tells) say(s, { type: 'hint', of: part.do, says: part.tells, once: true, x: p.x, y: p.y });
		}
		if (!now.shown && part.hint && now.left <= 0 && fight.growth.some((e) => e.kind === part.carries && Math.abs(e.x - p.x) < SEES)) { now.shown = true; say(s, { type: 'hint', of: part.do, says: part.hint, once: true, x: p.x, y: p.y }); }
		if (now.left <= 0 && now.left > -part.stands && (now.cases || now.off || now.big.length) && (now.next -= dt) <= 0) getOff(s, here);
		for (const e of fight.growth) if (e.kind === part.carries && e.health > 0) brings(s, here, e);
		for (const e of nests(s)) if (!shutIn(s, e) && (now.open.includes(e.id) || now.charged.includes(e.id))) riled(s, nth(part.rings, now.charged.includes(e.id) ? part.rings.length : now.turn), e, dt);
	}
	if (at(-part.stands)) { Object.assign(now, { cases: 0, off: 0, big: [], open: now.turn < part.wears ? [] : now.open }); say(s, { type: 'shuts', x: p.x, y: now.side < 0 ? fight.top : fight.bottom }); noise(s, part.sounds?.over, p); }
	if (now.left <= -part.stands - TRAIN.goes) Object.assign(now, { left: Math.max(SOONEST, part.every - now.turn * part.sooner) + part.warns, had: tally(s) });
	const k = known(here);
	if (!done) stand(s, others, k > 0 ? { side: now.side, known: k, front: now.left > 0 ? -1 : fight.width, doors: doorsOf(part, now.side) } : null, dt);
}
/** Everybody gets off at once, and takes along whoever was there. */
function sweeps(s: Sim, { part, now }: Doing): void {
	const { fight } = s, { player: p } = fight;
	if (covers(s, part, now.side, p) && p.dashing <= 0) { Object.assign(p, { thrown: RUSH.lasts, charge: 0, trail: [] }); p.vy -= now.side * RUSH.her; }
	for (const e of fight.growth) if (!e.asleep && !s.content.enemies[e.kind]!.rooted && !aloft(s, e) && covers(s, part, now.side, e)) { e.vy -= now.side * RUSH.it; e.stun = Math.max(e.stun, RUSH.lasts); }
}

/** One that's open or charged spits at her, and doesn't wait as long as usual to do it again once it's finished the last. */
function riled(s: Sim, rings: number, e: Growth, dt: number): void {
	const { behavior: b } = s.content.enemies[e.kind]!, { player: p } = s.fight;
	if (b.do !== 'breed') return;
	if (e.second > rings - SPITS && e.second < b.ringEvery - SPITS) e.second = rings - SPITS;
	if (e.second < dt * 2 && apart(e, p) < SHOOTS) ringOut(s, e, b, Math.atan2(p.y - e.y, p.x - e.x) / (Math.PI * 2) * b.ring);
}

/** The nearest that's open, then the nearest that isn't. One that's padlocked only if there's no other, and then it waits there. */
const nestFor = (s: Sim, { now }: Doing, e: Growth): Growth | undefined => { const far = (n: Growth) => apart(n, e) + (shutIn(s, n) ? 1e5 : now.open.includes(n.id) ? 0 : 1e4); return nests(s).sort((a, b) => far(a) - far(b))[0]; };
/** One with something to carry has got there with it. */
function brings(s: Sim, { part, now }: Doing, e: Growth): void {
	const n = nests(s).find((n) => !shutIn(s, n) && apart(n, e) < s.content.enemies[n.kind]!.size + OFF.into);
	if (!n || aloft(s, e)) return;
	Object.assign(e, { dead: true, health: 0 });
	missed(s, e);
	const had = now.had.find(([id]) => id === n.id)?.[1] ?? n.full, gets = Math.max(0, had - n.health) * part.mends;
	n.health += gets;
	now.mended = { id: n.id, ago: 0, x: e.x, y: e.y };
	if (!now.charged.includes(n.id)) now.charged.push(n.id);
	const { enemy, many, twist } = part.wakes;
	for (let i = 0; i < many && roomy(s) && about(s, enemy) < many * 2; i++) bring(s, enemy, n.x + (i % 2 ? 1 : -1) * (16 + (i >> 1) * 8), n.y + 8, { stun: 0.4, ...(twist && { twist }) });
	say(s, { type: 'fed', id: n.id, kind: n.kind, x: n.x, y: n.y, gets: gets / n.full });
	noise(s, part.sounds?.mends, n);
}
/** Straight to a nest, unless there's bait about. */
export function wants(s: Sim, here: Doing, e: Growth): Growth | null { return e.kind !== here.part.carries || (s.fight.bait && apart(e, s.fight.bait) < 170) ? null : nestFor(s, here, e) ?? null; }
/** They're what matters most, and then whatever's open, so she aims at those first. */
export const aims = (_: Sim, { part, now }: Doing, e: Growth): number => (e.kind === part.carries ? 2 : now.open.includes(e.id) ? 1 : 0);
/** An open nest is soft inside. */
export const softens = ({ fight }: Sim, { part, now }: Doing, e: Growth): number => (now.open.includes(e.id) ? part.times : e.nest && !rests(fight) ? part.shut : 1);

/** At that end of the platform as soon as they've gone to stand there, and once she's there she fights as she would anywhere. */
export function helps(s: Sim, here: Doing): Help[] {
	const { fight } = s, { part, now } = here, doors = doorsOf(part, now.side), mid = doors.reduce((sum, x) => sum + x, 0) / doors.length, off = fight.player.x - mid;
	if (rests(fight) || known(here) < 0.5 || Math.abs(off) < END.wide) return [];
	return [{ x: mid + Math.sign(off) * (END.wide - 20), y: now.side < 0 ? fight.bottom - END.in : fight.top + END.in, left: Math.max(0.2, part.stands + now.left), wide: 20 }];
}
