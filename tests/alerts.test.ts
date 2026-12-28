import { expect, test } from 'vitest';
import { lines } from '../src/content/index.ts';
import { liveAlert, type RawAlert } from '../src/trains/alerts.ts';
import alerts from './recorded/alerts.json' with { type: 'json' };

const { line } = lines.get('Blue')!;
const alert = (cause: string, effect: string, header: string, stop = 'place-aport', description = '') => liveAlert(line, { id: 'x', attributes: { cause, effect, header, description, informed_entity: [{ stop }] } });

test('trouble with the railway becomes something to deal with', () => {
	expect(alert('SIGNAL_PROBLEM', 'DELAY', 'Delays of about 10 minutes due to a signal problem at Airport')).toMatchObject({ kind: 'held', station: 5 });
	expect(alert('POWER_PROBLEM', 'SUSPENSION', 'Service suspended due to a power problem')).toMatchObject({ kind: 'dark' });
	expect(alert('UNKNOWN_CAUSE', 'ELEVATOR_CLOSURE', 'Elevator 902 is unavailable', '70046')).toMatchObject({ kind: 'live', station: 4 });
});

test('anything about people never appears, whatever cause is given', () => {
	for (const header of ['Delays due to a medical emergency', 'Delays due to police activity', 'Service suspended due to a person on the tracks', 'Delays due to an unauthorized person', 'Delays due to a passenger struck by a train', 'Delays while crews investigate', 'Station closed due to smoke'])
		for (const cause of ['UNKNOWN_CAUSE', 'SIGNAL_PROBLEM', 'TRACK_PROBLEM', 'MAINTENANCE']) expect(alert(cause, 'DELAY', header), `${cause}: ${header}`).toBeNull();
	expect(alert('SIGNAL_PROBLEM', 'DELAY', 'Delays at Airport', 'place-aport', 'A person was injured.')).toBeNull();
});

test('an unexplained delay is left out', () => {
	expect(alert('UNKNOWN_CAUSE', 'DELAY', 'Delays of about 20 minutes')).toBeNull();
	expect(alert('POLICE_ACTIVITY', 'SUSPENSION', 'Service suspended')).toBeNull();
	expect(alert('UNKNOWN_CAUSE', 'NOTICE', 'Premium parking is available')).toBeNull();
});

test('a real morning\'s alerts are read without trouble, and other lines\' are ignored', () => {
	const found = (alerts.data as RawAlert[]).flatMap((a) => liveAlert(line, a) ?? []);
	expect(alerts.data.length).toBeGreaterThan(20);
	expect(found).toEqual([]);
});
