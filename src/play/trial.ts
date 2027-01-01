import { misfits, wears, worn } from '../art/wear.ts';
import type { Sheet } from '../art/grids.ts';
import { goIn, nestless } from '../rules/beyond.ts';
import { bossIn, bossMark } from '../rules/boss.ts';
import type { Door, FightContent, Place, Way, Worn } from '../rules/content.ts';
import { apart, suits } from '../rules/hits.ts';
import { roomFor } from '../rules/home.ts';
import { between as among, pick } from '../rules/random.ts';
import { Shift } from '../rules/shift.ts';
import { type Sale, shelf } from '../rules/shop.ts';
import type { Run } from '../rules/state.ts';
import { between, joins, stand, trackOf } from '../rules/track.ts';

// For testing, behind ?test: a car that never arrives, with whatever growth somebody wants a look at. Nothing in it is saved.

/** What to put in the car. `crowd` is whether there's anything else in there. */
export interface Picks { kind: string; wears: number; twist: string | null; count: number; crowd: boolean }
/** Something for growth to wear, and what to call it. */
export interface Choice { name: string; wears: string | Worn }
type Art = { enemies: Record<string, Sheet>; shells: Record<string, Sheet> };

/** What to call something by its id. */
export const say = (id: string) => id[0]!.toUpperCase() + id.slice(1).replaceAll('-', ' ');
/** Everything a kind can wear: what each line gives it, and then whatever else fits. */
export function shellsFor(art: Art, lines: readonly { line: { name: string }; places: Place[] }[], kind: string): Choice[] {
	if (!wears(art.enemies[kind]!)) return [];
	const all = new Map<string, Choice>(), add = (choice: string | Worn, line = '') => { const key = JSON.stringify(worn(choice)); if (!all.has(key)) all.set(key, { name: `${say(worn(choice).shell)}${worn(choice).tone ? `, ${line}` : ''}`, wears: choice }); };
	for (const { line, places } of lines) for (const p of places) { const on = p.wears?.[kind]; if (on) add(on, line.name); }
	for (const shell of Object.keys(art.shells)) if (!misfits(art.enemies[kind]!, art.shells[shell]!).length) add(shell);
	return [...all.values()];
}
/** What can be tried, by name. */
export const kindsIn = ({ enemies }: FightContent) => Object.entries(enemies).filter(([, e]) => !e.hidden && !e.overhead && e.behavior.do !== 'boss').map(([id]) => ({ id, name: say(id) }));
export const twistsIn = ({ twists, enemies }: FightContent, art: Art, kind: string) => (wears(art.enemies[kind]!) && !enemies[kind]!.plain ? Object.keys(twists).map((id) => ({ id, name: say(id) })) : []);

/**
 * For testing: what somebody's bought: nothing, everything, half (the cheaper half of what the money buys and of what the tickets do) or a list
 * of ids. Only what counts with that weapon in hand.
 */
export function owned(content: FightContent, what: string, weapon: string): string[] {
	const all = shelf(content, []).filter((s) => (s.weapon ? s.weapon === weapon : s.price.tickets)), half = (some: Sale[]) => some.slice(0, Math.ceil(some.length / 2));
	if (what === 'nothing') return [];
	if (what === 'everything') return all.map((s) => s.id);
	if (what === 'half') return [...half(all.filter((s) => s.weapon)), ...half(all.filter((s) => !s.weapon))].map((s) => s.id);
	return what.split(',').map((id) => { if (!Object.hasOwn(content.upgrades, id)) throw new Error(`There's no content/upgrades/${id}.json`); return id; });
}
/** For testing: what somebody has by the time she's going that far, as a share of the way to the end of its line, and how many powers she's picked up after that many stops. */
export const boughtBy = (far: number): 'nothing' | 'half' | 'everything' => (far < 0.34 ? 'nothing' : far < 0.67 ? 'half' : 'everything');
export const powersBy = (stops: number): number => Math.ceil(stops / 2);

/** For testing: the rooms at home that are hers by the time she's out on a line from there. She'd have its platform, so that's one of them even if it isn't built yet. */
export const wonFor = (content: FightContent, from: string, line: string): string[] => [...new Set([roomFor(content, from), ...Object.keys(content.rooms).filter((id) => content.rooms[id]!.kind === 'home' && content.rooms[id]!.line === line)])];

