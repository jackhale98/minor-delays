import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { body, bossOf } from '../src/rules/boss.ts';
import type { Behavior } from '../src/rules/content.ts';
import { hit } from '../src/rules/hits.ts';
import { type Doing, lightOf, nailed, NAILS, roofOf, within } from '../src/rules/parts/glazes.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Sim } from '../src/rules/state.ts';
import { arrive } from './parts/there.ts';
import { f, light, run, STILL } from './rules.ts';

// The one that lives up in a glass roof, and has a tool she needs.

type Its = Extract<Behavior, { do: 'boss' }>;
const [KIND, { behavior, health: FULL }] = Object.entries(fightContent.enemies).find(([, { behavior: b }]) => b.do === 'boss' && b.roosts)!, IT = behavior as Its, { downs, near } = IT.roosts!;
const ID = Object.keys(fightContent.beyond).find((id) => bossOf(fightContent, id) === KIND)!, ROOM = fightContent.beyond[ID]!.in, { uses, bottom } = fightContent.rooms[ROOM]!;
const TOOL = Object.keys(fightContent.tools).find((t) => fightContent.tools[t]!.from === ID)!, use = (does: string) => uses!.find((u) => u.does === does)!;
const sim = (s: Shift): Sim => ({ content: s.content, run: s.run, fight: f(s) }), roof = (s: Shift): Doing => roofOf(f(s))!, stand = (s: Shift, { x, y }: { x: number; y: number }) => Object.assign(f(s).player, { x, y });
const down = (s: Shift) => { stand(s, fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!); s.goDown(); };
/** Up the stairs from the platform, with health to spare. */
function there(tools: string[] = []): Shift {
	const s = arrive(ID, undefined, { tools, tool: tools[0] ?? null });
	light(s);
	down(s);
	expect(f(s).room).toBe(ROOM);
	s.run.health = s.run.full = 1e3;
	return s;
}
/** With it up, and nothing else on its mind. */
function up(tools: string[] = []): Shift {
	const s = there(tools);
	if (tools.includes(TOOL)) stand(s, { x: f(s).boss!.x - near / 2, y: bottom - 20 }); else { stand(s, use('tool')); s.takeTool(); }
	for (let i = 0; i < 900 && !body(f(s)); i++) s.step(STILL);
	stand(s, { x: 160, y: bottom - 6 });
	return s;
}
const strike = (s: Shift) => { const e = body(f(s))!, was = e.health; hit(sim(s), e, 10); return was - e.health; };
/** The last pane she'd have to break in a bay goes. */
function smash(s: Shift, bay: number): void { const { id } = roof(s).now.bays[bay]!; f(s).growth.find((e) => e.id === id)!.health = 0; }
/** Nothing it does for a while. */
const calm = (s: Shift) => Object.assign(f(s).boss!, { doing: 'rests', left: 1e3, marks: [] });
/** Its bay's glass, onto it. */
function fell(s: Shift): void { calm(s); run(s, 0.1); smash(s, f(s).boss!.roost!.bay); run(s, 0.7); }

describe('waking it', () => {
	test('it sleeps for as long as she likes, and taking what\'s in there wakes it', () => {
		const s = there();
		stand(s, { x: f(s).boss!.x, y: bottom - 10 });
		run(s, 5);
		expect([f(s).boss!.wakes, nailed(f(s))]).toEqual([null, false]);
		stand(s, use('tool'));
		expect(s.takeTool()).toBe(TOOL);
		run(s, 0.1);
		expect([s.run.tools.includes(TOOL), f(s).boss!.wakes !== null]).toEqual([true, true]);
	});
	test('with it hers already, it wakes once she comes near', () => {
		const s = there([TOOL]);
		run(s, 3);
		expect(f(s).boss!.wakes).toBeNull();
		stand(s, { x: f(s).boss!.x - near / 2, y: bottom - 10 });
		run(s, 0.1);
		expect(f(s).boss!.wakes).not.toBeNull();
	});
	test('it nails up the way out while it does, a board to a beat, and there\'s nothing to hurt her', () => {
		const s = there(), was = s.run.health, seen = new Set<number>();
		stand(s, use('tool'));
		s.takeTool();
		for (let t = 0; !body(f(s)); t += 1 / 60) { s.step(STILL); seen.add(roof(s).now.nailed); expect(t).toBeLessThan(IT.wakes + 0.2); }
		expect([[...seen].sort(), s.run.health]).toEqual([Array.from({ length: NAILS + 1 }, (_, i) => i).filter((n) => seen.has(n)), was]);
		expect(roof(s).now.nailed).toBe(NAILS);
	});
});

