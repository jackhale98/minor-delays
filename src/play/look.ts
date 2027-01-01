import { HELD_OUT, kitFor, wayOut } from '../bots/kit.ts';
import type { Line } from '../content/types.ts';
import { goIn } from '../rules/beyond.ts';
import { bossIn } from '../rules/boss.ts';
import type { FightContent, Way } from '../rules/content.ts';
import { enter } from '../rules/fight.ts';
import { gatesOf, roomFor } from '../rules/home.ts';
import type { Trundles } from '../rules/parts/trundles.ts';
import { Shift, type Start } from '../rules/shift.ts';
import type { Fight } from '../rules/state.ts';
import { ahead, stand, trackOf } from '../rules/track.ts';
import { bring, owned, say, wonFor } from './trial.ts';

// For looking at rooms, behind ?test: any one of them, anywhere it could be, at any hour. What's chosen is in the page's address, so a
// link opens exactly that. A page opened that way keeps its save to itself, and nothing in it is written down.

export const HOURS = ['day', 'dusk', 'night'] as const;
/** The room, the station it's at or the one before it, the sky, what she's holding, what's in there with her, a power to try, and which things are loose in it, with commas between. An empty one is as it'd be in the game. */
export interface Look { room: string; at: string; hour: '' | (typeof HOURS)[number]; weapon: string; growth: string; power?: string; loose?: string }
/** Nothing to fight but the nests. */
export const NONE = 'none';
/** As her power: whatever somebody would have by then, things bought too. */
export const USUAL = 'usual';

type Lines = ReadonlyMap<string, { line: Line }>;
/** The room it is once it's hers, for one that's how a room at home was before that. */
const later = ({ rooms }: FightContent, id: string) => Object.keys(rooms).find((r) => rooms[r]!.kind === 'home' && rooms[r]!.before === id);
/** Whether it's the way home is before she's lit it for the first time, and whether it's the platform of a station whose nests are in a room off it. */
const overrun = (content: FightContent, id: string) => later(content, id) !== undefined, waits = ({ rooms }: FightContent, id: string) => Object.values(rooms).some((r) => r.kind === 'stop' && r.before === id);
/** The stations a room can be at, or none if it's always at home. */
export function stationsFor(content: FightContent, lines: Lines, home: string, room: string): { id: string; name: string }[] {
	const r = content.rooms[room]!, all = [...lines.values()].flatMap(({ line }) => line.stations.map(({ id, name }) => ({ id, name }))).filter((s, i, of) => of.findIndex((o) => o.id === s.id) === i);
	if (r.kind === 'home' || r.kind === 'platform' || r.kind === 'passage' || overrun(content, room)) return [];
	if (r.kind === 'beyond') { const places = all.filter((s) => content.beyond[s.id] && !content.beyond[s.id]!.lights), its = all.filter((s) => content.beyond[s.id]?.rooms[room]); const like = places.filter((s) => Object.keys(content.beyond[s.id]!.rooms).some((id) => content.rooms[id]!.theme === r.theme)); return its.length ? its : like.length ? like : places; }
	if (waits(content, room)) return all.filter((s) => content.beyond[s.id]?.lights);
	if (r.at) return all.filter((s) => s.id === r.at);
	// A car, a tunnel or a bus is on the way from one to the next, so it can't be at the last.
	const last = new Set([...lines.values()].map(({ line }) => line.stations.at(-1)!.id));
	return all.filter((s) => (r.kind === 'car' || r.kind === 'tunnel' || r.kind === 'bus' ? !last.has(s.id) : s.id !== home));
}
/** Every room there's a way to look at, by what kind it is. */
export function roomsIn(content: FightContent, lines: Lines, home: string): { kind: string; rooms: { id: string; name: string }[] }[] {
	const all = Object.keys(content.rooms).filter((id) => { const { kind } = content.rooms[id]!; return kind === 'home' || kind === 'platform' || kind === 'passage' || overrun(content, id) || stationsFor(content, lines, home, id).length; });
	return [...new Set(all.map((id) => content.rooms[id]!.kind))].map((kind) => ({ kind: say(kind), rooms: all.filter((id) => content.rooms[id]!.kind === kind).map((id) => ({ id, name: say(id) })) }));
}

