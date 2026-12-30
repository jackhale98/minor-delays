import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import type { FightContent, Weapon } from '../src/rules/content.ts';
import type { Shift } from '../src/rules/shift.ts';
import { board, COIL, did, empty, f, put, RIVET, run, start, thing } from './rules.ts';

/** What the coil's steady zap does to the nearest growth. Read from its file, so tuning it doesn't break these. */
const ZAP = fightContent.weapons[COIL]!.standing!.find((part) => part.do === 'zap')!.damage;
/** A car with a coil in it and these powers taken. */
function having(powers: Record<string, number>, weapon = COIL, content = fightContent): Shift { const s = empty(weapon, content); s.run.powers = powers; return s; }
const hurtBy = (health: number) => +(50 - health).toFixed(2);

describe('what each power does', () => {
	test('Arc weld: hits jump to one more for each time it\'s taken, for half', () => {
		const zap = (level: number) => { const s = having(level ? { 'arc-weld': level } : {}), p = f(s).player, row = [30, 60, 90, 120].map((x) => put(s, 'crawler', p.x + x, p.y)); p.fire = 0; run(s, 0.05); return row.map((e) => hurtBy(e.health)); };
		expect(zap(0)).toEqual([ZAP, 0, 0, 0]);
		expect(zap(1)).toEqual([ZAP, ZAP / 2, 0, 0]);
		expect(zap(2)).toEqual([ZAP, ZAP / 2, ZAP / 2, 0]);
	});
	test('Corrode: eats away for three seconds, then stops', () => {
		const s = having({ corrode: 1 }), p = f(s).player, e = put(s, 'crawler', p.x + 40, p.y);
		p.fire = 0;
		run(s, 0.05);
		p.fire = 1e6;
		run(s, 5);
		expect(hurtBy(e.health)).toBeCloseTo(ZAP + 0.9 * 3, 0);
	});
	test('Rubber boots: live water charges you and can\'t hurt you, whatever you carry', () => {
		const wade = (powers: Record<string, number>, weapon: string) => {
			const s = having(powers, weapon), p = f(s).player;
			thing(s, 'puddle', p.x, p.y, 40);
			f(s).things.at(-1)!.live = 0.05;
			Object.assign(p, { safe: 0, charge: 0 });
			run(s, 0.2, { x: 0.1, y: 0 });
			return [s.run.health, f(s).player.charge > 0.9];
		};
		for (const weapon of [RIVET, COIL]) {
			expect(wade({}, weapon)).toEqual([4, false]);
			expect(wade({ 'rubber-boots': 1 }, weapon)).toEqual([5, true]);
		}
	});
	test('Quick charge: 40% faster', () => {
		const charge = (powers: Record<string, number>) => { const s = having(powers); run(s, 0.5, { x: 1, y: 0 }); return f(s).player.charge; };
		expect(charge({ 'quick-charge': 1 }) / charge({})).toBeCloseTo(1.4, 1);
	});
	test('Live wire: dashing shocks what you pass, once', () => {
		const dash = (powers: Record<string, number>) => { const s = having(powers), p = f(s).player, e = put(s, 'crawler', p.x + 25, p.y + 6); p.fire = 1e6; run(s, 0.16, { x: 1, y: 0, dash: true }); return hurtBy(e.health); };
		expect([dash({}), dash({ 'live-wire': 1 })]).toEqual([0, 2.5]);
	});
	test('Undertow: a release pushes growth away, and Storm surge shocks it too', () => {
		const release = (powers: Record<string, number>) => { const s = having(powers, RIVET), p = f(s).player, e = put(s, 'crawler', p.x + 75, p.y); run(s, 0.8, { x: 0.6, y: 0 }); p.fire = 1e6; const gap = e.x - p.x; run(s, 0.03); return { pushed: e.vx > 50 && gap < 60, hurt: hurtBy(e.health) }; };
		expect(release({})).toEqual({ pushed: false, hurt: 0 });
		expect(release({ undertow: 1 })).toEqual({ pushed: true, hurt: 0 });
		expect(release({ undertow: 1, 'storm-surge': 1 })).toEqual({ pushed: true, hurt: 2.5 });
	});
	test('Loose bolts: every kind of release hits 35% harder', () => {
		const LAMP: Weapon = { name: 'Lamp', text: 'Made up for this test.', stop: [{ do: 'around', shots: 8, damage: 4, through: 0 }, { do: 'chain', damage: 4, hits: 1, first: 100, next: 10, stun: 0 }], special: { name: 'Flare', wait: 5, parts: [{ do: 'around', shots: 8, damage: 4, through: 0 }] } };
		const content: FightContent = { ...fightContent, weapons: { ...fightContent.weapons, lamp: LAMP } };
		const release = (weapon: string, powers: Record<string, number>) => { const s = having(powers, weapon, content), p = f(s).player; p.x = 150; const e = put(s, 'crawler', 230, p.y); run(s, 0.45, { x: 1, y: 0 }); e.x = p.x + 20; run(s, 0.25); p.fire = 1e6; return hurtBy(e.health); };
		expect(release('lamp', {})).toBe(8);
		expect(release('lamp', { 'loose-bolts': 1 })).toBeCloseTo(8 * 1.35, 1);
	});
	test('Riptide: the Power button is ready a third sooner', () => {
		const wait = (powers: Record<string, number>) => { const s = having(powers, RIVET); run(s, 0.02, { x: 0, y: 0, special: true }); return Math.round(f(s).player.specialWait * 100) / 100; };
		expect(wait({ riptide: 1 }) / wait({})).toBeCloseTo(0.67, 2);
	});
	test('Hard braking: growth the brakes throw into a wall takes triple', () => {
		const brake = (powers: Record<string, number>) => { const s = having(powers, RIVET), e = put(s, 'crawler', f(s).width - 30, 112); f(s).player.x = 30; f(s).player.fire = 1e6; f(s).braking = 0.01; run(s, 0.6); return hurtBy(e.health); };
		expect(brake({})).toBe(2);
		expect(brake({ 'hard-braking': 1 })).toBe(2 * 3 + 2);
	});
	test('Deep lungs: one more cell, and one healed', () => {
		const s = start();
		board(s);
		s.run.health = 2;
		Object.assign(s.run, { phase: 'choose', offers: ['deep-lungs'], from: 'stop', more: 1 });
		s.choose('deep-lungs');
		expect(s.run).toMatchObject({ health: 3, full: 6, phase: 'fork' });
	});
	test('Galvanic rot: corroded growth bursts when it dies', () => {
		const burst = (powers: Record<string, number>) => { const s = having(powers), p = f(s).player; put(s, 'crawler', p.x + 40, p.y, { health: 1 }); const other = put(s, 'crawler', p.x + 60, p.y); p.fire = 0; run(s, 0.05); return hurtBy(other.health); };
		expect(burst({ corrode: 1 })).toBe(0);
		expect(burst({ corrode: 1, 'galvanic-rot': 1 })).toBeGreaterThanOrEqual(3);
	});
	test('Close quarters: growth she shoves into a wall is hurt by it, once', () => {
		const release = (powers: Record<string, number>, from: number) => { const s = having(powers, RIVET), p = f(s).player; p.y = f(s).top + from + 22; const e = put(s, 'crawler', p.x + 40, f(s).top + from); run(s, 0.8, { x: 0.6, y: 0 }); Object.assign(p, { x: e.x, fire: 1e6 }); const did = run(s, 0.02); Object.assign(p, { volley: null }); f(s).shots = []; did.push(...run(s, 1.5)); return { hurt: hurtBy(e.health), slams: did.filter((h) => h.type === 'slam').length }; };
		expect(release({ undertow: 1 }, 8)).toEqual({ hurt: 0, slams: 0 });
		expect(release({ undertow: 1, 'close-quarters': 1 }, 8)).toEqual({ hurt: 6, slams: 1 });
		// It stops before it gets there.
		expect(release({ undertow: 1, 'close-quarters': 1 }, 60)).toEqual({ hurt: 0, slams: 0 });
	});
	test('Express: a dash through two of them comes straight back, and through one doesn\'t', () => {
		const waits = (powers: Record<string, number>, many: number) => { const s = having(powers), p = f(s).player; p.fire = 1e6; for (let i = 0; i < many; i++) put(s, 'crawler', p.x + 12 + i * 8, p.y + (i - 1) * 6); run(s, 0.16, (t) => ({ x: 1, y: 0, dash: t === 0 })); return p.dashWait > 0; };
		expect([waits({}, 3), waits({ express: 1 }, 1), waits({ express: 1 }, 2)]).toEqual([true, true, false]);
	});
	test('Hot rail: a dash hurts corroded growth a lot more', () => {
		const dash = (powers: Record<string, number>, rusting: number) => { const s = having(powers), p = f(s).player, e = put(s, 'crawler', p.x + 25, p.y + 6, { rusting }); p.fire = 1e6; run(s, 0.16, { x: 1, y: 0, dash: true }); return hurtBy(e.health); };
		const both = { corrode: 1, 'live-wire': 1 }, all = { ...both, 'hot-rail': 1 };
		expect(dash(all, 0)).toBeCloseTo(dash(both, 0), 1);
		expect(dash(all, 3) - dash(both, 3)).toBeCloseTo(8, 1);
	});
	test('Loose fuse: dashing through bait sets it off, three times as hard', () => {
		const dash = (powers: Record<string, number>) => { const s = having(powers), p = f(s).player, e = put(s, 'crawler', p.x + 60, p.y); p.fire = 1e6; f(s).bait = { x: p.x + 30, y: p.y, left: 3 }; run(s, 0.16, { x: 1, y: 0, dash: true }); return [f(s).bait === null, hurtBy(e.health)]; };
		expect(dash({})).toEqual([false, 0]);
		expect(dash({ 'loose-fuse': 1 })).toEqual([true, 18]);
		const s = having({ 'loose-fuse': 1 }), p = f(s).player;
		f(s).bait = { x: p.x + 10, y: p.y, left: 3 };
		run(s, 0.2, { x: 1, y: 0 });
		expect(f(s).bait).not.toBeNull();
	});
	test('Grudge: twice the damage for five seconds after she\'s hurt', () => {
		const zap = (powers: Record<string, number>, after: number) => { const s = having(powers), p = f(s).player; f(s).spits.push({ x: p.x, y: p.y, vx: 0, vy: 0, left: 1, by: 'eel' }); Object.assign(p, { fire: 1e6, safe: 0 }); run(s, 0.1); expect(s.run.health).toBe(s.run.full - 1); run(s, after); const e = put(s, 'crawler', p.x + 40, p.y); p.fire = 0; run(s, 0.03); return hurtBy(e.health); };
		expect([zap({}, 1), zap({ grudge: 1 }, 1), zap({ grudge: 1 }, 5)]).toEqual([ZAP, 2 * ZAP, ZAP]);
	});
	test('Emergency stop: at one cell everything stops for five seconds, once a fight', () => {
		const s = having({ 'emergency-stop': 1 }), p = f(s).player, e = put(s, 'crawler', p.x + 60, p.y, { stun: 0 });
		const hit = () => { p.safe = 0; f(s).spits.push({ x: p.x, y: p.y, vx: 0, vy: 0, left: 1, by: 'eel' }); return run(s, 0.1).filter((h) => h.type === 'freeze').length; };
		p.fire = 1e6;
		s.run.health = 3;
		expect([hit(), s.run.health, e.stun]).toEqual([0, 2, 0]);
		expect([hit(), s.run.health]).toEqual([1, 1]);
		expect(e.stun).toBeGreaterThan(4.8);
		const { x } = e;
		run(s, 4.5);
		expect(e.x).toBe(x);
		s.run.health = 2;
		expect(hit()).toBe(0);
	});
	test('Emergency stop: what\'s in the air stops too, and nothing she does wakes it sooner', () => {
		const s = having({ 'emergency-stop': 1 }), p = f(s).player, e = put(s, 'crawler', p.x + 40, p.y, { stun: 0 });
		s.run.health = 2;
		Object.assign(p, { safe: 0, fire: 1e6 });
		f(s).spits.push({ x: p.x, y: p.y, vx: 0, vy: 0, left: 1, by: 'eel' }, { x: p.x + 40, y: p.y, vx: -60, vy: 0, left: 4, by: 'eel' });
		run(s, 0.1);
		const [spit] = f(s).spits, { x } = spit!;
		run(s, 0.02, { x: 0, y: 0, special: true });
		run(s, 2);
		expect([s.run.health, spit!.x, e.stun > 2]).toEqual([1, x, true]);
		run(s, 4);
		expect(s.run.health).toBe(0);
	});
	test('Fare evasion: dashing through growth or what it throws charges her, and walking into it doesn\'t', () => {
		const dash = (powers: Record<string, number>, what: 'spit' | 'growth' | 'nothing') => { const s = having(powers), p = f(s).player; p.fire = 1e6; if (what === 'spit') f(s).spits.push({ x: p.x + 20, y: p.y, vx: 0, vy: 0, left: 1, by: 'eel' }); if (what === 'growth') put(s, 'crawler', p.x + 20, p.y, { stun: 0 }); run(s, 0.12, { x: 1, y: 0, dash: true }); return [p.charge >= 1, s.run.health === s.run.full]; };
		expect([dash({}, 'spit'), dash({ 'fare-evasion': 1 }, 'nothing')]).toEqual([[false, true], [false, true]]);
		expect([dash({ 'fare-evasion': 1 }, 'spit'), dash({ 'fare-evasion': 1 }, 'growth')]).toEqual([[true, true], [true, true]]);
	});
	test('Standing room only: 20% more for each second she\'s stood there, up to four', () => {
		const zap = (powers: Record<string, number>, stood: number) => { const s = having(powers), p = f(s).player; Object.assign(p, { fire: 1e6, still: 0 }); run(s, stood); const e = put(s, 'crawler', p.x + 40, p.y); p.fire = 0; run(s, 0.02); return hurtBy(e.health) / ZAP; };
		expect(zap({}, 4)).toBe(1);
		expect(zap({ 'standing-room': 1 }, 2)).toBeCloseTo(1.4, 1);
		expect(zap({ 'standing-room': 1 }, 9)).toBeCloseTo(1.8, 2);
	});
	test('what a hit jumps on with isn\'t made harder twice', () => {
		const s = having({ 'arc-weld': 1, grudge: 1 }), p = f(s).player, [a, b] = [30, 60].map((x) => put(s, 'crawler', p.x + x, p.y));
		Object.assign(p, { fire: 0, sore: 3 });
		run(s, 0.03);
		expect([hurtBy(a!.health), hurtBy(b!.health)]).toEqual([2 * ZAP, ZAP]);
	});
	test('Spare battery: a cell readies the Power button and the bait', () => {
		const pick = (powers: Record<string, number>, health: number) => { const s = having(powers), p = f(s).player; Object.assign(p, { specialWait: 6, baitWait: 9 }); s.run.health = health; f(s).hearts.push({ x: p.x, y: p.y, left: 5 }); run(s, 0.02); return [s.run.health, p.specialWait <= 0, p.baitWait <= 0]; };
		expect(pick({}, 5)).toEqual([5, false, false]);
		expect(pick({ 'spare-battery': 1 }, 4)).toEqual([5, true, true]);
		expect(pick({ 'spare-battery': 1 }, 5)).toEqual([5, true, true]);
	});
	test('Free transfer: the release after the Power button hits twice as hard, and only that one', () => {
		const s = having({ 'free-transfer': 1 }, RIVET), p = f(s).player, volley = (seconds = 0.8) => { run(s, seconds, { x: 1, y: 0 }); p.x = 150; run(s, 0.02); return p.volley?.damage; };
		const usual = volley()!;
		run(s, 0.02, { x: 0, y: 0, special: true });
		// Stopping for a moment doesn't use it up.
		volley(0.12);
		expect([volley(), volley()]).toEqual([usual * 2, usual]);
	});
});

