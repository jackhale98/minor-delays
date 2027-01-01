import { expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { goIn, platformDoor } from '../src/rules/beyond.ts';
import { lockable } from '../src/rules/key.ts';
import { offered } from '../src/rules/parts.ts';
import { MEANS, type Shift } from '../src/rules/shift.ts';
import type { Sim } from '../src/rules/state.ts';
import { arrive, CRAWLER, hush, place } from './parts/there.ts';
import { f, light, put, run, settle } from './rules.ts';

// The way out of a room has the same button as everything else in there. It's always the last thing that button's for.

const LOCKS = Object.keys(fightContent.tools).find((id) => fightContent.tools[id]!.gives.locks)!;
/** There's no way in yet to one that's still being tried out. */
const open = Object.entries(fightContent.beyond).filter(([, b]) => !b.hidden);
const all = open.flatMap(([at, b]) => Object.keys(b.rooms).filter((room) => fightContent.rooms[room]!.uses?.some((u) => u.does === 'up')).map((room): [string, string] => [room, at]));
const sim = (s: Shift): Sim => ({ content: s.content, run: s.run, fight: f(s) }), leaving = (s: Shift): boolean => s.near?.does === 'up' || !!s.near?.out;
/** In that room, with the padlock on her and nothing else coming. */
function inside(room: string, at: string): Shift {
	const s = arrive(at, fightContent, { tools: Object.keys(fightContent.tools), tool: LOCKS, opened: [platformDoor(at)] });
	// Some are only open once the lights are on.
	if (!s.run.beyond) { light(s); const { x, y } = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!; place(s, x, y); s.goDown(); }
	if (f(s).room !== room) goIn(s.content, s.run, room, null);
	s.run.health = s.run.full = 1e6;
	return hush(s);
}

test('every place off a station has one', () => expect(new Set(all.map(([, at]) => at)).size).toBe(open.length));

test.each(all)('%s: wherever there\'s anything else to press, it isn\'t the way out that she\'s offered', (room, at) => {
	const s = inside(room, at), { uses = [], start } = fightContent.rooms[room]!, { top, bottom, width, does } = f(s), roof = does.find((h) => h.part.do === 'glazes'), up = uses.find((u) => u.does === 'up')!;
	let out = 0;
	// She's only just pressed something to get in here.
	if (start) { place(s, start.x, start.y); expect(leaving(s)).toBe(false); }
	// As she finds it, a while later with everything in there going, and with something in her hands if that's something she can have.
	for (const then of [0, 6, ...(roof ? [-1] : [])]) {
		if (then > 0) run(s, then, (t) => ({ x: Math.sin(t * 4), y: 0 }));
		if (then < 0) { f(s).boss = null; Object.assign(roof!.now!, { board: 3 }); }
		delete f(s).player.knocked;
		settle(s);
		for (let x = 6; x < width; x += 6) for (let y = top + 2; y < bottom; y += 6) {
			place(s, x, y);
			if (leaving(s)) out++;
			if (offered(sim(s)) || lockable(sim(s))) expect(leaving(s), `${x}, ${y}`).toBe(false);
		}
		for (const spot of uses) if (spot !== up) { place(s, spot.x, spot.y); expect(leaving(s), `${spot.x}, ${spot.y}`).toBe(false); }
		place(s, up.x, up.y);
		if (then >= 0) expect(leaving(s)).toBe(true);
	}
	expect(out).toBeGreaterThan(up.reach > 6 ? 0 : -1);
});

test.each(all)('%s: pressing again after something else never takes her out, and a moment later she can go', (room, at) => {
	const s = inside(room, at), up = fightContent.rooms[room]!.uses!.find((u) => u.does === 'up')!, back = () => place(s, up.x, up.y);
	// One a long way off, so it isn't over.
	const far = put(s, 'nest', up.x < f(s).width / 2 ? f(s).width - 20 : 20, f(s).top + 20, { nest: true, asleep: true });
	f(s).growth = [far];
	// Something to press right beside the way out.
	const e = put(s, 'nest', up.x + (up.x < f(s).width / 2 ? 24 : -24), Math.min(up.y + 4, f(s).bottom - 6), { nest: true });
	back();
	expect(s.near?.does).toBe('lock');
	expect(s.lock()).toBe(true);
	for (const gone of [false, true]) {
		// It can go from under her thumb by itself, too.
		if (gone) { delete f(s).key; Object.assign(e, { health: e.full }); back(); expect(s.near?.does).toBe('lock'); run(s, 0.1); }
		f(s).growth = [far];
		// Long enough for a second tap.
		for (let t = 0; t < 0.7; t += 0.1) { back(); expect([t, s.near]).toEqual([t, null]); s.goUp(); expect(f(s).room).toBe(room); run(s, 0.1); }
		run(s, MEANS);
		back();
		expect(s.near?.does).toBe('up');
		f(s).growth = [far, e];
	}
});

test.each(all)('%s: with anything left to fight the way out isn\'t filled in, and it\'s somewhere else, and once it\'s clear it is', (room, at) => {
	const s = inside(room, at), up = fightContent.rooms[room]!.uses!.find((u) => u.does === 'up')!, far = () => put(s, 'nest', up.x < f(s).width / 2 ? f(s).width - 20 : 20, f(s).top + 20, { nest: true, asleep: true });
	const early = (): boolean | undefined => { delete f(s).key; settle(s); place(s, up.x, up.y); expect(leaving(s)).toBe(true); return s.near!.early; };
	// Another that isn't a nest, and whatever's still on its way.
	for (const left of [() => { f(s).growth = [far()]; }, () => { f(s).growth = [put(s, CRAWLER, far().x, f(s).top + 20, { asleep: true })]; }, () => { Object.assign(f(s), { growth: [], coming: [{ kind: CRAWLER, x: 20, y: f(s).bottom - 6, left: 99 }] }); }]) {
		Object.assign(f(s), { nests: 0, coming: [], boss: null });
		left();
		expect(early()).toBe(true);
	}
	Object.assign(f(s), { nests: 0, coming: [], growth: [], boss: null });
	expect(early()).toBeUndefined();
});

test('everything else is where it always is, whatever\'s left', () => {
	let some = 0;
	for (const [room, at] of all) {
		const s = inside(room, at);
		for (const u of fightContent.rooms[room]!.uses!) { settle(s); place(s, u.x, u.y); if (s.near && !leaving(s)) { some++; expect(s.near.early, `${room}, ${u.does}`).toBeUndefined(); } }
	}
	expect(some).toBeGreaterThan(0);
});