/** Where a room can be, for finding one without knowing what it's called: a station, home, on the way from one to the next, or nowhere yet. */
export const HOME = 'home', WAY = 'way', SPARE = 'spare';
/** What's at a station: whatever's off its platform, with the boss that's in it, and then the platform dark and lit. */
export function roomsAt(content: FightContent, lines: Lines, home: string, at: string): { id: string; name: string }[] {
	const { rooms } = content, place = content.beyond[at], off = Object.keys(place?.rooms ?? {}).map((id) => { const boss = bossIn(content, at, id); return { id, name: boss && !boss.still ? `${say(id)}: ${content.enemies[boss.kind]!.name ?? 'boss'}` : say(id) }; });
	const platform = (kind: string, name: string) => { const all = Object.keys(rooms).filter((id) => rooms[id]!.kind === kind && !overrun(content, id) && (kind === 'stop' || waits(content, id) === !!place?.lights) && stationsFor(content, lines, home, id).some((s) => s.id === at)), own = all.filter((id) => rooms[id]!.at === at); return (own.length ? own : all.filter((id) => !rooms[id]!.at)).map((id) => ({ id, name })); };
	return [...off, ...platform('station', 'Platform, dark'), ...platform('stop', 'Platform, lit')];
}
/** Where the one she's looking at is. */
export function whereIs(content: FightContent, { room, at }: Pick<Look, 'room' | 'at'>): string {
	const { kind } = content.rooms[room]!;
	return kind === 'car' || kind === 'tunnel' || kind === 'bus' ? WAY : kind === 'beyond' ? (content.beyond[at]?.rooms[room] ? at : SPARE) : kind === 'home' || kind === 'platform' || kind === 'passage' || overrun(content, room) ? HOME : at;
}
/** What there is somewhere. */
export function roomsWhere(content: FightContent, lines: Lines, home: string, where: string): { id: string; name: string }[] {
	if (where !== HOME && where !== WAY && where !== SPARE) return roomsAt(content, lines, home, where);
	return roomsIn(content, lines, home).flatMap((k) => k.rooms).filter(({ id }) => (where === SPARE ? content.rooms[id]!.kind === 'beyond' && !Object.values(content.beyond).some((b) => b.rooms[id]) : content.rooms[id]!.kind !== 'beyond' && whereIs(content, { room: id, at: '' }) === where));
}

/** Every power there is to try, by name. */
export const powersIn = ({ powers }: FightContent): { id: string; name: string }[] => Object.entries(powers).filter(([, p]) => !p.hidden).map(([id, { name }]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));

/** What an address asks to look at, or null if it isn't a room there is. Whatever else it gets wrong is left as it'd be in the game. */
export function asked(content: FightContent, lines: Lines, home: string, search: string): Look | null {
	const q = new URLSearchParams(search), room = q.get('room') ?? '', of = <T extends string>(key: string, all: readonly T[]): T | '' => all.find((v) => v === q.get(key)) ?? '';
	if (!Object.hasOwn(content.rooms, room)) return null;
	const power = of('power', [USUAL, ...powersIn(content).map(({ id }) => id)]), out = (q.get('loose') ?? '').split(',').filter((id) => Object.hasOwn(content.things, id)).join();
	return fits(content, lines, home, { room, at: q.get('at') ?? '', hour: of('hour', HOURS), weapon: of('weapon', Object.keys(content.weapons)), growth: of('growth', [NONE, ...Object.keys(content.enemies)]), ...(power && { power }), ...(out && { loose: out }) });
}
/** The same, with a station the room can be at. */
export function fits(content: FightContent, lines: Lines, home: string, look: Look): Look {
	const all = stationsFor(content, lines, home, look.room).map((s) => s.id), out = all.indexOf(home);
	return { ...look, at: all.length ? (all.includes(look.at) ? look.at : all[Math.min(out + 1, all.length - 1)]!) : home };
}
/** The end of the address for it. */
export const addressOf = (look: Look): string => `?test&${new URLSearchParams(Object.entries(look).filter(([, v]) => v)).toString()}`;

