import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { Bot, play } from '../src/bots/bot.ts';
import { checkPlaces } from '../src/content/checks/lines.ts';
import { balanceOf, checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import type { FightContent } from '../src/rules/content.ts';
import { settled } from '../src/rules/random.ts';
import { report } from '../src/rules/report.ts';
import { Shift } from '../src/rules/shift.ts';
import type { Input, Run } from '../src/rules/state.ts';
import { board, COIL, did, empty, f, HOME, line, places, put, RIVET, run, start, stations, STILL, thing, WEAPONS, where, alongFront } from './rules.ts';

describe('the same start always plays out the same way', () => {
	const record = (seed: number) => { const s = start(RIVET, { seed }), r = play(s, HOME + 2, new Bot(3)); return JSON.stringify([r, s.run]); };
	test('from the same seed and inputs', () => { expect(record(9)).toBe(record(9)); expect(record(9)).not.toBe(record(10)); });
	test('from a save made in the middle of a fight', () => {
		const [a, bot] = [start(COIL), new Bot(5)];
		board(a, { load: 'packed', cars: ['0783'] });
		const inputs = Array.from({ length: 1500 }, () => { const i = bot.input(a); a.step(i); return i; });
		const b = start(COIL);
		board(b, { load: 'packed', cars: ['0783'] });
		inputs.slice(0, 700).forEach((i) => b.step(i));
		const c = new Shift(fightContent, JSON.parse(JSON.stringify(b.run)) as Run);
		inputs.slice(700).forEach((i) => c.step(i));
		expect(c.run).toEqual(a.run);
	});
	test('a new ordinary room leaves most real cars as they were, and the rest get the new one', () => {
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
		f(moving).player.charge = 0.9;
		run(moving, 0.08, { x: 0, y: 1 });
		run(still, 0.08);
		expect(f(moving).player.thrown).toBeGreaterThan(0);
		expect(f(still).player.thrown).toBeLessThanOrEqual(0);
		expect([f(moving).player.charge, f(still).player.charge]).toEqual([0, 1]);
	});
	test('a ride lasts a third of the real time, and changes if the live times do', () => {
		const s = start();
		board(s, {}, 90);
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
		expect(s.run).toMatchObject({ phase: 'choose', at: where(HOME + 1), stops: 1 });
	});
});

describe('surroundings', () => {
	const SEASIDE = HOME + 2, TUNNEL = HOME - 3;
	test('come from the line: water in the tunnel, rotten panels and wires by the sea', () => {
		const seen = (at: number) => new Set(Array.from({ length: 40 }, (_, i) => { const s = start(RIVET, { home: stations[at]! }); board(s, { cars: [`${700 + i}`] }); return f(s).things.map((t) => t.kind); }).flat());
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
	test('water needs a moment before it can carry current again, and slows you down', () => {
		const s = empty(COIL), p = f(s).player;
		thing(s, 'puddle', p.x + 60, p.y, 30);
		put(s, 'crawler', p.x + 50, p.y);
		// The coil shocks it every 0.42 s. Building takes 0.35 s and resting 1.2 s, so it goes off every 1.7 s or so.
		expect(did(run(s, 5), 'current')).toBeLessThanOrEqual(3);
		const walk = (wet: boolean) => { const w = empty(), q = f(w).player, x = q.x; if (wet) thing(w, 'puddle', q.x, q.y, 90); run(w, 0.5, { x: 1, y: 0 }); return q.x - x; };
		expect(walk(true) / walk(false)).toBeCloseTo(58 / 82, 1);
	});
	test('what an eel leaves behind dries up', () => {
		const s = empty(RIVET);
		f(s).player.x = 40;
		f(s).player.fire = 1e6;
		put(s, 'eel', 200, 112, { stun: 0, stage: 1, timer: 0.05, ax: 1 });
		run(s, 0.6);
		expect(f(s).things.length).toBeGreaterThan(2);
		f(s).growth = [];
		run(s, 5.2);
		expect(f(s).things).toHaveLength(0);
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
	test('a wire on the floor hurts you too, after a moment to get clear', () => {
		const s = empty(RIVET), p = f(s).player;
		Object.assign(p, { x: 250, y: 120, safe: 0 });
		f(s).wires.push({ x: 250, y: 84, tipX: 250, tipY: 84, swing: 0, damage: 5, age: 0, left: 6, touched: [] });
		expect(did(run(s, 0.4), 'hurt')).toBe(0);
		run(s, 0.3);
		expect(s.run.log.hurtBy).toEqual({ wire: 1 });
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
	test('growth sleeps while you creep past, and a dash wakes it from further than a walk', () => {
		const wakes = (push: number, dash: boolean, away: number) => {
			const s = start(RIVET, { kind: 'owl' });
			run(s, 7, () => (s.run.fight!.kind === 'platform' ? alongFront(s) : STILL));
			expect(f(s).kind).toBe('tunnel');
			const p = f(s).player;
			f(s).growth = [];
			Object.assign(p, { x: 200, y: 80 });
			put(s, 'crawler', 215, 80 + away, { asleep: true, stun: 0 });
			return did(run(s, 0.3, { x: push, y: 0, dash }), 'wake');
		};
		expect([wakes(0.5, false, 34), wakes(1, false, 34)]).toEqual([0, 1]);
		expect([wakes(1, false, 55), wakes(1, true, 55)]).toEqual([0, 1]);
	});
});

const rules = (readdirSync('src/rules', { recursive: true }) as string[]).filter((file) => file.endsWith('.ts'));
describe('content is files', () => {
	test('the rules never name any of it', () => {
		const ids = ['weapons', 'powers', 'enemies', 'things', 'rooms', 'tools', 'barriers', 'beyond'].flatMap((k) => Object.keys(fightContent[k as keyof FightContent])).concat(stations, ['Blue']);
		const names = [...Object.values(fightContent.weapons), ...Object.values(fightContent.powers), ...Object.values(fightContent.enemies)].flatMap((x) => x.name ?? []);
		for (const file of rules) {
			const code = readFileSync(`src/rules/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
			for (const id of ids) if (new RegExp(`['"\`]${id}['"\`]`).test(code) && !['platform', 'tunnel', 'station', 'home'].includes(id)) expect.fail(`${file} mentions "${id}"`);
			for (const name of names) expect(code, file).not.toContain(name);
		}
	});
	test('the rules know nothing of screens, clocks, networks or chance', () => {
		for (const file of rules) {
			const code = readFileSync(`src/rules/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
			expect(code, file).not.toMatch(/Math\.random|\bDate\b|performance|setTimeout|setInterval|document|window|navigator|fetch\(|localStorage/);
			for (const [, from] of code.matchAll(/from '([^']+)'/g)) expect(from, file).toMatch(/^(\.|\.\.|\.\/parts)\/[a-z]+\.ts$|\/content\/shape\.ts$/);
		}
	});
	test('mistakes in a file are caught, in words', () => {
		const broken = structuredClone(fightContent) as FightContent;
		broken.weapons[COIL]!.text = 'x'.repeat(61);
		broken.rooms['car-poles']!.things.push({ thing: 'no-such-thing', x: 5, y: 5 });
		const problems = checkFight(broken, REAL).join('\n');
		for (const part of ['61 characters', 'no-such-thing', 'outside the room']) expect(problems).toContain(part);
		expect(checkFight(fightContent, REAL)).toEqual([]);
		expect(checkPlaces(fightContent, 'Blue', stations, places.slice(1)).join('\n')).toContain('is in 0 places');
	});
	test('so are mistakes in what a place\'s facts are written on', () => {
		const wrong = (change: (p: any) => void) => { const p = structuredClone(places); change(p); return checkPlaces(fightContent, 'Blue', stations, p).join('\n'); };
		const [first, last] = [places[0]!, places.at(-1)!], [inside, outside] = [first.from, last.to];
		expect(wrong((p) => { p[0].but = { [inside]: { page: first.madeOf.page } }; })).toBe('');
		expect(wrong((p) => { p[0].but = { [outside]: { page: first.madeOf.page } }; })).toContain(`${first.id} says what's different at ${outside}, which isn't in it.`);
		expect(wrong((p) => { delete p[0].madeOf.page; })).toContain(`${first.id} needs a "page"`);
		expect(wrong((p) => { p[0].but = { [inside]: { page: 'no-such-thing' } }; })).toContain('is made of "no-such-thing"');
		expect(wrong((p) => { p[0].but = { [inside]: { hat: first.madeOf.page } }; })).toContain('no room has a "hat"');
	});
	test('so are mistakes in the twists a place has', () => {
		const wrong = (twists: Record<string, number>) => checkPlaces(fightContent, 'Blue', stations, [{ ...places[0]!, twists }, ...places.slice(1)]).join('\n'), [one, other] = Object.keys(fightContent.twists) as [string, string], { id } = places[0]!;
		expect(wrong({ [one]: 0.5, [other]: 0.5 })).toBe('');
		expect(wrong({ 'no-such-twist': 0.1 })).toContain(`${id} has the twist "no-such-twist"`);
		expect(wrong({ [one]: 0.6, [other]: 0.6 })).toContain(`the twists in ${id} add up to more than 1`);
		expect(wrong({ [one]: 1.5 })).toContain('should be from 0 to 1');
	});
	// Each of these used to get through, and gave a ride that never ends, a station that wins itself or a button that does nothing.
	test.each<[string, (c: any) => void]>([
		['enemies/crawler: behavior (chase): weave should be a number, zero or more, and it\'s missing', (c) => { delete c.enemies.crawler.behavior.weave; }],
		['enemies/crawler: found: nothing uses "cars". It can be car, platform', (c) => { c.enemies.crawler.found = { cars: [{ share: 1 }] }; }],
		['enemies/eel: found should be a group', (c) => { delete c.enemies.eel.found; }],
		['weapons/rivet-gun: special should be a group', (c) => { delete c.weapons['rivet-gun'].special; }],
		['"volley" doesn\'t work here. It can be around, chain', (c) => { c.weapons['rivet-gun'].special.parts = c.weapons['rivet-gun'].stop; }],
		['"trail" and "set-off" need each other', (c) => { delete c.weapons['third-rail-coil'].moving; }],
		['powers/arc-weld: max should be a number above zero', (c) => { delete c.powers['arc-weld'].max; }],
		['powers/arc-weld: gives: nothing uses "nonsense"', (c) => { c.powers['arc-weld'].gives = { nonsense: 1 }; }],
		['things/wire-hook: health should be a number above zero, and it\'s "4"', (c) => { c.things['wire-hook'].health = '4'; }],
		['things/rotten-panel: hurtBy 1 should be one of shock, strike', (c) => { c.things['rotten-panel'].hurtBy = ['kicks']; }],
		['there\'s nothing called "explode". It can be splinter, drop-wire', (c) => { c.things['rotten-panel'].breaks = [{ do: 'explode' }]; }],
		['things/pole: nothing reads "soild"', (c) => { c.things.pole.soild = true; }],
		['rooms/platform: a platform needs two doors', (c) => { delete c.rooms.platform.doors; }],
		['rooms/station: a station needs nests', (c) => { delete c.rooms.station.nests; }],
		['there\'s no enemy called "nets"', (c) => { c.rooms.station.nests.enemy = 'nets'; }],
		['needs either a thing or a role', (c) => { c.rooms.tunnel.things.push({ x: 100, y: 100 }); }],
		['only its last "volley" would fire', (c) => { c.weapons['rivet-gun'].stop.push(c.weapons['rivet-gun'].stop[0]); }],
		['powers/arc-weld: it can never be offered, because it ends up needing itself', (c) => { c.powers['arc-weld'].needs = ['arc-weld']; }],
		['powers/corrode: it can never be offered, because it ends up needing itself', (c) => { c.powers.corrode.needs = ['galvanic-rot']; }],
		['because corrode is hidden', (c) => { c.powers.corrode.hidden = true; }],
		['powers/corrode: she can take 3, so "again" needs 2 to say what they come to', (c) => { c.powers.corrode.again.pop(); }],
		['its nests are nest, which is hidden', (c) => { c.enemies.nest.hidden = true; }],
		['its nests need a width of at least 300', (c) => { c.rooms.station.width = 200; }],
		['enemies/crawler: counts should be above 0, and 1 at most, and it\'s 0', (c) => { c.enemies.crawler.counts = 0; }],
		['drops should be from 0 to 1', (c) => { c.enemies.eel.drops = 9; }],
		['braking loosens it with a strike', (c) => { c.things['wire-hook'].hurtBy = ['shock']; }],
		['Is its bottom below its top?', (c) => { Object.assign(c.rooms.tunnel, { top: 172, bottom: 68 }); }],
		['rooms/platform: only a station, dark or lit, or a line\'s room at home, can be for one place. This is a platform.', (c) => { c.rooms.platform.at = 'place-mvbcl'; }],
		['rooms: there\'s no station for a station with none of its own', (c) => { for (const r of Object.values<any>(c.rooms)) if (r.kind === 'station') r.at = 'place-mvbcl'; }],
		['rooms: there\'s no platform', (c) => { c.rooms.platform.hidden = true; }],
		['shifts: loads: there\'s no entry called "packed"', (c) => { delete c.shifts.loads.packed; }]
	])('%s', (sentence, spoil) => {
		const broken = structuredClone(fightContent);
		spoil(broken);
		expect(checkFight(broken, REAL).join('\n')).toContain(sentence);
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
	const finished = (seed: number, weapon = RIVET) => { const s = start(weapon, { seed }); play(s, HOME + 2, new Bot(seed), 120, 'busy', false, true); return s; };
	test('adds up', () => {
		for (let seed = 0; seed < 6; seed++) {
			const s = finished(seed, seed % 2 ? COIL : RIVET), r = report(s.run, 'x'), lost = Object.values(r.hurtBy).reduce((a, b) => a + b, 0);
			expect(r).toMatchObject({ from: 'place-mvbcl', stops: s.run.stops, end: s.run.end, load: s.run.log.load, cleared: s.run.cleared });
			expect(Object.keys(fightContent.shifts.loads)).toContain(r.load);
			expect(r.rooms.reduce((sum, room) => sum + room.lost, 0)).toBe(lost);
			expect(r.choices).toHaveLength(Object.values(s.run.powers).reduce((a, b) => a + b, 0));
			for (const c of r.choices) expect(c.offered).toContain(c.took);
			for (const by of Object.keys(r.hurtBy)) expect([...Object.keys(fightContent.enemies), ...Object.keys(fightContent.things), 'wire', 'short']).toContain(by.split('/')[0]);
			expect(JSON.stringify(r).length).toBeLessThan(4000);
		}
	});
	test('says nothing about who played or which train', () => {
		const r = report(finished(1).run, 'x');
		expect(Object.keys(r).sort()).toEqual(['alert', 'baits', 'balance', 'byPlace', 'choices', 'cleared', 'direction', 'end', 'fixed', 'found', 'from', 'health', 'hurtBy', 'killed', 'kind', 'line', 'lit', 'load', 'owns', 'passed', 'rooms', 'skipped', 'specials', 'stops', 'to', 'tool', 'version', 'weapon']);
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
		for (let seed = 0; seed < 8; seed++) expect(play(start(WEAPONS[seed % WEAPONS.length], { seed, kind }), HOME + (seed % 2 ? 3 : -3), new Bot(seed), 120, 'packed', onFoot, true).stuck).toBe(false);
	});
	test('gets through a ride in every kind of car', () => {
		const fleet = fightContent.fleets[line.id]!, cars = Object.keys(fightContent.rooms).filter((id) => fightContent.rooms[id]!.kind === 'car'), long: unknown[] = [];
		for (const room of cars) for (let seed = 0; seed < 8; seed++) {
			const weapon = WEAPONS[seed % WEAPONS.length], s = start(weapon, { seed }, { ...fightContent, fleets: { [line.id]: { ...fleet, ordinary: [room], special: {}, own: {} } } }), bot = new Bot(seed);
			board(s, { trip: `ride-${seed}` });
			const { fight } = s.run;
			expect(fight!.room).toBe(room);
			while (s.run.fight === fight && s.run.phase === 'fight' && fight!.time < 120) { s.run.health = s.run.full; s.step(bot.input(s)); }
			if (fight!.time >= 120) long.push([room, weapon, seed]);
		}
		expect(long).toEqual([]);
	});
	test('wins next door with the first weapon', () => {
		const won = Array.from({ length: 20 }, (_, seed) => play(start(RIVET, { seed }), HOME + (seed % 2 ? 1 : -1), new Bot(seed)).won).filter(Boolean).length;
		expect(won).toBeGreaterThanOrEqual(17);
	});
});
