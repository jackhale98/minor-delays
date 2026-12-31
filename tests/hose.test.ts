import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent, REAL } from '../src/content/index.ts';
import type { FightContent, WeaponPart } from '../src/rules/content.ts';
import { apart } from '../src/rules/hits.ts';
import { pressure, SOAKED } from '../src/rules/hose.ts';
import { armed, buy, shelf } from '../src/rules/shop.ts';
import type { Shift } from '../src/rules/shift.ts';
import { shockAt } from '../src/rules/surroundings.ts';
import { did, empty, f, put, run, STILL, thing } from './rules.ts';

const [HOSE, IT] = Object.entries(fightContent.weapons).find(([, w]) => w.stop?.some((p) => p.do === 'jet'))!;
const JET = IT.stop!.find((p) => p.do === 'jet') as Extract<WeaponPart, { do: 'jet' }>, SMALL = 'crawler', NEST = 'nest';
const things = Object.entries(fightContent.things), GROWN = things.find(([, t]) => t.grows)![0], SHUTTER = things.find(([, t]) => t.solid && t.stops?.includes('shots') && t.health === undefined)![0];
/** In an empty car with the pressure washer, and this much pressure in it. */
const holding = (charge = 1, content?: FightContent): Shift => { const s = empty(HOSE, content), p = f(s).player; Object.assign(p, { charge, still: 0, moved: 1, x: 120, y: 120, face: 1 }); s.run.health = s.run.full = 1e3; return s; };
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
/** What an enemy that can't be killed has lost. */
const lost = (e: { health: number; full: number }) => e.full - e.health;

describe('the pressure', () => {
	test('moving builds it and stopping lets it out, for as long as its card says', () => {
		const s = holding(0), p = f(s).player;
		put(s, NEST, 200, 120, { nest: true, health: 1e4, full: 1e4 });
		run(s, 2, (t) => ({ x: Math.sin(t * 6), y: 0 }));
		expect(pressure(p)).toBe(1);
		let on = 0;
		for (let i = 0; i < 60 * 4; i++) { s.step(STILL); if (p.jet?.on !== undefined && p.jet.left > 0) on += 1 / 60; }
		expect(on).toBeCloseTo(JET.lasts, 1);
		expect(pressure(p)).toBe(0);
		expect(IT.text).toContain(`${JET.lasts} seconds`);
	});
	test('she keeps what she doesn\'t use, and with nothing to spray it all stays in', () => {
		const s = holding(), p = f(s).player;
		run(s, 1);
		expect(pressure(p)).toBe(1);
		put(s, NEST, 200, 120, { nest: true, health: 1e4, full: 1e4 });
		run(s, JET.lasts / 2);
		run(s, 0.1, { x: -1, y: 0 });
		expect(pressure(p)).toBeGreaterThan(0.4);
		expect(pressure(p)).toBeLessThan(0.75);
	});
	test('anything that charges her while she\'s standing there goes straight into it', () => {
		const s = holding(), p = f(s).player;
		put(s, NEST, 200, 120, { nest: true, health: 1e4, full: 1e4 });
		run(s, JET.lasts + 0.5);
		expect(pressure(p)).toBe(0);
		p.charge = 1;
		run(s, 0.1);
		expect([p.charge, p.jet!.left > JET.lasts * 0.8]).toEqual([0, true]);
	});
	test('with none left there\'s a dribble, which hardly does anything', () => {
		const s = holding(0), e = put(s, SMALL, 150, 120, { health: 1e4, full: 1e4 });
		const all = run(s, 1.5), weak = lost(e);
		expect([did(all, 'jet'), did(all, 'dribble') > 1]).toEqual([0, true]);
		expect(weak).toBeLessThan(5);
	});
});

