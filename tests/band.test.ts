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
