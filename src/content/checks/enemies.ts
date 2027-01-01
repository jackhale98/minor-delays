import { dodges, rushes } from '../../rules/boss.ts';
import { FOUR, startOf } from '../../rules/parts/shops.ts';
import type { Afoot, Attack, Behavior, Enemy, FightContent, Found, Inside, Leaves, Markdown, Powered, Rides, Roosts, Stage, Swing } from '../../rules/content.ts';
import { isFind } from '../../rules/finds.ts';
import { leans, outOf } from '../../rules/inside.ts';
import { found, knows, type Say, WILD } from './shared.ts';
import { amount, each, fields, flag, list, maybe, more, number, oneOf, parts, share, some, whole, word } from '../shape.ts';

const attack = parts<Attack>({
	strike: { at: amount, warns: more, reach: more, ahead: maybe(more), on: maybe(list(number, 2)), drops: maybe(word), most: maybe(whole) },
	sweep: { at: amount, warns: more, deep: more, speed: more, back: maybe(flag), down: maybe(more), returns: maybe(more), long: maybe(more), harms: maybe(more) },
	fire: { at: amount, warns: more, burns: more, first: maybe(more) },
	surge: { at: amount, warns: more },
	shakes: { at: amount, warns: more },
	shorts: { at: amount, many: whole },
	lean: { at: amount, warns: more, lasts: more, wide: maybe(more) },
	pour: { at: amount, kinds: list(word, 1), most: whole },
	brakes: { at: amount, warns: more, holds: more, throws: more },
	swerves: { at: amount, warns: more },
	crowds: { at: amount, warns: more, lasts: more, deep: more },
	boards: { at: amount, kinds: list(word, 1), most: whole }
});
const swing = parts<Swing>({
	slam: { at: amount, warns: more, reach: more, ahead: maybe(more), drags: maybe(flag) },
	slap: { at: amount, warns: more, reach: more, ahead: maybe(more) },
	whirl: { at: amount, warns: more, lasts: more },
	run: { at: amount, warns: more }
});
const behavior = parts<Behavior>({
	chase: { speed: amount, perMinute: amount, weave: amount },
	lunge: { speed: amount, range: more, windup: amount, rush: more, lasts: more, rest: amount, leaves: maybe(word), shocks: maybe(flag) },
	spit: { near: amount, far: more, speed: amount, strafe: amount, windup: amount, every: more, spitSpeed: more, fan: amount, fanAfter: amount },
	breed: { every: more, crowd: more, ring: amount, ringEvery: more, ringRange: amount, spitSpeed: more },
	follow: { speed: more, perMinute: amount, gap: more },
	steal: { speed: more, flees: more, windup: more, reach: more, rest: amount, patience: more },
	bash: { speed: more, perMinute: amount, range: more, windup: more, reach: more, rest: more },
	mend: { speed: more, cord: more, mends: more, again: more, range: more, windup: more, rest: more },
	hang: { speed: more, still: more, windup: more, reach: more, damage: more, climbs: more, down: more, rest: amount, patience: more },
	boss: {
		wakes: more, feeds: maybe(more), says: maybe(word), stages: list(fields<Stage>({ from: some, turns: list(list(attack(), 1)), runs: maybe(list(fields<NonNullable<Stage['runs']>[number]>({ ride: word, first: more, every: more, turns: list(list(attack(), 1), 1) }), 1)), rest: more, tires: whole, slumps: more, dark: maybe(some), drops: maybe(whole), says: maybe(word), picks: maybe(whole), rocks: maybe(more), falls: maybe(flag) }), 1),
		inside: maybe(fields<Inside>({ cars: list(word, 1), doors: list(number, 1), panes: list(number, 1), waits: amount, paces: more, near: more })), leaves: maybe(fields<Leaves>({ lights: more, chime: more, says: word, shuts: more, goes: more, gone: more })),
		powered: maybe(fields<Powered>({ switches: each(list(more, 2)), near: more, needs: more, stays: more, opens: more, wakes: more, sounds: maybe(fields<NonNullable<Powered['sounds']>>({ starts: maybe(word), stops: maybe(word), opens: maybe(word), shuts: maybe(word) })) })),
		rides: maybe(fields<Rides>({ pace: more, drum: word, lanes: list(more, 2), opens: more, hit: more, thrown: more, stops: more, says: word })),
		roosts: maybe(fields<Roosts>({ hit: more, downs: more, climbs: more, near: more })),
		afoot: maybe(fields<Afoot>({
			prices: list(fields<Markdown>({ from: maybe(some), pace: more, rest: amount, keeps: more, body: list(more, 2), feet: list(more, 2), heap: more, turns: list(list(swing(), 1), 1), rises: list(swing(), 1) }), 1),
			worth: fields<Afoot['worth']>({ falls: some, trips: some, bumps: some, leaves: list(some, 3) }), hurts: more, dizzy: more, pulls: fields<Afoot['pulls']>({ minds: amount, again: more, warns: more, trips: more })
		}))
	}
});
export const enemyShape = fields<Enemy>({ name: maybe(word), tune: maybe(word), pays: maybe(fields<NonNullable<Enemy['pays']>>({ powers: amount, also: list(fields<{ find: string; worth: number }>({ find: word, worth: amount })) })), health: more, size: more, drops: share, swims: maybe(flag), rubber: maybe(some), rooted: maybe(flag), harmless: maybe(flag), steady: maybe(flag), comes: maybe(more), counts: maybe(some), most: maybe(more), needs: maybe(oneOf('door', 'rail')), plain: maybe(flag), overhead: maybe(flag), doorless: maybe(flag), skin: maybe(more), guard: maybe(fields<NonNullable<Enemy['guard']>>({ turns: more })), holds: maybe(flag), behavior: behavior(), found: each(list(fields<Found>(found)), WILD), hidden: maybe(flag) });