/** For testing: the content with the bosses that aren't in the game yet. */
export const withBosses = (content: FightContent): FightContent => ({ ...content, enemies: Object.fromEntries(Object.entries(content.enemies).map(([id, e]) => [id, e.behavior.do === 'boss' ? { ...e, hidden: false } : e])) });
/** For testing: the content with the stations whose own fights aren't in the game yet. */
export const rough = (content: FightContent): FightContent => ({ ...content, beyond: Object.fromEntries(Object.entries(content.beyond).map(([id, b]) => [id, b.lights ? { ...b, hidden: false } : b])) });
/** For testing: waiting with the lights on where she'd get on a line that doesn't stop at home. If that's a platform of her own she hasn't come home to it, she's setting out from it. */
export function setOut(shift: Shift, line: string, way: 0 | 1 = 1): void {
	const { run } = shift, { homes } = run, from = joins(run, line);
	if (!run.lit.includes(from)) run.lit.push(from);
	Object.assign(run, { at: stand(run.lines, line, from, way), phase: 'fork', been: [from], homes: homes.filter((id) => id !== from) });
	shift.getOff();
	run.homes = homes;
}
/** For testing: off a train at a dark station, with a power for each stop on the way there, or none. */
export function getOffAt(shift: Shift, station: string, more = true): void {
	const { content, run } = shift, { line } = run.at, { way, stops } = between(trackOf(run), joins(run, line), station) ?? { way: 1 as const, stops: [] }, can = Object.entries(content.powers).filter(([id, { hidden, needs }]) => !hidden && !needs && suits(shift, id));
	for (const _ of more ? stops : []) {
		const id = pick(run, can.filter(([id, p]) => (run.powers[id] ?? 0) < p.max).map(([id]): [string, number] => [id, 1]))!, health = content.powers[id]!.gives.health ?? 0;
		run.powers[id] = (run.powers[id] ?? 0) + 1;
		run.full += health;
		run.health += health;
	}
	Object.assign(run, { at: stand(run.lines, line, station, way), direction: way, stops: stops.length, been: [joins(run, line), ...stops], phase: 'fork' });
	shift.getOff();
}
/** For testing: straight into one of the rooms off the platform, by the way in from the one before unless it says. If there's only the one, that's straight off the platform. */
export function toRoom({ content, run }: Pick<Shift, 'content' | 'run'>, room: string, by?: Way): void {
	const place = run.at.station, way = Object.entries(content.beyond[place]!.rooms[room]!).find(([, d]) => (d as Door).to)?.[0] as Way | undefined;
	run.beyond = { place, seconds: 0, taken: [], rooms: {} };
	goIn(content, run, room, by ?? way ?? null);
}

/** About as many powers as someone has by the time she's back for the end of a place. */
const POWERS = 5;
/** For testing: straight from the platform to the end of the place off it, with a few more powers if she hasn't many, or none, and each of its nests one hit from gone. */
export function toEnd({ content, run }: Shift, more = true): void {
	const can = Object.entries(content.powers).filter(([id, { hidden, needs, riding }]) => !hidden && !needs && !riding && !run.powers[id] && suits({ content, run }, id)).map(([id]): [string, number] => [id, 1]);
	if (more) for (let i = Object.keys(run.powers).length; i < POWERS; i++) {
		const [[id]] = can.splice(can.findIndex(([id]) => id === pick(run, can)), 1) as [[string, number]];
		run.powers[id] = 1;
		// The same as when she chooses one that comes with a cell.
		run.full += content.powers[id]!.gives.health ?? 0;
	}
	run.health = run.full;
	const { rooms } = content.beyond[run.at.station]!, end = Object.keys(rooms).find((id) => content.rooms[id]!.fits === 'end')!, [way] = Object.entries(rooms[end]!).find(([, d]) => d.to && !d.by) as [Way, Door] | undefined ?? [];
	// With only the one room, there's no way into it but the stairs.
	if (way) toRoom({ content, run }, end, way);
	else { run.beyond = { place: run.at.station, seconds: 0, taken: [], rooms: {} }; goIn(content, run, end, null); }
	for (const e of run.fight!.growth) if (e.nest) e.health = 0.5;
}

