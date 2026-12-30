import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Scene } from '../src/music/conductor.ts';
import { bosses } from '../src/music/index.ts';
import { make } from '../src/music/make.ts';
import { Music } from '../src/music/player.ts';
import { Band } from '../src/play/band.ts';
import { Phone } from './phone.ts';

// The real band, with a phone that writes down what it's asked to play.

let phone: Phone, band: Band;
beforeEach(async () => { vi.useFakeTimers(); phone = new Phone(); band = new Band(); await phone.resume(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); Phone.made = []; });
/** Tells it what's going on ten times a second, as the game does. */
async function play(seconds: number, scene: Partial<Scene>, boss?: string): Promise<void> {
	for (let i = 0; i < seconds * 10; i++) {
		band.play(phone as unknown as AudioContext, phone.destination as unknown as AudioNode, { where: 'home', level: 60, late: 1, trains: [], stations: 12, ...scene }, boss);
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

describe('a boss with a tune of its own', () => {
	const id = Object.keys(bosses)[0]!, on = (stage: number, more: Partial<Scene> = {}, dead = false): Partial<Scene> => ({ where: 'boss', level: stage ? 100 : 22, boss: { kind: '', stage, dead }, ...more });
	/** A worker that takes this many thousandths of a second over each note. What it makes is only as long as it has to be. */
	class Slow {
		static takes = 20; static free = 0; static sung = 0; static all: Slow[] = [];
		onmessage?: (e: { data: { id: number; x: Float32Array } }) => void; onerror?: () => void; gone = false;
		constructor() { Slow.all.push(this); }
		postMessage({ id, sound, pitches, rate, seconds, line }: { id: number; sound: Parameters<typeof make>[0]; pitches: number[]; rate: number; seconds: number; line?: { lasts: number } }) {
			Slow.free = Math.max(Slow.free, Date.now()) + Slow.takes;
			if (line) Slow.sung++;
			setTimeout(() => { if (!this.gone) this.onmessage!({ data: { id, x: line ? new Float32Array(Math.ceil(rate * line.lasts)).fill(0.3) : make(sound, pitches, rate, seconds) } }); }, Slow.free - Date.now());
		}
	}
	let told: Scene[], music: () => Music;
	beforeEach(() => {
		Object.assign(Slow, { takes: 20, free: 0, sung: 0, all: [] });
		vi.stubGlobal('Worker', Slow);
		band = new Band();
		told = [];
		const { tell } = Music.prototype, spy = vi.spyOn(Music.prototype, 'tell').mockImplementation(function (this: Music, s) { told.push(s); return tell.call(this, s); });
		music = () => spy.mock.contexts[0] as Music;
	});
	const parts = (from = 0) => told.slice(from).map((s) => (s.where === 'boss' ? `${s.boss!.dead ? 'dead' : s.boss!.stage}` : s.where)).filter((p, i, all) => p !== all[i - 1]);

	test('its notes are made on the way there, so nothing\'s missing, and let go of once she\'s done with it', async () => {
		await play(8, {});
		const before = music().memory, sung = Slow.sung;
		await play(15, { where: 'nests', level: 22 }, id);
		const all = music().memory;
		expect([sung, Slow.sung > 5, all > before * 1.1]).toEqual([0, true, true]);
		await play(4, on(0), id);
		for (const stage of [1, 2, 3]) await play(12, on(stage), id);
		await play(3, on(3, {}, true), id);
		await play(9, { where: 'lit', level: 0 });
		expect([music().count.missed, music().memory]).toEqual([0, all]);
		await play(14, { where: 'lit', level: 0 });
		expect(music().memory).toBeLessThan(before * 1.1);
		expect(parts()).toEqual(['home', 'nests', '0', '1', '2', '3', 'dead', 'lit']);
		// It's all still there to do again.
		const { length } = told;
		await play(15, { where: 'nests', level: 22 }, id);
		await play(4, on(2), id);
		expect([parts(length), music().count.missed]).toEqual([['nests', '2'], 0]);
	});
	test('if she gets there first she hears as much of it as there is, and it never stops or leaves a note out', async () => {
		await play(8, { where: 'nests', level: 22 });
		Slow.takes = 150;
		const { length } = told, heard = phone.notes.length;
		await play(1.5, on(0), id);
		await play(40, on(3), id);
		const so = parts(length), at = [...new Set(phone.notes.slice(heard).map((n) => n.at))].sort((a, b) => a - b);
		expect([so[0], so.at(-1), music().count.missed]).toEqual(['nests', '3', 0]);
		expect(so.slice(1).map(Number)).toEqual(so.slice(1).map(Number).sort());
		// The one voice she hears until then takes his time.
		at.forEach((t, i) => { if (i) expect(t - at[i - 1]!).toBeLessThan(4); });
	});
	test('if it\'s getting up before anything\'s ready, she hears that first, and the fight\'s made meanwhile', async () => {
		await play(8, { where: 'nests', level: 22 });
		Slow.takes = 60;
		const { length } = told, up = phone.currentTime + 5.7, ready = () => told.slice(length).filter((s) => s.boss && s.lands !== undefined).length;
		await play(5.7, on(0, { lands: up }), id);
		// It's told ten times a second. Waiting for the whole of the first stage would leave it under 40.
		expect(ready()).toBeGreaterThan(44);
		await play(3, on(1), id);
		expect([told.at(-1)!.boss!.stage, music().count.missed]).toEqual([1, 0]);
	});
	test('it can start in the middle of the fight, as when a page is opened again', async () => {
		await play(12, on(2), id);
		expect([parts().at(-1), music().count.missed]).toEqual(['2', 0]);
	});
	test('she can leave and come back, and going down in there is like going down anywhere', async () => {
		await play(8, { where: 'nests' }, id);
		await play(4, on(2), id);
		await play(3, { where: 'nests' }, id);
		await play(3, on(0), id);
		await play(3, on(0, { lands: phone.currentTime + 5.7 }), id);
		await play(3, on(1), id);
		await play(4, { where: 'down' }, id);
		await play(14, { where: 'home' });
		expect([parts().join(' '), music().count.missed]).toEqual(['nests 2 nests 0 1 down home', 0]);
	});
	test('where there\'s nowhere to make them but the page, nobody sings, and it\'s a fight like any other', async () => {
		await play(3, {});
		Slow.all[0]!.gone = true;
		Slow.all[0]!.onerror!();
		await play(6, { where: 'nests' }, id);
		await play(4, on(2), id);
		expect([parts().at(-1), told.at(-1)!.level, told.at(-1)!.boss, Slow.sung, music().count.missed]).toEqual(['nests', 100, undefined, 0, 0]);
		vi.stubGlobal('Worker', undefined);
		band = new Band();
		await play(6, on(0), id);
		expect(told.at(-1)!.where).toBe('nests');
	});
});
