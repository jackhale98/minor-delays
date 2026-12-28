import predictions from './recorded/predictions-blue-late.json' with { type: 'json' };
import vehicles from './recorded/vehicles.json' with { type: 'json' };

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
