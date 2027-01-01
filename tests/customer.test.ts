import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Art, checkGrowth } from '../src/art/check.ts';
import { CUSTOMER, shut, SWIRLS, swirls } from '../src/art/customer.ts';
import type { Frame } from '../src/art/grids.ts';
import { art } from '../src/art/index.ts';
import { fightContent, home, lines, rails } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { stage } from '../src/play/look.ts';
import { type Danger, type Shopping, softens, startOf } from '../src/rules/parts/shops.ts';
import { behaves, bossMark } from '../src/rules/boss.ts';
import { f, RIVET, run } from './rules.ts';
import { hereOf } from './parts/there.ts';

// How the customer's drawn: that there's a drawing for everything it does at every price, with all the notes those need.

const AT = Object.keys(fightContent.beyond).find((id) => { const { boss } = fightContent.beyond[id]!, b = boss && fightContent.enemies[boss]!.behavior; return !!b && b.do === 'boss' && !!b.afoot; })!, { boss: KIND, in: ROOM } = fightContent.beyond[AT]!, theme = fightContent.rooms[ROOM]!.theme!, sheet = art.places[theme]!;
const every = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), its = behaves(fightContent, KIND!);
const wrong = (frames: Record<string, Frame>) => checkGrowth({ ...art, places: { ...art.places, [theme]: frames } }, fightContent, {}).filter((w) => w.startsWith(`art/places/${theme} `));