/** The content with a room no place has used yet joined to the way in of one that could. */
const spare = (content: FightContent, { room, at }: Look): FightContent => { const place = content.beyond[at]; return content.rooms[room]!.kind !== 'beyond' || place!.rooms[room] ? content : { ...content, beyond: { ...content.beyond, [at]: { ...place!, rooms: { ...place!.rooms, [room]: { left: { to: place!.in } } } } } }; };
/** Only this one of its kind, so whatever picks a room picks it. A dark platform is the whole fight, unless it's the one that waits for a room off it. */
const only = (content: FightContent, room: string): FightContent => ({ ...content, beyond: Object.fromEntries(Object.entries(content.beyond).map(([id, b]) => [id, b.lights && content.rooms[room]!.kind === 'station' ? { ...b, hidden: !waits(content, room) } : b])), rooms: Object.fromEntries(Object.entries(content.rooms).map(([id, r]) => [id, r.kind !== content.rooms[room]!.kind || overrun(content, id) || waits(content, id) ? r : { ...r, at: undefined, line: undefined, hidden: id !== room }])) });
/** Long enough that nobody's looking when it gets there. */
const FOREVER = 1e6;

/** What the balance bots would take into that room with that weapon. At home that's nothing, unless something's holding the room. */
export function usualFor(content: FightContent, rails: Start['lines'], home: string, { room, at }: Look, weapon: string): ReturnType<typeof kitFor> {
	const out = overrun(content, room) && content.rooms[room]!.boss ? HELD_OUT : wayOut(rails, Object.keys(rails).find((id) => rails[id]!.stations.includes(at))!, home, content.beyond[at]?.rooms[room] ? content.beyond[at]!.after ?? at : at, content);
	return kitFor(out, weapon, content);
}

/** Whatever a room has that only puts some of its things out at a time. */
const loose = ({ does }: Pick<Fight, 'does'>) => does.flatMap((here) => (here.part.do === 'trundles' ? [here as { part: Trundles }] : []))[0];
/** Every lot of things that could be loose in the room she's in, as the address has them. */
export function lots(fight: Pick<Fight, 'does'>): { id: string; name: string }[] {
	const part = loose(fight)?.part, some = (left: string[], many: number): string[][] => (many ? left.flatMap((id, i) => some(left.slice(i + 1), many - 1).map((more) => [id, ...more])) : [[]]);
	return part ? some(part.has.map(({ thing }) => thing), part.many).map((all) => ({ id: all.join(), name: all.map(say).join(', ') })) : [];
}

