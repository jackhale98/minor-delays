import { describe, expect, test } from 'vitest';
import { Bot } from '../src/bots/bot.ts';
import { contentProblems, fightContent, home, lines, published, rails } from '../src/content/index.ts';
import type { Try } from '../src/content/types.ts';
import type { RoutinePart } from '../src/rules/content.ts';
import { Shift } from '../src/rules/shift.ts';
import { stand } from '../src/rules/track.ts';
import { COIL, did, empty, f, put, run, RIVET, STILL, thing } from './rules.ts';

// What a car does of its own accord. These run in a Blue Line car, as any line can have any of it.
const DOORS = { do: 'doors', first: 1, every: 2, warns: 1, open: 3, comes: 1, inside: 1, says: 'Doors.', held: 'Move.' } satisfies RoutinePart;
const PASSES: RoutinePart = { do: 'passes', first: 1, every: 3, warns: 2, says: 'Train.', source: 'nowhere' };
const car = (...parts: RoutinePart[]) => { const s = empty(); f(s).routine = parts.map((part) => ({ part, wait: part.first, turn: 0 })); f(s).growth = []; return s; };
/** A car with its first doors open and nothing climbing in. */
function open() { const s = car({ ...DOORS, comes: 1e6 }); run(s, 1.9); f(s).doorway!.next = 1e6; f(s).player.x = 40; f(s).player.y = f(s).bottom - 6; run(s, 0.2); return s; }

const CURVES: RoutinePart = { do: 'curves', first: 1, every: 9, warns: 1, ways: [1, -1], says: 'Hold on.' };
describe('a bend in the track', () => {
	/** A car with one pole in it, up to where the bend's over. */
	const bend = (set: (s: ReturnType<typeof car>) => void) => { const s = car(CURVES), { player, top, bottom } = f(s); f(s).things = []; thing(s, 'pole', 200, (top + bottom) / 2); Object.assign(player, { x: 60, y: top + 20 }); set(s); const { health } = s.run, all = run(s, 4.2, () => STILL); return { s, all, p: player, lost: health - s.run.health }; };
	test('she slides to the outside, and it doesn\'t hurt her', () => {
		const { s, all, p, lost } = bend(() => {});
		expect([did(all, 'squeals'), did(all, 'leans'), did(all, 'bump'), lost]).toEqual([1, 1, 1, 0]);
		expect(p.y).toBeGreaterThan(f(s).bottom - 8);
	});
	test('with a pole to hold she stays where she is', () => {
		let y = 0;
		const { all, p } = bend((s) => { Object.assign(f(s).player, { x: 200, y: (y = (f(s).top + f(s).bottom) / 2 - 10) }); });
		expect(did(all, 'bump')).toBe(0);
		expect(Math.abs(p.y - y)).toBeLessThan(4);
	});
	test('growth goes into the wall and is stunned, but not what\'s there already', () => {
		let far = 0, near = 0;
		const { all } = bend((s) => { far = put(s, 'crawler', 330, f(s).top + 20, { stun: 9 }).id; near = put(s, 'crawler', 380, f(s).bottom - 2, { stun: 9 }).id; });
		const slammed = all.flatMap((h) => (h.type === 'slam' ? [h.id] : []));
		expect(slammed).toContain(far);
		expect(slammed).not.toContain(near);
	});
});