describe('the customer', () => {
	let asked: string[] = [];
	const canvas = () => {
		const pen: unknown = new Proxy({}, { get: (_, name) => (/^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? (text: string) => ({ width: text.length * 6 }) : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : (...to: unknown[]) => { if (to.some((v) => typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${String(name)} got ${to.join()}`); }), set: () => true });
		return { width: 0, height: 0, getContext: () => pen, toDataURL: () => 'data:,' } as unknown as HTMLCanvasElement;
	};
	beforeEach(() => void vi.stubGlobal('document', { createElement: canvas }));
	afterEach(() => void vi.unstubAllGlobals());

	/** The room with it in there, asleep. */
	const fresh = () => stage(fightContent, { seed: 4, weapon: RIVET, kind: 'day', lines: every, lit: [home.station] }, { line: home.line, station: home.station }, { room: ROOM, at: AT, hour: '', weapon: '', growth: '' });
	const WHERE = (s: ReturnType<typeof fresh>) => ({ name: s.here, color: '#123456', read: 1 }), SHOWN = { train: null, stick: null, exits: { down: true, up: true }, name: (x: string) => x };
	/** All the drawings, with a note of every one of these that's used. */
	const watched = (frames: Record<string, Frame>): Art => ({ ...art, places: { ...art.places, [theme]: new Proxy(frames, { get: (o, k) => { if (Object.hasOwn(o, k)) asked.push(String(k)); return Reflect.get(o, k) as unknown; } }) } });
	/** Draws it doing everything it can at every price, and gives back which drawings that took, by what it was doing. */
	function all(frames: Record<string, Frame>, calm = false): Record<string, Set<string>> {
		const used: Record<string, Set<string>> = {}, s = fresh(), scene = new Scene(canvas(), watched(frames), fightContent, calm);
		scene.resize(1136, 520);
		const draw = (what: string) => { asked = []; f(s).time += 0.07; scene.step(s.run, WHERE(s)); scene.draw(s.run, WHERE(s), SHOWN); (used[what] ??= new Set()); for (const id of asked) used[what]!.add(id); };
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
			for (const is of ['dizzy', 'wobbles', 'down', 'marked', 'rises'] as const) { if ((is === 'marked' && !price) || (is === 'dizzy' && price !== 1)) continue; for (const left of [0.5, 0.1]) { set({ is, left }); draw(`${price} ${is}`); } }
			const n = Math.sign(way), dangers: ((left: number) => Danger)[] = [
				...(['slam', 'slap'] as const).map((d) => (left: number): Danger => ({ do: d, x: 280 + 90 * n, y: 170, reach: 30, left, of: 1 })), (left) => ({ do: 'drag', x: 380, y: 170, toX: 300, toY: 150, been: 10, left, of: 1 }),
				(left) => ({ do: 'whirl', near: 100, far: 146, lasts: 2, left, of: 1 }), (left) => ({ do: 'run', way: n, sure: left < 0.3, left, of: 1 }), (left) => ({ do: 'yank', left, of: 1 }), (left) => ({ do: 'up', x: 280, y: 150, wide: 90, deep: 40, left, of: 1 }), (left) => ({ do: 'stomp', x: 280, y: 150, wide: 90, deep: 40, left, of: 1 })
			];
			const does = [['slam', 'drag', 'stomp'], ['slam', 'drag', 'whirl'], ['slam', 'drag', 'run'], ['slap', 'yank']][price]!;
			for (const danger of dangers) if (danger(1).do === 'up' || does.includes(danger(1).do)) for (const t of left) for (const is of ['turns', 'rises'] as const) { const d = danger(t); set({ is, dangers: [d] }); draw(`${price} ${d.do}`); }
		}
		now.is = 'gone'; for (let i = 0; i < 20; i++) draw('gone');
		return used;
	}

	test('has everything it needs to be drawn with', () => expect(wrong(sheet)).toEqual([]));
	test('is missed if any of it isn\'t there', () => {
		for (const [id, notes] of Object.entries(CUSTOMER)) {
			const { [id]: one, ...rest } = sheet;
			expect(wrong(rest).join(), id).toContain(`[${id}]: it's part of the boss`);
			for (const note of Object.keys(notes)) expect(wrong({ ...sheet, [id]: { ...one!, notes: { ...one!.notes, [note]: [1] } } }).join(), `${id}, ${note}`).toContain(`[${id}]: it needs a "${note}" note`);
		}
		for (const id of SWIRLS) expect(wrong({ ...sheet, [id]: { ...sheet[id]!, notes: { ...sheet[id]!.notes, swirls: [] } } }).join(), id).toContain('it needs a "swirls" note');
		const { 'swirl-7-2': _, ...rest } = sheet;
		expect(wrong(rest).join()).toContain('there\'s no [swirl-7-2]');
	});
	test('has every eye shut when it isn\'t hurt, and the rest of it the same', () => {
		for (const id of ['heap-0', 'heap-1', 'heap-2', 'heap-3']) {
			const f = sheet[id]!, to = shut(f), eyes = [...swirls(f), ...swirls(f, 'half')];
			for (const [x, y, size] of eyes) { const across = to.rows[y - 2]!.slice(x - size + 2, x + size - 2); expect(across, `${id} at ${x}`).not.toMatch(/[wO]/); expect(to.rows[y]!.slice(x - 2, x + 2), `${id} at ${x}`).toBe('kkkk'); }
			to.rows.forEach((row, y) => [...row].forEach((c, x) => { if (c !== f.rows[y]![x]) expect(eyes.some(([i, j, size]) => Math.hypot(x - i, y - j) <= size + 2)).toBe(true); }));
		}
	});
	// A drawing nobody sees is still a download.
	test('has nothing in its folder that nothing draws', () => expect(Object.keys(sheet).filter((id) => !CUSTOMER[id] && !/^(wall|floor|end-(left|right)|swirl-\d+-[0-3])$/.test(id))).toEqual([]));
	test.each([false, true])('can be drawn doing anything at any price, with less movement: %s', (calm) => {
		const used = all(sheet, calm), has = (what: string, ...ids: string[]) => expect([...used[what]!], what).toEqual(expect.arrayContaining(ids));
		has('asleep', 'asleep', 'wakes-0', 'wakes-1', 'wakes-2', 'sign-sale'); has('gone', calm ? 'beaten-3' : 'beaten-0', 'coat', 'sign-sold');
		for (const price of [0, 1, 2, 3]) has(`${price} down`, `heap-${price}`);
		for (const price of [1, 2, 3]) { const off = ['', '25', '50', '75'][price]!; has(`${price} marked`, `heap-${price}`, `marked-${off}`); has(`${price} walks`, `ticket-${off}`); }
		for (const price of [0, 1, 2]) { has(`${price} slam`, `price-${price}-up`, `price-${price}-down`, 'bag-up', 'bag-falls', 'bag-lands', 'fist'); has(`${price} drag`, `price-${price}-back`, 'bag-drags'); has(`${price} wobbles`, `wobble-${price}`); }
		has('0 stomp', 'price-0-stomp-0', 'price-0-stomp-1', 'price-0-stomp-2'); has('1 dizzy', 'price-1-dizzy-0', 'bag-lies'); has('1 whirl', 'price-1-spins-0'); has('2 run', 'price-2-aims-0', 'price-2-sure', 'price-2-runs-0');
		has('3 slap', 'small-slaps-0', 'small-slaps-1', 'palm-0', 'palm-1', 'coat'); has('3 yank', 'small-hauls-0', 'coat-pulled-0', 'coat-pulled-1'); has('3 wobbles', 'small-trips-0', 'small-trips-1', 'spill');
		has('0 starts', 'polisher-starts-0'); has('0 runs', 'polisher-goes-0');
		// The last of them has no bag, and no more of it's drawn.
		for (const [what, ids] of Object.entries(used)) if (what.startsWith('3 ')) expect([...ids].filter((id) => id.startsWith('bag')), what).toEqual([]);
	});
	test('has swirls for eyes while it can be hurt, and only then', () => {
		const used = all(sheet), swirly = (what: string) => [...used[what]!].some((id) => id.startsWith('swirl-'));
		for (const what of Object.keys(used).filter((w) => w !== 'asleep' && w !== 'first')) expect(swirly(what), what).toBe(/ down$|^1 dizzy$/.test(what));
		// Dizzy, with no more to come off it until it's in a heap.
		const s = fresh(), here = hereOf(s, 'shops');
		run(s, 0.1); f(s).boss!.wakes = 0.01; run(s, 0.1);
		const e = f(s).growth.find((g) => g.id === f(s).boss!.id)!, sim = { run: s.run, content: s.content, fight: f(s) };
		Object.assign(here.now, { is: 'dizzy', left: 3, price: 1 });
		const scene = new Scene(canvas(), watched(sheet), fightContent);
		scene.resize(1136, 520); scene.step(s.run, WHERE(s)); scene.draw(s.run, WHERE(s), SHOWN);
		const at = (health: number): boolean => { e.health = health * e.full; asked = []; scene.step(s.run, WHERE(s)); scene.draw(s.run, WHERE(s), SHOWN); return asked.some((id) => id.startsWith('swirl-')); };
		expect([at(startOf(its, 1)), softens(sim, here, e)]).toEqual([true, 1]);
		expect([at(startOf(its, 2) + 0.01), softens(sim, here, e)]).toEqual([false, 0]);
	});
	test('sends somebody up the stairs at each price, and nobody waits for that one', () => {
		const s = fresh(), here = hereOf(s, 'shops'), scene = new Scene(canvas(), watched(sheet), fightContent);
		scene.resize(1136, 520);
		run(s, 0.1); f(s).boss!.wakes = 0.01; run(s, 0.1);
		s.run.health = s.run.full = 1e3;
		const e = f(s).growth.find((g) => g.id === f(s).boss!.id)!, draw = () => { asked = []; scene.step(s.run, WHERE(s)); scene.draw(s.run, WHERE(s), SHOWN); return asked.filter((id) => id.startsWith('leaves-')); };
		draw();
		Object.assign(here.now, { is: 'down', left: 5, x: 480 });
		e.health = 0;
		run(s, 0.05);
		expect(here.now.is).toBe('marked');
		expect(draw()).toEqual(['leaves-0-0']);
		const before = f(s).growth.length;
		for (let t = 0; t < 1; t += 0.1) { run(s, 0.1); expect(new Set(draw()).size).toBe(1); }
		expect(f(s).growth.length).toBe(before);
		for (let t = 0; t < 2.2; t += 0.1) { run(s, 0.1); draw(); }
		expect(draw()).toEqual([]);
	});
	test('hangs there sold if she comes back', () => {
		const s = fresh(), scene = new Scene(canvas(), watched(sheet), fightContent);
		scene.resize(1136, 520);
		f(s).boss = null; s.run.opened.push(AT, bossMark(AT, KIND!));
		asked = []; scene.step(s.run, WHERE(s)); scene.draw(s.run, WHERE(s), SHOWN);
		expect(asked).toEqual(expect.arrayContaining(['sold', 'sign-sold']));
	});
});