test('one death counts once, even when a jump sets off a burst that comes back', () => {
	const s = having({ 'arc-weld': 1, corrode: 1, 'galvanic-rot': 1 }), p = f(s).player;
	const first = put(s, 'nest', p.x + 40, p.y, { nest: true, health: 4 }), other = put(s, 'crawler', p.x + 62, p.y, { health: 1 });
	p.fire = 0;
	const died = run(s, 0.05).filter((h) => h.type === 'die');
	expect(died.map((h) => 'id' in h && h.id).sort()).toEqual([first.id, other.id].sort());
	expect(s.run.killed).toBe(2);
	expect(f(s).hearts.filter((h) => Math.abs(h.x - first.x) === 6)).toHaveLength(2);
});

test('each kill brings the Power button closer', () => {
	const s = empty(COIL), p = f(s).player;
	put(s, 'crawler', p.x + 30, p.y, { health: 1 });
	Object.assign(p, { fire: 0, specialWait: 5 });
	run(s, 0.05);
	expect(p.specialWait).toBeCloseTo(5 - 0.35 - 0.05, 1);
	expect(p.specialWait).toBeLessThan(4.7);
});

describe('what\'s offered', () => {
	const offers = (powers: Record<string, number>, riding = true) => {
		const seen = new Set<string>();
		for (let seed = 0; seed < 60; seed++) { const s = start(RIVET, { seed }); board(s, { trip: `t${seed}` }); s.run.powers = { ...powers }; if (!riding) s.run.train = null; f(s).growth = []; Object.assign(f(s), { left: -0.7, nextWave: 1e6, jolt: null }); run(s, 1); s.run.offers.forEach((o) => seen.add(o)); expect(new Set(s.run.offers).size).toBe(3); }
		return seen;
	};
	test('nothing you already have as many of as you can', () => {
		expect(offers({})).toContain('hard-braking');
		expect(offers({ 'hard-braking': 1 })).not.toContain('hard-braking');
		expect(offers({ 'arc-weld': 2 })).toContain('arc-weld');
		expect(offers({ 'arc-weld': 3 })).not.toContain('arc-weld');
	});
	test('combinations only once you have both halves', () => {
		expect(offers({ 'arc-weld': 1 })).not.toContain('storm-surge');
		expect(offers({ 'arc-weld': 1, undertow: 1 })).toContain('storm-surge');
	});
	test('the brakes\' power only on a train', () => { expect(offers({}, false)).not.toContain('hard-braking'); });
	test('the voice on the radio offers its own first', () => {
		const s = start();
		board(s);
		s.run.train!.voice = 'harbormaster';
		f(s).growth = [];
		Object.assign(f(s), { left: -0.7, nextWave: 1e6, jolt: null });
		run(s, 1);
		expect(s.run.offers.map((o) => fightContent.powers[o]!.voice)).toEqual(['harbormaster', 'harbormaster', 'harbormaster']);
	});
});

