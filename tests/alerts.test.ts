import { expect, test } from 'vitest';
import { lines } from '../src/content/index.ts';
import { liveAlert, type RawAlert } from '../src/trains/alerts.ts';
import alerts from './recorded/alerts.json' with { type: 'json' };
import blue from './recorded/alerts-blue.json' with { type: 'json' };

const { line } = lines.get('Blue')!;
const alert = (cause: string, effect: string, header: string, stop: string | undefined = 'place-aport', description = '') => liveAlert(line, { id: 'x', attributes: { cause, effect, header, description, informed_entity: [{ route: 'Blue', ...(stop ? { stop } : {}) }] } });

test('trouble with the railway becomes something to deal with', () => {
	expect(alert('SIGNAL_PROBLEM', 'DELAY', 'Delays of about 10 minutes due to a signal problem at Airport')).toMatchObject({ kind: 'held', stations: [5] });
	expect(alert('POWER_PROBLEM', 'SUSPENSION', 'Service suspended due to a power problem')).toMatchObject({ kind: 'dark' });
	expect(alert('UNKNOWN_CAUSE', 'ELEVATOR_CLOSURE', 'Elevator 902 is unavailable', '70046')).toMatchObject({ kind: 'live', stations: [4] });
});

test('a real morning of delays: the signal problem covers the whole line, and the lifts have their stations', () => {
	const found = (blue.data as RawAlert[]).flatMap((a) => liveAlert(line, a) ?? []);
	expect(found).toHaveLength(blue.data.length);
	expect(found.filter((a) => a.kind === 'held')).toMatchObject([{ stations: [], header: expect.stringContaining('signal problem between Airport and Aquarium') }]);
	expect(found.filter((a) => a.kind === 'live').map((a) => a.stations.map((i) => line.stations[i]!.name)).toSorted()).toEqual([['Bowdoin'], ['Revere Beach'], ['State'], ['State'], ['Wood Island']]);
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

test('an unexplained delay, a notice and another line\'s trouble are left out', () => {
	expect(alert('UNKNOWN_CAUSE', 'DELAY', 'Delays of about 20 minutes')).toBeNull();
	expect(alert('POLICE_ACTIVITY', 'SUSPENSION', 'Service suspended')).toBeNull();
	expect(alert('CONSTRUCTION', 'PARKING_CLOSURE', 'The garage is closed')).toBeNull();
	expect(liveAlert(line, { id: 'x', attributes: { cause: 'SIGNAL_PROBLEM', effect: 'DELAY', header: 'Orange Line delays', informed_entity: [{ route: 'Orange' }, { route: 'Orange', stop: 'place-state' }] } })).toBeNull();
	expect((alerts.data as RawAlert[]).flatMap((a) => liveAlert(line, a) ?? [])).toEqual([]);
});