describe('the doors', () => {
	test('there\'s a warning, then they open, then they shut, and the next pair along is next', () => {
		const s = car({ ...DOORS, comes: 1e6 }), opened: number[] = [], { exits } = f(s);
		const all = run(s, 1.2);
		expect([did(all, 'chime'), did(all, 'opens'), did(all, 'voice')]).toEqual([1, 0, 1]);
		for (const h of run(s, 24)) if (h.type === 'opens') opened.push(h.x);
		expect(opened.slice(0, 4)).toEqual([...exits, ...exits].reverse().slice(0, 4));
	});
	test('growth only climbs in while they\'re open', () => {
		const s = car(DOORS);
		expect(did(run(s, 1.9), 'spawn')).toBe(0);
		expect(did(run(s, 3), 'spawn')).toBeGreaterThan(1);
	});
	test('growth that\'s lost its footing by an open doorway is gone, and what hasn\'t stays', () => {
		const s = open(), { doorway, top } = f(s), out = put(s, 'crawler', doorway!.x + 10, top + 16, { stun: 1 }), far = put(s, 'crawler', doorway!.x + 70, top + 16), firm = put(s, 'crawler', doorway!.x, top + 16, { stun: 0 });
		const all = run(s, 1);
		expect(all.filter((h) => h.type === 'out').map((h) => 'id' in h && h.id)).toEqual([out.id]);
		expect(f(s).growth.map((e) => e.id)).toEqual([far.id, firm.id]);
	});
	test('she can\'t go out of them, and they do nothing to her', () => {
		const s = open(), p = f(s).player, { health } = s.run;
		p.x = f(s).doorway!.x;
		p.y = f(s).top + 20;
		const all = run(s, 3, (t) => ({ x: 0, y: -1, dash: t > 0.5 && t < 0.6 }));
		expect(did(all, 'shuts')).toBe(1);
		expect(p.y).toBeGreaterThan(f(s).top - 10);
		expect([p.thrown, s.run.health]).toEqual([0, health]);
	});
	test('whatever holds a doorway keeps it open, and the train only asks it once', () => {
		const s = open(), holder = put(s, 'door-holder', f(s).doorway!.x + 6, f(s).top + 14, { stun: 0 }), all = run(s, 6);
		expect([did(all, 'shuts'), all.filter((h) => h.type === 'voice' && h.says === 'Move.').length, f(s).doorway!.by]).toEqual([0, 1, holder.id]);
		holder.health = 0;
		f(s).growth = [];
		expect(did(run(s, 1.5), 'shuts')).toBe(1);
	});
	test('it lets go in the end, and then they shut and it comes after her', () => {
		const s = open(), holder = put(s, 'door-holder', f(s).doorway!.x, f(s).top + 8, { stun: 0 });
		f(s).player.safe = 1e6;
		expect(did(run(s, 14, (t) => ({ x: Math.sin(t * 9), y: 0 })), 'shuts')).toBe(1);
		expect(f(s).growth).toContain(holder);
		expect(holder.y).toBeGreaterThan(f(s).top + 30);
	});
	test('go for it as soon as it\'s there, from anywhere in the car, and no more than two others are in', () => {
		for (const part of [...lines.values()].flatMap((l) => l.places.flatMap((p) => p.routine ?? []))) for (const from of [[14, 0.98], [14, 0.1], [434, 0.98], [434, 0.1]] as const) for (let turn = 0; turn < 3; turn++) {
			if (part.do !== 'doors') continue;
			const s = car(part), { top, bottom } = f(s);
			f(s).routine[0]!.turn = turn;
			run(s, part.first + 0.1, (t) => ({ x: Math.sin(t * 9), y: 0 }));
			Object.assign(f(s).player, { x: from[0], y: top + (bottom - top) * from[1] });
			while (f(s).doorway!.warns > 0) run(s, 1 / 60, { x: 0.01, y: 0 });
			// It's always the first in, if it's coming at all.
			f(s).growth = [];
			f(s).coming = [];
			f(s).doorway!.came = 1;
			const holder = put(s, 'door-holder', f(s).doorway!.x, top + 8, { stun: 0, health: 1e6 }), inside: number[] = [];
			f(s).player.safe = 1e6;
			for (let i = 0; i < 60 * 9 && Math.hypot(holder.x - f(s).player.x, holder.y + 40 - f(s).player.y) > 12; i++) for (const h of run(s, 1 / 60, () => { const p = f(s).player, dx = holder.x - p.x, dy = holder.y + 40 - p.y, d = Math.hypot(dx, dy); return { x: dx / d, y: dy / d }; })) if (h.type === 'spawn' && h.id !== holder.id && Math.abs(h.x - holder.x) < 20) inside.push(h.id);
			expect(f(s).doorway?.by).toBe(holder.id);
			expect(inside.length).toBeLessThanOrEqual(2);
		}
	});
});

