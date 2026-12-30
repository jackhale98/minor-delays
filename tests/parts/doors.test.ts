import { describe, expect, test } from 'vitest';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, lines, REAL } from '../../src/content/index.ts';
import { beats, type Part } from '../../src/rules/parts.ts';
import { doorways, type Doors, stopOf, stuck } from '../../src/rules/parts/doors.ts';
import type { Shift } from '../../src/rules/shift.ts';
import { COIL, did, f, put, RIVET, run } from '../rules.ts';
import { car, everywhere, train } from './everywhere.ts';

const DOORS: Doors = { do: 'doors', first: 1, every: 2, warns: 1, open: 3, comes: 1, inside: 1, says: 'Doors.', held: 'Move.' };
const PASSES: Part = { do: 'passes', first: 1, every: 3, warns: 2, says: 'Train.', source: 'nowhere' };
const door = (s: Shift) => doorways(f(s))[0];
/** A car with its first doors open and nothing climbing in. */
function open() { const s = car({ ...DOORS, comes: 1e6 }); run(s, 1.9); door(s)!.now.next = 1e6; f(s).player.x = 40; f(s).player.y = f(s).bottom - 6; run(s, 0.2); return s; }

everywhere(({ kind, width }) => ({ ...DOORS, ...(kind !== 'car' && { at: [width * 0.3, width * 0.7] }) }));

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
		const s = open(), { top } = f(s), { now: doorway } = door(s)!, out = put(s, 'crawler', doorway.x + 10, top + 16, { stun: 1 }), far = put(s, 'crawler', doorway.x + 70, top + 16), firm = put(s, 'crawler', doorway.x, top + 16, { stun: 0 });
		const all = run(s, 1);
		expect(all.filter((h) => h.type === 'out').map((h) => 'id' in h && h.id)).toEqual([out.id]);
		expect(f(s).growth.map((e) => e.id)).toEqual([far.id, firm.id]);
	});
	test('she can\'t go out of them, and they do nothing to her', () => {
		const s = open(), p = f(s).player, { health } = s.run;
		p.x = door(s)!.now.x;
		p.y = f(s).top + 20;
		const all = run(s, 3, (t) => ({ x: 0, y: -1, dash: t > 0.5 && t < 0.6 }));
		expect(did(all, 'shuts')).toBe(1);
		expect(p.y).toBeGreaterThan(f(s).top - 10);
		expect([p.thrown, s.run.health]).toEqual([0, health]);
	});
	test('whatever holds a doorway keeps it open, and the train only asks it once', () => {
		const s = open(), holder = put(s, 'door-holder', door(s)!.now.x + 6, f(s).top + 14, { stun: 0 }), all = run(s, 6);
		expect([did(all, 'shuts'), all.filter((h) => h.type === 'voice' && h.says === 'Move.').length, door(s)!.now.by]).toEqual([0, 1, holder.id]);
		holder.health = 0;
		f(s).growth = [];
		expect(did(run(s, 1.5), 'shuts')).toBe(1);
	});
	test('it lets go in the end, and then they shut and it comes after her', () => {
		const s = open(), holder = put(s, 'door-holder', door(s)!.now.x, f(s).top + 8, { stun: 0 });
		f(s).player.safe = 1e6;
		expect(did(run(s, 34, (t) => ({ x: Math.sin(t * 9), y: 0 })), 'shuts')).toBe(1);
		expect(f(s).growth).toContain(holder);
		expect(holder.y).toBeGreaterThan(f(s).top + 30);
	});
	test('for as long as it stands there the rest keep coming, more and more of them, and the train gets no nearer', () => {
		const s = car({ ...DOORS, joins: [] }, PASSES), pace = (t: number) => ({ x: Math.sin(t * 9), y: 0 });
		run(s, 1.9);
		Object.assign(f(s).player, { x: 40, y: f(s).bottom - 6, safe: 1e6 });
		const holder = put(s, 'door-holder', door(s)!.now.x, f(s).top + 8, { stun: 0, health: 1e6 }), came = [0, 0, 0];
		f(s).growth = [holder];
		f(s).coming = [];
		run(s, 0.1, pace);
		const { left, nextWave } = f(s);
		// It's a second before the first of them.
		for (const [i, tenths] of [8, 40, 40].entries()) for (let k = 0; k < tenths; k++) { came[i]! += did(run(s, 0.1, { x: k % 2 ? 1 : -1, y: 0 }), 'spawn'); f(s).growth = [holder]; }
		expect(came[0]).toBe(0);
		expect(came[1]).toBeGreaterThan(1);
		expect(came[2]).toBeGreaterThan(came[1]! * 1.5);
		expect([f(s).left, f(s).nextWave, train(s)]).toEqual([left, nextWave, undefined]);
	});
	test('put it out and they shut at once, and what\'s by them goes with it, and she stays', () => {
		for (const weapon of [RIVET, COIL]) {
			const s = open(), { top } = f(s), { x } = door(s)!.now, p = f(s).player, { health } = s.run;
			s.run.weapon = weapon;
			const holder = put(s, 'door-holder', x, top + 8, { stun: 0 });
			Object.assign(p, { x, y: top + 48, charge: 1, still: 0, safe: 0 });
			let seconds = 0;
			for (; seconds < 4 && door(s)?.now.by !== undefined || seconds < 0.1; seconds += 1 / 60) run(s, 1 / 60);
			expect(seconds).toBeLessThan(2);
			const by = [put(s, 'crawler', x - 40, top + 40), put(s, 'crawler', x + 30, top + 20)], far = put(s, 'crawler', x - 120, top + 40, { stun: 9 });
			expect([holder.health <= 0, by.length, far.health > 0]).toEqual([true, 2, true]);
			expect(did(run(s, 0.5), 'shuts')).toBe(1);
			expect([p.x, s.run.health, p.thrown]).toEqual([x, health, 0]);
		}
	});
	test('what\'s climbing in when they start to shut never gets in, and what only just has goes back out', () => {
		const s = open(), { top } = f(s), { x } = door(s)!.now, holder = put(s, 'door-holder', x, top + 8, { stun: 0 });
		Object.assign(f(s).player, { x: 20, y: f(s).bottom - 6 });
		run(s, 0.1, { x: 0.01, y: 0 });
		const near = put(s, 'crawler', x - 40, top + 44, { stun: 0 }), far = put(s, 'crawler', x - 90, top + 44, { stun: 0 });
		f(s).coming = [{ kind: 'small-fry', x, y: top + 7, left: 0.3 }];
		holder.health = 0;
		f(s).growth = f(s).growth.filter((e) => e !== holder);
		const all = run(s, 0.6, { x: 0.01, y: 0 });
		expect(all.flatMap((h) => (h.type === 'out' ? [h.kind] : [])).sort()).toEqual(['crawler', 'small-fry']);
		expect([did(all, 'spawn'), did(all, 'shuts'), f(s).growth.includes(near), f(s).growth.includes(far)]).toEqual([0, 1, false, true]);
	});
	/** A door that's held, with her at `x` and this much of the floor away from it, and the train standing. */
	const held = (x: number, ...parts: Part[]) => {
		const s = parts.length ? car({ ...DOORS, joins: [] }, ...parts) : car({ ...DOORS, joins: [] });
		run(s, 1.9);
		Object.assign(f(s).player, { x, y: f(s).bottom - 6, safe: 1e6 });
		const holder = put(s, 'door-holder', door(s)!.now.x, f(s).top + 8, { stun: 0, health: 1e6 });
		f(s).growth = [holder];
		f(s).coming = [];
		return { s, holder, before: run(s, 0.1, { x: 0.01, y: 0 }) };
	}, pace = (t: number) => ({ x: Math.sin(t * 9), y: 0 }), towards = (s: ReturnType<typeof car>, there: { x: number; y: number }) => { const p = f(s).player, dx = there.x - p.x, dy = there.y + 40 - p.y, d = Math.hypot(dx, dy) || 1; return { x: dx / d, y: dy / d }; };
	test('make for it and the rest go back out past it, for nothing, and nobody else gets in unless she turns away', () => {
		const { s, holder } = held(14);
		run(s, 6, pace);
		const got = f(s).growth.filter((e) => e !== holder), { killed, health } = s.run, hearts = f(s).hearts.length;
		expect(got.length).toBeGreaterThan(3);
		// It's a few steps before they can tell.
		run(s, 0.7, () => towards(s, holder));
		const all = run(s, 1.2, () => towards(s, holder));
		expect([did(all, 'spawn'), did(all, 'out') > 0, did(all, 'die')]).toEqual([0, true, 0]);
		expect([s.run.killed, s.run.health, f(s).hearts.length]).toEqual([killed, health, hearts]);
		// They were only waiting outside.
		expect(did(run(s, 2, () => ({ x: Math.sign(f(s).player.x - holder.x) || 1, y: 1 })), 'spawn')).toBeGreaterThan(did(all, 'out'));
	});
	test('only a hit from in front puts it out', () => {
		for (const [off, out] of [[0, true], [100, false]] as const) {
			const { s, holder } = held(224);
			f(s).player.x = holder.x + off;
			holder.health -= 5;
			run(s, 0.1, { x: 0.01, y: 0 });
			expect(door(s)!.now.by === undefined).toBe(out);
		}
	});
	test('the train stands from when one\'s held until it\'s shut, and says so once each way', () => {
		const { s, holder, before } = held(14), { left } = f(s);
		expect([did(before, 'stops'), !!stuck(f(s))]).toEqual([1, true]);
		const all = run(s, 3, pace);
		expect([did(all, 'stops'), did(all, 'starts'), f(s).left]).toEqual([0, 0, left]);
		Object.assign(f(s).player, { x: holder.x });
		holder.health -= 5;
		let shut = false;
		for (let i = 0; i < 60 && !shut; i++) { expect([!!stuck(f(s)), f(s).left]).toEqual([true, left]); const h = run(s, 1 / 60, { x: 0.01, y: 0 }); shut = did(h, 'shuts') > 0; expect(did(h, 'starts')).toBe(+shut); }
		run(s, 0.5);
		expect([shut, !!stuck(f(s)), f(s).left < left]).toEqual([true, false, true]);
	});
	test('doors nothing holds never stop it', () => {
		const s = car({ ...DOORS, comes: 1e6 }), { left } = f(s), all = run(s, 6);
		expect([did(all, 'opens') > 0, did(all, 'stops'), did(all, 'starts')]).toEqual([true, 0, 0]);
		expect(f(s).left).toBeCloseTo(left - 6, 1);
	});
	test('it can\'t brake while it\'s standing, and she\'s warned again once it isn\'t', () => {
		for (const already of [false, true]) {
			const { s, holder } = held(14);
			if (already) { f(s).braking = 0.9; f(s).jolt = null; } else f(s).jolt = -1;
			const all = run(s, 8, pace);
			expect([did(all, 'warning'), did(all, 'brake'), f(s).braking, f(s).lurch > 0]).toEqual([0, 0, 0, false]);
			f(s).player.x = holder.x;
			holder.health -= 5;
			const after = run(s, 3.5, pace), when = (type: string) => after.findIndex((h) => h.type === type);
			expect([did(after, 'warning'), did(after, 'brake')]).toEqual([1, 1]);
			expect([when('starts') < when('warning'), when('warning') < when('brake')]).toEqual([true, true]);
		}
	});
	test('a train that was coming still goes by a door that\'s held, and neither\'s told over the other', () => {
		let both = 0;
		for (let first = 1.5; first < 5; first += 0.25) {
			const s = car({ ...DOORS, first: 3, joins: [], open: 9 }, { ...PASSES, first }), all: { at: number; what: string }[] = [];
			let taken = false;
			for (let i = 0; i < 60 * 12; i++) {
				if (!taken && door(s) && door(s)!.left <= 0) { taken = true; f(s).growth = [put(s, 'door-holder', door(s)!.now.x, f(s).top + 8, { stun: 0, health: 1e6 })]; f(s).player.safe = 1e6; }
				for (const h of run(s, 1 / 60, pace(i / 60))) if (h.type === 'voice' || h.type === 'passes' || h.type === 'opens') all.push({ at: i / 60, what: h.type === 'voice' ? h.says : h.type });
				if (stuck(f(s)) && (train(s)?.left ?? 0) > 0) both++;
			}
			expect(taken).toBe(true);
			// Whatever she's told of, the next thing she hears of comes after it has.
			for (const [i, { at, what }] of all.entries()) if (what === 'Train.' || what === 'Doors.') { const next = all[i + 1]!; expect(next.what).toBe(what === 'Train.' ? 'passes' : 'opens'); expect(next.at - at).toBeGreaterThan(0.9); }
		}
		expect(both).toBeGreaterThan(0);
	});
	test('nothing starts to hold one with the station this close', () => {
		const s = open(), holder = put(s, 'door-holder', door(s)!.now.x, f(s).top + 8, { stun: 0 });
		f(s).left = 2.9;
		const all = run(s, 1.5, pace);
		expect([did(all, 'stops'), f(s).left < 2, holder.y > f(s).top + 14]).toEqual([0, true, true]);
	});
	test('her shots glance off it from along the car', () => {
		const s = open(), { top } = f(s), { now: doorway } = door(s)!, holder = put(s, 'door-holder', doorway.x, top + 8, { stun: 0, face: -1 });
		Object.assign(f(s).player, { x: doorway.x - 100, y: top + 20, charge: 1 });
		const all = run(s, 2);
		expect([did(all, 'block') > 2, door(s)?.now.by]).toEqual([true, holder.id]);
	});
	test('go for it as soon as it\'s there, from anywhere in the car, and no more than two others are in', () => {
		for (const part of [...lines.values()].flatMap((l) => l.places.flatMap((p) => p.does ?? []))) for (const from of [[14, 0.98], [14, 0.1], [434, 0.98], [434, 0.1]] as const) for (let turn = 0; turn < 3; turn++) {
			if (part.do !== 'doors') continue;
			const s = car(part), { top, bottom } = f(s);
			for (const here of f(s).does) if (beats(here)) here.turn = turn;
			run(s, part.first + 0.1, (t) => ({ x: Math.sin(t * 9), y: 0 }));
			Object.assign(f(s).player, { x: from[0], y: top + (bottom - top) * from[1] });
			while (door(s)!.left > 0) run(s, 1 / 60, { x: 0.01, y: 0 });
			// It's always the first in, if it's coming at all.
			f(s).growth = [];
			f(s).coming = [];
			door(s)!.now.came = 1;
			const holder = put(s, 'door-holder', door(s)!.now.x, top + 8, { stun: 0, health: 1e6 }), inside: number[] = [];
			f(s).player.safe = 1e6;
			for (let i = 0; i < 60 * 9 && Math.hypot(holder.x - f(s).player.x, holder.y + 40 - f(s).player.y) > 12; i++) for (const h of run(s, 1 / 60, () => { const p = f(s).player, dx = holder.x - p.x, dy = holder.y + 40 - p.y, d = Math.hypot(dx, dy); return { x: dx / d, y: dy / d }; })) if (h.type === 'spawn' && h.id !== holder.id && Math.abs(h.x - holder.x) < 20) inside.push(h.id);
			expect(door(s)?.now.by).toBe(holder.id);
			expect(inside.length).toBeLessThanOrEqual(2);
		}
	});
});

