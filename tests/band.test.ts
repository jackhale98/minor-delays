import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Scene } from '../src/music/conductor.ts';
import { Band } from '../src/play/band.ts';
import { Phone } from './phone.ts';

// The real band, with a phone that writes down what it's asked to play.

let phone: Phone, band: Band;
beforeEach(async () => { vi.useFakeTimers(); phone = new Phone(); band = new Band(); await phone.resume(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); Phone.made = []; });
/** Tells it what's going on ten times a second, as the game does. */
async function play(seconds: number, scene: Partial<Scene>): Promise<void> {
	for (let i = 0; i < seconds * 10; i++) {
		band.play(phone as unknown as AudioContext, phone.destination as unknown as AudioNode, { where: 'home', level: 60, late: 1, trains: [], stations: 12, ...scene });
		await vi.advanceTimersByTimeAsync(100);
	}
}

test('it plays, a little ahead of the clock, out of the speaker, and keeps going', async () => {
	await play(12, {});
	const { notes } = phone, at = [...new Set(notes.map((n) => n.at))].sort((a, b) => a - b);
	expect(notes.length).toBeGreaterThan(30);
	for (const n of notes) expect([n.at >= n.asked, n.at < n.asked + 1.1, n.heard, n.loudest > 0.05], `${n.at}`).toEqual([true, true, true, true]);
	expect(at[0]).toBeLessThan(3);
	expect(at.at(-1)).toBeGreaterThan(11);
	for (const [i, t] of at.entries()) if (i) expect(t - at[i - 1]!).toBeLessThan(2);
});
test('the power goes when the lights stop and when she goes down, and not at any other change', async () => {
	/** How long it's quiet once it has heard. */
	const hush = async (to: Partial<Scene>) => { const from = phone.currentTime, { length } = phone.notes; await play(4, to); return Math.min(...phone.notes.slice(length).map((n) => n.at)) - from; };
	await play(6, { where: 'sit' });
	expect(await hush({ where: 'lit' })).toBeLessThan(0.85);
	await play(3, { where: 'sit' });
	const dark = await hush({ where: 'ride', lands: phone.currentTime + 30 }), down = await hush({ where: 'down' });
	expect([dark > 0.85, dark < 1.2, down > 1.45, down < 2.2]).toEqual([true, true, true, true]);
});
test('if the worker that makes its notes gets lost, they\'re made here', async () => {
	const workers: { onerror?: () => void }[] = [];
	vi.stubGlobal('Worker', class { onerror?: () => void; constructor() { workers.push(this); } postMessage() {} });
	await play(3, {});
	expect([workers.length, phone.notes.length]).toEqual([1, 0]);
	workers[0]!.onerror!();
	await play(4, {});
	expect(phone.notes.length).toBeGreaterThan(5);
});
test('a tap in the dark starts the lights coming back at once, however long she waited, and nothing goes missing on the way', async () => {
	for (const waits of [0.9, 1.4, 2.6, 4, 12]) {
		await play(30, { where: 'nests' });
		await play(waits, { where: 'down' });
		const tap = phone.currentTime, { length } = phone.notes;
		await play(4, {});
		const after = phone.notes.slice(length).map((n) => n.at), all = phone.notes.filter((n) => n.at > tap - waits + 1.4 && n.at < tap + 4 && n.ends > n.at).sort((a, b) => a.at - b.at);
		expect(Math.min(...after) - tap, `${waits}`).toBeLessThan(0.2);
		// What was lined up for the dark is dropped.
		expect(phone.notes.slice(0, length).filter((n) => n.at > tap + 0.1 && n.ends > n.at), `${waits}`).toEqual([]);
		let until = tap - waits + 1.7;
		for (const n of all) { expect(n.at - until, `${waits} ${n.at - tap}`).toBeLessThan(0.5); until = Math.max(until, n.ends); }
	}
});
test('tapping fast from place to place never plays more at once than a phone is allowed, and it never stops', async () => {
	const trains = Array.from({ length: 12 }, (_, at) => [{ at, direction: 0 as const }, { at, direction: 1 as const }]).flat(), places = ['ride', 'sit', 'lit', 'nests', 'home', 'platform', 'tunnel', 'down'] as const;
	await play(20, {});
	const { length } = phone.notes, from = phone.currentTime;
	for (let i = 0; i < 90; i++) await play([0.1, 0.4, 0.2, 1.1, 0.7][i % 5]!, { where: places[(i * 3 + (i >> 3)) % 8]!, level: 100, trains, lands: phone.currentTime + [20, 3, 9][i % 3]! });
	const notes = phone.notes.slice(length), at = [...new Set(notes.map((n) => n.at))].sort((a, b) => a - b);
	for (const t of at) expect(phone.notes.filter((n) => n.at <= t && n.ends > t && !n.fades.some((f) => f.over < 0.01 && f.at <= t)).length, `${t - from}`).toBeLessThanOrEqual(22);
	at.forEach((t, i) => { if (i) expect(t - at[i - 1]!, `${t - from}`).toBeLessThan(2.6); });
});