/** Puts her in a room the way the game would. */
export function stage(all: FightContent, from: Omit<Start, 'line' | 'home'>, home: { line: string; station: string }, look: Look): Shift {
	const whole = spare(all, look), { kind } = whole.rooms[look.room]!, content = kind === 'car' ? whole : only(whole, look.room), first = overrun(whole, look.room), its = kind === 'home' ? look.room : later(whole, look.room), station = (its && whole.rooms[its]!.at) || home.station, start = { ...from, line: (its && whole.rooms[its]!.line) || home.line, home: station, won: first ? undefined : its ? [its] : wonFor(whole, home.line, Object.keys(from.lines).find((id) => from.lines[id]!.stations.includes(look.at)) ?? home.line), alerts: [], weapon: look.weapon || from.weapon };
	// If it's another line's room, or on that line, she came through the gate to it.
	if (its && its !== roomFor(whole, home.line)) start.opened = gatesOf(whole, its);
	if (look.power === USUAL) start.owns = [...start.owns ?? [], ...owned(content, usualFor(whole, start.lines, home.station, look, start.weapon).bought, start.weapon)];
	const shift = Shift.start(content, { ...start, lights: kind !== 'platform', lit: first ? [] : [station] }), { run } = shift;
	if (first || kind === 'home' || kind === 'platform') return shift;
	if (kind === 'passage') { enter(content, run, look.room, home.station).fight.player.x = 60; return shift; }
	const line = whole.rooms[look.room]!.line ?? Object.keys(run.lines).find((id) => run.lines[id]!.platforms[look.at])!;
	run.at = stand(run.lines, line, look.at);
	run.been.push(look.at);
	run.train = null;
	if (kind === 'beyond') {
		// The first of them she's come down to, and the rest are through a door.
		const { rooms, lights, in: down } = whole.beyond[look.at]!, doors = Object.entries(rooms[look.room]!), [way = null] = look.room === down ? [] : doors.find(([, d]) => d.to && !d.by) ?? doors[0] ?? [];
		// Some keep their station dark until they're clear.
		if (!lights) run.lit.push(look.at);
		run.beyond = { place: look.at, seconds: 0, taken: [], rooms: {} };
		goIn(content, run, look.room, way as Way | null);
	} else if (kind === 'car') {
		const load = 'packed', to = ahead(trackOf(run), look.at, 1).at(-1)!;
		run.phase = 'boarding';
		shift.board({ trip: 'look', service: 'look', direction: 1, to, load, loads: Array<string>(6).fill(load), cars: [] }, 120);
		enter(content, run, look.room, look.at, { length: FOREVER, left: FOREVER, nextWave: 1.2, load: content.shifts.loads[load]!.growth });
	} else if (kind === 'bus') {
		// Up the stairs from the platform, on a line that's all buses.
		run.buses = [[]];
		if (look.at !== home.station) { run.lit.push(look.at); run.phase = 'fork'; shift.getOff(); }
		const { x, y } = content.rooms[run.fight!.room]!.uses!.find((u) => u.does === 'bus')!;
		Object.assign(run.fight!.player, { x, y });
		shift.catch(1);
		Object.assign(run.fight!, { length: FOREVER, left: FOREVER });
	} else {
		if (kind === 'stop') run.lit.push(look.at);
		run.direction = 1;
		run.phase = 'fork';
		if (kind === 'tunnel') shift.ride(0); else shift.getOff();
	}
	const here = look.loose && run.fight && loose(run.fight);
	if (here) { const has = here.part.has.filter(({ thing }) => look.loose!.split(',').includes(thing)); if (has.length) here.part = { ...here.part, has, many: has.length }; }
	return shift;
}

/** A room she's looking at. */
export class Looking {
	readonly shift: Shift;
	/** What could be loose in it. */
	readonly lots: ReturnType<typeof lots>;
	constructor(readonly content: FightContent, from: Omit<Start, 'line' | 'home'>, home: { line: string; station: string }, readonly look: Look) {
		this.shift = stage(content, from, home, look);
		this.lots = look.loose ? lots(stage(content, from, home, { ...look, loose: '' }).run.fight!) : lots(this.shift.run.fight!);
		const { run } = this.shift, fight = run.fight!;
		// Some are no use without another.
		const powers = !look.power ? [] : look.power === USUAL ? Object.keys(usualFor(content, from.lines, home.station, look, run.weapon).powers) : [...content.powers[look.power]!.needs ?? [], look.power];
		for (const id of powers) { const { health = 0 } = content.powers[id]!.gives; run.powers[id] = 1; run.full += health; run.health += health; }
		if (look.growth) Object.assign(fight, { growth: fight.growth.filter((e) => e.nest), coming: [], nextWave: FOREVER });
	}
	/** After each step of the rules. There's always one more of whatever she asked for. */
	step(): void {
		const { run } = this.shift, fight = run.fight, { growth } = this.look;
		if (!growth || !fight || fight.over) return;
		fight.nextWave = FOREVER;
		if (growth !== NONE && ![...fight.growth, ...fight.coming].some((e) => e.kind === growth)) bring(this.content, run, growth);
	}
}
