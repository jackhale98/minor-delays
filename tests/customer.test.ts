import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Art, checkGrowth } from '../src/art/check.ts';
import { CUSTOMER, drawn, pose } from '../src/art/customer.ts';
import type { Frame } from '../src/art/grids.ts';
import { art } from '../src/art/index.ts';
import { fightContent, home, lines, rails } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { stage } from '../src/play/look.ts';
import { type Danger, LAST, type Shopping, softens, startOf } from '../src/rules/parts/shops.ts';
import { behaves } from '../src/rules/boss.ts';
import { f, RIVET, run, STILL } from './rules.ts';
import { hereOf } from './parts/there.ts';

// How the customer's drawn: that there's a drawing for everything it does at every price, with all the notes those need.

const AT = Object.keys(fightContent.beyond).find((id) => { const { boss } = fightContent.beyond[id]!, b = boss && fightContent.enemies[boss]!.behavior; return !!b && b.do === 'boss' && !!b.afoot; })!, { boss: KIND, in: ROOM } = fightContent.beyond[AT]!, theme = fightContent.rooms[ROOM]!.theme!, sheet = art.places[theme]!;
const every = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), its = behaves(fightContent, KIND!);
const wrong = (frames: Record<string, Frame>) => checkGrowth({ ...art, places: { ...art.places, [theme]: frames } }, fightContent, {}).filter((w) => w.startsWith(`art/places/${theme} `));
/** The same drawings, all of them finished: one for every pose, two of some, the ones that face a way, and a ticket for each price. */
function finished(): Record<string, Frame> {
	const all = structuredClone(sheet), like = (id: string, from: string, notes: Frame['notes'] = {}) => { all[id] = { rows: sheet[from]!.rows, notes: { ...sheet[from]!.notes, ...notes } }; };
	for (const [name, { sizes = [] }] of Object.entries(CUSTOMER)) for (const size of sizes) if (!all[pose(name, size)]) like(pose(name, size), drawn(sheet, name, size)[0]!);
	for (const id of ['runs-2', 'alone-3']) Object.assign(all[id]!.notes, { faces: ['right'] });
	for (const id of ['walks-1', 'walks-2', 'alone-3', 'runs-2', 'dizzy-1']) Object.assign(all[id]!.notes, { ticket: [40, 20] });
	for (const n of [1, 2, 3]) all[`ticket-${n}`] = { rows: ['kkk', 'kwk', 'kkk'], notes: {} };
	all.coat = { rows: ['kkkk'], notes: { foot: [2, 1] } };
	Object.assign(all, { 'walks-0-1': all['walks-0'], 'walks-0-2': all['walks-0'] });
	delete all['walks-0'];
	return all;
}

