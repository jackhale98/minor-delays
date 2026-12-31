import { describe, expect, test } from 'vitest';
import { checkBeyond } from '../../src/content/beyond.ts';
import { fightContent, lines } from '../../src/content/index.ts';
import { load } from '../../src/play/save.ts';
import { goIn } from '../../src/rules/beyond.ts';
import { hung } from '../../src/rules/cabinet.ts';
import { pressure } from '../../src/rules/hose.ts';
import { flows, type Pipes, running, shakes } from '../../src/rules/parts/pipes.ts';
import { Shift } from '../../src/rules/shift.ts';
import { did, f, LINES, RIVET, run, start, stations, STILL, where } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { hereOf, partOf, place, rang } from './there.ts';

everywhere(({ width }): Pipes => ({ do: 'pipes', at: [width / 3, width / 2], many: 4, every: 1.5, warns: 0.9 }));

const [FOUND, { from: AT }] = Object.entries(fightContent.weapons).find(([, w]) => w.from)! as [string, { from: string }], PLACE = fightContent.beyond[AT]!;
const ROOM = Object.keys(PLACE.rooms).find((r) => fightContent.rooms[r]!.uses?.some((u) => u.does === 'swap'))!, SPOT = fightContent.rooms[ROOM]!.uses!.find((u) => u.does === 'swap')!, [WAY] = Object.keys(PLACE.rooms[ROOM]!) as ['left' | 'right'], ELSE = Object.keys(PLACE.rooms).find((r) => r !== ROOM && r !== PLACE.in)!;
/** In the room with the cabinet, with nothing else in it. */
function there(more: Partial<Parameters<typeof start>[1]> = {}): Shift {
	const s = start(RIVET, { home: stations.find((id) => id !== AT)!, lit: [AT], ...more }, fightContent);
	Object.assign(s.run, { at: where(stations.indexOf(AT)), been: [...s.run.been, AT], beyond: { place: AT, seconds: 0, taken: [], rooms: {} } });
	return into(s, ROOM);
}
function into(s: Shift, room: string): Shift { goIn(s.content, s.run, room, WAY); Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 }); return s; }
const atIt = (s: Shift) => { place(s, SPOT.x, SPOT.y); return s; };