test('she\'s only ever warned of one thing at a time', () => {
	for (let first = 0.5; first < 6; first += 0.5) {
		const s = car({ ...DOORS, first: 1 }, { ...PASSES, first }), { exits } = f(s);
		expect(exits.length).toBeGreaterThan(1);
		for (let i = 0; i < 60 * 20; i++) { run(s, 1 / 60); expect(+((door(s)?.left ?? 0) > 0) + +((train(s)?.left ?? 0) > 0) + +(f(s).braking > 0)).toBeLessThan(2); }
	}
});

test('the brakes on the way wait until she\'s been told about the doors', () => {
	const s = car({ ...DOORS, comes: 1e6 });
	run(s, 1.2);
	f(s).jolt = -1;
	expect([door(s)!.left > 0, did(run(s, 0.4), 'warning')]).toEqual([true, 0]);
	expect(did(run(s, 1), 'warning')).toBe(1);
});

describe('doors that open for her', () => {
	const shop: Doors = { do: 'doors', near: 46, first: 1, every: 3, warns: 0.4, open: 1.5, comes: 1, held: 'Move.' };
	/** Away from them all, at the bottom of the car. */
	const away = (s: Shift) => Object.assign(f(s).player, { x: 160, y: f(s).bottom - 4 });
	const by = (s: Shift, i: number) => Object.assign(f(s).player, { x: f(s).exits[i], y: f(s).top + 20 });
	test('stay shut until she walks up, and it\'s the ones she\'s by', () => {
		const s = car(shop);
		away(s);
		expect(did(run(s, 5), 'opens')).toBe(0);
		by(s, 1);
		expect(did(run(s, 1.8), 'opens')).toBe(1);
		expect(door(s)!.now.x).toBe(f(s).exits[1]);
	});
	test('stay open while she\'s there, and shut soon after she isn\'t', () => {
		const s = car({ ...shop, comes: 1e6 });
		for (let i = 0; i < 8; i++) { by(s, 0); expect(did(run(s, 0.5), 'shuts')).toBe(0); }
		away(s);
		expect(did(run(s, 0.8), 'shuts')).toBe(1);
		expect(did(run(s, 4), 'opens')).toBe(0);
	});
	test('let growth in, and out, the same as the rest', () => {
		const s = car({ ...shop, comes: 1e6 });
		by(s, 0);
		run(s, 1);
		const out = put(s, 'crawler', f(s).exits[0]! + 8, f(s).top + 14, { stun: 1 }), all = run(s, 1);
		expect(all.some((h) => h.type === 'out' && h.id === out.id)).toBe(true);
	});
	test('and the line\'s own open in their turn all the same, though never the same pair twice at once', () => {
		const s = car(shop, DOORS);
		let both = 0;
		for (let t = 0; t < 20; t += 0.1) { by(s, 1); f(s).growth = []; f(s).coming = []; run(s, 0.1); const at = doorways(f(s)).map(({ now }) => now.x); expect(new Set(at).size).toBe(at.length); if (at.length > 1) both++; }
		expect(both).toBeGreaterThan(5);
	});
});

