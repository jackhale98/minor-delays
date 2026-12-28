import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { Bot, play } from '../src/bots/bot.ts';
import { balanceOf, checkFight, checkPlaces } from '../src/content/fight.ts';
import { fightContent, lines } from '../src/content/index.ts';
import { GIFTS, type FightContent } from '../src/rules/content.ts';
import { STEP } from '../src/rules/fight.ts';
import { BEHAVIORS } from '../src/rules/growth.ts';
import { settled } from '../src/rules/random.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import type { Growth, Happened, Input, Run } from '../src/rules/state.ts';
import { WEAPON_PARTS } from '../src/rules/weapons.ts';

const { line, places } = lines.get('Blue')!, stations = line.stations.map((s) => s.id), HOME = stations.indexOf('place-mvbcl');
const [RIVET, COIL] = ['rivet-gun', 'third-rail-coil'];
const STILL: Input = { x: 0, y: 0 };
const PARTS = { weapon: WEAPON_PARTS, behavior: BEHAVIORS, gifts: Object.keys(GIFTS) };

const start = (weapon = RIVET, more: Partial<Parameters<typeof Shift.start>[1]> = {}, content = fightContent) => Shift.start(content, { seed: 1, weapon, kind: 'day', stations, places, home: HOME, lit: [HOME], ...more });
/** A car with nothing in it and nothing coming, to put things in. */
function empty(weapon = RIVET, content = fightContent, at = HOME): Shift {
	const shift = start(weapon, { home: at }, content);
	shift.board({ trip: 'test', direction: 1, load: 'busy', cars: [] }, 180);
	Object.assign(shift.run.fight!, { things: [], nextWave: 1e6, jolt: null, shorts: false });
	return shift;
}
const f = (s: Shift) => s.run.fight!;
function put(s: Shift, kind: string, x: number, y: number, more: Partial<Growth> = {}): Growth {
	const e: Growth = { id: s.run.ids++, kind, x, y, vx: 0, vy: 0, health: 50, full: 50, face: 1, asleep: false, stun: 1e6, rust: 0, rusting: 0, thrown: false, stage: 0, timer: 1e6, second: 1e6, phase: 0, ax: 0, ay: 0, ...more };
	f(s).growth.push(e);
	return f(s).growth.at(-1)!;
}
function thing(s: Shift, kind: string, x: number, y: number, size?: number) {
	const t = s.content.things[kind]!;
	f(s).things.push({ id: s.run.ids++, kind, x, y, size: size ?? t.size, health: t.health ?? null, left: null, live: null, spent: 0 });
}
/** Runs for some seconds and collects everything that happened. */
function run(s: Shift, seconds: number, input: Input | ((t: number) => Input) = STILL): Happened[] {
	const all: Happened[] = [];
	for (let t = 0; t < seconds; t += STEP) { s.step(typeof input === 'function' ? input(t) : input); all.push(...(s.run.fight?.happened ?? [])); }
	return all;
}
const did = (happened: Happened[], type: Happened['type']) => happened.filter((h) => h.type === type).length;

describe('the same start always plays out the same way', () => {
	const record = (seed: number) => { const s = start(RIVET, { seed }), r = play(s, HOME + 2, new Bot(3)); return JSON.stringify([r, s.run]); };
	test('from the same seed and inputs', () => { expect(record(9)).toBe(record(9)); expect(record(9)).not.toBe(record(10)); });
	test('from a save made in the middle of a fight', () => {
		const [a, bot] = [start(COIL), new Bot(5)];
		a.board({ trip: 't', direction: 1, load: 'packed', cars: ['0783'] }, 180);
		const inputs = Array.from({ length: 1500 }, () => { const i = bot.input(a); a.step(i); return i; });
		const b = start(COIL);
		b.board({ trip: 't', direction: 1, load: 'packed', cars: ['0783'] }, 180);
		inputs.slice(0, 700).forEach((i) => b.step(i));
		const c = new Shift(fightContent, JSON.parse(JSON.stringify(b.run)) as Run);
		inputs.slice(700).forEach((i) => c.step(i));
		expect(c.run).toEqual(a.run);
	});
	test('a new car layout leaves most real cars as they were, and the rest get the new one', () => {
		const cars = Array.from({ length: 94 }, (_, i) => String(700 + i).padStart(4, '0')), now = ['a', 'b', 'c', 'd', 'e'];
		const moved = cars.filter((c) => settled(c, now) !== settled(c, [...now, 'new']));
		expect(moved.length).toBeLessThan(35);
		expect(moved.every((c) => settled(c, [...now, 'new']) === 'new')).toBe(true);
		expect(new Set(cars.map((c) => settled(c, now))).size).toBe(5);
	});
});

