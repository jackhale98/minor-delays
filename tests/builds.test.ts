import { afterEach, describe, expect, test, vi } from 'vitest';
import { art } from '../src/art/index.ts';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { Sprites } from '../src/drawing/sprites.ts';
import { build, type Means, on, pieces, plans, ready, stands } from '../src/rules/builds.ts';
import { affords, shelf } from '../src/rules/shop.ts';
import { load } from '../src/play/save.ts';
import { did, f, run, start, stations, where } from './rules.ts';

const [ID, HOME] = Object.entries(fightContent.rooms).find(([, r]) => r.builds)!, PIECES = pieces(fightContent), ALL = PIECES.map((b) => b.id), RICH: Means = { purse: { cents: 9999, tickets: { '8': 9 } }, read: 9, tools: 1 };
const free = PIECES.filter((b) => !b.price), paid = PIECES.filter((b) => b.price), POOR: Means = { purse: { cents: 0, tickets: {} }, read: 0, tools: 0 };
/** Every way home could be part built. */
const ways = ALL.reduce<string[][]>((all, id) => all.flatMap((some) => [some, [...some, id]]), [[]]);
const home = (built: string[], more: { ready?: string[]; seed?: number; has?: string[] } = {}) => start(undefined, { lights: true, built, ready: ALL, ...more });

