import { describe, expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { beaten, goIn, leaveRoom, toFind, turned } from '../src/rules/beyond.ts';
import { bossIn, bossMark, bossOf, stir } from '../src/rules/boss.ts';
import { hung } from '../src/rules/cabinet.ts';
import { hurt } from '../src/rules/hits.ts';
import { stillThere, yours } from '../src/rules/loan.ts';
import { Shift } from '../src/rules/shift.ts';
import type { Happened } from '../src/rules/state.ts';
import { ALL, goOn, hereOf, near, place } from './parts/there.ts';
import { did, f, light, RIVET, run, settle, start, STILL } from './rules.ts';
import { getOffAt } from '../src/play/trial.ts';

// What she takes that starts a fight is hers once she's won it, and it's back where it was if she doesn't.

const { rooms, beyond, tools, weapons } = fightContent, all = Object.keys(tools).filter((t) => !tools[t]!.hidden);
/** Every tool and weapon that's found, and where. */
const FOUND = [...Object.entries(tools).filter(([, t]) => t.from && !t.hidden).map(([id, t]) => ({ id, at: t.from!, does: 'tool' as const })), ...Object.entries(weapons).filter(([, w]) => w.from && !w.hidden).map(([id, w]) => ({ id, at: w.from!, does: 'swap' as const }))]
	.map((o) => ({ ...o, room: Object.keys(beyond[o.at]!.rooms).find((r) => rooms[r]!.uses?.some((u) => u.does === o.does))! }));
type It = typeof FOUND[number];
/** Whether the big one has to be dead before she can get to it: it's what has it, or it's past a way that only opens then. */
const kept = ({ at, room }: It): boolean => { const boss = bossIn(fightContent, at, room), behavior = boss && fightContent.enemies[boss.kind]!.behavior; return (behavior?.do === 'boss' && !behavior.roosts) || Object.values(beyond[at]!.rooms).some((ways) => Object.values(ways).some((d) => d.won && d.to === room)); };
/** Beside it, down from the lit station it's at, with a rivet gun and whatever tool she'd have brought. */
function by({ id, at, does, room }: It, brings = all.find((t) => t !== id)!): Shift {
	const s = start(RIVET, { ...near(at).from, seed: 3, tools: all.filter((t) => t !== id), tool: brings }, ALL);
	getOffAt(s, at, false);
	goOn(s);
	light(s);
	if (f(s).kind === 'beyond') { place(s, rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!.x, rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!.y); settle(s).goUp(); }
	s.run.phase = 'fight';
	place(s, rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!.x, rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!.y);
	s.goDown();
	if (kept({ id, at, does, room })) s.run.opened.push(at, bossMark(at, bossOf(fightContent, at)!));
	if (f(s).room !== room || kept({ id, at, does, room })) { leaveRoom(s.run, f(s)); goIn(s.content, s.run, room, null); }
	const u = rooms[room]!.uses!.find((o) => o.does === does)!;
	place(s, u.x, u.y);
	s.run.health = s.run.full = 1e4;
	return s;
}
const take = (s: Shift, { does }: It) => (does === 'tool' ? s.takeTool() : s.swap()?.id);
const has = (s: Shift, { id, does }: It) => (does === 'tool' ? s.run.tools : s.run.owns).includes(id);
/** Whether it's there to be found. */
const there = (s: Shift, { id, does }: It) => (does === 'tool' ? toFind(s.content, s.run) : hung(s.content, s.run)) === id;
const sim = (s: Shift) => ({ content: s.content, run: s.run, fight: f(s) });
/** Up the stairs from wherever she is. */
function up(s: Shift, { at }: It): string | undefined {
	const first = beyond[at]!.in, use = rooms[first]!.uses!.find((u) => u.does === 'up')!;
	leaveRoom(s.run, f(s));
	goIn(s.content, s.run, first, null);
	Object.assign(f(s), { growth: [], coming: [] });
	place(s, use.x, use.y);
	return settle(s).goUp();
}
function kill(s: Shift): void { Object.assign(f(s).player, { safe: 0 }); s.run.health = 0.1; hurt(sim(s), { x: 0, y: 0 }, 'crawler'); }
/** Everything that has to go before it's won, a step from gone. */
function nearly(s: Shift, it: It): void {
	const { at } = it, end = Object.keys(beyond[at]!.rooms).find((r) => rooms[r]!.fits === 'end')!;
	const pipes = hereOf(s, 'pipes');
	if (pipes) { pipes.now.left = 0; Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 }); return; }
	if (f(s).room !== end) { leaveRoom(s.run, f(s)); goIn(s.content, s.run, end, null); }
	if (f(s).boss) { if (f(s).boss!.wakes === null) stir(sim(s)); for (let i = 0; i < 900 && f(s).boss!.id === null; i++) s.step(STILL); }
	else expect(f(s).nests).toBeGreaterThan(0);
	f(s).coming = [];
}
const last = (s: Shift): void => { for (const e of f(s).growth) if (e.nest || e.id === f(s).boss?.id) e.health = 0; };
const said = (h: Happened[]) => h.filter((o) => o.type === 'hers').map((o) => ('id' in o ? o.id : ''));

const LENT = FOUND.filter((it) => { const s = by(it); expect(take(s, it), it.id).toBe(it.id); return !!s.run.loan; });
test('what starts a fight is only lent, and what she gets once one\'s over is hers there and then', () => {
	expect(LENT.map((o) => o.id).sort()).toEqual(['fire-hose', 'pry-bar', 'rubber-boots', 'track-hammer']);
	// The rest are kept by something that has to be dead before she can get to them.
	for (const it of FOUND.filter((o) => !LENT.includes(o))) expect(beaten(fightContent, by(it).run, it.at), it.id).toBe(true);
});