describe('up in the roof', () => {
	test('nothing gets to it but the glass over it, and then it\'s down for a while', () => {
		const s = up();
		calm(s);
		expect(strike(s)).toBe(0);
		fell(s);
		expect([f(s).boss!.roost!.down, strike(s)]).toEqual([true, 10]);
		run(s, downs);
		expect([f(s).boss!.roost!.down, strike(s)]).toEqual([false, 0]);
	});
	test('glass from anywhere else does nothing to it, and nor does what it shakes loose', () => {
		const s = up(), { bay } = f(s).boss!.roost!;
		calm(s);
		run(s, 0.1);
		smash(s, bay ? bay - 1 : bay + 1);
		run(s, 2);
		roof(s).now.drops = roof(s).now.bays.map((_, i) => ({ bay: i, left: 0.2, of: 1 }));
		run(s, 0.5);
		expect([f(s).boss!.roost!.down, body(f(s))!.health]).toEqual([false, FULL]);
	});
	test.each(Object.keys(fightContent.weapons))('anywhere in its light, the %s breaks the glass over it', (weapon) => {
		for (const off of [-15, 15]) {
			const s = up([TOOL]);
			s.run.weapon = weapon;
			// What she'd get from walking about, every couple of seconds.
			calm(s);
			const { bay } = f(s).boss!.roost!, { x, y } = lightOf(f(s), roof(s).part, bay);
			for (let i = 0; i < 1200 && !f(s).boss!.roost!.down; i++) { calm(s); if (i % 150 === 0) Object.assign(f(s).player, { charge: 1, still: 0 }); stand(s, { x, y: y + off }); s.step(STILL); }
			expect(f(s).boss!.roost!.down).toBeTruthy();
		}
	});
	test('the first glass she breaks is over it: she\'s in its light when she takes the tool, and it stays there till then', () => {
		const s = there(), { x, y, reach } = use('tool');
		for (const off of [-reach / 2, 0, reach / 2]) expect(within({ x: x + off, y }, lightOf(f(s), roof(s).part, f(s).boss!.roost!.bay))).toBe(true);
		stand(s, use('tool'));
		s.takeTool();
		const was = f(s).boss!.roost!.bay;
		// Off in the corner, not shooting at anything.
		for (let i = 0; i < 60 * 30; i++) { stand(s, { x: 20, y: bottom - 4 }); s.run.health = s.run.full; s.step(STILL); expect(f(s).boss!.roost!.bay).toBe(was); }
	});
	test('it goes to another bay when it\'s back up, one that still has glass', () => {
		const s = up(), was = f(s).boss!.roost!.bay;
		fell(s);
		run(s, downs + 0.5);
		const { bay } = f(s).boss!.roost!;
		expect([bay === was, roof(s).now.bays[bay]!.left > 0]).toEqual([false, true]);
	});
	test('a pane she shoots out lands on her too, if she\'s still in its light', () => {
		const s = up(), bay = f(s).boss!.roost!.bay;
		calm(s);
		stand(s, lightOf(f(s), roof(s).part, bay));
		run(s, 0.1);
		const was = s.run.health;
		f(s).player.safe = 0;
		f(s).player.fire = 1e6;
		smash(s, bay);
		run(s, roof(s).part.falls + 0.2);
		expect(s.run.health).toBe(was - 1);
	});
});