describe('building home', () => {
	test('there\'s something to build, some of it free, and nothing she needs costs anything', () => {
		expect([free.length > 0, paid.length > 0]).toEqual([true, true]);
		// Whatever she'd do at home is free, there from the start, or both. The booth's board is only there to look at.
		for (const u of HOME.uses!) if (u.does !== 'lamps' && u.up && !HOME.uses!.some((o) => o.does === u.does && [o.until ?? []].flat().includes(u.up!))) expect(free.map((b) => b.id), u.does).toContain(u.up);
	});
	test('fare cards and tickets are never any use before there\'s somewhere to spend them', () => {
		const spends = (does: string) => HOME.uses!.find((u) => u.does === does)!.up!;
		for (const cents of [1, 100, 5000]) expect(ready(fightContent, [], { ...POOR, purse: { cents, tickets: {} } })).toContain(spends('weapons'));
		for (const zone of Object.keys(RICH.purse.tickets)) expect(ready(fightContent, [], { ...POOR, purse: { cents: 0, tickets: { [zone]: 1 } } })).toContain(spends('machine'));
		expect(ready(fightContent, [], { ...POOR, read: 1 })).toContain(spends('books'));
		expect(ready(fightContent, [], POOR)).toEqual([]);
	});
	test('anything free she can have is marked out, whatever else is up', () => {
		for (const built of ways) for (const b of free) if (!built.includes(b.id)) expect(plans(HOME, { built, ready: ready(fightContent, built, RICH) })).toContain(b);
	});
	test('she always has a plan until it\'s all up', () => {
		for (const built of ways) expect(plans(HOME, { built, ready: [] }).length > 0, built.join()).toBe(built.length < ALL.length);
	});
	test('paying takes what it costs and no more, and only once', () => {
		for (const b of PIECES) {
			const purse = { cents: 1000, tickets: { '1A': 2 } }, got = build(fightContent, [], { ...RICH, purse }, b.id)!;
			expect(got).toEqual({ purse: { cents: 1000 - (b.price?.cents ?? 0), tickets: { '1A': 2 } }, built: [b.id] });
			expect(purse).toEqual({ cents: 1000, tickets: { '1A': 2 } });
			expect(build(fightContent, got.built, RICH, b.id)).toBeNull();
			expect(build(fightContent, [], POOR, b.id)).toBeNull();
		}
		for (const b of paid) expect(build(fightContent, [], { ...RICH, purse: { cents: b.price!.cents! - 1, tickets: {} } }, b.id)).toBeNull();
		expect(build(fightContent, [], RICH, 'a piano')).toBeNull();
	});
	test('a piece costs about what an upgrade does', () => {
		const prices = shelf(fightContent, []).flatMap((s) => s.price.cents ?? []);
		for (const b of paid) { expect(b.price!.cents).toBeGreaterThanOrEqual(Math.min(...prices)); expect(b.price!.cents).toBeLessThanOrEqual(Math.max(...prices)); expect(affords(fightContent, { cents: b.price!.cents!, tickets: {} }, b.price!)).toBe(true); }
	});
	test('she walks up, presses once, and a second or so later it\'s up', () => {
		for (const b of PIECES) {
			const s = home(ALL.filter((id) => id !== b.id).slice(0, b.after ?? 0)), p = f(s).player;
			Object.assign(p, { x: b.x + 6, y: b.y + 4 });
			expect([s.near?.does, s.near?.build, s.plan?.id], b.id).toEqual(['build', b.id, b.id]);
			expect(s.raise()).toBe(b.id);
			expect([s.near, s.plan]).toEqual([null, null]);
			// Whatever she presses in the middle does nothing.
			const all = run(s, 1.4, { x: 1, y: 1, dash: true, special: true });
			expect([did(all, 'knock') > 2, did(all, 'built'), s.run.built.includes(b.id), f(s).raising]).toEqual([true, 1, true, null]);
			expect(s.run.ready).not.toContain(b.id);
			for (const t of HOME.things) if (t.thing && !t.has) expect(f(s).things.some((is) => is.kind === t.thing && is.x === t.x && is.y === t.y), t.thing).toBe(stands(t, s.run.built));
		}
	});
	test('it\'s the same room whether she watched it go up or came back to it', () => {
		const kinds = (s: ReturnType<typeof home>) => f(s).things.map((t) => `${t.kind} ${t.x} ${t.y}`).sort();
		for (let seed = 0; seed < 6; seed++) {
			const s = home([], { seed }), order = ALL.toSorted((a, b) => (a.length * 7 + seed) % 5 - (b.length * 7 + seed) % 5);
			for (const [i, id] of order.entries()) {
				const b = PIECES.find((p) => p.id === id)!;
				f(s).raising = null;
				Object.assign(f(s).player, { x: b.x, y: b.y });
				if (s.near?.build !== id) continue;
				s.raise();
				run(s, 1.3);
				expect(kinds(s), `${seed}, ${i}`).toEqual(kinds(home([...s.run.built], { seed })));
			}
			expect(s.run.built.length).toBeGreaterThan(3);
		}
	});
	test('she\'s never left inside it, or shut in, however much of the rest is up', () => {
		for (const built of ways) for (const b of plans(HOME, { built, ready: ALL })) {
			const s = home(built, { has: Object.keys(fightContent.keeps) }), p = f(s).player;
			Object.assign(p, { x: b.x + b.reach * 0.7, y: b.y + b.reach * 0.6 });
			run(s, 0.1);
			Object.assign(p, { x: b.x, y: b.y });
			s.raise();
			run(s, 1.3);
			const { x, y } = p, name = `${b.id} after ${built.join()}`;
			run(s, 0.3);
			expect(Math.hypot(p.x - x, p.y - y), name).toBeLessThan(1);
			// She can walk off down to the front of the platform, and along it.
			run(s, 1.2, { x: 0, y: 1 });
			expect(p.y, name).toBeGreaterThan(HOME.bottom - 12);
		}
	});
	test('anywhere on an outline says what\'s going there and what it takes, even beside something she can use', () => {
		for (const built of ways) for (const can of [[], ALL]) {
			const s = home(built, { ready: can }), { player: p, things } = f(s), solid = ({ x, y }: { x: number; y: number }) => things.some((t) => fightContent.things[t.kind]!.solid && (t.box ? x > t.box[0] && x < t.box[2] && y > t.box[1] && y < t.box[3] : Math.hypot(x - t.x, y - t.y) < t.size));
			for (const b of s.plans) if (b.chalk) for (let x = b.chalk.floor[0] + 1; x < b.chalk.floor[2]; x += 9) for (let y = Math.max(HOME.top, b.chalk.floor[1]) + 1; y < b.chalk.floor[3]; y += 7) if (!solid({ x, y })) {
				Object.assign(p, { x, y });
				// Some outlines overlap, and then it's one of them.
				expect(s.plans.filter((other) => on(other, p) || other.id === s.near?.build), `${b.id} at ${x}, ${y} after ${built.join()}`).toContain(s.plan);
			}
		}
	});
	test('that\'s all of the outline as it\'s drawn', () => {
		for (const { id, chalk } of PIECES) if (chalk) {
			const { frames, notes } = art.things[chalk.thing]!, { rows } = frames.whole!, left = chalk.x - Math.floor(rows[0]!.length / 2), bottom = chalk.y + Number(notes.foot?.[0] ?? 0), [l, t, r, b] = chalk.floor;
			expect([l <= left, t <= bottom - rows.length, r >= left + rows[0]!.length, b >= bottom], id).toEqual([true, true, true, true]);
		}
	});
	test('nobody builds in the dark, or anywhere but home', () => {
		const b = PIECES[0]!, s = home([]);
		const { x, y } = HOME.uses!.find((u) => u.does === 'lights')!;
		Object.assign(f(s).player, { x, y });
		s.throwSwitch();
		Object.assign(f(s).player, { x: b.x, y: b.y });
		expect([s.near, s.plan, s.plans, s.raise()]).toEqual([null, null, [], null]);
	});
	test('it\'s in the save, once each, and nonsense isn\'t', () => {
		const read = (built: unknown) => load({ getItem: () => JSON.stringify({ version: 2, built }) }).built;
		expect(read([ALL[0], ALL[0], 7, ALL[1]])).toEqual([ALL[0], ALL[1]]);
		expect(read([])).toEqual([]);
		// The game works out what somebody had before there was anything to build.
		for (const nothing of [null, 7, 'a', undefined]) expect(read(nothing)).toBeNull();
	});
});

