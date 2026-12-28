import { carsOf } from '../rules/cars.ts';
import { hash } from '../rules/random.ts';
import { serviceDay } from '../trains/clock.ts';

/** About one timetable train in this many has it aboard. */
const SOME = 8;

/** The day a ride counts for. Trains after midnight still belong to the night before. */
export const dayOut = (time: number, timezone: string): string => serviceDay(time - 3 * 36e5, timezone).date;

/**
 * Which car something that rides the trains is in, counted from the front, or null if it isn't on this train. It's the same for everybody.
 * `running` has the numbers of every car out on the line now, if the feed gives them. It has an order of its own for them, new each day, and it's in the first of those. So it stays put until that car goes in for the night or one it likes better comes out.
 * Without them it's on some of the timetable's trains.
 */
export function aboard(id: string, day: string, train: { service: string; cars: readonly string[] }, running: readonly string[]): number | null {
	const order = (name: string) => hash(`${id} ${day} ${name}`);
	if (running.length) {
		const its = running.reduce((a, b) => (order(b) < order(a) || (order(b) === order(a) && b < a) ? b : a)), at = train.cars.indexOf(its);
		return at < 0 ? null : at;
	}
	const n = order(train.service);
	return n % SOME ? null : Math.floor(n / SOME) % carsOf({ trip: train.service, cars: train.cars }).length;
}