describe('a weapon in a cabinet', () => {
	test('she takes it and hers hangs there in its place, and then she can have it back', () => {
		const s = there();
		expect(s.near).toBeNull();
		atIt(s);
		expect([s.near?.does, s.hung]).toEqual(['swap', FOUND]);
		expect(s.swap()).toEqual({ id: FOUND, first: true });
		expect([s.run.weapon, s.hung, s.run.owns]).toEqual([FOUND, RIVET, expect.arrayContaining([FOUND])]);
		expect(s.swap()).toEqual({ id: RIVET, first: false });
		expect([s.run.weapon, s.hung]).toEqual([RIVET, FOUND]);
	});
	test('nothing she\'d built up goes with it', () => {
		const s = atIt(there());
		Object.assign(f(s).player, { charge: 1, primed: true });
		s.swap();
		expect([pressure(f(s).player), f(s).player.primed]).toEqual([0, false]);
	});
	test('once it\'s hers it\'s on the rack at home, so the cabinet\'s bare until she\'s hung something in it', () => {
		const s = atIt(there({ owns: [FOUND] }));
		expect([s.hung, s.near]).toEqual([undefined, null]);
		expect(s.swap()).toBeNull();
		expect(hung(fightContent, { ...s.run, weapon: FOUND, owns: [FOUND] })).toBeUndefined();
	});
	test('it stays hung there for as long as she\'s down there, and in a camp', () => {
		const s = atIt(there());
		s.swap();
		into(into(s, ELSE), ROOM);
		expect(s.hung).toBe(RIVET);
		// Until it's won, only what she came with is written down.
		expect(s.camp()).toMatchObject({ weapon: RIVET });
		delete s.run.loan;
		const camp = JSON.parse(JSON.stringify(s.camp()));
		expect([camp.weapon, camp.hung]).toEqual([FOUND, RIVET]);
		const now = { kind: 'day', lines: LINES, lit: [AT], owns: [FOUND] };
		expect(Shift.wake(fightContent, camp, now)!.run).toMatchObject({ weapon: FOUND, beyond: { hung: RIVET } });
		for (const bad of [7, 'a spoon', FOUND]) expect(Shift.wake(fightContent, { ...camp, hung: bad }, now)!.run.beyond!.hung).toBeUndefined();
	});
	test('a save from when the pressure washer was the fire hose opens with all of it', () => {
		// What was written then, word for word. It's still what they're called in there.
		const OLD = 'fire-hose', owns = [OLD, 'quick-coupler', 'brass-nozzle', 'booster-pump'], save = load({ getItem: () => JSON.stringify({ version: 2, lit: [AT], weapon: OLD, owns, purse: { cents: 300 } }) });
		expect([save.weapon, save.owns]).toEqual([OLD, owns]);
		expect(fightContent.weapons[save.weapon]!.name).toBe('Pressure washer');
		for (const id of owns.slice(1)) expect(fightContent.upgrades[id]!.weapon).toBe(OLD);
		const s = atIt(there());
		s.swap();
		const camp = JSON.parse(JSON.stringify(s.camp())), now = { kind: 'day', lines: LINES, lit: [AT], owns: save.owns! };
		expect(Shift.wake(fightContent, { ...camp, weapon: OLD, hung: RIVET }, now)!.run).toMatchObject({ weapon: OLD, owns, beyond: { hung: RIVET } });
		expect(Shift.wake(fightContent, { ...camp, weapon: RIVET, hung: OLD }, now)!.run).toMatchObject({ weapon: RIVET, owns, beyond: { hung: OLD } });
	});
	test('the check wants somewhere she can get to it', () => {
		const c = structuredClone(fightContent), stops = [...lines.values()].flatMap((l) => l.line.stations.map((o) => o.id)), room = c.rooms[ROOM]!;
		expect(checkBeyond(c, stops)).toEqual([]);
		room.uses = room.uses!.filter((u) => u.does !== 'swap');
		expect(checkBeyond(c, stops).join('\n')).toContain(FOUND);
	});
});

describe('the pipes behind it', () => {
	const PART = partOf(fightContent.rooms[ROOM]!, 'pipes'), { sounds, many, warns } = PART;
	test('nothing comes out of them until she\'s taken it, and only the first time', () => {
		const s = atIt(there());
		expect(did(run(s, 8), 'spawn')).toBe(0);
		s.swap();
		expect(running(f(s))).toBe(true);
		const again = atIt(there({ owns: [FOUND] }));
		again.swap();
		expect(running(f(again))).toBe(false);
	});
	test('each one shakes first, and that\'s where it comes out', () => {
		const s = atIt(there());
		s.swap();
		s.run.health = s.run.full = 1e4;
		let came = 0, shook = 0;
		const heard = [];
		for (let i = 0; i < 60 * 60 && hereOf(s, 'pipes').now.left > 0; i++) {
			const now = shakes(hereOf(s, 'pipes')), had = f(s).growth.map((e) => e.id);
			shook = now ? shook + 1 / 60 : 0;
			if (now) (s as unknown as { at: number }).at = now.x;
			s.step(STILL);
			heard.push(...f(s).happened);
			const [out] = f(s).growth.filter((e) => !had.includes(e.id));
			if (out) { came++; expect(shook).toBeGreaterThan(warns - 0.1); expect(Math.abs(out.x - (s as unknown as { at: number }).at)).toBeLessThan(6); }
			f(s).growth = f(s).growth.filter((e) => e.id !== out?.id);
		}
		expect(came).toBe(many);
		expect([rang(heard, sounds!.warns!), rang(heard, sounds!.comes!), rang(heard, sounds!.over!)]).toEqual([many, many, 1]);
	});
	test('while they\'re running it never runs out, and they stop when she leaves', () => {
		const s = there();
		flows({ content: s.content, run: s.run, fight: f(s) });
		s.run.weapon = FOUND;
		s.run.health = s.run.full = 1e4;
		run(s, 6);
		expect(pressure(f(s).player)).toBe(1);
		into(into(s, ELSE), ROOM);
		expect(running(f(s))).toBe(false);
	});
});
