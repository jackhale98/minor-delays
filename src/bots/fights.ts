import { fightContent, home, lines, rails } from '../content/index.ts';
import { getOffAt, owned, toEnd, toRoom } from '../play/trial.ts';
import { beaten, beyondAt, burnt, holdsOut } from '../rules/beyond.ts';
import { bossOf } from '../rules/boss.ts';
import type { Beyond, FightContent } from '../rules/content.ts';
import { safe } from '../rules/fight.ts';
import { pick } from '../rules/random.ts';
import { Shift } from '../rules/shift.ts';
import { joins, stand, trackOf } from '../rules/track.ts';
import { HELD, meet } from './boss.ts';
import { Bot, buttons } from './bot.ts';
import { Explorer, press } from './explorer.ts';
import { HELD_OUT, kitFor, wayOut } from './kit.ts';

export { kitFor };

// Every fight in the game on its own, from full health, so one change can be measured against all of them.

/** A dark station, a room behind a lit one's own with nests in it, the end of a place, a room at home that something's holding, or a ride past some dark stations, which can be all in one of the special cars, or in cars that are all this full. */
export interface Bout { id: string; name: string; kind: 'station' | 'room' | 'end' | 'held' | 'ride'; line: string; at: string; /** The room it's in, if that isn't settled by the rest. */ room?: string; load?: string; /** Where it sets off, if that isn't home. */ from?: string; /** How many stops from home, and how much of the way that is to the end of its line. */ stops: number; far: number }
export interface Went { won: boolean; seconds: number; /** How many cells it cost her. */ hurt: number; stuck: boolean; hurtBy: Record<string, number> }

/** How many stations a ride goes past, and how long it takes between them. */
const RIDE = 3, HOP = 120;

const named = (room: string, but = '') => room.split('-').filter((word) => word !== but).join(' ');

/** Every one there is, so a new station's in it from the day its file is. Of the stations that share a room, it's the nearest, the farthest and one in between. */
export function bouts(content: FightContent = fightContent): Bout[] {
	const all: Bout[] = [], seen = new Set([home.station]), railways = everywhere();
	for (const [line, { line: { name, stations }, places }] of lines) {
		const where = (id: string) => ({ line, at: id, ...wayOut(railways, line, home.station, id) }), far = (id: string) => where(id).stops;
		// A line that doesn't stop at home is ridden from where she'd change for it.
		const at = stations.reduce((best, s, i) => (far(s.id) < far(stations[best]!.id) ? i : best), 0);
		if (at + RIDE < stations.length) {
			const ride = { kind: 'ride', ...where(stations[at + RIDE]!.id) } as const;
			all.push({ id: `ride-${line}`, name: `${name} ride, ${RIDE} stops`, ...ride });
			for (const room of Object.keys(content.fleets[line]?.special ?? {})) if (!content.rooms[room]!.hidden) all.push({ id: `ride-${line}/${room}`, name: `${name} ride, ${named(room, 'car')}`, room, ...ride });
		}
		// Where cars do something of their own once they're this full, a ride's worth of that stretch.
		for (const { from, does = [] } of places) for (const load of new Set(does.flatMap((part) => ('loads' in part && part.loads) || []))) {
			const to = stations[stations.findIndex((s) => s.id === from) + RIDE];
			if (to) all.push({ id: `ride-${line}/${load}`, name: `${name} ride, ${load}`, kind: 'ride', load, from, ...where(to.id) });
		}
		const own = (id: string) => !!content.beyond[id]?.lights || Object.values(content.rooms).some((r) => r.kind === 'station' && r.at === id && (r.line ?? line) === line);
		const plain = stations.filter((s) => s.id !== home.station && !own(s.id)).sort((a, b) => far(a.id) - far(b.id)), some = new Set([0, plain.length >> 1, plain.length - 1].map((i) => plain[i]?.id));
		for (const s of stations) {
			if (seen.has(s.id) || (!own(s.id) && !some.has(s.id) && !bossOf(content, s.id))) continue;
			seen.add(s.id);
			all.push({ id: s.id, name: s.name, kind: 'station', ...where(s.id) });
			const { lights, by, in: first, rooms = {} }: Partial<Beyond> = beyondAt(content, s.id) ?? {};
			for (const room of lights || by ? Object.keys(rooms) : []) if ((room !== first || by) && content.rooms[room]!.nests && !(bossOf(content, s.id) && content.rooms[room]!.fits === 'end')) all.push({ id: `${s.id}/${room}`, name: `${s.name}, ${named(room)}`, kind: 'room', room, ...where(s.id) });
			if (bossOf(content, s.id)) all.push({ id: `${s.id}-end`, name: `${s.name}, the end`, kind: 'end', ...where(content.beyond[s.id]!.after ?? s.id), at: s.id });
		}
	}
	for (const [room, line] of Object.entries(HELD)) all.push({ id: room, name: content.enemies[content.rooms[room]!.boss!]?.name ?? room, kind: 'held', line, at: home.station, ...HELD_OUT });
	return all;
}