describe('a screen', () => {
	const lit = () => { const s = car(); thing(s, 'screen', 200, f(s).top + 2); Object.assign(f(s).player, { x: 200, y: f(s).top + 14 }); return s; };
	const rests = fightContent.things['screen']!.flashes!.rests;
	test('dashing into one stuns what\'s near it, and then it\'s dark for a while', () => {
		const s = lit(), near = put(s, 'crawler', 240, f(s).top + 20, { stun: 0 }), far = put(s, 'crawler', 340, f(s).top + 20, { stun: 0 });
		expect(did(run(s, 0.4, { x: 0, y: -1, dash: true }), 'flash')).toBe(1);
		expect([near.stun > 0.5, far.stun > 0.5]).toEqual([true, false]);
		expect(f(s).things[0]!.spent).toBeGreaterThan(rests - 1);
		expect(did(run(s, 1, { x: 0, y: -1, dash: true }), 'flash')).toBe(0);
		f(s).growth = [];
		run(s, rests);
		expect(f(s).things[0]!.spent).toBeLessThanOrEqual(0);
	});
	test('growth that gets to it first comes away stronger, and only once', () => {
		const s = lit(), e = put(s, 'crawler', 190, f(s).top + 12, { stun: 0, health: 4, full: 4 });
		Object.assign(f(s).player, { x: 40, y: f(s).bottom - 6, still: 0 });
		const all = run(s, 3, (t) => ({ x: Math.sin(t * 9), y: 0 }));
		expect([did(all, 'fed'), e.fed! > 1, e.full > 4]).toEqual([1, true, true]);
		f(s).things[0]!.spent = 0;
		expect(did(run(s, 3, (t) => ({ x: Math.sin(t * 9), y: 0 })), 'fed')).toBe(0);
	});
	test('hitting what\'s feeding sets it off', () => {
		const s = lit(), e = put(s, 'crawler', 200, f(s).top + 8, { stun: 0 });
		Object.assign(f(s).player, { x: 60, y: f(s).bottom - 6 });
		const all = run(s, 3);
		expect(did(all, 'fed')).toBe(0);
		expect(did(all, 'flash')).toBe(1);
		expect(e.fed).toBeUndefined();
	});
});

test('the train only says to leave the screens alone once a ride', () => {
	const s = car(), says = () => { const e = put(s, 'crawler', 190, f(s).top + 12, { stun: 0 }), all = run(s, 3, (t) => ({ x: Math.sin(t * 9), y: 0 })); f(s).growth = []; for (const t of f(s).things) t.spent = 0; return [did(all, 'fed'), did(all, 'voice'), e.fed! > 1]; };
	thing(s, 'screen', 200, f(s).top + 2);
	thing(s, 'screen', 420, f(s).top + 2);
	Object.assign(f(s).player, { x: 40, y: f(s).bottom - 6 });
	expect([says(), says()]).toEqual([[1, 1, true], [1, 0, true]]);
});

test('she\'s only ever warned of one thing at a time', () => {
	for (let first = 0.5; first < 6; first += 0.5) {
		const s = car({ ...DOORS, first: 1 }, { ...PASSES, first }), { exits } = f(s);
		expect(exits.length).toBeGreaterThan(1);
		for (let i = 0; i < 60 * 20; i++) { run(s, 1 / 60); expect(+(f(s).doorway !== null && f(s).doorway!.warns > 0) + +(f(s).alongside !== null && f(s).alongside!.left > 0) + +(f(s).braking > 0)).toBeLessThan(2); }
	}
});

test('the brakes on the way wait until she\'s been told about the doors', () => {
	const s = car({ ...DOORS, comes: 1e6 });
	run(s, 1.2);
	f(s).jolt = -1;
	expect([f(s).doorway!.warns > 0, did(run(s, 0.4), 'warning')]).toEqual([true, 0]);
	expect(did(run(s, 1), 'warning')).toBe(1);
});

