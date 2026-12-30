import { amount, fields, maybe, more, number, whole, word } from '../../content/shape.ts';
import type { FightContent, Room } from '../content.ts';
import { spawn } from '../growth.ts';
import { aloft } from '../habits.ts';
import { apart, hit, noise } from '../hits.ts';
import { lurch, planted } from '../jolt.ts';
import { type Always, type Help, type Noises, been, rests } from '../parts.ts';
import type { Growth, Sim } from '../state.ts';
import { WALL } from '../surroundings.ts';

type At = { x: number; y: number };
/**
 * A track runs along the top of the room, this `deep`, with a live rail on it. Growth goes to the rail first and feeds off it, up to `most` of
 * them at a time, and each comes away stronger and faster once it's had `takes` seconds of it. There's a button on the floor. Standing on it sends a
 * train down the track, flat out, `warns` seconds later, and whatever's on the track takes this much `damage`. The nests are shaken for `shakes`,
 * and other growth is off its feet but for whatever's braced. It `cools` for so many seconds before the next, and she has to step off the button
 * first. It never hits her, or throws her about. It won't come while she's on the track, it waits at the end until she's off, and there's no way onto the track while it's
 * going by. One of the `first` is standing on the button as she comes in, with this `many` more at the rail. `train` is what goes by, `pad` the button and
 * `signal` what says when it's ready, this far along with its foot on this row.
 */
export interface Sends { do: 'sends'; deep: number; train: string; pad: string; signal?: { thing: string; x: number; row: number }; button: At; feeds: { takes: number; health: number; speed: number; most: number }; warns: number; cools: number; damage: number; shakes: number; first?: { enemy: string; many: number }; sounds?: Noises & { ready?: string; waits?: string } }
/** Who's at the rail or on the way to it, where along it, and how long they've had. */
export interface Eats { id: number; x: number; had: number }
/** The seconds until the train's there, or less than nothing while it's going by. Whether it's waiting for her to get off the track, and whether it has. The seconds until the next can go, whether she's been off the button since, and how many there have been. */
export interface Sent { left: number | null; held: boolean; waited?: boolean; cools: number; armed: boolean; runs: number; first: boolean; eats: Eats[] }
export type Doing = Always<Sends, Sent>;

export const shape = {
	deep: more, train: word, pad: word, signal: maybe(fields<NonNullable<Sends['signal']>>({ thing: word, x: number, row: number })), button: fields<At>({ x: number, y: number }), feeds: fields<Sends['feeds']>({ takes: more, health: more, speed: more, most: whole }), warns: more, cools: more, damage: whole, shakes: amount,
	first: maybe(fields<NonNullable<Sends['first']>>({ enemy: word, many: whole })), sounds: maybe(fields<NonNullable<Sends['sounds']>>({ warns: maybe(word), comes: maybe(word), over: maybe(word), ready: maybe(word), waits: maybe(word) }))
};

/** How long a train is, and how long it takes to go by. */
export const TRAIN = { long: 560, passes: 0.8 };
/** How far from the track her feet have to be before it comes, which is as near as she can get while it does. */
export const CLEAR = 3;
/** How near the button counts as on it, along and down. */
export const BUTTON = { wide: 17, deep: 11 };
/** How far down the track the rail is, and how much of it each of them needs. How far off growth can smell it, how close she has to be for it to forget, how fast it gets there if it hardly walks, and how close is close enough. */
const RAIL = { down: 0.36, each: 22, sees: 190, her: 34, pace: 40, at: 3 };
/** It pulls up for her if she's on the track this long before it's there, or any time after that. How long after she comes in the first one's due. How many at the rail make it worth sending one. */
const STOPS = 0.3, FIRST = 3.4, CROWD = 3;

export const wrong = (c: FightContent, part: Sends, r: Room | null): string[] => {
	if (!r) return ['a button that sends trains goes in a room, and not along a stretch of line.'];
	const { x, y } = part.button, edge = r.top + part.deep;
	return [
		...(part.deep > (r.bottom - r.top) / 3 ? ['its track takes up more than a third of the floor.'] : []),
		...(x < WALL + BUTTON.wide || x > r.width - WALL - BUTTON.wide || y > r.bottom - BUTTON.deep ? ['its button isn\'t on the floor.'] : []),
		...(y - BUTTON.deep < edge ? ['its button is on the track.'] : []),
		...(part.first && !c.enemies[part.first.enemy] ? [`there's "${part.first.enemy}" on its track, and no content/enemies/${part.first.enemy}.json.`] : []),
		...(r.nests?.at ?? []).filter((n) => n.y < edge).map(() => 'there\'s a nest on its track.')
	];
};