/** The name of the file in `fights/` with how one last went: a station's, with the rest of its rooms and its boss, or one kind of ride's. So two people at two stations never change the same one. */
export const savedIn = (id: string): string => (id.startsWith('ride-') ? id.replace('/', '-') : id.split('/')[0]!.replace(/-end$/, ''));

/** What to send a bot out with. The powers are exactly these: it's given no others on the way. */
export interface Kit { weapon: string; skill: number; bought: string; powers: Record<string, number>; /** Whether it uses what a room gives it. A practiced one does if this doesn't say. */ uses?: boolean }
/** What wakes some of them is her taking what's in there with it, so it goes and does. */
function takes(shift: Shift): void {
	const { fight } = shift.run, lies = shift.content.rooms[fight!.room]!.uses?.find((u) => u.does === 'tool');
	if (lies && holdsOut(fight!)) { Object.assign(fight!.player, { x: lies.x, y: lies.y + 14 }); shift.takeTool(); }
}
const everywhere = () => Object.fromEntries([...lines].map(([id, folder]) => [id, { ...rails(folder), places: folder.places }]));

/** The same, but every car on that line is one of these. */
export const allIn = (content: FightContent, line: string, room: string): FightContent => ({ ...content, fleets: { ...content.fleets, [line]: { ...content.fleets[line]!, ordinary: [room], special: {}, own: {} } } });

