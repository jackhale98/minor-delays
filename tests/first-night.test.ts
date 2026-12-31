import { describe, expect, test } from 'vitest';
import { checkFight } from '../src/content/fight.ts';
import { fightContent } from '../src/content/index.ts';
import { overrun, STEP } from '../src/rules/fight.ts';
import { report } from '../src/rules/report.ts';
import { did, f, HOME, light, put, RIVET, run, start, stations, STILL, where } from './rules.ts';

// A new game: home is dark, and she takes it back.

const dark = (more = {}) => start(RIVET, { lights: true, lit: [], ...more }), here = stations[HOME]!;
const spot = fightContent.rooms[Object.values(fightContent.rooms).find((r) => r.kind === 'home')!.before!]!.uses![0]!;
/** Burns out the nests, but leaves whatever else there is. */
const clear = (s: ReturnType<typeof dark>) => { f(s).growth = f(s).growth.filter((e) => !e.nest); };
const reach = (s: ReturnType<typeof dark>) => Object.assign(f(s).player, { x: spot.x, y: spot.y + 6 });

describe('the first night', () => {
	test('home starts dark with nests in it, and once it\'s lit it never does again', () => {
		expect([f(dark()).kind, overrun(f(dark())), dark().run.lit]).toEqual(['station', true, []]);
		expect(f(dark({ lit: [here] })).kind).toBe('home');
		// Only home does this. Without the lights it's a platform, as the bots start.
		expect(f(dark({ lights: false })).kind).toBe('platform');
	});
	test('the switch does nothing while there\'s a nest, and nothing lights without it', () => {
		const s = dark();
		reach(s);
		expect(s.near).toBeNull();
		s.throwSwitch();
		expect([f(s).kind, f(s).over]).toEqual(['station', null]);
		clear(s);
		Object.assign(f(s).player, { x: 60 });
		run(s, 5);
		expect([s.near, f(s).over, s.run.lit]).toEqual([null, null, []]);
	});
	test('throw it and what\'s left goes, and it\'s home, with her where she stood and in one piece', () => {
		const s = dark();
		s.run.health = 1;
		put(s, 'crawler', 300, 150);
		clear(s);
		reach(s);
		expect(s.near?.does).toBe('lights');
		s.throwSwitch();
		// It's the next step that says so, where the game and its sounds are listening.
		expect(did(run(s, STEP), 'lit')).toBe(1);
		expect([f(s).over, f(s).growth.length]).toEqual(['lit', 0]);
		const { x, y } = f(s).player;
		run(s, 4);
		expect([f(s).kind, s.run.phase, s.run.lit, s.run.health]).toEqual(['home', 'fight', [here], s.run.full]);
		// The fight's room can be only part of home's, and then that's where it is in it.
		expect([f(s).player.x, f(s).player.y]).toEqual([x + (fightContent.rooms[fightContent.rooms[f(s).room]!.before!]!.part ?? 0), y]);
		// She hasn't been anywhere, so there's no trip to keep and nothing's been earned.
		expect([s.camp(), s.run.stops, s.run.found]).toEqual([null, 0, []]);
		// Everything at home works from here.
		expect(s.near?.does).toBe('lights');
		s.throwSwitch();
		expect(f(s).kind).toBe('platform');
	});
	test('there\'s no camp while the lights come on, because she\'s home', () => {
		const s = dark();
		clear(s);
		reach(s);
		s.throwSwitch();
		run(s, 0.5);
		expect([f(s).over, s.camp()]).toEqual(['lit', null]);
	});
	test('going down leaves it dark', () => {
		const s = dark();
		s.run.health = 0.01;
		put(s, 'crawler', f(s).player.x + 4, f(s).player.y, { stun: 0, timer: 0 });
		run(s, 20);
		expect([s.run.phase, s.run.end, s.run.lit]).toEqual(['over', 'down', []]);
		// She never left home, so she wasn't going either way.
		expect(report(s.run, 'test').direction).toBeNull();
	});
	test('any other station still lights itself when its last nest goes', () => {
		const s = start(RIVET, { lights: true });
		s.run.at = where(HOME + 1);
		s.run.phase = 'fork';
		s.getOff();
		expect(f(s).kind).toBe('station');
		light(s);
		expect([s.run.lit.includes(stations[HOME + 1]!), f(s).kind]).toEqual([true, 'stop']);
	});
	test('it plays out the same way every time', () => {
		const go = () => { const s = dark({ seed: 9 }), all = run(s, 12, (t) => (t % 3 < 2 ? { x: Math.sin(t), y: Math.cos(t) } : STILL)); return JSON.stringify([s.run, did(all, 'hit')]); };
		expect(go()).toBe(go());
	});
});

test('what home was before has to be a room she could turn back into it', () => {
	const id = Object.keys(fightContent.rooms).find((r) => fightContent.rooms[r]!.kind === 'home')!, was = fightContent.rooms[id]!.before!;
	const says = (change: (c: typeof fightContent) => void) => { const c = structuredClone(fightContent); change(c); return checkFight(c, { kinds: [], loads: [], alerts: [] }).filter((p) => p.includes(id) || p.includes(was)); };
	expect(says(() => {})).toEqual([]);
	expect(says((c) => { c.rooms[was]!.bottom += 20; })).not.toEqual([]);
	expect(says((c) => { delete c.rooms[was]!.part; c.rooms[was]!.width = c.rooms[id]!.width + 20; })).not.toEqual([]);
	for (const part of [-1, 9999]) expect(says((c) => { c.rooms[was]!.part = part; })).not.toEqual([]);
	expect(says((c) => { c.rooms[was]!.uses = []; })).not.toEqual([]);
	expect(says((c) => { c.rooms[id]!.before = 'gone'; })).not.toEqual([]);
	expect(says((c) => { delete c.rooms[was]!.hidden; })).not.toEqual([]);
	expect(says((c) => { c.rooms[was]!.nests!.at!.pop(); })).not.toEqual([]);
	for (const outside of [{ x: 9999 }, { y: 0 }, { y: 9999 }]) {
		expect(says((c) => { Object.assign(c.rooms[was]!.nests!.at![0]!, outside); })).not.toEqual([]);
		expect(says((c) => { Object.assign(c.rooms[was]!.start!, outside); })).not.toEqual([]);
	}
	// Out of reach of anyone, a switch in a station does nothing.
	expect(says((c) => { delete c.rooms[id]!.before; })).not.toEqual([]);
});
