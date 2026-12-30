import type { Line, Try } from '../src/content/types.ts';
import predictions from './recorded/predictions-blue-late.json' with { type: 'json' };
import vehicles from './recorded/vehicles.json' with { type: 'json' };

/** Two rides like the ones that can be put on the test page: under the city, and beside another track. */
export const RIDES: [Try, Try] = [{ name: 'Orange car, downtown', line: 'Orange', from: 'place-tumnl', way: 0 }, { name: 'Orange car, beside the tracks', line: 'Orange', from: 'place-ccmnl', way: 1 }];
/** When the trips were recorded. */
export const T0 = Date.parse(predictions.recorded);
const on = (row: { relationships: { route: { data: { id: string } } } }) => row.relationships.route.data.id === 'Blue';
/**
 * What the MBTA would say if it's asked for the line's trips and trains at once. The trips and the trains were recorded an hour
 * apart, so each recorded train is put on a recorded trip going the same way.
 */
export function whole() {
	const spare = [0, 1].map((way) => [...new Set(predictions.data.filter((p) => p.attributes.direction_id === way).sort((a, b) => Date.parse(a.attributes.departure_time ?? a.attributes.arrival_time!) - Date.parse(b.attributes.departure_time ?? b.attributes.arrival_time!)).map((p) => p.relationships.trip.data.id))]);
	const trains = vehicles.data.filter(on).flatMap((row) => { const trip = spare[row.attributes.direction_id]!.shift(); return trip ? [{ ...row, type: 'vehicle', relationships: { ...row.relationships, trip: { data: { id: trip, type: 'trip' } } } }] : []; });
	return { data: predictions.data, included: [...predictions.included.map((row) => ({ ...row, type: 'schedule' })), ...trains] };
}

/**
 * An answer about several lines at once: what was recorded for the first, and one made-up train each way on each of the others, a stop
 * every two minutes from the given time. Each row says whose it is, since at a station they share the platforms don't.
 */
export function together(recorded: { data: object[]; included?: object[] }, first: string, others: readonly Line[], from: number) {
	const its = (row: object, id: string) => { const { relationships } = row as { relationships?: object }; return { ...row, relationships: { ...relationships, route: { data: { id } } } }; };
	return {
		data: [...recorded.data.map((row) => its(row, first)), ...others.flatMap((line) => ([0, 1] as const).flatMap((way) => (way ? line.stations : line.stations.toReversed()).map((s, i) => its({
			id: `${line.id}-${way}-${i}`, attributes: { arrival_time: new Date(from + i * 12e4).toISOString(), departure_time: new Date(from + i * 12e4 + 2e4).toISOString(), direction_id: way },
			relationships: { trip: { data: { id: `${line.id}-${way}` } }, stop: { data: { id: s.platforms[0]! } } }
		}, line.id))))],
		included: recorded.included ?? []
	};
}