describe('a board over her head', () => {
	/** With a board, and one thing on its way to her. */
	function under(mark: Record<string, unknown>) {
		const s = up(), here = roof(s), was = s.run.health;
		calm(s);
		here.now.board = here.part.wears;
		here.now.told = {};
		f(s).player.safe = 0;
		f(s).boss!.marks = [{ y: f(s).player.y, left: 0.3, of: 0.3, ...mark } as never];
		return { s, here, lost: () => was - s.run.health };
	}
	const ARM = { do: 'strike', x: 160, reach: 28 };
	test('stops an arm that comes down on her, and it wears the board like glass does', () => {
		const { s, here, lost } = under(ARM);
		run(s, 0.5, { ...STILL, holds: true });
		expect([lost(), here.now.board]).toEqual([0, here.part.wears - 1]);
		const down = under(ARM);
		run(down.s, 0.5);
		expect([down.lost(), down.here.now.board]).toEqual([1, down.here.part.wears]);
	});
	test('does nothing about one that comes along the floor', () => {
		const { s, here, lost } = under({ do: 'sweep', x: 0, deep: 30, speed: 300 });
		run(s, 1.2, { ...STILL, holds: true });
		expect([lost(), here.now.board]).toEqual([1, here.part.wears]);
	});
	test('she\'s told what it does the first time there\'s something for it to stop, held up or not, and not after it has', () => {
		for (const holds of [true, false]) {
			const { s, here } = under(ARM), hints = () => f(s).happened.filter((h) => h.type === 'hint' && h.says === here.part.tells![1]).length;
			s.step({ ...STILL, holds });
			expect([holds, hints()]).toEqual([holds, 1]);
			run(s, 0.5, { ...STILL, holds: true });
			f(s).boss!.marks = [{ ...ARM, y: f(s).player.y, left: 0.3, of: 0.3 } as never];
			s.step({ ...STILL, holds });
			expect(hints()).toBe(0);
		}
	});
	test('is still some use once the glass has all gone', () => {
		const { s, here } = under(ARM);
		for (const b of here.now.bays) Object.assign(b, { left: 0, id: null });
		run(s, 0.1, { ...STILL, holds: true });
		expect(here.now.board).toBe(here.part.wears);
	});
});

describe('the end of it', () => {
	/** As far on as its last stage. */
	const last = () => { const s = up(); fell(s); body(f(s))!.health = FULL * (IT.stages.at(-1)!.from - 0.01); for (let i = 0; i < 400 && !f(s).boss!.roost!.low; i++) { f(s).player.safe = 1; s.step(STILL); } return s; };
	test('the rest of the roof comes in, and it stays down from then on, still fighting', () => {
		const s = last();
		let marks = 0;
		for (let i = 0; i < 900; i++) { f(s).player.safe = 1; s.step(STILL); marks = Math.max(marks, f(s).boss!.marks.length); expect(f(s).boss!.roost!.down).toBe(true); }
		expect([roof(s).now.bays.every((b) => !b.left), marks > 0, strike(s)]).toEqual([true, true, 10]);
	});
	test('with no glass left it\'s the last stage, and the rest of the roof takes it down to where that starts', () => {
		const s = up();
		calm(s);
		f(s).growth = f(s).growth.filter((e) => e.id === f(s).boss!.id);
		for (const b of roof(s).now.bays) Object.assign(b, { left: 0, id: null });
		run(s, 1);
		expect([f(s).boss!.stage, f(s).boss!.roost!.low]).toEqual([IT.stages.length - 1, true]);
		expect(body(f(s))!.health / body(f(s))!.full).toBeCloseTo(IT.stages.at(-1)!.from, 1);
	});
	test('once it\'s dead the way out\'s open, there\'s something to take home, and it stays dead', () => {
		const s = last();
		body(f(s))!.health = 0.1;
		hit(sim(s), body(f(s))!, 10);
		for (let i = 0; i < 900 && s.run.phase === 'fight'; i++) s.step(STILL);
		while (s.run.phase === 'choose') s.choose(s.run.offers[0]!);
		run(s, 0.5);
		expect([nailed(f(s)), s.run.opened.includes(ID), s.run.tools.includes(TOOL)]).toEqual([false, true, true]);
		stand(s, use('take'));
		expect(s.near?.does).toBe('take');
		stand(s, use('up'));
		s.goUp();
		expect(f(s).room).not.toBe(ROOM);
		down(s);
		expect([f(s).room, f(s).boss ?? null, nailed(f(s))]).toEqual([ROOM, null, false]);
	});
});

describe('getting out', () => {
	test('she can pry the boards off whenever she likes, and it\'s all to do again when she\'s back', () => {
		const s = up(), out = use('up');
		stand(s, out);
		expect(s.near?.does).toBe('press');
		s.press();
		run(s, 0.1);
		expect([nailed(f(s)), s.near?.does]).toEqual([false, 'up']);
		s.goUp();
		expect(f(s).room).not.toBe(ROOM);
		down(s);
		expect([f(s).room, f(s).boss!.wakes, f(s).boss!.stage, s.run.tools.includes(TOOL), nailed(f(s))]).toEqual([ROOM, null, 0, true, false]);
	});
	test('there\'s nothing to take home or read while it\'s at it', () => {
		const s = up();
		for (const does of ['take', 'read']) { stand(s, use(does)); expect(s.near?.does).not.toBe(does); }
	});
});