const edgeOf = ({ fight }: Pick<Sim, 'fight'>, { deep }: Sends): number => fight.top + deep;
/** Where the rail is. */
export const railAt = ({ top }: { top: number }, { deep }: Sends): number => top + deep * RAIL.down;
export const onButton = ({ button: b }: Sends, at: At): boolean => ((at.x - b.x) / BUTTON.wide) ** 2 + ((at.y - b.y) / BUTTON.deep) ** 2 < 1;
/** How far along the front of it is, once it's going by. */
export const front = ({ fight }: Pick<Sim, 'fight'>, { now }: Doing): number => (now.left === null || now.left > 0 ? 0 : -now.left / TRAIN.passes * (fight.width + TRAIN.long));
export const ready = ({ now }: Doing): boolean => now.left === null && now.cools <= 0;

/** It never hurts her, moves her or throws her. All it can do is keep her off the track while it goes by. */
export const spares = true;
export const soon = (): number => Infinity;
export const begins = ({ first }: Sends, lit: boolean): Sent => ({ left: null, held: false, cools: 0, armed: true, runs: 0, first: !!first && !lit, eats: [] });

/** Whether it's after what's in the rail: it hasn't had any, it isn't in the middle of something, and she isn't right there. */
function hungry(s: Sim, e: Growth): boolean {
	const { counts = 1, harmless, rooted } = s.content.enemies[e.kind]!;
	return e.health > 0 && !e.asleep && e.stun <= 0 && !e.fed && !harmless && !rooted && counts > 0.5 && e.stage === 0 && !aloft(s, e) && apart(e, s.fight.player) > RAIL.her;
}
/** The nearest free bit of rail. */
function placeOn({ fight }: Sim, part: Sends, eats: Eats[], e: At): number | undefined {
	return Array.from({ length: Math.floor((fight.width - WALL * 2) / RAIL.each) }, (_, i) => WALL + (i + 0.5) * RAIL.each).filter((x) => !eats.some((o) => Math.abs(o.x - x) < RAIL.each - 1) && Math.hypot(x - e.x, railAt(fight, part) - e.y) < RAIL.sees).sort((a, b) => Math.abs(a - e.x) - Math.abs(b - e.x))[0];
}

function send(s: Sim, { part, now }: Doing, left: number): void {
	Object.assign(now, { left, armed: false, runs: now.runs + 1 });
	noise(s, part.sounds?.warns, part.button);
}
/** Whatever's on the track, as the front of it gets there. */
function sweep(s: Sim, here: Doing): void {
	const { part } = here, far = front(s, here);
	for (const e of [...s.fight.growth]) if (e.x < far && e.y < edgeOf(s, part) && !aloft(s, e) && !s.content.enemies[e.kind]!.rooted) { e.stun = Math.max(e.stun, 1); hit(s, e, part.damage, { place: true, pushX: 420 }); }
}