describe('home on screen', () => {
	afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
	/** Which of the things that say where a piece is going get drawn. */
	const drawn = (s: ReturnType<typeof home>) => {
		const pen: unknown = new Proxy({}, { get: (_, name) => (/^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? () => ({ width: 6 }) : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : () => {}), set: () => true }), canvas = () => ({ width: 0, height: 0, getContext: () => pen }) as unknown as HTMLCanvasElement;
		vi.stubGlobal('document', { createElement: canvas });
		const still = vi.spyOn(Sprites.prototype, 'still'), scene = new Scene(canvas(), art, fightContent), chalks = PIECES.map((b) => b.chalk?.thing);
		scene.resize(1136, 520);
		scene.draw(s.run, { name: '', color: '#000', read: 0 }, { train: null, stick: null, exits: { down: false, up: false }, name: (id) => id });
		const all = still.mock.calls.map(([, id]) => id);
		still.mockRestore();
		return { chalk: all.filter((id) => chalks.includes(id)).sort(), boards: all.filter((id) => id === 'to-build').length };
	};
	const marks = (some: typeof PIECES) => some.flatMap((b) => b.chalk?.thing ?? []).sort();
	test('every piece she\'s marked out has its outline, and boards if she can put it up', () => {
		for (const built of ways) for (const can of [[], ALL]) {
			const s = home(built, { ready: can }), marked = plans(HOME, { built, ready: can });
			expect(s.plans, built.join()).toEqual(marked);
			expect(drawn(s), built.join()).toEqual({ chalk: marks(marked), boards: can.length ? marked.length : 0 });
		}
	});
	test('they\'re still there with the lights off, and nowhere but home', () => {
		const s = home([]), { x, y } = HOME.uses!.find((u) => u.does === 'lights')!, chalk = marks(plans(HOME, s.run));
		expect(chalk.length).toBeGreaterThan(0);
		Object.assign(f(s).player, { x, y });
		s.throwSwitch();
		expect([f(s).kind, drawn(s).chalk]).toEqual(['platform', chalk]);
		s.run.at = where(stations.indexOf(s.run.home) + 1);
		expect(drawn(s)).toEqual({ chalk: [], boards: 0 });
	});
});

describe('what there is to build is checked', () => {
	const broken = (spoil: (r: typeof HOME) => void) => { const c = structuredClone(fightContent); spoil(c.rooms[ID]!); return checkFight(c, REAL).join('\n'); };
	test('as it is, it\'s fine', () => expect(broken(() => {})).toBe(''));
	test('it brings something, and it has a price or something it needs', () => {
		expect(broken((r) => { r.builds!.push({ ...r.builds![0]!, id: 'piano' }); })).not.toBe('');
		expect(broken((r) => { delete r.builds!.find((b) => b.price)!.price; })).not.toBe('');
		expect(broken((r) => { r.builds!.find((b) => b.price)!.needs = [{ cents: 1 }]; })).not.toBe('');
	});
	test('it isn\'t built inside a wall, and nothing waits for a piece that isn\'t there', () => {
		expect(broken((r) => { Object.assign(r.builds![0]!, { x: (r.things.find((t) => t.box && t.box[1] === 0 && t.up)!.box![0] + 60), y: 100 }); })).not.toBe('');
		expect(broken((r) => { r.things[0]!.up = 'pianola'; })).not.toBe('');
	});
	test('the map and the switch are always there, and nothing she needs comes with a piece that costs', () => {
		expect(broken((r) => { r.uses = r.uses!.filter((u) => u.until === undefined); })).toContain('map');
		expect(broken((r) => { r.uses!.find((u) => u.does === 'weapons')!.up = r.builds!.find((b) => b.price)!.id; })).not.toBe('');
	});
});