/** For testing: in the room with a station's tool in it, or the weapon that's found there, beside that, with the station lit and as many powers as she'd have. Whatever had it is dead. */
export function toTool({ content, run }: Shift, powers: Record<string, number>, does: 'tool' | 'swap' = 'tool'): void {
	const place = run.at.station, { rooms } = content.beyond[place]!, tool = (id: string) => content.rooms[id]!.uses?.find((u) => u.does === does), room = Object.keys(rooms).find(tool)!, { x, y } = tool(room)!, boss = bossIn(content, place, room);
	Object.assign(run.powers, powers);
	run.health = run.full;
	run.beyond = { place, seconds: 0, taken: [], rooms: {} };
	if (boss) run.opened.push(bossMark(place, boss.kind), ...(nestless(content, place) ? [place] : []));
	goIn(content, run, room, null);
	Object.assign(run.fight!.player, { x: x + (x > run.fight!.width / 2 ? -40 : 40), y: y + 14, face: x > run.fight!.width / 2 ? 1 : -1 });
}

/** One more of a kind, on its way in somewhere she can see it and isn't standing. */
export function bring(content: FightContent, run: Run, kind: string): void {
	const f = run.fight!, { comes = 1 } = content.enemies[kind]!;
	let x = 0, y = 0;
	for (let k = 0; k < 30; k++) { x = among(run, 20, f.width - 20); y = among(run, f.top + 8, f.bottom - 6); if (apart({ x, y }, f.player) >= 62 && Math.abs(x - f.player.x) < 160) break; }
	f.coming.push({ kind, x, y, left: 0.8, ...(comes > 1 && { more: comes - 1 }) });
}

/** For testing: getting off at the station she's at, before she's ever lit it. */
export function intoDark(shift: Shift): void { const { run } = shift; run.lit = run.lit.filter((id) => id !== shift.here); run.phase = 'fork'; shift.getOff(); }

/** Seconds after the last of them has gone before there are more. */
const AGAIN = 1.5;

/** One of these cars, somewhere out along the line where the growth in it would first turn up. */
export class Trial {
	readonly shift: Shift;
	#wait = 0;
	constructor(readonly content: FightContent, from: Parameters<typeof Shift.start>[1], readonly picks: Picks, choice: Choice | undefined) {
		this.shift = Shift.start(content, { ...from, alerts: [], lit: [from.home], lights: false });
		const { run } = this.shift, { stations } = trackOf(run), { found } = content.enemies[picks.kind]!, soonest = Math.min(...(found.car ?? [{ share: 1 }]).map((f) => f.minutes ?? 0)), there = stations.findIndex((id, i) => i >= stations.indexOf(run.home) && run.out[id]! >= soonest);
		run.at = stand(run.lines, run.at.line, stations[Math.min(there < 0 ? Infinity : there, stations.length - 2)]!);
		run.phase = 'boarding';
		// Packed, or there'd be no roommates.
		this.shift.board({ trip: `trial-${run.seed}`, service: 'trial', direction: 1, to: stations.at(-1)!, load: 'packed', loads: Array<string>(6).fill('packed'), cars: [] }, 120);
		const f = run.fight!;
		Object.assign(f, { left: 1e6, length: 1e6, nextWave: 1e9, jolt: null, twists: picks.twist ? { [picks.twist]: 1 } : {}, wears: { ...f.wears, ...(choice && { [picks.kind]: choice.wears }) } });
	}
	/** After each step of the rules. She never goes down, and there's always more. */
	step(dt: number): void {
		const { run } = this.shift, f = run.fight!, { picks } = this, here = [...f.growth, ...f.coming].some((e) => e.kind === picks.kind);
		if (run.health < 2) run.health = run.full;
		this.#wait = here ? AGAIN : this.#wait - dt;
		if (here || this.#wait > 0) return;
		for (let i = 0; i < picks.count; i++) bring(this.content, run, picks.kind);
		// Something to mend, something to hide behind it, and something to get in the way.
		const others = Object.entries(this.content.enemies).filter(([id, e]) => id !== picks.kind && !e.hidden && ['chase', 'spit'].includes(e.behavior.do)).map(([id]) => id);
		if (picks.crowd) for (let i = f.growth.length; i < 6; i++) bring(this.content, run, others[i % others.length]!);
	}
}