/** One fight, until it's won or she's down. */
export function fight(b: Bout, seed: number, { weapon, skill, bought, powers, uses }: Kit, usual: FightContent = fightContent, most = 480): Went {
	const content = b.kind === 'ride' && b.room ? allIn(usual, b.line, b.room) : usual;
	// A room that's shut up until she has what's found there is only a fight once she does.
	const theirs = b.kind === 'room' ? Object.keys(content.weapons).filter((id) => content.weapons[id]!.from === b.at) : [];
	const owns = [...new Set([...owned(content, bought, weapon), ...theirs])], bot = new Bot(seed + 7, skill, uses), luck = { seed: seed + 99 };
	const fresh = () => {
		const from = b.from ?? home.station, direct = lines.get(b.line)!.line.stations.some((s) => s.id === from), shift = Shift.start(content, { seed, weapon, kind: 'day', lines: everywhere(), line: direct ? b.line : home.line, home: from, lit: [from, ...(b.kind === 'end' || b.kind === 'room' ? [b.at] : [])], lights: true, owns }), { run } = shift;
		if (!direct) { const to = joins(run, b.line); run.lit.push(to); Object.assign(run, { at: stand(run.lines, b.line, to), phase: 'fork' }); shift.getOff(); }
		return shift;
	};
	const shift = b.kind === 'held' ? meet(b.id, seed, weapon, bought, content) : fresh(), { run } = shift, explorer = new Explorer(bot), from = run.at.station;
	const give = () => { const cells = (all: Record<string, number>) => Object.entries(all).reduce((sum, [id, level]) => sum + (content.powers[id]!.gives.health ?? 0) * level, 0), more = cells(powers) - cells(run.powers); run.powers = { ...powers }; run.full += more; run.health = Math.min(run.full, run.health + Math.max(0, more)); };
	give();
	if (b.kind === 'station') getOffAt(shift, b.at, false);
	else if (b.kind === 'room') { getOffAt(shift, b.at, false); toRoom(shift, b.room!); }
	else if (b.kind === 'end') { getOffAt(shift, b.at, false); toEnd(shift, false); takes(shift); }
	const lit = run.lit.includes(b.at);
	const won = () => b.kind === 'station' ? !lit && run.cleared.length > 0 : b.kind === 'end' ? beaten(content, run, b.at) : b.kind === 'room' ? burnt(run, b.at) : b.kind === 'held' ? !!run.fight && safe(run.fight) : run.phase === 'fork' && shift.here === b.at;
	const { stations } = trackOf(run), way = stations.indexOf(b.at) > stations.indexOf(from) ? 1 : 0;
	let steps = 0;
	for (; steps < 60 * most && run.phase !== 'over' && !won(); steps++) {
		// Whatever it picks up on the way doesn't count, or the last station would be a test of eight powers and the first of none.
		if (run.phase === 'choose') { shift.choose(pick(luck, run.offers.map((id): [string, number] => [id, 1]))!); give(); }
		else if (run.phase === 'boarding') shift.board({ trip: `bout-${seed}`, service: `bout-${seed}`, direction: way, to: stations.at(way ? -1 : 0)!, load: b.load ?? 'busy', ...(b.load && { loads: Array<string>(6).fill(b.load) }), cars: [] }, HOP);
		else if (run.phase === 'fork') shift.ride(HOP, shift.steps[(seed + run.stops) % shift.steps.length]?.at);
		else if (b.kind === 'ride' && run.fight!.kind !== 'car') shift.step(bot.board(shift, !!way));
		else if (b.kind === 'station' || b.kind === 'room') { const { use, ...input } = explorer.input(shift); if (use) press(shift); else shift.step(input); }
		else { buttons(shift, bot); shift.step(bot.input(shift)); }
	}
	const done = run.phase !== 'over' && won();
	return { won: done, seconds: steps / 60, hurt: Object.values(run.log.hurtBy).reduce((sum, n) => sum + n, 0), stuck: !done && run.phase !== 'over', hurtBy: run.log.hurtBy };
}

const middle = (some: number[]) => some.reduce((sum, n) => sum + n, 0) / (some.length || 1);
/** What a lot of the same fight comes to: how many out of 100 it won, how many cells it cost, how long the ones it won took, and whatever about it somebody should look at. */
export function judge(went: Went[]): { won: number; hurt: number; seconds: number; odd: string[] } {
	const wins = went.filter((w) => w.won), won = Math.round(100 * wins.length / went.length), hurt = +middle(went.map((w) => w.hurt)).toFixed(1), seconds = Math.round(middle(wins.map((w) => w.seconds))), stuck = went.filter((w) => w.stuck).length, odd: string[] = [];
	if (stuck) odd.push(`never finished ${stuck} of ${went.length}`);
	if (won < 5) odd.push('never wins');
	if (won > 98 && hurt < 0.5) odd.push('hardly gets touched');
	if (seconds > 240) odd.push(`takes ${seconds} seconds`);
	return { won, hurt, seconds, odd };
}
/** What something made of the same fights: how many more out of 100 it won, how many more cells they cost, and how many more seconds the ones won both times took. */
export function score(now: Went[], was: Went[]): { won: number; hurt: number; seconds: number } {
	const both = now.flatMap((w, i) => (w.won && was[i]!.won ? [w.seconds - was[i]!.seconds] : []));
	return { won: 100 * middle(now.map((w, i) => +w.won - +was[i]!.won)), hurt: middle(now.map((w, i) => w.hurt - was[i]!.hurt)), seconds: middle(both) };
}
