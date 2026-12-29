import { expect, test } from 'vitest';
import { lines } from '../src/content/index.ts';
import { liveAlert, type RawAlert } from '../src/trains/alerts.ts';
import alerts from './recorded/alerts.json' with { type: 'json' };
import blue from './recorded/alerts-blue.json' with { type: 'json' };
import both from './recorded/alerts-blue-new-and-old.json' with { type: 'json' };

const { line } = lines.get('Blue')!;
const alert = (cause: string, effect: string, header: string, stop: string | undefined = 'place-aport', description = '', lifecycle: string | undefined = 'NEW') => liveAlert(line, { id: 'x', attributes: { cause, effect, header, lifecycle, description, informed_entity: [{ route: 'Blue', ...(stop ? { stop } : {}) }] } });

test('trouble with the railway becomes something to deal with', () => {
	expect(alert('SIGNAL_PROBLEM', 'DELAY', 'Delays of about 10 minutes due to a signal problem at Airport')).toMatchObject({ kind: 'held', stations: [5] });
	expect(alert('POWER_PROBLEM', 'SUSPENSION', 'Service suspended due to a power problem')).toMatchObject({ kind: 'dark' });
	expect(alert('UNKNOWN_CAUSE', 'ELEVATOR_CLOSURE', 'Elevator 902 is unavailable', '70046')).toMatchObject({ kind: 'live', stations: [4] });
});

const names = (found: { stations: number[] }[]) => found.map((a) => a.stations.map((i) => line.stations[i]!.name));
test('a real morning of delays: the signal problem covers the whole line', () => {
	const found = (blue.data as RawAlert[]).flatMap((a) => liveAlert(line, a) ?? []);
	expect(found).toMatchObject([{ kind: 'held', stations: [], header: expect.stringContaining('signal problem between Airport and Aquarium') }]);
});

test('an outage is only an event while it\'s new, even beside an old one at the same station', () => {
	const rows = both.data as RawAlert[], found = rows.flatMap((a) => liveAlert(line, a) ?? []);
	expect(found.map((a) => a.header.split(' (')[0])).toEqual(['State Elevator 975', 'Wonderland Elevator 711', 'Wonderland Elevator 703']);
	expect(names(found)).toEqual([['State'], ['Wonderland'], ['Wonderland']]);
	// The others are still up, and some have been for years.
	expect(rows.filter((a) => a.attributes.lifecycle !== 'NEW').map((a) => [a.attributes.header!.split(' (')[0], a.attributes.lifecycle])).toEqual([['State Escalator 6', 'ONGOING'], ['Bowdoin Escalator 125', 'ONGOING'], ['State Escalator 374', 'ONGOING']]);
	// Without anything to say how old it is, it's left out.
	expect(rows.flatMap(({ id, attributes: { lifecycle: _, ...rest } }) => liveAlert(line, { id, attributes: rest }) ?? [])).toEqual([]);
});
test('a delay, a shuttle or a closure counts for as long as it\'s posted', () => {
	for (const lifecycle of ['NEW', 'ONGOING', 'ONGOING_UPCOMING', undefined]) for (const [effect, kind] of [['DELAY', 'held'], ['SHUTTLE', 'dark'], ['STATION_CLOSURE', 'dark']] as const) expect(alert('MAINTENANCE', effect, 'Work at Airport', 'place-aport', '', lifecycle), `${lifecycle} ${effect}`).toMatchObject({ kind });
	for (const effect of ['ELEVATOR_CLOSURE', 'ESCALATOR_CLOSURE', 'STATION_ISSUE']) expect(['NEW', 'ONGOING', 'ONGOING_UPCOMING', 'UPCOMING', ''].map((l) => alert('MAINTENANCE', effect, 'Work at Airport', 'place-aport', '', l)?.kind)).toEqual(['live', undefined, undefined, undefined, undefined]);
});

const PEOPLE = [
	'a medical emergency', 'police activity', 'a person on the tracks', 'an unauthorized person', 'a passenger struck by a train', 'smoke in the station', 'an investigation',
	'a rider who fell onto the tracks', 'a customer on the tracks', 'someone on the tracks', 'a passenger being hit by a train', 'a pedestrian strike', 'an ill customer', 'an assault', 'a car accident',
	'an unruly rider', 'a disturbance on board', 'EMS on the scene', 'first responders at Airport', 'a security incident', 'people on the tracks', 'a trespasser', 'an emergency', 'a fire', 'a derailment',
	'passengers on the tracks', 'riders walking in the tunnel', 'a body on the tracks', 'a patron on the tracks', 'an incident at Airport', 'an overdose'
];
test.each(PEOPLE)('never shows "%s", whatever cause is given', (what) => {
	for (const cause of ['UNKNOWN_CAUSE', 'SIGNAL_PROBLEM', 'TRACK_PROBLEM', 'MAINTENANCE']) for (const effect of ['DELAY', 'SUSPENSION', 'STATION_ISSUE']) {
		expect(alert(cause, effect, `Delays of about 10 minutes due to ${what}`), `${cause} ${effect}`).toBeNull();
		expect(alert(cause, effect, 'Delays at Airport', 'place-aport', `This is due to ${what}.`), `${cause} ${effect}, in the description`).toBeNull();
	}
});

test('ordinary railway words don\'t set that off', () => {
	for (const header of ['Shuttle buses replace service for emergency track repairs. Passengers should allow extra time', 'MBTA personnel will be there to assist passengers', 'Elevator 890 (platform to pedestrian bridge) is unavailable', 'Delays due to fallen trees'])
		expect(alert('MAINTENANCE', 'SHUTTLE', header), header).not.toBeNull();
});

test('a pedestrian plaza is a place, and a pedestrian at one never gets in', () => {
	const real = (both.data as RawAlert[]).find((a) => a.id === '1053243')!, { header, description } = real.attributes;
	expect(header).toBe('Wonderland Elevator 711 (Ocean Avenue to pedestrian plaza) is unavailable due to maintenance.');
	expect(description).toContain('from the pedestrian plaza');
	expect(liveAlert(line, real)).toMatchObject({ kind: 'live', header });
	for (const what of ['a pedestrian at the plaza', 'a pedestrian on the pedestrian plaza', 'pedestrians in the plaza', 'a pedestrian']) {
		expect(alert('MAINTENANCE', 'ELEVATOR_CLOSURE', `Elevator 711 (Ocean Avenue to pedestrian plaza) is unavailable due to ${what}.`), what).toBeNull();
		expect(alert('MAINTENANCE', 'ELEVATOR_CLOSURE', header!, 'place-wondl', `This is due to ${what}.`), `${what}, in the description`).toBeNull();
	}
});

test('an unexplained delay, a notice and another line\'s trouble are left out', () => {
	expect(alert('UNKNOWN_CAUSE', 'DELAY', 'Delays of about 20 minutes')).toBeNull();
	expect(alert('POLICE_ACTIVITY', 'SUSPENSION', 'Service suspended')).toBeNull();
	expect(alert('CONSTRUCTION', 'PARKING_CLOSURE', 'The garage is closed')).toBeNull();
	expect(liveAlert(line, { id: 'x', attributes: { cause: 'SIGNAL_PROBLEM', effect: 'DELAY', header: 'Orange Line delays', informed_entity: [{ route: 'Orange' }, { route: 'Orange', stop: 'place-state' }] } })).toBeNull();
	expect((alerts.data as RawAlert[]).flatMap((a) => liveAlert(line, a) ?? [])).toEqual([]);
});