describe.each(LENT)('$id', (it) => {
	const taken = () => { const s = by(it), was = { weapon: s.run.weapon, tool: s.run.tool, tools: [...s.run.tools], owns: [...s.run.owns] }; expect(take(s, it)).toBe(it.id); s.step(STILL); return { s, was }; };
	const back = (s: Shift, was: object) => { expect(s.run).toMatchObject(was); expect([has(s, it), s.run.loan, s.run.got ?? []]).toEqual([false, undefined, []]); expect(there(s, it)).toBe(true); };
	test('she has the use of it straight away', () => {
		const { s } = taken();
		expect([has(s, it), it.does === 'tool' ? s.run.tool : s.run.weapon]).toEqual([true, it.id]);
	});
	test('if she goes down first it\'s back where it was, so is what she came with, and it\'s remembered', () => {
		const { s, was } = taken();
		kill(s);
		for (let i = 0; i < 900 && s.run.phase !== 'over'; i++) s.step(STILL);
		expect([s.run.end, s.run.still]).toEqual(['down', { id: it.id, at: it.at }]);
		back(s, was);
	});
	test('it\'s the same if she gives up', () => { const { s, was } = taken(); s.giveUp(); expect(s.run.still).toEqual({ id: it.id, at: it.at }); back(s, was); });
	test('it\'s the same if she goes back up, and she can take it again', () => {
		const { s, was } = taken();
		expect(up(s, it)).toBe(it.id);
		back(s, was);
		expect([f(s).kind, s.run.still, turned(sim(s))]).toEqual(['stop', undefined, false]);
		s.goDown();
		leaveRoom(s.run, f(s));
		goIn(s.content, s.run, it.room, null);
		const u = rooms[it.room]!.uses!.find((o) => o.does === it.does)!;
		place(s, u.x, u.y);
		expect(take(s, it)).toBe(it.id);
		expect(s.run.loan).toBeDefined();
	});
	test('closing the page in the middle leaves it there too', () => {
		const { s, was } = taken(), camp = JSON.parse(JSON.stringify(s.camp()));
		expect([camp.weapon, camp.hung, camp.got ?? []]).toEqual([was.weapon, undefined, []]);
		const again = Shift.wake(ALL, camp, { kind: 'day', lines: near(it.at).from.lines, lit: [it.at], owns: was.owns, tools: was.tools, tool: was.tool })!;
		back(again, was);
		// She still has it in the game that's going.
		expect(has(s, it)).toBe(true);
	});
	test('once she\'s won it\'s hers, and going down after doesn\'t change that', () => {
		const { s } = taken();
		nearly(s, it);
		last(s);
		const [mine] = [said(run(s, 0.2))];
		expect([mine, s.run.loan, has(s, it)]).toEqual([[it.id], undefined, true]);
		expect(it.does === 'tool' ? s.run.got : [it.id]).toContain(it.id);
		s.giveUp();
		expect([has(s, it), s.run.still]).toEqual([true, undefined]);
	});
	test('so it is if they both go down on the same frame, and not if she was down before', () => {
		const both = (after: number) => {
			const { s } = taken();
			nearly(s, it);
			if (it.id === 'fire-hose' && after) Object.assign(hereOf(s, 'pipes').now, { left: 1, next: 1e6 });
			f(s).player.safe = 0;
			kill(s);
			for (let i = 0; i < after; i++) s.step(STILL);
			if (it.id === 'fire-hose' && after) hereOf(s, 'pipes').now.left = 0;
			last(s);
			for (let i = 0; i < 900 && s.run.phase !== 'over'; i++) s.step(STILL);
			expect(s.run.end).toBe('down');
			return has(s, it);
		};
		expect([both(0), both(12)]).toEqual([true, false]);
	});
	test('somebody who has it already keeps it, whatever happens', () => {
		const s = start(RIVET, { ...near(it.at).from, seed: 3, lit: [it.at, near(it.at).from.home], tools: all, owns: it.does === 'swap' ? [it.id] : [] }, ALL);
		expect(has(s, it)).toBe(true);
		s.step(STILL);
		s.giveUp();
		expect([has(s, it), s.run.still]).toEqual([true, undefined]);
	});
});
test('hers hung up in the cabinet, she can swap back and forth in the fight and it\'s still only lent', () => {
	for (const it of LENT.filter((o) => o.does === 'swap')) {
		const s = by(it);
		s.swap();
		expect(s.swap()).toEqual({ id: RIVET, first: false });
		up(s, it);
		expect([s.run.weapon, s.run.owns.includes(it.id), s.run.beyond?.hung, there(s, it)]).toEqual([RIVET, false, undefined, true]);
	}
});
test('it says so in a line that reads right for one and for a pair', () => {
	const pair = Object.keys(tools).find((t) => tools[t]!.name.endsWith('s'))!, [one] = LENT.filter((o) => o.does === 'swap');
	expect([stillThere(fightContent, one!.id, 'Wellington'), yours(fightContent, one!.id)]).toEqual([expect.stringMatching(/^The .+'s still at Wellington$/), expect.stringMatching(/ is yours$/)]);
	expect([stillThere(fightContent, pair, 'Wood Island'), yours(fightContent, pair)]).toEqual([expect.stringMatching(/^The .+ are still at Wood Island$/), expect.stringMatching(/ are yours$/)]);
	expect(did([], 'hers')).toBe(0);
});
