import { fightContent, home, lines, rails } from '../../src/content/index.ts';
import { fits, stage } from '../../src/play/look.ts';
import { getOffAt, rough } from '../../src/play/trial.ts';
import { goIn, leaveRoom } from '../../src/rules/beyond.ts';
import type { FightContent, Room } from '../../src/rules/content.ts';
import type { Doing, Part } from '../../src/rules/parts.ts';
import type { Shift } from '../../src/rules/shift.ts';
import type { Happened } from '../../src/rules/state.ts';
import { between, lay } from '../../src/rules/track.ts';
import { f, RIVET, start, stations } from '../rules.ts';

// Getting to the stations with a fight of their own, for their tests. That's the ones that are still rough too.

export const ALL = rough(fightContent);
const every = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));

export const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const CRAWLER = Object.keys(fightContent.enemies).find((id) => fightContent.enemies[id]!.behavior.do === 'chase' && !fightContent.enemies[id]!.hidden)!;
export const place = (s: Shift, x: number, y: number) => Object.assign(f(s).player, { x, y });
/** Whatever's on the platform goes. */
export const clear = (s: Shift): Shift => { Object.assign(f(s), { growth: [], coming: [] }); return s; };
/** By the only way on from a platform without nests, with nothing left on it, and through it. */
export function goOn(s: Shift): Shift { if (!f(s).nests) { clear(s); const { x, y } = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!; place(s, x, y + 16); s.goDown(); } return s; }
/**
 * What a shift needs to start near a station on any line: from the first of the others on the Blue Line for its own, from home for a line that
 * stops there, and from where she'd change for the rest. `along` is every stop between the two, with where it starts first.
 */
export function near(station: string) {
	const line = Object.keys(every).find((id) => every[id]!.stations.includes(station))!, all = every[line]!.stations, meets = (id: string) => Object.keys(every).some((other) => other !== line && every[other]!.stations.includes(id));
	const first = all.includes(stations[0]!) ? stations.find((id) => id !== station)! : all.includes(home.station) ? home.station : all.find(meets)!;
	return { from: { lines: every, line, home: first, lit: [first] }, along: [first, ...(between(lay(every[line]!), first, station)?.stops ?? [])], to: all.indexOf(station) };
}
/** Off a train at a dark station, and up or along to where its nests are, if that's somewhere else. */
export function arrive(station: string, content: FightContent = ALL, from: Partial<Parameters<typeof start>[1]> = {}): Shift {
	const s = start(RIVET, { ...near(station).from, seed: 3, ...from }, content);
	getOffAt(s, station);
	return goOn(s);
}
/** One kind of part, in its place in a fight. */
export type Here<K extends Part['do']> = Extract<Doing, { part: { do: K } }>;
export const partOf = <K extends Part['do']>(room: Room, kind: K) => room.does!.find((p) => p.do === kind) as Extract<Part, { do: K }>;
export const hereOf = <K extends Part['do']>(s: Shift, kind: K) => f(s).does.find((h) => h.part.do === kind) as Here<K>;
/** The room that has one of these, off a train at it, with nothing coming up. */
export function at<K extends Part['do']>(kind: K): { s: Shift; here: Here<K>; room: Room } {
	const s = arrive(Object.entries(fightContent.beyond).find(([, b]) => fightContent.rooms[b.in]!.does?.some((p) => p.do === kind))![0]), room = fightContent.rooms[f(s).room]!;
	for (const e of f(s).growth) Object.assign(e, { timer: 1e6, second: 1e6 });
	Object.assign(f(s), { nextWave: 1e6, coming: [] });
	return { s, here: hereOf(s, kind), room };
}
/** On a train in the car that has one of these, with nothing in it and nothing coming. */
export function aboard<K extends Part['do']>(kind: K): { s: Shift; here: Here<K>; room: Room } {
	const id = Object.keys(fightContent.rooms).find((r) => fightContent.rooms[r]!.kind === 'car' && fightContent.rooms[r]!.does?.some((p) => p.do === kind))!, line = Object.keys(fightContent.fleets).find((l) => Object.hasOwn(fightContent.fleets[l]!.special, id))!;
	const s = stage(fightContent, { seed: 3, weapon: RIVET, kind: 'day', lines: every, lit: [home.station] }, { line: home.line, station: home.station }, fits(fightContent, lines, home.station, { room: id, at: every[line]!.stations[2]!, hour: '', weapon: '', growth: '' }));
	Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 });
	s.run.health = s.run.full = 1e3;
	return { s, here: hereOf(s, kind), room: fightContent.rooms[id]! };
}
/** Nothing comes up for as long as she's there, but for whatever the room itself lets in. */
export function hush(s: Shift): Shift { Object.assign(f(s), { nextWave: 1e6, coming: [] }); for (const e of f(s).growth) if (e.nest) Object.assign(e, { timer: 1e6, second: 1e6 }); return s; }
/** Out of the room she's in and straight back into it. */
export function outAndBack(s: Shift): Shift { const { room } = f(s); leaveRoom(s.run, f(s)); goIn(s.content, s.run, room, null); return hush(s); }
/** How many times one of its sounds was made. */
export const rang = (all: Happened[], sound: string): number => all.filter((h) => h.type === 'sound' && h.sound === sound).length;