describe('doors that say what they\'re open for', () => {
	const kinds = Object.keys(fightContent.enemies).filter((id) => ['chase', 'spit'].includes(fightContent.enemies[id]!.behavior.do)).slice(0, 2);
	const lift: Doors = { do: 'doors', first: 0.5, every: 2, warns: 0.5, open: 3, comes: 0.3, held: 'Move.', stops: kinds.map((enemy, i) => ({ what: `floor-${i}`, says: `Floor ${i}.`, shows: `${i}`, joins: [{ enemy, share: 1e6 }] })) };
	test('say it, and let in what they said, in turn', () => {
		const s = car(lift), told: string[] = [], got: Set<string>[] = [];
		for (let t = 0; t < 14; t += 0.1) {
			f(s).growth = [];
			f(s).nextWave = 1e6;
			for (const h of run(s, 0.1)) if (h.type === 'voice') { told.push(h.says); got.push(new Set()); }
			for (const { kind } of f(s).coming) if (door(s)?.now) got.at(-1)?.add(kind);
			if (door(s)?.now) expect(stopOf(door(s)!)!.says).toBe(told.at(-1));
		}
		expect(told.slice(0, 3)).toEqual(['Floor 0.', 'Floor 1.', 'Floor 0.']);
		expect(got.slice(0, 2).map((all) => [...all])).toEqual(kinds.map((id) => [id]));
	});
	test('what gets in has to be a kind there is', () => {
		const wrong = (joins: { enemy: string; share: number }[]) => checkFight({ ...fightContent, rooms: { ...fightContent.rooms, 'car-poles': { ...fightContent.rooms['car-poles']!, does: [{ ...lift, stops: [{ what: 'one', joins }] }] } } }, REAL).join('\n');
		expect(wrong([{ enemy: 'nobody', share: 1 }])).toContain('nobody');
	});
});