describe('getting hurt', () => {
	test('a touch costs one, throws you back and leaves a moment\'s grace', () => {
		const s = empty(), p = f(s).player;
		p.safe = 0;
		put(s, 'crawler', p.x + 6, p.y, { stun: 0, timer: 1e6 });
		run(s, 0.6);
		expect(s.run.health).toBe(4);
		expect(s.run.log.hurtBy).toEqual({ crawler: 1 });
	});
	test('a dash goes through', () => {
		const pass = (dash: boolean) => { const s = empty(), p = f(s).player; p.safe = 0; put(s, 'crawler', p.x + 22, p.y, { stun: 0 }); run(s, 0.16, { x: 1, y: 0, dash }); return s.run.health; };
		expect([pass(true), pass(false)]).toEqual([5, 4]);
	});
	test('a lamp-eater fans its spit at someone who has stood still', () => {
		const spat = (still: number) => { const s = empty(), p = f(s).player; Object.assign(p, { still, fire: 1e6 }); put(s, 'lamp-eater', p.x + 100, p.y, { stun: 0, stage: 1, timer: 0.01 }); run(s, 0.05); return f(s).spits.length; };
		expect([spat(0.1), spat(2)]).toEqual([1, 3]);
	});
	test('spit is charged to whoever spat it', () => {
		const s = empty(), p = f(s).player;
		p.safe = 0;
		p.fire = 1e6;
		put(s, 'lamp-eater', p.x + 60, p.y, { stun: 0, stage: 1, timer: 0.01 });
		run(s, 1);
		expect(s.run.log.hurtBy).toEqual({ 'lamp-eater': 1 });
	});
});

