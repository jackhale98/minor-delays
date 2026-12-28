import { hash } from './random.ts';

/** How many cars a train has when nobody says. */
const USUAL = 6;

/**
 * A train's cars by name, front to back, and which of them she's in, counted from the front. The trip settles the first one, the same
 * for everyone, and she moves along one for each stop. Without numbers they're named after the trip.
 */
export function carsOf({ trip, cars }: { trip: string; cars: readonly string[] }, stops: number): { names: readonly string[]; at: number } {
	const names = cars.length ? cars : Array.from({ length: USUAL }, (_, i) => `${trip}/${i}`);
	return { names, at: (hash(trip) + stops) % names.length };
}