describe('stopping to attack', () => {
	test.each([RIVET, COIL])('%s does nothing while you move, and goes off when you stop', (weapon) => {
		const s = empty(weapon), p = f(s).player, e = put(s, 'crawler', p.x + 40, p.y + 8);
		run(s, 0.9, { x: 1, y: 0 });
		expect(e.health).toBe(50);
		expect(p.charge).toBeGreaterThan(0.5);
		run(s, 0.8);
		expect(e.health).toBeLessThan(45);
		expect(p.charge).toBe(0);
	});
	test('a longer run hits harder', () => {
		const damage = (seconds: number) => { const s = empty(COIL), p = f(s).player; p.x = 200; const e = put(s, 'crawler', 200 + 82 * seconds, p.y + 10); run(s, seconds, { x: 1, y: 0 }); run(s, 0.1); return 50 - e.health; };
		expect(damage(1.1)).toBeGreaterThan(damage(0.4) * 1.4);
	});
	test('moving again gives up the rest of a release', () => {
		const s = empty(RIVET);
		run(s, 1.2, { x: 1, y: 0 });
		run(s, 0.15);
		const fired = f(s).shots.length;
		run(s, 0.4, { x: -1, y: 0 });
		expect(fired).toBeGreaterThan(0);
		expect(f(s).player.volley).toBeNull();
	});
});

test('a button pressed while the screen freezes on a hit still counts', () => {
	const s = empty(), p = f(s).player;
	f(s).pause = 0.07;
	s.step({ x: 1, y: 0, dash: true });
	expect(p.dashing).toBe(0);
	expect(did(run(s, 0.1, { x: 1, y: 0 }), 'dash')).toBe(1);
});

describe('the train', () => {
	test('braking throws whoever is moving, and whoever stands still is braced', () => {
		const moving = empty(), still = empty();
		f(moving).braking = f(still).braking = 0.05;
		run(moving, 0.1, { x: 0, y: 1 });
		run(still, 0.1);
		expect(f(moving).player.thrown).toBeGreaterThan(0);
		expect(f(still).player.thrown).toBeLessThanOrEqual(0);
	});
	test('a ride lasts a third of the real time, and changes if the live times do', () => {
		const s = start();
		s.board({ trip: 't', direction: 1, load: 'busy', cars: [] }, 90);
		expect(f(s).length).toBe(30);
		s.retime(150);
		expect([f(s).length, f(s).left]).toEqual([50, 50]);
		run(s, 5);
		s.retime(60);
		expect(f(s).length).toBe(50);
	});
	test('you can\'t miss a stop: it waits until the car is clear and you\'ve chosen', () => {
		const s = empty(), e = put(s, 'crawler', 30, 80);
		f(s).left = 0.5;
		f(s).player.x = 420;
		run(s, 6);
		expect(s.run.phase).toBe('fight');
		e.health = 0;
		run(s, 1);
		expect(s.run).toMatchObject({ phase: 'choose', at: HOME + 1, stops: 1 });
	});
});