/** The longest name that fits over a boss's health. */
const BOSS = 19;
/** Whether anything in this part of a room is called that. */
const names = (what: unknown, id: string): boolean => what === id || (typeof what === 'object' && what !== null && Object.values(what).some((v) => names(v, id)));

/** What's wrong with a boss. */
function checkBoss(c: FightContent, id: string, e: Enemy, stages: Stage[], say: Say): void {
	const known = knows(say);
	const where = `enemies/${id}`;
	if (!e.name) say(`${where}: a boss needs a name, for over its health.`);
	else if (e.name.length > BOSS) say(`${where}: its name is ${e.name.length} characters, and ${BOSS} is the most.`);
	if (!e.rooted || !e.harmless || !e.plain) say(`${where}: a boss is rooted, harmless to touch and plain. What it does is in its turns.`);
	for (const f of e.pays?.also ?? []) { const { find, worth } = f; if (!isFind(c, f)) say(`${where}: it pays a "${find}" worth ${worth}, and there's no such thing to find.`); }
	if (Object.values(e.found).some((f) => f.length)) say(`${where}: a boss is only where a place says it is.`);
	const { inside, leaves, powered, rides, roosts, afoot } = e.behavior as Extract<Behavior, { do: 'boss' }>, rooms = Object.entries(c.rooms).filter(([, r]) => r.boss === id);
	if (!e.hidden && !rooms.length && !Object.values(c.beyond).some((place) => place.boss === id)) say(`${where}: it's never found anywhere.`);
	if (powered) for (const [r, room] of Object.entries(c.rooms)) if (room.lair && Object.values(c.beyond).some((place) => place.boss === id && place.rooms[r])) for (const [ride, [x, y]] of Object.entries(powered.switches)) if (x! < powered.near || x! > room.width - powered.near || y! < room.top + 4 || y! > room.bottom) say(`${where}: she can't stand by the switch for its ${ride} in ${r}.`);
	for (const [r, room] of Object.entries(c.rooms)) if (afoot && (room.boss === id || Object.values(c.beyond).some((place) => place.boss === id && place.rooms[r] && room.fits === 'end')) && !room.does?.some((part) => part.do === 'shops')) say(`${where}: it's on its feet, and nothing in ${r} sees to what it does.`);
	if (afoot) {
		if (afoot.prices.length !== FOUR) say(`${where}: there are ${FOUR} of them in the coat, so it needs ${FOUR} prices, and it has ${afoot.prices.length}.`);
		else if (afoot.prices.filter((p) => p.from === undefined).length !== stages.length) say(`${where}: each of its stages starts with a price, so ${stages.length} of those don't say "from".`);
		else if (afoot.prices.some((_, i) => i && startOf({ stages, afoot }, i) >= startOf({ stages, afoot }, i - 1))) say(`${where}: each of its prices starts with less health than the one before.`);
	}
	if (!afoot) stages.forEach(({ turns, runs }, i) => {
		if (!powered !== !runs) say(`${where}: stage ${i + 1}: ${runs ? 'only a boss that\'s "powered" has rides to run' : 'nothing\'s running, so its mirrors never shut'}.`);
		else if (!runs === !turns.length) say(`${where}: stage ${i + 1}: it needs turns, or rides that take them.`);
		else for (const { ride } of runs ?? []) known(powered!.switches, ride, `${where}: stage ${i + 1}`, 'switch');
	});
	for (const sound of Object.values(powered?.sounds ?? {})) known(c.sounds, sound, where, 'sound');
	stages.forEach(({ turns, falls }, i) => {
		if (falls && (!roosts || i < stages.length - 1)) say(`${where}: stage ${i + 1}: only a boss that "roosts" brings the roof in, and that's the last thing it does.`);
		if (roosts && !falls && !turns.flat().some((part) => part.do === 'shakes')) say(`${where}: stage ${i + 1}: it's up in the roof, and it never shakes it.`);
		if (turns.flat().some((part) => part.do === 'shakes') && (!roosts || falls)) say(`${where}: stage ${i + 1}: there's no roof there for it to shake.`);
	});
	if (roosts) {
		if (!stages.at(-1)!.falls) say(`${where}: it needs a last stage that "falls", or there'd be nothing to bring it down with once the glass is gone.`);
		for (const [r, room] of [...rooms, ...Object.values(c.beyond).filter((place) => place.boss === id).flatMap((place) => Object.keys(place.rooms).map((r) => [r, c.rooms[r]!] as const))]) if (room?.lair && !room.does?.some((part) => part.do === 'glazes')) say(`${where}: it lives up in a glass roof, and ${r} doesn't have one.`);
	}
	if (inside && !inside.panes[inside.waits]) say(`${where}: it waits at window ${inside.waits}, and there are only ${inside.panes.length}, counted from 0.`);
	if (leaves) { const when = [leaves.lights, leaves.chime, leaves.shuts, leaves.goes, leaves.gone]; if (!inside) say(`${where}: there's nothing round it to leave.`); if (when.some((t, i) => i && t <= when[i - 1]!)) say(`${where}: what it was in lights up, chimes, shuts, goes and is gone, in that order.`); }
	if (stages[0]!.from !== 1 || stages.some(({ from }, i) => i && from >= stages[i - 1]!.from)) say(`${where}: its stages start from 1, and each comes after the one before.`);
	known(c.things, rides?.drum, where, 'thing');
	if (rides && c.things[rides.drum] && !c.things[rides.drum]!.rolls) say(`${where}: its ${rides.drum} doesn't roll, so nothing would ever get it open.`);
	if (rides) stages.forEach(({ turns }, i) => { if (!turns.some((all) => all.some((part) => part.do === 'brakes'))) say(`${where}: stage ${i + 1} never brakes, so there's no way to hit it.`); });
	if (inside) stages.forEach(({ turns }, i) => turns.forEach((all, j) => { if (all[0]?.do !== 'lean' && !leans(all)) say(`${where}: stage ${i + 1}, turn ${j + 1}: it never leans out, so there's no way to hit it.`); }));
	stages.forEach(({ turns, runs = [] }, i) => [...turns.map((all, j) => ({ all, which: `turn ${j + 1}`, every: Infinity })), ...runs.flatMap(({ ride, every, turns }) => turns.map((all, j) => ({ all, which: `${ride}, turn ${j + 1}`, every })))].forEach(({ all, which, every }) => all.forEach((part, k) => {
		const at = `${where}: stage ${i + 1}, ${which}`;
		if (part.at >= every) say(`${at}: its ${part.do} starts ${part.at} seconds in, and the next turn comes after ${every}.`);
		if (part.do === 'strike' && part.drops !== undefined) known(c.enemies, part.drops, at, 'enemy');
		if (rushes(all).includes(part)) say(part.do === 'surge' ? `${at}: its water goes live too soon after the floor catches fire to tell them apart.` : `${at}: she couldn't get out of the way of its ${part.do}, with the floor on fire all round her. It has to land later.`);
		if (part.do === 'fire' && part.first !== undefined && part.first < part.warns) say(`${at}: its first fire should have a longer warning than the rest, and not a shorter one.`);
		if (k && part.at < all[k - 1]!.at) say(`${at}: its parts should be in the order they start.`);
		if (!dodges(part)) say(`${at}: nobody could get out of the way of its ${part.do}. It needs a longer warning.`);
		if (!rides && (part.do === 'brakes' || part.do === 'swerves' || part.do === 'crowds' || part.do === 'boards')) say(`${at}: only a boss that "rides" a train has a turn that ${part.do}.`);
		if (part.do === 'pour' || part.do === 'boards') for (const kind of part.kinds) known(c.enemies, kind, at, 'enemy');
		if (!inside && (part.do === 'lean' || part.do === 'pour')) say(`${at}: only a boss that's "inside" something can ${part.do === 'lean' ? 'lean out of it' : 'let anything out'}.`);
		for (const [r, room] of inside ? rooms : []) if (part.do === 'strike' && part.on && room.lair) for (const x of leans(all)?.wide ? [room.lair!.x] : outOf(inside!, room)) for (const way of leans(all)?.wide ? [1, -1] : [x < room.width / 2 ? 1 : -1]) if (x + part.on[0] * way < 0 || x + part.on[0] * way > room.width || part.on[1] < 0 || part.on[1] > room.bottom - room.top) say(`${at}: its strike at ${part.on.join(', ')} is off the floor of ${r}.`);
	})));
}
/** What's wrong with the growth. */
export function checkEnemies(c: FightContent, say: Say): void {
	const known = knows(say);
	for (const [id, e] of Object.entries(c.enemies)) {
		if (e.behavior.do === 'lunge') known(c.things, e.behavior.leaves, `enemies/${id}`, 'thing');
		if (e.behavior.do === 'boss') { checkBoss(c, id, e, e.behavior.stages, say); continue; }
		if (e.name || e.pays) say(`enemies/${id}: only a boss has its name on screen, or pays anything.`);
		if (!Object.values(e.found).some((f) => f.length) && !Object.values(c.rooms).some((r) => r.nests?.enemy === id || r.joins?.some((j) => j.enemy === id) || r.does?.some((d) => names(d, id)))) say(`enemies/${id}: it's never found anywhere.`);
	}
}