describe('bait and brakes', () => {
	test('growth goes for the bait, then it blows', () => {
		const s = empty(RIVET), p = f(s).player;
		p.x = 100;
		p.fire = 1e6;
		run(s, 0.02, { x: 0, y: 0, bait: true });
		const near = put(s, 'crawler', f(s).bait!.x + 60, f(s).bait!.y, { stun: 0 }), far = put(s, 'crawler', 400, 140);
		run(s, 3.6);
		expect([hurtBy(near.health), hurtBy(far.health)]).toEqual([6, 0]);
	});
	test('a blast damages a thing once, even one that minds both kinds of hit', () => {
		const s = empty(RIVET, { ...fightContent, things: { ...fightContent.things, crate: { size: 8, health: 10, hurtBy: ['strike', 'shock'] } } });
		thing(s, 'crate', 250, 112);
		f(s).bait = { x: 250, y: 112, left: 0.01 };
		run(s, 0.05);
		expect(f(s).things[0]!.health).toBe(4);
	});
	test('the brakes don\'t move growth that\'s rooted', () => {
		const s = empty(RIVET), e = put(s, 'nest', 200, 112);
		f(s).player.fire = 1e6;
		f(s).braking = 0.01;
		run(s, 0.6);
		expect([e.x, e.health]).toEqual([200, 50]);
	});
	test('growth that was thrown and got away with it isn\'t hurt by a later run into a wall', () => {
		const s = empty(RIVET), e = put(s, 'eel', 150, 112);
		f(s).player.fire = 1e6;
		f(s).player.x = 40;
		f(s).braking = 0.01;
		run(s, 1.2);
		Object.assign(e, { x: f(s).width - 40, vx: 260, stage: 2, stun: 0, timer: 0.5 });
		run(s, 0.4);
		expect(e.health).toBe(50);
	});
	test('a chain with nothing near doesn\'t use up the Power button', () => {
		const s = empty(COIL);
		run(s, 0.02, { x: 0, y: 0, special: true });
		expect(f(s).player.specialWait).toBeLessThan(1);
		expect(did(f(s).happened, 'special')).toBe(0);
	});
});