export function step(s: Sim, here: Doing, dt: number): void {
	const { part, now } = here, { fight, content } = s, p = fight.player, edge = edgeOf(s, part), on = p.y < edge + CLEAR, done = rests(fight) || !!fight.over;
	if (now.first && (done || been(s))) now.first = false;
	if (now.first) {
		now.first = false;
		const { enemy, many } = part.first!, from = fight.width / 2 - (many - 1) / 2 * RAIL.each;
		for (let i = 0; i < many; i++) { const x = from + i * RAIL.each; now.eats.push({ id: spawn(s, enemy, x, railAt(fight, part)).id, x, had: 0 }); }
		spawn(s, enemy, part.button.x, part.button.y, { stun: FIRST / 2 });
		send(s, here, FIRST);
	}
	// Once it's all over nothing sets off, but what's going by goes by.
	if (done && now.left !== null && now.left > 0) { Object.assign(now, { left: null, held: false }); delete now.waited; }
	if (now.left !== null && now.left > 0) {
		const held = on && now.left - dt < STOPS;
		if (held && !now.held) noise(s, part.sounds?.waits, { x: 0, y: fight.top });
		now.held = held;
		if (held) now.waited = true;
		if (!held && (now.left -= dt) <= 0) {
			noise(s, part.sounds?.comes, { x: p.x, y: fight.top });
			// The floor shakes, and growth goes over. Nothing it does may look as if it hit her.
			lurch(s, 1, (e) => planted(s, e) || e.y < edge, { her: false });
			if (part.shakes) for (const e of [...fight.growth]) if (content.enemies[e.kind]!.rooted) hit(s, e, part.shakes, { place: true });
		}
	} else if (now.left !== null) {
		now.left -= dt;
		if (now.left < -TRAIN.passes) { Object.assign(now, { left: null, cools: part.cools }); delete now.waited; }
	} else if (now.cools > 0 && (now.cools -= dt) <= 0 && !done) noise(s, part.sounds?.ready, part.button);
	if (now.left !== null && now.left <= 0) {
		// This is after everything that moves her, so whatever pushed or threw her she's no nearer than this.
		if (on) Object.assign(p, { y: edge + CLEAR, vy: Math.max(0, p.vy) });
		sweep(s, here);
	}
	if (!onButton(part, p)) now.armed = true;
	else if (now.armed && ready(here) && !done) send(s, here, part.warns);
	if (done) { now.eats = []; return; }
	const alive = new Map(fight.growth.map((e) => [e.id, e]));
	now.eats = now.eats.filter(({ id }) => { const e = alive.get(id); return !!e && hungry(s, e); });
	for (const e of fight.growth) if (now.eats.length < part.feeds.most && !now.eats.some((o) => o.id === e.id) && hungry(s, e)) { const x = placeOn(s, part, now.eats, e); if (x !== undefined) now.eats.push({ id: e.id, x, had: 0 }); }
	for (const o of now.eats) {
		const e = alive.get(o.id)!;
		if (apart(e, { x: o.x, y: railAt(fight, part) }) > RAIL.at || (o.had += dt) < part.feeds.takes) continue;
		const extra = e.full * part.feeds.health;
		Object.assign(e, { fed: part.feeds.speed, full: e.full + extra, health: e.health + extra });
		fight.happened.push({ type: 'fed', id: e.id, kind: e.kind, x: e.x, y: e.y });
	}
}

/** Up to the rail, and there it stays till it's had enough. */
export function walks(s: Sim, { part, now }: Doing, e: Growth, dt: number): [number, number] | null {
	const o = now.eats.find((o) => o.id === e.id);
	if (!o || !hungry(s, e)) return null;
	const { behavior } = s.content.enemies[e.kind]!, y = railAt(s.fight, part), d = Math.hypot(o.x - e.x, y - e.y), fast = Math.min(Math.max(RAIL.pace, 'speed' in behavior ? behavior.speed : 0), d / dt);
	if (d > 1) e.face = o.x > e.x ? 1 : -1;
	return d < 0.01 ? [0, 0] : [(o.x - e.x) / d * fast, (y - e.y) / d * fast];
}
export const leads = (e: Growth, { now }: Doing): boolean => now.eats.some((o) => o.id === e.id);
/** How many are at the rail. */
export const feeding = ({ fight }: Pick<Sim, 'fight'>, { part, now }: Doing): Eats[] => now.eats.filter((o) => { const e = fight.growth.find((e) => e.id === o.id); return !!e && Math.abs(e.y - railAt(fight, part)) < RAIL.at + 2; });

/** On the button when there's a crowd on the track, and off it again so it'll work the next time. */
export function helps(s: Sim, here: Doing): Help[] {
	const { part, now } = here, { fight } = s, all = feeding(s, here), { x, y } = part.button;
	if (rests(fight) || now.left !== null) return [];
	if (!now.armed) return [{ x: x + (fight.player.x < x ? -1 : 1) * (BUTTON.wide + 12), y: y + BUTTON.deep + 6, left: Math.max(1, now.cools) }];
	// Fewer will do if one of them's nearly had enough.
	const had = Math.max(0, ...all.map((o) => o.had));
	return ready(here) && (all.length >= CROWD || (all.length > 1 && had > part.feeds.takes / 2)) ? [{ x, y, left: Math.max(0.5, part.feeds.takes - had - part.warns) }] : [];
}