describe('the customer', () => {
	let asked: string[] = [];
	const canvas = () => {
		const pen: unknown = new Proxy({}, { get: (_, name) => (/^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : (...to: unknown[]) => { if (to.some((v) => typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${String(name)} got ${to.join()}`); }), set: () => true });
		return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' } as unknown as HTMLCanvasElement;
	};
	beforeEach(() => void vi.stubGlobal('document', { createElement: canvas }));
	afterEach(() => void vi.unstubAllGlobals());

	/** Draws it doing everything it can at every price, and gives back which drawings that took, by what it was doing. */
	function all(frames: Record<string, Frame>, calm = false): Record<string, Set<string>> {
		const used: Record<string, Set<string>> = {}, noted = new Proxy(frames, { get: (o, k) => { if (Object.hasOwn(o, k)) asked.push(String(k)); return Reflect.get(o, k) as unknown; } }), with_: Art = { ...art, places: { ...art.places, [theme]: noted } };
		const s = stage(fightContent, { seed: 4, weapon: RIVET, kind: 'day', lines: every, lit: [home.station] }, { line: home.line, station: home.station }, { room: ROOM, at: AT, hour: '', weapon: '', growth: '' }), scene = new Scene(canvas(), with_, fightContent, calm), where = { name: s.here, color: '#123456', read: 1 };
		scene.resize(1136, 520);
		const draw = (what: string) => { asked = []; scene.step(s.run, where); scene.draw(s.run, where, { train: null, stick: null, exits: { down: true, up: true }, name: (x: string) => x }); (used[what] ??= new Set()); for (const id of asked) used[what]!.add(id); };
		s.run.health = s.run.full = 1e3;
		// The first time, the room looks through all of them.
		draw('first'); draw('asleep');
		for (const wakes of [4, 2, 1]) { f(s).boss!.wakes = wakes; draw('asleep'); }
		f(s).boss!.wakes = 0.01;
		run(s, 0.1);
		const { now } = hereOf(s, 'shops'), e = f(s).growth.find((g) => g.id === f(s).boss!.id)!, left = [0.6, 0.1, -0.1];
		for (const price of [0, 1, 2, 3]) for (const way of [-1, 1]) {
			const set = (more: Partial<Shopping>) => Object.assign(now, { is: 'walks', left: 0.5, price, way, x: 280, y: 150, coat: { x: 280, y: 150 }, dangers: [], since: 1, by: -1, from: startOf(its, price) * e.full }, more);
			e.health = startOf(its, price) * e.full;
			for (const o of now.polishers) for (const is of ['dead', 'starts', 'runs'] as const) { set({}); o.is = is; draw(`${price} ${is}`); o.is = 'dead'; }
			set({ by: 1 }); draw(`${price} walks`);
			for (const is of ['dizzy', 'wobbles', 'down', 'marked', 'rises'] as const) { if (is === 'marked' && !price) continue; set({ is }); draw(`${price} ${is}`); }
			const n = Math.sign(way), dangers: ((left: number) => Danger)[] = [
				...(['slam', 'slap'] as const).map((d) => (left: number): Danger => ({ do: d, x: 280 + 90 * n, y: 170, reach: 30, left, of: 1 })), (left) => ({ do: 'drag', x: 380, y: 170, toX: 300, toY: 150, been: 10, left, of: 1 }),
				(left) => ({ do: 'whirl', near: 100, far: 146, lasts: 2, left, of: 1 }), (left) => ({ do: 'run', way: n, sure: left < 0.3, left, of: 1 }), (left) => ({ do: 'yank', left, of: 1 }), (left) => ({ do: 'up', x: 280, y: 150, wide: 90, deep: 40, left, of: 1 }), (left) => ({ do: 'stomp', x: 280, y: 150, wide: 90, deep: 40, left, of: 1 })
			];
			for (const danger of dangers) for (const t of left) for (const is of ['turns', 'rises'] as const) { const d = danger(t); set({ is, dangers: [d] }); draw(`${price} ${d.do}`); }
		}
		now.is = 'gone'; draw('gone');
		return used;
	}

	test('has everything it needs to be drawn with', () => expect(wrong(sheet)).toEqual([]));
	test('is missed if any of it isn\'t there', () => {
		const whole = finished();
		expect(wrong(whole)).toEqual([]);
		for (const [name, { sizes = [0], notes }] of Object.entries(CUSTOMER)) for (const size of sizes) for (const id of drawn(whole, name, size)) {
			for (const note of Object.keys(notes)) expect(wrong({ ...whole, [id]: { ...whole[id]!, notes: { ...whole[id]!.notes, [note]: [1] } } }).join(), `${id}, ${note}`).toContain(`[${id}]: it needs a "${note}" note`);
		}
		for (const id of ['asleep', 'bag', 'polisher-goes', 'alone-3', 'heap-3', 'walks-2']) { const { [id]: _, ...rest } = whole; expect(wrong(rest).join(), id).toContain(`[${id}]: it's part of the boss`); }
		expect(wrong({ ...whole, 'ticket-2': undefined! }).join()).toContain('a ticket for some');
		expect(wrong({ ...whole, 'walks-1': { ...whole['walks-1']!, notes: { ...whole['walks-1']!.notes, ticket: [] } } }).join()).toContain('"ticket"');
	});
	test.each([['the drawings there are', () => sheet, false], ['the finished ones', finished, false], ['the finished ones, with less movement', finished, true]] as const)('can be drawn doing anything at any price, with %s', (_, frames, calm) => {
		const used = all(frames(), calm), of = (what: string) => [...used[what]!].filter((id) => !/^(wall|floor|end-|polisher|bag|ticket|coat)/.test(id));
		expect(of('asleep')).toContain('asleep');
		expect(of('gone')).toEqual([]);
		for (const price of [0, 1, 2, 3]) expect(of(`${price} down`), `${price}`).toEqual([`heap-${price}`]);
		expect([...used['0 starts']!]).toContain('polisher-goes');
	});
	test('has the pose for it, and swirly eyes only while it can be hurt', () => {
		const used = all(finished()), has = (what: string, id: string) => used[what]!.has(id);
		for (const price of [0, 1, 2, LAST]) expect(has(`${price} wobbles`, `wobbles-${price}`), `${price}`).toBe(true);
		for (const price of [1, 2, LAST]) expect([has(`${price} marked`, `marked-${price - 1}`), has(`${price} marked`, `heap-${price - 1}`), has(`${price} walks`, `ticket-${price}`)]).toEqual([true, false, true]);
		expect([has('2 run', 'runs-2'), has('1 dizzy', 'dizzy-1'), has('3 walks', 'coat')]).toEqual([true, true, true]);
		for (const [what, ids] of Object.entries(used)) if (what !== 'first' && !/ (dizzy|down)$/.test(what)) expect([...ids].filter((id) => /^(dizzy|heap)/.test(id)), what).toEqual([]);
		// Dizzy, with no more to come off it until it's in a heap.
		const s = stage(fightContent, { seed: 4, weapon: RIVET, kind: 'day', lines: every, lit: [home.station] }, { line: home.line, station: home.station }, { room: ROOM, at: AT, hour: '', weapon: '', growth: '' });
		run(s, 0.1); f(s).boss!.wakes = 0.01; run(s, 0.1);
		const here = hereOf(s, 'shops'), e = f(s).growth.find((g) => g.id === f(s).boss!.id)!;
		Object.assign(here.now, { is: 'dizzy', left: 3, price: 1 });
		e.health = startOf(its, 1) * e.full; expect(softens({ run: s.run, content: s.content, fight: f(s) }, here, e)).toBe(1);
		e.health = (startOf(its, 2) + 0.01) * e.full; expect(softens({ run: s.run, content: s.content, fight: f(s) }, here, e)).toBe(0);
		s.step(STILL);
	});
});