describe('surroundings', () => {
	const SEASIDE = HOME + 2, TUNNEL = HOME - 3;
	test('come from the line: water in the tunnel, rotten panels and wires by the sea', () => {
		const seen = (at: number) => new Set(Array.from({ length: 40 }, (_, i) => { const s = start(RIVET, { home: at }); s.board({ trip: 't', direction: 1, load: 'busy', cars: [`${700 + i}`] }, 120); return f(s).things.map((t) => t.kind); }).flat());
		expect(seen(TUNNEL)).toContain('puddle');
		expect(seen(TUNNEL)).not.toContain('rotten-panel');
		expect(seen(SEASIDE)).toContain('rotten-panel');
		expect(seen(SEASIDE)).toContain('wire-hook');
	});

	test('a shock spreads through every puddle that touches, but only after a moment', () => {
		const s = empty(COIL), p = f(s).player;
		thing(s, 'puddle', p.x + 60, p.y, 30);
		thing(s, 'puddle', p.x + 110, p.y, 30);
		thing(s, 'puddle', p.x + 190, p.y, 30);
		put(s, 'crawler', p.x + 50, p.y);
		const [next, dry] = [put(s, 'crawler', p.x + 115, p.y), put(s, 'crawler', p.x + 190, p.y)];
		run(s, 0.7);
		expect(next.health).toBe(50);
		run(s, 0.4);
		expect(next.health).toBeLessThan(50);
		expect(dry.health).toBe(50);
	});
	test('it gets you too, unless you step out in time', () => {
		const stand = empty(COIL), leave = empty(COIL);
		for (const s of [stand, leave]) { thing(s, 'puddle', f(s).player.x, f(s).player.y, 34); put(s, 'crawler', f(s).player.x + 25, f(s).player.y); }
		const count = (s: Shift, then: Input) => { let live = false; let hurt = 0; for (let i = 0; i < 110; i++) { s.step(live ? then : STILL); live ||= f(s).things.some((t) => t.live !== null); hurt += did(f(s).happened, 'hurt'); f(s).player.safe = Math.min(f(s).player.safe, 0); } return hurt; };
		expect(count(stand, STILL)).toBeGreaterThan(0);
		expect(count(leave, { x: -1, y: 0, dash: true })).toBe(0);
	});
	test('rivets don\'t set water off, and eels don\'t mind it', () => {
		const s = empty(RIVET), p = f(s).player;
		thing(s, 'puddle', p.x + 60, p.y, 30);
		put(s, 'crawler', p.x + 60, p.y);
		expect(did(run(s, 2), 'current')).toBe(0);
		const c = empty(COIL), q = f(c).player;
		thing(c, 'puddle', q.x + 60, q.y, 30);
		put(c, 'crawler', q.x + 50, q.y);
		const eel = put(c, 'eel', q.x + 70, q.y + 4);
		expect(did(run(c, 0.9), 'current')).toBeGreaterThan(0);
		expect(eel.health).toBe(50);
	});
	test('an eel that rushes from the water sets it off under other growth', () => {
		const s = empty(RIVET), p = f(s).player;
		p.x = 40;
		thing(s, 'puddle', 150, 112, 34);
		put(s, 'eel', 150, 112, { stun: 0, stage: 1, timer: 0.05 });
		const other = put(s, 'crawler', 165, 112, { asleep: false });
		f(s).player.fire = 1e6;
		run(s, 0.6);
		expect(other.health).toBeLessThan(50);
	});

	test('a rotten panel breaks when it\'s shot, and the splinters hit what\'s behind it', () => {
		const s = empty(RIVET), p = f(s).player;
		thing(s, 'rotten-panel', p.x + 50, p.y);
		const behind = put(s, 'crawler', p.x + 70, p.y);
		const happened = run(s, 1.6);
		expect(did(happened, 'break')).toBe(1);
		expect(f(s).things).toHaveLength(0);
		expect(behind.health).toBeLessThan(47);
	});
	test('the brakes throw growth through panels', () => {
		const s = empty(RIVET), p = f(s).player;
		p.x = 40;
		thing(s, 'rotten-panel', 300, 112);
		put(s, 'crawler', 270, 112);
		p.fire = 1e6;
		f(s).braking = 0.05;
		expect(did(run(s, 0.5), 'break')).toBe(1);
	});

	test('a wire comes down when its hook gives, and hits whatever it swings across', () => {
		const s = empty(RIVET), p = f(s).player;
		p.x = 30;
		thing(s, 'wire-hook', 250, 84);
		const under = put(s, 'crawler', 285, 126);
		p.fire = 1e6;
		for (let i = 0; i < 4; i++) { f(s).braking = 0.02; run(s, 0.1); under.x = 285; under.vx = 0; }
		expect(f(s).wires).toHaveLength(1);
		run(s, 3);
		expect(under.health).toBeLessThan(46);
		run(s, 4);
		expect(f(s).wires).toHaveLength(0);
	});
	test('a swinging wire sets off the water it dips into', () => {
		const s = empty(RIVET);
		f(s).player.x = 30;
		thing(s, 'puddle', 250, 140, 40);
		f(s).wires.push({ x: 250, y: 84, tipX: 250, tipY: 84, swing: 70, damage: 5, age: 0, left: 6, touched: [] });
		expect(did(run(s, 2), 'current')).toBeGreaterThan(0);
	});
});