describe('a train on the next track', () => {
	test('it\'s heard coming first, and it throws whoever\'s walking and not whoever\'s standing', () => {
		for (const [input, thrown] of [[STILL, false], [{ x: 1, y: 0 }, true]] as const) {
			const s = car(PASSES), before = run(s, 2.7, input);
			expect([did(before, 'nears'), did(before, 'passes'), did(before, 'voice')]).toEqual([1, 0, 1]);
			let hit = false;
			for (let i = 0; i < 40; i++) { if (did(run(s, 0.01, input), 'passes')) hit = f(s).player.thrown > 0; }
			expect(hit).toBe(thrown);
		}
	});
	test('it slides growth and rolls what\'s loose, and never costs her anything by itself', () => {
		const s = car(PASSES), e = put(s, 'crawler', 200, f(s).top + 40);
		thing(s, 'suitcase', 260, f(s).top + 60);
		const { health } = s.run, was = f(s).things[0]!.x;
		run(s, 4);
		expect(Math.abs(f(s).things[0]!.x - was)).toBeGreaterThan(20);
		expect(e.x).not.toBe(200);
		expect(s.run.health).toBe(health);
	});
	test('the first comes the other way and the next from behind', () => {
		const s = car(PASSES);
		expect(run(s, 12).flatMap((h) => (h.type === 'passes' ? [h.way] : [])).slice(0, 2)).toEqual([-1, 1]);
	});
});

describe('the rides on the test page', () => {
	const all = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
	const ride = ({ line, from, way, routine, car }: Try, weapon: string, seed: number, power?: string) => {
		const s = Shift.start(fightContent, { seed, weapon, kind: 'day', lines: all, line: home.line, home: home.station, lit: [home.station], lights: false });
		if (power) s.run.powers[power] = 1;
		s.run.at = stand(s.run.lines, line, from, way);
		Object.assign(s.run, { phase: 'boarding' });
		s.board({ trip: 't', service: 't', direction: way, to: all[line]!.stations.at(way ? -1 : 0)!, load: 'busy', loads: Array<string>(6).fill('busy'), cars: car ? Array<string>(6).fill(car) : [] }, 110);
		if (routine) f(s).routine = routine.map((part) => ({ part, wait: part.first, turn: 0 }));
		const bot = new Bot(seed), seen: string[] = [];
		for (let i = 0; i < 60 * 20 && s.run.phase === 'fight'; i++) { s.step(bot.input(s)); seen.push(...f(s).happened.map((h) => h.type)); }
		return { s, seen };
	};
	test('the same start always plays out the same way', () => {
		for (const at of published.tries!) { const [a, b] = [ride(at, RIVET, 4), ride(at, RIVET, 4)]; expect(a.seen).toEqual(b.seen); expect(a.s.run).toEqual(b.s.run); }
	});
	test('every weapon and power can be taken on one', () => {
		for (const at of published.tries!) for (const weapon of [RIVET, COIL]) for (const power of Object.keys(fightContent.powers)) {
			const { s, seen } = ride(at, weapon, 7, power);
			expect(seen).toContain(at.routine ? 'leans' : 'opens');
			expect(f(s).growth.every((e) => Number.isFinite(e.x + e.y + e.health))).toBe(true);
		}
	}, 60_000);
	test('a train on the next track needs a source, and whatever joins at the doors has to exist', () => {
		const broken = (change: (parts: any[]) => void) => { const folder = structuredClone(lines.get('Orange')!); change(folder.places[0]!.routine!); return contentProblems({ ...published, lines: new Map([...lines, ['Orange', folder]]) }).join('\n'); };
		expect(broken(() => {})).toBe('');
		expect(broken(([, passes]) => { delete passes.source; })).toMatch(/source/);
		expect(broken(([doors]) => { doors.joins[0].enemy = 'nobody'; })).toMatch(/nobody/);
	});
	test('one that goes nowhere is a problem', () => {
		expect(contentProblems({ ...published, tries: [{ name: 'Off the end', line: 'Orange', from: 'place-forhl', way: 0 }] }).join()).toContain('Off the end');
	});
});
