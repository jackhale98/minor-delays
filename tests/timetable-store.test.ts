import { beforeEach, expect, test } from 'vitest';
import { lines } from '../src/content/index.ts';
import type { Timetable } from '../src/content/types.ts';
import { TimetableStore, type Store } from '../src/trains/timetable-store.ts';

const { line, timetable: bundled } = lines.get('Blue')!;
const DAY = 864e5, NOW = Date.parse(`${bundled.from}T12:00:00-05:00`);
const later = (days: number): Timetable => ({ ...bundled, from: new Date(NOW + days * DAY).toISOString().slice(0, 10), to: new Date(NOW + (days + 13) * DAY).toISOString().slice(0, 10) });

let kept: Map<string, string>, store: Store, asked: string[], answer: () => Response;
beforeEach(() => {
	kept = new Map(); asked = []; answer = () => new Response(JSON.stringify(later(0)));
	store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
});
const open = () => new TimetableStore(line, bundled, store, async (url) => { asked.push(String(url)); return answer(); });

test('uses the timetable the game came with until there is a saved one', () => expect(open().current()).toEqual(bundled));

test('fetches once a week, when the game is opened', async () => {
	await open().refresh(NOW);
	await open().refresh(NOW + 6 * DAY);
	expect(asked).toEqual(['timetables/Blue.json']);
	answer = () => new Response(JSON.stringify(later(7)));
	expect((await open().refresh(NOW + 7 * DAY)).from).toBe(later(7).from);
	expect(asked).toHaveLength(2);
	expect(open().current().from).toBe(later(7).from);
});

test('fetches sooner if the dates it covers have run out', async () => {
	answer = () => new Response(JSON.stringify({ ...later(0), to: later(-12).to }));
	await open().refresh(NOW);
	await open().refresh(NOW + 3 * DAY);
	expect(asked).toHaveLength(2);
});

test.each<[string, () => Response]>([
	['there is no connection', () => { throw new TypeError('offline'); }],
	['the file is missing', () => new Response('Not found', { status: 404 })],
	['the file is not a timetable', () => new Response('{"hello":1}')],
	['the file is cut short', () => new Response('{"days":')],
	['the timetable makes no sense', () => new Response(JSON.stringify({ ...later(7), stations: bundled.stations.slice(1) }))]
])('keeps what it has when %s, and tries again next time', async (_, bad) => {
	await open().refresh(NOW);
	const before = open().current();
	answer = bad;
	expect(await open().refresh(NOW + 8 * DAY)).toEqual(before);
	await open().refresh(NOW + 8 * DAY);
	expect(asked).toHaveLength(3);
});

test('survives a spoiled save, and storage that refuses', async () => {
	kept.set('minor-delays.timetable.Blue', '{oops');
	expect(open().current()).toEqual(bundled);
	store = { getItem: () => null, setItem: () => { throw new Error('full'); } };
	expect(await open().refresh(NOW)).toEqual(bundled);
});

test('uses a new timetable for this visit even when there\'s no room to save it', async () => {
	store = { getItem: () => null, setItem: () => { throw new Error('full'); } };
	answer = () => new Response(JSON.stringify(later(7)));
	expect((await open().refresh(NOW)).from).toBe(later(7).from);
});

test('never swaps a newer timetable for an older one', async () => {
	answer = () => new Response(JSON.stringify(later(42)));
	await open().refresh(NOW + 42 * DAY);
	answer = () => new Response(JSON.stringify(bundled));
	expect((await open().refresh(NOW + 50 * DAY)).from).toBe(later(42).from);
	expect(open().current().from).toBe(later(42).from);
});

test('prefers a newer timetable that came with an update to the game', async () => {
	answer = () => new Response(JSON.stringify(later(-7)));
	expect(await open().refresh(NOW)).toEqual(bundled);
});

test('reads the saved one once, and still moves on to a new one', async () => {
	let reads = 0;
	const { getItem } = store, one = open();
	store.getItem = (k) => { reads++; return getItem(k); };
	one.current(); one.current();
	expect(reads).toBe(1);
	answer = () => new Response(JSON.stringify(later(3)));
	await one.refresh(NOW);
	expect(one.current().from).toBe(later(3).from);
});
