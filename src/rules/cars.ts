import type { FightContent, Fleet } from './content.ts';
import { hash, settled } from './random.ts';

/** How many cars a train has when nobody says. */
const USUAL = 6;

/** A train's cars by name, front to back. Without numbers they're named after the trip. */
export const carsOf = ({ trip, cars }: { trip: string; cars: readonly string[] }): readonly string[] => (cars.length ? cars : Array.from({ length: USUAL }, (_, i) => `${trip}/${i}`));

/** The room a car is. Its number decides, so it's the same for everyone. The cars of a retired room are ordinary again, and a line that hasn't said what its cars are has every kind. */
export function roomOf({ fleets, rooms }: FightContent, line: string, car: string): string {
	const { ordinary, each, special, own }: Pick<Fleet, 'ordinary' | 'each' | 'special' | 'own'> = fleets[line] ?? { ordinary: Object.keys(rooms).filter((id) => rooms[id]!.kind === 'car'), each: 0, special: {}, own: {} };
	const room = own[car] ?? Object.keys(special).find((id) => special[id]!.slice(0, each).includes(car));
	return room && !rooms[room]!.hidden ? room : settled(car, ordinary.filter((id) => !rooms[id]!.hidden))!;
}

/** Which way round a car is, out of `ways`. Real cars come in pairs that face away from each other, so it's settled by the number. */
export const wayRound = (car: string, ways: number): number => (/^\d+$/.test(car) ? Number(car) : hash(`${car}/way`)) % ways;

/** The two cars either side of the gap that stops in front of her, counted from the front of the train. The trip settles it, so it's the same two for everyone. */
export function atGap(trip: string, count: number, station: number): number[] {
	if (count < 2) return [0];
	const first = (hash(trip) + station) % (count - 1);
	return [first, first + 1];
}
/**
 * The cars she can step into if she stays on, front first: the nearest one she hasn't been in, and the nearest that isn't just as full.
 * `loads` is how full each car is. When she's seen them all, the growth has had time to get back in.
 */
export function nextCars(loads: readonly string[], at: number, been: readonly number[]): number[] {
	const near = loads.map((_, i) => i).filter((i) => i !== at).sort((a, b) => Number(been.includes(a)) - Number(been.includes(b)) || Math.abs(a - at) - Math.abs(b - at) || a - b), [first, second] = near;
	if (first === undefined) return [at];
	const other = near.find((i) => !been.includes(i) && loads[i] !== loads[first]) ?? second;
	return other === undefined ? [first] : [first, other].sort((a, b) => a - b);
}
/** The same cars from left to right, as they stand at a platform. Trains go right toward the end of the line. */
export const across = (cars: readonly number[], direction: 0 | 1): number[] => (direction ? [...cars].reverse() : [...cars]);

/**
 * How full each car is. `levels` go from the emptiest up, and `known` is what the feed says about each car, where it says anything.
 * The rest are dealt out around how full the train is, and never the same twice in a row, so there's something to choose between.
 */
export function loadsOf(levels: readonly string[], trip: string, load: string, count: number, known: readonly (string | null)[] = []): string[] {
	const usual = levels.indexOf(load), said = (i: number) => levels.indexOf(known[i] ?? ''), near = [usual - 1, usual, usual + 1].filter((l) => levels[l]);
	let last = -1;
	return Array.from({ length: count }, (_, i) => {
		const other = near.filter((l) => l !== last), best = other.filter((l) => l !== said(i + 1)), open = best.length ? best : other.length ? other : near;
		last = said(i) >= 0 ? said(i) : open[hash(`${trip}/load/${i}`) % open.length]!;
		return levels[last]!;
	});
}