describe('the jet', () => {
	test('it pushes back everything in its line, soaks it, and leaves what isn\'t in it alone', () => {
		const s = holding(), [near, far, off] = [[180, 120], [215, 121], [180, 80]].map(([x, y]) => put(s, SMALL, x!, y!, { health: 1e4, full: 1e4 })) as [ReturnType<typeof put>, ReturnType<typeof put>, ReturnType<typeof put>], was = [near.x, far.x, off.x];
		run(s, 0.6);
		expect(near.x).toBeGreaterThan(was[0]! + 15);
		expect(far.x).toBeGreaterThan(was[1]! + 15);
		expect(off.x).toBe(was[2]);
		expect([near, far, off].map((e) => (e.soaked ?? 0) > 0)).toEqual([true, true, false]);
	});
	test('most of what it does is whatever that sends it into', () => {
		const hits = (x: number) => { const s = holding(), e = put(s, SMALL, x, 120, { health: 1e4, full: 1e4 }); if (x > 200) f(s).player.x = f(s).width - 110; const all = run(s, 0.7); return [lost(e), did(all, 'slam')] as const; }, [open, none] = hits(150), [wall, slams] = hits(empty().run.fight!.width - 40);
		expect([none, slams]).toEqual([0, 1]);
		expect(wall).toBeGreaterThanOrEqual(open + JET.slams);
	});
	test('growth sent into a nest hurts them both', () => {
		const s = holding(), e = put(s, SMALL, 165, 120, { health: 1e4, full: 1e4 }), nest = put(s, NEST, 205, 120, { nest: true, health: 1e4, full: 1e4 }), alone = holding(), by = put(alone, NEST, 205, 120, { nest: true, health: 1e4, full: 1e4 });
		run(s, JET.lasts);
		run(alone, JET.lasts);
		expect(lost(e)).toBeGreaterThan(JET.slams);
		expect(nest.x).toBe(205);
		expect(lost(nest)).toBeGreaterThan(lost(by) * 0.8);
	});
	test('soaked growth takes half as much again from a shock, for as long as it\'s wet', () => {
		const shocked = (soaked: number) => { const s = holding(0), e = put(s, SMALL, 260, 120, { health: 1e4, full: 1e4, soaked }), water = things.find(([, t]) => t.wet && !t.live)![0]; thing(s, water, 260, 120, 30); shockAt(sim(s), 260, 120); run(s, 0.8); return lost(e); };
		expect(shocked(0)).toBeGreaterThan(0);
		expect(shocked(5)).toBeCloseTo(shocked(0) * (1 + SOAKED), 5);
		const s = holding(), e = put(s, SMALL, 180, 120, { health: 1e4, full: 1e4 });
		run(s, 0.3);
		f(s).growth[0]!.x = 1000;
		run(s, JET.soaks + 0.5, { x: -1, y: 0 });
		expect(e.soaked).toBe(0);
	});
	test('it doesn\'t go through anything that stops a shot', () => {
		const s = holding(), e = put(s, SMALL, 200, 120, { health: 1e4, full: 1e4 });
		thing(s, SHUTTER, 160, 120, undefined, [150, 90, 170, 150]);
		run(s, 1);
		expect(lost(e)).toBe(0);
	});
	test('it knocks spit out of the air, and clears what\'s grown over a way out at once', () => {
		const s = holding();
		put(s, SMALL, 220, 120, { health: 1e4, full: 1e4 });
		f(s).spits.push({ x: 190, y: 120, vx: -40, vy: 0, left: 5, damage: 1, by: SMALL } as never);
		thing(s, GROWN, 160, 120);
		const all = run(s, 0.4);
		expect(f(s).spits).toEqual([]);
		expect(f(s).things.filter((t) => t.kind === GROWN)).toEqual([]);
		expect(did(all, 'wither')).toBe(1);
	});
	test('it\'ll turn on that with no growth about, and nothing else has to be pushed through', () => {
		const s = holding();
		thing(s, GROWN, 190, 120);
		run(s, 0.5);
		expect(f(s).things).toEqual([]);
	});
});

test('its special goes off all round her, and throws everything back', () => {
	const s = holding(0), p = f(s).player, all = [0, 1, 2, 3, 4].map((i) => put(s, SMALL, p.x + Math.cos(i * 1.25) * 24, p.y + Math.sin(i * 1.25) * 24, { health: 1e4, full: 1e4 }));
	const happened = [...run(s, 0.02, { x: 0, y: 0, special: true }), ...run(s, 0.4)];
	expect(did(happened, 'burst')).toBe(1);
	for (const e of all) { expect(apart(e, p)).toBeGreaterThan(40); expect(e.soaked).toBeGreaterThan(0); }
});

describe('at the workbench', () => {
	test('it isn\'t for sale, nobody has it until they\'ve found it, and what goes on it can\'t be bought before that', () => {
		const mine = shelf(fightContent, []).filter((o) => o.weapon === HOSE), rich = { cents: 1e5, tickets: {} };
		expect(shelf(fightContent, []).some((o) => o.id === HOSE)).toBe(false);
		expect([armed(fightContent, [], HOSE), armed(fightContent, [HOSE], HOSE)]).toEqual([false, true]);
		for (const { id } of mine) expect([buy(fightContent, { purse: rich, owns: [] }, id), buy(fightContent, { purse: rich, owns: [HOSE] }, id)?.owns]).toEqual([null, [HOSE, id]]);
	});
	test('what goes on it does what it says', () => {
		const with_ = (gives: string) => Object.keys(fightContent.upgrades).filter((id) => fightContent.upgrades[id]!.weapon === HOSE && gives in fightContent.upgrades[id]!.gives);
		const lasts = (owns: string[]) => { const s = holding(); s.run.owns = owns; put(s, NEST, 200, 120, { nest: true, health: 1e4, full: 1e4 }); let on = 0; for (let i = 0; i < 60 * 4; i++) { s.step(STILL); if (f(s).player.jet!.on !== undefined && f(s).player.jet!.left > 0) on++; } return on; };
		expect(lasts(with_('pours')) / lasts([])).toBeCloseTo(1.5, 1);
		const slams = (owns: string[]) => { const s = holding(); s.run.owns = owns; f(s).player.x = f(s).width - 110; const e = put(s, SMALL, f(s).width - 40, 120, { health: 1e4, full: 1e4 }); run(s, 0.6); return lost(e); };
		expect(slams(with_('wall')) - slams([])).toBeCloseTo(4, 5);
	});
	test.each<[string, (c: FightContent) => void, string]>([
		['a price on something that\'s found', (c) => { c.weapons[HOSE]!.price = { cents: 5 }; }, 'isn\'t for sale'],
		['one that\'s found nowhere', (c) => { c.weapons[HOSE]!.from = 'place-nowhere'; }, 'nowhere off that station'],
		['nothing left to start with', (c) => { for (const id of Object.keys(c.weapons)) if (id !== HOSE) c.weapons[id]!.price = { cents: 5 }; }, 'nothing to fight with']
	])('the check catches %s', (_, change, says) => { const c = structuredClone(fightContent); change(c); expect(checkFight(c, REAL).join('\n')).toContain(says); });
});