describe('after the last train', () => {
	test('growth sleeps while you creep past, and a dash wakes it', () => {
		const wakes = (push: number, dash = false) => {
			const s = start(RIVET, { kind: 'owl' });
			run(s, 5, (t) => ({ x: s.run.fight!.kind === 'platform' ? 1 : t > 4 && dash ? push : 0, y: 0, tunnels: true, dash: s.run.fight!.kind === 'tunnel' && dash }));
			expect(f(s).kind).toBe('tunnel');
			const p = f(s).player;
			f(s).growth = [];
			put(s, 'crawler', p.x + 50, p.y + 34, { asleep: true, stun: 0 });
			return did(run(s, 1, { x: push, y: 0, dash }), 'wake');
		};
		expect(wakes(0.5)).toBe(0);
		expect(wakes(1, true)).toBeGreaterThan(0);
	});
});

describe('content is files', () => {
	test('the rules never name any of it', () => {
		const ids = ['weapons', 'powers', 'enemies', 'things', 'rooms'].flatMap((k) => Object.keys(fightContent[k as keyof FightContent])).concat(stations, ['Blue']);
		const names = [...Object.values(fightContent.weapons), ...Object.values(fightContent.powers)].map((x) => x.name);
		for (const file of readdirSync('src/rules')) {
			const code = readFileSync(`src/rules/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
			for (const id of ids) if (new RegExp(`['"\`]${id}['"\`]`).test(code) && !['platform', 'tunnel', 'station'].includes(id)) expect.fail(`${file} mentions "${id}"`);
			for (const name of names) expect(code, file).not.toContain(name);
		}
	});
	test('the rules know nothing of screens, clocks, networks or chance', () => {
		for (const file of readdirSync('src/rules')) {
			const code = readFileSync(`src/rules/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
			expect(code, file).not.toMatch(/Math\.random|\bDate\b|performance|setTimeout|setInterval|document|window|navigator|fetch\(|localStorage/);
			for (const [, from] of code.matchAll(/from '([^']+)'/g)) expect(from, file).toMatch(/^\.\/[a-z]+\.ts$/);
		}
	});
	test('mistakes in a file are caught, in words', () => {
		const broken = structuredClone(fightContent) as FightContent;
		broken.weapons[COIL]!.text = 'x'.repeat(61);
		broken.rooms['car-poles']!.things.push({ thing: 'no-such-thing', x: 5, y: 5 });
		broken.powers['arc-weld']!.gives = { nonsense: 1 } as never;
		const problems = checkFight(broken, PARTS).join('\n');
		for (const part of ['61 characters', 'no-such-thing', 'outside the room', 'nothing uses "nonsense"']) expect(problems).toContain(part);
		expect(checkFight(fightContent, PARTS)).toEqual([]);
		expect(checkPlaces(fightContent, 'Blue', stations, places.slice(1)).join('\n')).toContain('is in 0 places');
	});
	test('a new weapon is one file', () => {
		const content: FightContent = { ...fightContent, weapons: { ...fightContent.weapons, lantern: { name: 'Lantern', text: 'Made up for this test.', standing: [{ do: 'zap', damage: 1, range: 60, every: 0.3 }], stop: [{ do: 'around', shots: 6, damage: 4, through: 0 }], special: { name: 'Flare', wait: 6, parts: [{ do: 'around', shots: 12, damage: 3, through: 1 }] } } } };
		const s = empty('lantern', content), p = f(s).player, e = put(s, 'crawler', p.x + 90, p.y);
		run(s, 0.6, { x: 1, y: 0 });
		run(s, 0.5);
		expect(e.health).toBeLessThan(50);
		expect(play(start('lantern', {}, content), HOME + 1, new Bot(1)).stuck).toBe(false);
	});
});

describe('what a shift leaves behind', () => {
	const finished = (seed: number, weapon = RIVET) => { const s = start(weapon, { seed }); play(s, HOME + 2, new Bot(seed)); return s; };
	test('adds up', () => {
		for (let seed = 0; seed < 6; seed++) {
			const s = finished(seed, seed % 2 ? COIL : RIVET), r = report(s.run, stations, 'x'), lost = Object.values(r.hurtBy).reduce((a, b) => a + b, 0);
			expect(r).toMatchObject({ from: 'place-mvbcl', stops: s.run.stops, end: s.run.won ? 'lit' : 'down', load: 'busy' });
			expect(r.rooms.reduce((sum, room) => sum + room.lost, 0)).toBe(lost);
			expect(r.choices).toHaveLength(Object.values(s.run.powers).reduce((a, b) => a + b, 0));
			for (const c of r.choices) expect(c.offered).toContain(c.took);
			for (const by of Object.keys(r.hurtBy)) expect([...Object.keys(fightContent.enemies), ...Object.keys(fightContent.things), 'wire', 'short']).toContain(by);
			expect(JSON.stringify(r).length).toBeLessThan(4000);
		}
	});
	test('says nothing about who played or which train', () => {
		const r = report(finished(1).run, stations, 'x');
		expect(Object.keys(r).sort()).toEqual(['alert', 'baits', 'balance', 'byPlace', 'choices', 'end', 'from', 'health', 'hurtBy', 'killed', 'kind', 'load', 'rooms', 'specials', 'stops', 'to', 'version', 'weapon']);
		expect(JSON.stringify(r)).not.toContain('bot-1');
	});
	test('names the numbers it was played with, not the wording', () => {
		const now = balanceOf(fightContent, places), reworded = structuredClone(fightContent), stronger = structuredClone(fightContent);
		reworded.weapons[RIVET]!.text = 'Something else.';
		stronger.weapons[RIVET]!.special.wait = 7;
		expect(balanceOf(reworded, places)).toBe(now);
		expect(balanceOf(stronger, places)).not.toBe(now);
	});
});

describe('the bot', () => {
	test.each([['day', false], ['rush', false], ['late', false], ['owl', true]] as const)('gets to the end of a shift every time, %s', (kind, onFoot) => {
		for (const weapon of Object.keys(fightContent.weapons)) for (let seed = 0; seed < 4; seed++) expect(play(start(weapon, { seed, kind }), HOME + (seed % 2 ? 3 : -3), new Bot(seed), 120, 'packed', onFoot).stuck).toBe(false);
	});
	test('wins next door with the first weapon', () => {
		const won = Array.from({ length: 20 }, (_, seed) => play(start(RIVET, { seed }), HOME + (seed % 2 ? 1 : -1), new Bot(seed)).won).filter(Boolean).length;
		expect(won).toBeGreaterThanOrEqual(17);
	});
});
