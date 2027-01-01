import { describe, expect, test } from 'vitest';
import { Bot } from '../src/bots/bot.ts';
import { getOffAt } from '../src/play/trial.ts';
import { explore } from '../src/bots/explorer.ts';
import { checkBeyond } from '../src/content/beyond.ts';
import { fightContent, lines } from '../src/content/index.ts';
import { beaten, beyondAt, burnt, grown, passable, platformDoor, spot, turned, waysFrom } from '../src/rules/beyond.ts';
import { body, worth } from '../src/rules/boss.ts';
import type { Beyond, Door, FightContent, Way } from '../src/rules/content.ts';
import { kept } from '../src/rules/finds.ts';
import { dashes, STEP } from '../src/rules/fight.ts';
import { placeAt } from '../src/rules/track.ts';
import { gift, hurt } from '../src/rules/hits.ts';
import { lay, OTHER, reach } from '../src/rules/layout.ts';
import { Shift } from '../src/rules/shift.ts';
import { unseen } from '../src/rules/surroundings.ts';
import type { Input } from '../src/rules/state.ts';
import { near } from './parts/there.ts';
import { board, did, f, line, LINES, places, put, RIVET, run, settle, start, stations, STILL, thing } from './rules.ts';

const all = Object.entries(fightContent.beyond).filter(([, b]) => !b.lights), ids = [...lines.values()].flatMap((l) => l.line.stations.map((s) => s.id)), { every, wakes } = fightContent.shifts.beyond;
/** Every tool that can be had so far, and the one among them that keeps her feet dry. */
const had = Object.keys(fightContent.tools).filter((id) => fightContent.tools[id]!.from), BOOTS = had.find((id) => fightContent.tools[id]!.gives.boots)!;
/** The ones made from a recipe. The rest are laid out by hand. */
const dealt = all.filter(([, place]) => place.recipe);
const [ID, PLACE] = dealt[0]!, END = Object.keys(PLACE.rooms).find((r) => fightContent.rooms[r]!.fits === 'end')!;
const PUSH: Record<Way, Input> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, back: { x: 0, y: -1 }, front: { x: 0, y: 1 } };
const ways = (room: string, place: Beyond = PLACE) => Object.entries(place.rooms[room]!) as [Way, Door][];

/** On the platform above, with the lights on. */
const above = (tools: string[] = [], more: Partial<Parameters<typeof start>[1]> = {}, id = ID) => start(RIVET, { home: id, lit: [id], tools, tool: tools[0] ?? null, ...more });
/** Down in one of its rooms, with nothing growing. She's put by the way in and walks through from the room before, so it's set up as it would be. */
function below(tools: string[] = [], room?: string, more: Partial<Parameters<typeof start>[1]> = {}, id = ID, c = fightContent): Shift {
	// One on another line is reached from that line's own stations.
	const { from } = near(id), s = Shift.wake(c, stations.includes(id) ? camp(id) : camp(id, { at: { line: from.line, station: id, platform: 'both' }, home: from.home, been: [from.home, id] }), { kind: 'day', lines: stations.includes(id) ? LINES : from.lines, lit: [id], tools, tool: tools[0] ?? null, ...more })!, down = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
	Object.assign(f(s).player, { x: down.x, y: down.y + 8 });
	s.goDown();
	calm(s);
	if (room) to(s, room);
	return s;
}
const camp = (at: string, more = {}) => ({ version: 2, seed: 3, ids: 1, weapon: RIVET, powers: {}, health: 5, full: 5, stops: 1, killed: 0, paid: 0, found: [], carrying: [], skips: 1, log: {}, at: { line: line.id, station: at, platform: 'both' }, home: stations.find((x) => x !== at)!, been: [stations.find((x) => x !== at)!, at], cleared: [], ...more }) as never;
const calm = (s: Shift) => Object.assign(f(s), { growth: [], coming: [], nests: 0, nextWave: 1e6 });
/** Burns out the nests, and then whatever that wakes. */
function burn(s: Shift): void {
	const end = { health: 0.1, rust: 1, rusting: 1 };
	for (const e of f(s).growth) if (e.nest) Object.assign(e, end);
	for (let i = 0, up = false; i < 600 && !beaten(fightContent, s.run); i++) { s.run.health = 2; f(s).player.safe = 1; s.step(STILL); if (!up && body(f(s))) { up = true; Object.assign(body(f(s))!, end); } }
}
/** Walks out one way, from right by it. */
function out(s: Shift, way: Way): void {
	const at = spot({ content: fightContent, fight: f(s) }, way), was = f(s).room, away = { left: [44, 0], right: [-44, 0], back: [0, 24], front: [0, -24] }[way];
	Object.assign(f(s).player, { x: at.x + away[0]!, y: at.y + away[1]! });
	for (let i = 0; i < 240 && f(s).room === was && s.run.phase === 'fight'; i++) s.step(PUSH[way]);
}
/** Goes to a room the way anyone would, through every door on the way. */
function to(s: Shift, room: string): void {
	const from = new Map<string, Way[]>([[f(s).room, []]]);
	for (const [r, path] of from) for (const [way, d] of Object.entries(waysFrom({ content: fightContent, run: s.run }, r)) as [Way, Door][]) if (d.to && !from.has(d.to) && (passable({ content: fightContent, run: s.run, fight: { ...f(s), room: r } }, d) || (!d.barred && fightContent.barriers[d.by!]!.door && fightContent.barriers[d.by!]!.needs.every((n) => s.run.tools.includes(n))))) from.set(d.to, [...path, way]);
	for (const way of from.get(room) ?? []) { calm(s); if (!passable({ content: fightContent, run: s.run, fight: f(s) }, waysFrom({ content: fightContent, run: s.run }, f(s).room)[way]!)) { const at = spot({ content: fightContent, fight: f(s) }, way); Object.assign(f(s).player, { x: at.x, y: at.y + (way === 'back' ? 16 : -16) }); s.open(); } out(s, way); }
	calm(s);
}

describe('how a place is put together', () => {
	test.each(dealt)('%s is what its recipe makes, whatever order the rooms come in and whatever is added later', (_, { recipe, in: way, rooms }) => {
		const made = { in: way, rooms }, used = Object.keys(rooms), back = Object.fromEntries(Object.entries(fightContent.rooms).reverse());
		expect(lay(recipe!, fightContent.rooms)).toEqual(made);
		expect(lay(recipe!, back)).toEqual(made);
		// A room nobody picks changes nothing.
		expect(lay(recipe!, { ...fightContent.rooms, zzz: { ...fightContent.rooms[used[0]!]!, theme: 'another' } })).toEqual(made);
	});
	test('another station would get another one, and each can be walked end to end', () => {
		const made = Array.from({ length: 40 }, (_, i) => lay({ ...PLACE.recipe!, seed: `place-${i}` }, fightContent.rooms));
		expect(new Set(made.map((m) => JSON.stringify(m))).size).toBeGreaterThan(30);
		for (const m of made) {
			expect(reach({ ...PLACE, ...m }, fightContent.barriers, had).size).toBe(Object.keys(m.rooms).length);
			for (const [id, doors] of Object.entries(m.rooms)) for (const [way, d] of Object.entries(doors) as [Way, Door][]) if (d.to) expect(m.rooms[d.to]![OTHER[way]]?.to).toBe(id);
		}
	});
});

describe('getting about', () => {
	test.each(dealt)('%s has 6 to 8 rooms, all of them reached with the right tools, and one or two without', (_, place) => {
		const n = Object.keys(place.rooms).length, dry = reach(place, fightContent.barriers, []).size;
		expect(n).toBeGreaterThanOrEqual(6);
		expect(n).toBeLessThanOrEqual(8);
		expect(reach(place, fightContent.barriers, had).size).toBe(n);
		expect(dry).toBeGreaterThanOrEqual(1);
		expect(dry).toBeLessThanOrEqual(2);
	});
	test('one door needs a tool nobody can have yet, and it\'s in plain sight', () => {
		const shut = Object.keys(PLACE.rooms).flatMap((r) => ways(r).filter(([, d]) => !d.to).map(([way, d]) => [r, way, d] as const));
		expect(shut).toHaveLength(1);
		const [room, way, door] = shut[0]!, barrier = fightContent.barriers[door.by!]!;
		expect(barrier.needs).toContain(BOOTS);
		expect(barrier.needs.some((id) => !had.includes(id))).toBe(true);
		const s = below(had, room);
		expect(f(s).room).toBe(room);
		expect(f(s).things.filter((t) => t.kind === barrier.door)).toHaveLength(1);
		out(s, way);
		expect(f(s).room).toBe(room);
		expect(s.near?.does).not.toBe('open');
	});
	describe('up on a line', () => {
		const [at, room, by] = all.flatMap(([id, place]) => Object.keys(place.rooms).flatMap((r) => ways(r, place).flatMap(([way, d]) => (way === 'back' && d.to && fightContent.barriers[d.by ?? '']?.climbs ? [[id, r, d.by!] as const] : []))))[0]!, { needs, climbs } = fightContent.barriers[by]!, { back, top } = fightContent.rooms[room]!;
		const there = (tools: string[]) => { const s = below(tools, room, {}, at); Object.assign(f(s).player, { x: back! - 6, y: top + 20 }); return s; };
		test('she throws it, it catches, and then it takes her up, with nothing to hurt her on the way', () => {
			const s = there([...needs]), all = [];
			for (let i = 0; i < 120 && !f(s).over; i++) { s.step(PUSH.back); all.push(...f(s).happened); }
			const from = f(s).player.y;
			expect([f(s).room, f(s).over]).toEqual([room, 'through']);
			run(s, climbs!.takes * 0.4);
			expect([f(s).room, f(s).player.y]).toEqual([room, from]);
			hurt({ content: s.content, run: s.run, fight: f(s) }, { x: 0, y: 0 }, 'crawler');
			run(s, climbs!.takes * 0.5);
			expect([f(s).room, Math.round(f(s).player.x), f(s).player.y < top - 10, s.run.health]).toEqual([room, back, true, 5]);
			run(s, climbs!.takes * 0.1 + 0.1);
			expect(f(s).room).toBe(waysFrom({ content: fightContent, run: s.run }, room).back!.to);
			expect(f(s).player.y).toBeLessThan(f(s).bottom);
			expect(f(s).climbs).toBeUndefined();
			all.push(...f(s).happened);
			expect(all.filter((h) => h.type === 'sound' && h.sound === climbs!.sound)).toHaveLength(1);
		});
		test('and without what it takes she stays where she is', () => {
			const s = there(had.filter((id) => !needs.includes(id)));
			run(s, 1, PUSH.back);
			expect([f(s).room, f(s).over, f(s).climbs]).toEqual([room, null, undefined]);
		});
	});
	test('every way through goes both ways, and she comes out where she\'d expect', () => {
		for (const room of Object.keys(PLACE.rooms)) for (const [way, door] of ways(room)) if (door.to && !door.barred && !fightContent.barriers[door.by ?? '']?.door) {
			const s = below(had, room);
			expect(f(s).room, room).toBe(room);
			out(s, way);
			expect(f(s).room, `${room} ${way}`).toBe(door.to);
			const p = f(s).player, at = spot({ content: fightContent, fight: f(s) }, OTHER[way]);
			expect(Math.hypot(at.x - p.x, way === 'left' || way === 'right' ? 0 : at.y - p.y), `${room} ${way}`).toBeLessThan(30);
			calm(s);
			// She isn't sent straight back by the way she was already going.
			run(s, 0.5, PUSH[way]);
			expect(f(s).room).toBe(door.to);
			out(s, OTHER[way]);
			expect(f(s).room).toBe(room);
		}
	});
	test('pushing at the wall right beside a doorway takes her through it, and walking past doesn\'t', () => {
		let tried = 0;
		for (const [id, place] of all) for (const room of Object.keys(place.rooms)) {
			const s = below(had, room, {}, id);
			if (f(s).room !== room) continue;
			for (const [way, d] of Object.entries(waysFrom({ content: fightContent, run: s.run }, room)) as [Way, Door][]) {
				if ((way !== 'back' && way !== 'front') || !d.to || !passable({ content: fightContent, run: s.run, fight: f(s) }, d)) continue;
				const at = spot({ content: fightContent, fight: f(s) }, way), y = at.y + (way === 'back' ? 6 : -4), down = way === 'back' ? -1 : 1;
				for (const off of [-20, 20]) for (const [x, push, goes] of [[off, { x: 0, y: down }, true], [off * 2, { x: 0, y: down }, false], [off, { x: Math.sign(off) * 0.7, y: down * 0.7 }, false], [-off * 2, { x: Math.sign(off) * 0.95, y: down * 0.3 }, false]] as const) {
					const here = structuredClone(s.run);
					// Nothing else in the room is what this is about.
					Object.assign(f(s), { things: f(s).things.filter((t) => !fightContent.things[t.kind]!.solid || t.box), over: null });
					Object.assign(f(s).player, { x: at.x + x, y });
					for (let i = 0; i < 40 && f(s).room === room && !f(s).over; i++) s.step(push);
					// Up a line, she's on her way for a while before she's there.
					expect(f(s).room !== room || f(s).over === 'through', `${id} ${room} ${way} ${x}`).toBe(goes);
					Object.assign(s.run, here);
					tried++;
				}
			}
		}
		expect(tried).toBeGreaterThan(40);
	});
	test('without the boots, deep water stops her at the edge, however she goes at it', () => {
		const [way] = ways(PLACE.in).find(([, d]) => d.by && fightContent.barriers[d.by]!.fills)!, dry = below(), wet = below(had);
		const at = spot({ content: fightContent, fight: f(dry) }, way), { reach: deep } = fightContent.barriers[ways(PLACE.in).find(([w]) => w === way)![1].by!]!.fills!;
		Object.assign(f(dry).player, { x: at.x + (way === 'left' ? 90 : -90), y: at.y });
		const said = run(dry, 4, (t) => ({ ...PUSH[way], dash: t % 1 < 0.02 }));
		expect(f(dry).room).toBe(PLACE.in);
		expect(Math.abs(f(dry).player.x - at.x)).toBeGreaterThanOrEqual(deep);
		// It says so, and doesn't go on about it.
		expect(did(said, 'shut')).toBeGreaterThan(0);
		expect(did(said, 'shut')).toBeLessThan(3);
		out(wet, way);
		expect(f(wet).room).toBe(ways(PLACE.in).find(([w]) => w === way)![1].to);
	});
	test('she\'s put back at the edge if she ever ends up in it without them', () => {
		const [way] = ways(PLACE.in).find(([, d]) => d.by && fightContent.barriers[d.by]!.fills)!, s = below(), x = way === 'left' ? 4 : f(s).width - 4;
		Object.assign(f(s).player, { x, y: 120 });
		run(s, 0.1, { x: 0, y: 1 });
		expect(Math.abs(f(s).player.x - x)).toBeGreaterThan(40);
	});
	test('the way behind the way in opens from the far side only, and then for good', () => {
		const [way, door] = ways(PLACE.in).find(([, d]) => d.barred)!, s = below(had), behind = OTHER[way];
		out(s, way);
		expect([f(s).room, s.near?.does === 'open']).toEqual([PLACE.in, false]);
		to(s, door.to!);
		const at = spot({ content: fightContent, fight: f(s) }, behind);
		Object.assign(f(s).player, { x: at.x, y: at.y - 14 });
		expect(s.near?.does).toBe('open');
		s.open();
		// It's told once, in the step after, or nobody would ever hear of it.
		const told = () => { s.step({ x: 0, y: 0 }); return did(f(s).happened, 'open'); };
		expect([told(), told()]).toEqual([1, 0]);
		expect(s.run.opened).toHaveLength(1);
		out(s, behind);
		expect(f(s).room).toBe(PLACE.in);
		// Another day, without the boots, it's still open.
		const later = below([], undefined, { opened: [...s.run.opened] });
		expect(f(later).things.some((t) => t.kind === fightContent.barriers[door.by!]!.door)).toBe(false);
		out(later, way);
		expect(f(later).room).toBe(door.to);
	});
});

describe('the boots', () => {
	const home = (lit: string[], tools: string[] = []) => start(RIVET, { lights: true, home: stations.find((x) => x !== ID)!, lit, tools });
	const { from: FROM, thing: KIND } = fightContent.tools[BOOTS]! as { from: string; thing: string };
	/** In the room they're in, right by them. */
	const beside = (tools: string[] = [], c = fightContent) => { const room = Object.keys(c.beyond[FROM]!.rooms).find((r) => c.rooms[r]!.uses?.some((u) => u.does === 'tool'))!, s = below(tools, room, {}, FROM, c), use = c.rooms[room]!.uses!.find((u) => u.does === 'tool')!; Object.assign(f(s).player, { x: use.x, y: use.y + 6 }); return s; };
	const there = (s: Shift) => [s.near?.does, f(s).things.some((t) => t.kind === KIND)];
	test('they\'re at another station than the deep water, and she only finds them once', () => {
		expect(FROM).not.toBe(ID);
		const s = beside();
		expect(there(s)).toEqual(['tool', true]);
		expect(s.takeTool()).toBe(BOOTS);
		expect(s.run).toMatchObject({ tools: [BOOTS], tool: BOOTS });
		expect([...there(s), s.takeTool()]).toEqual([undefined, false, null]);
		expect(there(beside([BOOTS]))).toEqual([undefined, false]);
	});
	test('they\'re nowhere else, and nobody hands them to her at home', () => {
		for (const id of stations.filter((x) => x !== FROM)) expect(f(above([], {}, id)).things.some((t) => t.kind === KIND), id).toBe(false);
		const s = home(stations);
		expect([s.run.tools, f(s).things.some((t) => t.kind === KIND)]).toEqual([[], false]);
	});
	test('they keep her safe where they open the way, whichever tool she brought, and only if she has them', () => {
		const other = Object.keys(fightContent.tools).find((id) => id !== BOOTS)!, dry = (s: Shift) => gift({ run: s.run, content: fightContent }, 'boots');
		expect(dry(below([other, BOOTS]))).toBe(1);
		expect(dry(below([BOOTS, other]))).toBe(1);
		expect(dry(below([other]))).toBe(0);
		expect(dry(above([other, BOOTS]))).toBe(0);
	});
	test('a retired one doesn\'t turn up, and whoever has it keeps it', () => {
		const c = structuredClone(fightContent);
		c.tools[BOOTS]!.hidden = true;
		const s = beside([], c);
		expect([...there(s), s.takeTool()]).toEqual([undefined, false, null]);
		expect(beside([BOOTS], c).run.tools).toEqual([BOOTS]);
	});
	test('with somewhere to go below, a tool\'s down there, and picking it up wakes whatever\'s asleep', () => {
		const c = structuredClone(fightContent), room = [...reach(PLACE, c.barriers, [])].find((r) => r !== PLACE.in)!, tool = Object.keys(c.tools).find((id) => id !== BOOTS)!;
		Object.assign(c.tools[tool]!, { from: ID, thing: KIND });
		c.rooms[room]!.uses = [...(c.rooms[room]!.uses ?? []), { does: 'tool', x: 60, y: 112, reach: 24 }];
		const up = Shift.wake(c, camp(ID), { kind: 'day', lines: LINES, lit: [ID], tools: [], tool: null })!;
		expect([f(up).things.some((t) => t.kind === KIND), up.hides]).toEqual([false, true]);
		const s = below([], room, {}, ID, c);
		Object.assign(f(s).player, { x: 60, y: 118 });
		expect(there(s)).toEqual(['tool', true]);
		for (const x of [140, 260]) put(s, 'crawler', x, 130, { asleep: true, stun: 0 });
		expect(s.takeTool()).toBe(tool);
		expect(f(s).growth.map((e) => e.asleep)).toEqual([false, false]);
		expect(run(s, 1 / 60).filter((h) => h.type === 'wake')).toHaveLength(2);
	});
	test('nothing touches her for half a second after she picks one up, however close it is', () => {
		const biting = (take: boolean) => {
			const c = structuredClone(fightContent), room = [...reach(PLACE, c.barriers, [])].find((r) => r !== PLACE.in)!;
			Object.assign(c.tools[Object.keys(c.tools).find((id) => id !== BOOTS)!]!, { from: ID, thing: KIND });
			c.rooms[room]!.uses = [...(c.rooms[room]!.uses ?? []), { does: 'tool', x: 150, y: 112, reach: 24 }];
			const s = below([], room, {}, ID, c), p = f(s).player;
			Object.assign(p, { x: 150, y: 130, safe: 0 });
			for (const x of [147, 153]) put(s, 'crawler', x, 131, { asleep: true, stun: 0 });
			if (take) expect(s.takeTool()).not.toBeNull(); else for (const e of f(s).growth) e.asleep = false;
			const full = s.run.health;
			for (let t = 0; t < 3; t += STEP) { s.step(STILL); if (s.run.health < full) return t; }
			return Infinity;
		};
		expect(biting(false)).toBeLessThan(0.5);
		expect(biting(true)).toBeGreaterThan(0.5);
		expect(biting(true)).toBeLessThan(3);
	});
	test('one that\'s found where it\'s needed is refused, and so is one with nowhere to be', () => {
		const wrong = (change: (c: FightContent) => void) => { const c = structuredClone(fightContent); change(c); return checkBeyond(c, [...lines.values()].flatMap(({ line }) => line.stations.map((s) => s.id))).join('\n'); }, use = { does: 'tool' as const, x: 60, y: 112, reach: 24 }, room = [...reach(PLACE, fightContent.barriers, [])].find((r) => r !== PLACE.in)!;
		const at = (c: FightContent, r: string) => { c.rooms[r]!.uses = [...(c.rooms[r]!.uses ?? []), use]; };
		expect(wrong(() => {})).toBe('');
		expect(wrong((c) => { c.tools[BOOTS]!.from = ID; at(c, room); })).toContain('is found here, so nothing here can need it');
		expect(wrong((c) => { c.tools[BOOTS]!.from = ID; })).toContain('exactly one of its rooms needs a "tool" spot, and 0 have one');
		expect(wrong((c) => { Object.assign(c.tools[Object.keys(c.tools).find((id) => id !== BOOTS)!]!, { from: FROM, thing: KIND }); })).toContain('only room for one');
		expect(wrong((c) => { delete c.things[KIND]!.solid; })).toContain(`things/${KIND} has to be "solid"`);
	});
	test('she brings one, picked at home, and it only counts if she has it', () => {
		const here = stations.find((x) => x !== ID)!, s = home([here], [BOOTS]);
		expect(s.run.tool).toBeNull();
		s.getReady({ tool: 'nothing-like-it' });
		expect(s.run.tool).toBeNull();
		s.getReady({ tool: BOOTS });
		expect(s.run.tool).toBe(BOOTS);
		expect(start(RIVET, { tools: [], tool: BOOTS }).run.tool).toBeNull();
	});
	test('live water charges her when she has them, and hurts her when she doesn\'t', () => {
		const wet = Object.keys(fightContent.things).find((id) => fightContent.things[id]!.wet && Object.values(fightContent.barriers).every((b) => b.fills?.thing !== id))!;
		const after = (tools: string[]) => {
			const s = below(tools);
			f(s).things = [];
			thing(s, wet, f(s).player.x, f(s).player.y, 30);
			Object.assign(f(s).player, { charge: 0, safe: 0 });
			f(s).things[0]!.live = 0.05;
			run(s, 0.4, { x: 0.01, y: 0 });
			return [s.run.health < s.run.full, f(s).player.charge > 0.1];
		};
		expect(after([BOOTS])).toEqual([false, true]);
		expect(after([])[0]).toBe(true);
	});
	test('deep water counts as water, and carries a current from end to end', () => {
		const [way] = ways(PLACE.in).find(([, d]) => d.by && fightContent.barriers[d.by]!.fills)!, s = below([BOOTS]), deep = f(s).things.find((t) => t.fills)!;
		Object.assign(f(s).player, { x: way === 'left' ? 20 : f(s).width - 30, y: f(s).bottom - 8, safe: 0 });
		run(s, 0.1, { x: 0.01, y: 0 });
		expect(f(s).player.charge).toBeLessThan(0.1);
		deep.live = 0.05;
		run(s, 0.3, { x: 0.01, y: 0 });
		expect(f(s).player.charge).toBeGreaterThan(0.5);
	});
});

describe('while she\'s down there', () => {
	/** A room with a few things asleep in it, well away from her. */
	const asleep = (seconds = 0) => { const s = below(had); for (let i = 0; i < 4; i++) put(s, 'crawler', f(s).width - 210 + i * 50, f(s).bottom - 10, { asleep: true, stun: 0 }); s.run.beyond!.seconds = seconds; return s; };
	test('the growth is asleep when she comes down, and wakes one at a time the longer she stays', () => {
		const s = asleep();
		f(s).nextWave = every;
		run(s, every - 1);
		expect(f(s).growth.filter((e) => !e.asleep)).toHaveLength(0);
		run(s, 1.5);
		expect(f(s).growth.filter((e) => !e.asleep)).toHaveLength(1);
	});
	test('past four minutes, more keeps coming, and everything is awake in rooms she hasn\'t seen', () => {
		const s = below(had);
		s.run.beyond!.seconds = wakes + 1;
		f(s).nextWave = 0.1;
		expect(did(run(s, 2.5), 'spawn')).toBeGreaterThan(0);
		const [way] = ways(PLACE.in).find(([, d]) => d.to && !d.by)!;
		calm(s);
		out(s, way);
		expect(f(s).growth.length).toBeGreaterThan(0);
		expect(f(s).growth.every((e) => !e.asleep)).toBe(true);
	});
	test('a train going over wakes the whole room', () => {
		const s = asleep();
		s.step({ ...STILL, overhead: true });
		expect(did(f(s).happened, 'overhead')).toBe(1);
		expect(f(s).growth.some((e) => e.asleep)).toBe(false);
	});
	test('a room stays as she left it, and so does what she picked up', () => {
		const room = Object.keys(PLACE.rooms).find((r) => fightContent.rooms[r]!.lying?.some((l) => !l.heals) && ways(r).some(([, d]) => d.to && !d.by))!, s = below(had, room), [way] = ways(room).find(([, d]) => d.to && !d.by)!, { x, y } = fightContent.rooms[room]!.lying!.find((l) => !l.heals)!;
		put(s, 'crawler', 60, 150, { asleep: true, health: 2, full: 3 });
		Object.assign(f(s).player, { x, y });
		expect(did(run(s, 0.1), 'found')).toBe(1);
		expect(s.run.found).toHaveLength(1);
		const things = f(s).things.length;
		out(s, way);
		calm(s);
		out(s, OTHER[way]);
		expect(f(s).room).toBe(room);
		expect(f(s).growth).toMatchObject([{ kind: 'crawler', health: 2, asleep: true }]);
		expect(f(s).things).toHaveLength(things);
		Object.assign(f(s).player, { x, y });
		run(s, 0.1);
		expect(s.run.found).toHaveLength(1);
	});
});

describe('the end of it', () => {
	const [last] = ways(END).filter(([, d]) => d.to && !fightContent.barriers[d.by ?? '']?.door)[0]!;
	const arrive = () => { const before = PLACE.rooms[END]![last]!.to!, s = below(had, before); out(s, OTHER[last]); return s; };
	test('clearing it pays once: powers to pick, things to carry, a skip and full health', () => {
		const s = arrive(), pays = worth(fightContent, ID), had_ = s.run.found.length, { skips } = s.run;
		expect([f(s).room, f(s).nests > 0, beaten(fightContent, s.run)]).toEqual([END, true, false]);
		burn(s);
		expect([beaten(fightContent, s.run), s.run.health, s.run.found.length - had_, s.run.skips - skips]).toEqual([true, s.run.full, pays.finds + pays.also.length, pays.skips]);
		run(s, 4);
		for (let i = 0; i < pays.powers; i++) { expect(s.run).toMatchObject({ phase: 'choose', from: 'beyond' }); s.choose(s.run.offers[0]!); }
		expect(s.run.phase).toBe('fight');
		expect(Object.values(s.run.powers).reduce((a, b) => a + b, 0)).toBe(pays.powers);
		// It stays dead, and paid for, however long she hangs about.
		const { found, opened } = structuredClone({ found: s.run.found, opened: s.run.opened });
		run(s, 5);
		expect([s.run.phase, s.run.found, s.run.opened]).toEqual(['fight', found, opened]);
		// Nothing's there the next time, on this trip or any other.
		const later = below(had, END, { opened: [...s.run.opened] });
		expect(f(later).nests).toBe(0);
		run(later, every * 2);
		expect([f(later).growth.length, later.run.phase, later.run.found.length]).toEqual([0, 'fight', 0]);
	});
	test('closing the page before she\'s picked doesn\'t cost her the powers', () => {
		const s = arrive();
		burn(s);
		const again = Shift.wake(fightContent, JSON.parse(JSON.stringify(s.camp())), { kind: 'day', lines: LINES, lit: [ID], tools: had, tool: BOOTS, opened: [...s.run.opened] })!;
		expect(again.run).toMatchObject({ phase: 'choose', from: 'beyond', more: worth(fightContent, ID).powers });
		for (let i = 0; i < worth(fightContent, ID).powers; i++) again.choose(again.run.offers[0]!);
		expect([again.run.phase, f(again).kind]).toEqual(['fight', 'stop']);
	});
});

// Orient Heights has a whole building at the end of its platform. Stairs going down off one are walled the same way.
describe('a way in that\'s a building', () => {
	const AT = 'place-orhte', { box } = fightContent.beyond[AT]!, [left, , right, foot] = box!, down = (s: Shift) => fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
	const inside = ({ x, y }: { x: number; y: number }, by = 1) => x > left + by && x < right - by && y < foot - by;
	/** On its platform, in the dark or once it's lit. */
	const there = (lit: string[]) => { const s = start(RIVET, { home: ids[0]!, lit: [ids[0]!, ...lit], seed: 3 }, fightContent); getOffAt(s, AT); return s; };
	test.each([['in the dark', []], ['with the lights on', [AT]]])('nobody walks into its wall, %s, and she can go in at the door', (_, lit) => {
		const s = there(lit);
		for (let x = left - 20; x <= right - 10; x += 10) for (const way of [{ x: 0, y: -1 }, { x: 0.7, y: -0.7 }, { x: -0.7, y: -0.7 }]) {
			Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 });
			Object.assign(f(s).player, { x, y: foot + 14, safe: 1e6 });
			run(s, 0.8, () => { expect(inside(f(s).player), `${x}`).toBe(false); return way; });
		}
		Object.assign(f(s), { growth: [], coming: [] });
		Object.assign(f(s).player, { x: down(s).x, y: foot + 6 });
		expect(s.near?.does).toBe('down');
	});
	test('whoever\'s holding the door is in front of it, and everything else can come round the corner', () => {
		const s = there([]);
		for (const e of f(s).growth) expect(inside(e, -fightContent.enemies[e.kind]!.size / 2), e.kind).toBe(false);
		expect(f(s).growth.some((e) => Math.abs(e.x - down(s).x) < 10 && e.y < foot + 12)).toBe(true);
		for (const kind of ['crawler', 'small-fry', 'eel']) for (const [from, to] of [[{ x: left - 8, y: 90 }, { x: right - 24, y: foot + 8 }], [{ x: right - 20, y: foot + 10 }, { x: left - 14, y: 78 }]] as const) {
			const t = there([]); Object.assign(f(t), { growth: [], coming: [], nextWave: 1e6 });
			t.run.health = t.run.full = 1e6;
			const e = put(t, kind, from.x, from.y, { stun: 0, timer: 0.1, health: 1e6, full: 1e6 });
			let near = Infinity;
			for (let i = 0; i < 60 * 10 && near > 24; i++) { Object.assign(f(t).player, to); f(t).coming = []; t.step(STILL); expect(inside(e)).toBe(false); near = Math.min(near, Math.hypot(e.x - to.x, e.y - to.y)); }
			expect(near, kind).toBeLessThanOrEqual(24);
		}
	});
	test('waking up beside it is on the floor', () => { const s = Shift.wake(fightContent, camp(AT), { kind: 'day', lines: LINES, lit: [AT] })!; expect(inside(f(s).player)).toBe(false); });
});

describe('stairs going down off a platform', () => {
	const own = Object.entries(fightContent.beyond).filter(([, b]) => b.box && b.door.startsWith('stairs') || b.door === 'park-stairs');
	test('there are some', () => expect(own.length).toBeGreaterThan(2));
	test.each(own)('%s: nobody walks into the stairwell, growth gets round it, and she can go down at the open end', (at, { box }) => {
		const [left, top, right, foot] = box!, inside = ({ x, y }: { x: number; y: number }, by = 1) => x > left + by && x < right - by && y > top + by && y < foot - by;
		const there = () => { const s = start(RIVET, { ...near(at).from, lit: [...near(at).from.lit, at], ...(fightContent.beyond[at]!.by && { opened: [platformDoor(at)] }) }, fightContent); getOffAt(s, at); Object.assign(f(s), { growth: [], coming: [], nextWave: 1e6 }); s.run.health = s.run.full = 1e6; return s; };
		const s = there();
		for (let x = left - 20; x <= right - 10; x += 10) for (const way of [{ x: 0, y: -1 }, { x: 0.7, y: -0.7 }, { x: -0.7, y: -0.7 }]) {
			Object.assign(f(s).player, { x, y: foot + 14, safe: 1e6 });
			run(s, 0.8, () => { expect(inside(f(s).player), `${x}`).toBe(false); return way; });
		}
		Object.assign(f(s).player, { x: left - 6, y: foot });
		expect(s.near?.does).toBe('down');
		for (const kind of ['crawler', 'small-fry']) for (const [from, to] of [[{ x: left - 14, y: top - 8 }, { x: right - 24, y: foot + 10 }], [{ x: right - 20, y: foot + 10 }, { x: left - 14, y: top - 8 }]] as const) {
			const t = there(), e = put(t, kind, from.x, from.y, { stun: 0, timer: 0.1, health: 1e6, full: 1e6 });
			let by = Infinity;
			for (let i = 0; i < 60 * 10 && by > 24; i++) { Object.assign(f(t).player, to); f(t).coming = []; t.step(STILL); expect(inside(e)).toBe(false); by = Math.min(by, Math.hypot(e.x - to.x, e.y - to.y)); }
			expect(by, `${kind} from ${from.x}, ${from.y}`).toBeLessThanOrEqual(24);
		}
	});
});

describe('leaving, saving and going down', () => {
	const today = { kind: 'day' as const, lines: LINES, lit: [ID], tools: had, tool: BOOTS };
	test('up the stairs is the platform she left, and it\'s all as it was when she goes back', () => {
		const s = below(had), up = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!;
		put(s, 'crawler', 300, 150, { asleep: true });
		Object.assign(f(s).player, { x: up.x, y: up.y + 6 });
		settle(s);
		expect(s.near?.does).toBe('up');
		const { seconds } = s.run.beyond!;
		s.goUp();
		expect(f(s).kind).toBe('stop');
		expect(s.near?.does).toBe('down');
		s.goDown();
		expect([f(s).room, f(s).growth.length]).toEqual([PLACE.in, 1]);
		expect(s.run.beyond!.seconds).toBeGreaterThanOrEqual(seconds);
	});
	test('a page closed partway through opens on the platform above, with everything she had', () => {
		const room = Object.keys(PLACE.rooms).find((r) => fightContent.rooms[r]!.fits === 'on' && fightContent.rooms[r]!.lying?.some((l) => !l.heals))!, s = below(had, room), { x, y } = fightContent.rooms[room]!.lying!.find((l) => !l.heals)!;
		Object.assign(s.run, { health: 3, powers: { [Object.keys(fightContent.powers)[0]!]: 1 } });
		Object.assign(f(s).player, { x, y });
		run(s, 0.1);
		const again = Shift.wake(fightContent, JSON.parse(JSON.stringify(s.camp())), today)!;
		expect(f(again).kind).toBe('stop');
		expect(again.here).toBe(ID);
		expect(again.run).toMatchObject({ health: 3, powers: s.run.powers, found: s.run.found, tools: had, tool: BOOTS, beyond: { taken: s.run.beyond!.taken } });
		// What she picked up is gone for the rest of the visit.
		const down = fightContent.rooms[f(again).room]!.uses!.find((u) => u.does === 'down')!;
		Object.assign(f(again).player, { x: down.x, y: down.y + 8 });
		again.goDown();
		to(again, room);
		Object.assign(f(again).player, { x, y });
		run(again, 0.1);
		expect(again.run.found).toHaveLength(s.run.found.length);
	});
	test('a camp that\'s been tampered with doesn\'t break it', () => {
		for (const taken of [7, null, [3, {}], ['nowhere/9']]) expect(f(Shift.wake(fightContent, camp(ID, { taken, owed: 'lots' }), today)!).kind).toBe('stop');
		expect(Shift.wake(fightContent, camp(ID, { owed: 900 }), today)!.run.more).toBe(worth(fightContent, ID).powers);
	});
	test('going down keeps the tools and the doors, and half of what she was carrying', () => {
		const s = below(had);
		s.run.opened.push('a/door');
		s.run.found = Array.from({ length: 6 }, () => ({ kind: Object.keys(fightContent.finds)[0]!, cents: 100 }) as never);
		s.run.health = 1;
		f(s).player.safe = 0;
		put(s, 'crawler', f(s).player.x + 3, f(s).player.y, { stun: 0, timer: 0, second: 0 });
		run(s, 12);
		expect(s.run).toMatchObject({ phase: 'over', end: 'down', tools: had, opened: ['a/door'] });
		expect(kept(s.run)).toHaveLength(3);
		expect(s.camp()).toBeNull();
	});
	test('she can only go down where there\'s somewhere to go', () => {
		const other = stations.find((id) => !beyondAt(fightContent, id))!;
		expect(f(above([], { lights: true })).things.some((t) => t.kind === PLACE.door)).toBe(false);
		const s = Shift.wake(fightContent, camp(other), { ...today, lit: [other] })!, down = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'down');
		expect(f(s).things.some((t) => t.kind === PLACE.door)).toBe(false);
		if (down) Object.assign(f(s).player, { x: down.x, y: down.y + 8 });
		expect(s.near?.does).not.toBe('down');
		s.goDown();
		expect(f(s).kind).toBe('stop');
	});
});

describe('what she\'s bought', () => {
	const sale = (gives: string) => Object.entries(fightContent.upgrades).find(([, u]) => gives in u.gives && !u.weapon)![0], sim = (s: Shift) => ({ content: fightContent, run: s.run, fight: f(s) });
	const today = (owns: string[]) => ({ kind: 'day' as const, lines: LINES, lit: [ID], tools: [BOOTS], tool: BOOTS, owns });
	/** Up the stairs, from the room they come down to. */
	const up = (s: Shift) => { to(s, PLACE.in); const use = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!; Object.assign(f(s).player, { x: use.x, y: use.y + 8 }); settle(s).goUp(); };
	/** Hit once, with one cell left. */
	const fall = (s: Shift) => { s.run.health = 1; Object.assign(f(s).player, { safe: 0, dashing: 0 }); f(s).calm = false; hurt(sim(s), { x: f(s).player.x - 9, y: f(s).player.y }, 'crawler'); };

	test('getting back up is once a trip, whether it was down there or up here', () => {
		const owns = [sale('rises')], s = below([BOOTS], END, { owns });
		calm(s);
		fall(s);
		expect([s.run.risen, f(s).over, f(s).kind]).toEqual([1, null, 'beyond']);
		expect(s.run.health).toBeGreaterThan(0);
		up(s);
		expect([f(s).kind, s.run.risen]).toEqual(['stop', 1]);
		// It's still used up in the next room down there, after a night's sleep, and on the next train.
		const camped = JSON.parse(JSON.stringify(s.camp())), woke = Shift.wake(fightContent, camped, today(owns))!;
		expect(woke.run.risen).toBe(1);
		for (const [trip, where] of [[s, 'beyond'], [woke, 'car']] as const) {
			if (where === 'car') board(trip); else { const down = fightContent.rooms[f(trip).room]!.uses!.find((u) => u.does === 'down')!; Object.assign(f(trip).player, { x: down.x, y: down.y + 8 }); trip.goDown(); }
			expect(f(trip).kind).toBe(where);
			fall(trip);
			expect([trip.run.risen, f(trip).over]).toEqual([1, 'down']);
		}
		expect(start(RIVET, { owns }).run.risen).toBe(0);
	});
	test('one used on the way there is used up below too', () => {
		const owns = [sale('rises')], s = Shift.wake(fightContent, Object.assign({}, camp(ID), { risen: 1 }), today(owns))!, down = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
		Object.assign(f(s).player, { x: down.x, y: down.y + 8 });
		s.goDown();
		fall(s);
		expect([s.run.risen, f(s).over]).toEqual([1, 'down']);
	});
	test('another cell and another dash go down with her, and come back up', () => {
		const owns = [sale('health'), sale('dashes')], s = below([BOOTS], undefined, { owns }), full = 5 + fightContent.upgrades[owns[0]!]!.gives.health!, has = () => [s.run.full, 1 + gift(sim(s), 'dashes'), s.run.tool];
		expect(has()).toEqual([full, 2, BOOTS]);
		s.run.health = full;
		s.step({ x: 1, y: 0, dash: true });
		expect(dashes(sim(s))).toBe(1);
		run(s, 0.3);
		// The one she's used is still coming back in the next room, and the other's still there.
		const [way, door] = ways(PLACE.in).find(([, d]) => d.to && passable(sim(s), d))!;
		f(s).player.dashWait = 0.9;
		out(s, way);
		expect(f(s).room).toBe(door.to);
		expect([dashes(sim(s)), has()]).toEqual([1, [full, 2, BOOTS]]);
		s.run.health = full - 1;
		up(s);
		expect([...has(), s.run.health]).toEqual([full, 2, BOOTS, full - 1]);
		run(s, 2);
		expect(dashes(sim(s))).toBe(2);
		const woke = Shift.wake(fightContent, JSON.parse(JSON.stringify(s.camp())), today(owns))!;
		expect([woke.run.full, woke.run.health, 1 + gift(sim(woke), 'dashes'), woke.run.tool]).toEqual([full, full - 1, 2, BOOTS]);
	});
	test('clearing the end fills the cell she bought too, and offers her as many powers as anywhere', () => {
		const owns = [sale('health'), sale('offers')], s = below([BOOTS], END, { owns });
		s.run.health = 2;
		Object.assign(f(s), { nests: 1, growth: [] });
		put(s, 'nest', 200, 130, { nest: true });
		burn(s);
		run(s, 4);
		expect([s.run.phase, s.run.health, s.run.full]).toEqual(['choose', 5 + fightContent.upgrades[owns[0]!]!.gives.health!, 5 + fightContent.upgrades[owns[0]!]!.gives.health!]);
		expect(s.run.offers).toHaveLength(3 + fightContent.upgrades[owns[1]!]!.gives.offers!);
	});
});

describe('from the stairs to the end and back', () => {
	const trip = (seed: number, tools: string[]) => {
		const s = Shift.wake(fightContent, { ...(camp(ID) as object), seed: seed * 77 + 5, weapon: 'third-rail-coil' } as never, { kind: 'day', lines: LINES, lit: [ID], tools, tool: tools[0] ?? null })!;
		return { ...explore(s, new Bot(seed + 1, 0.5), { thorough: true }), run: s.run };
	};
	test('a middling player nearly always sees all of it, and gets back unless what\'s at the end gets her', () => {
		const trips = Array.from({ length: 12 }, (_, i) => trip(i + 1, had)), up = trips.filter((t) => t.up !== null);
		// Anyone who isn't back up went down fighting. Nobody is ever stuck.
		expect(trips.filter((t) => t.up === null && !t.down)).toEqual([]);
		expect(trips.filter((t) => burnt(t.run, ID)).length).toBeGreaterThanOrEqual(9);
		expect(trips.filter((t) => t.down && t.rooms.at(-1)!.room !== END).length).toBeLessThanOrEqual(2);
		// About one in three beats the boss, so out of twelve it's anything from two up. How hard the boss is gets checked by the fights, not here.
		expect(up.length).toBeGreaterThanOrEqual(2);
		for (const t of up) expect(new Set(t.rooms.map((r) => r.room)).size).toBe(Object.keys(PLACE.rooms).length);
	}, 60_000);
	test('the same start always goes the same way', () => expect(trip(2, had)).toEqual(trip(2, had)), 60_000);
	test('and without the boots, she sees what she can and comes back up', () => {
		const { rooms, cleared, up } = trip(2, []);
		expect(up).not.toBeNull();
		expect(cleared).toBeNull();
		expect(new Set(rooms.map((r) => r.room))).toEqual(reach(PLACE, fightContent.barriers, []));
	}, 60_000);
});

describe('the page and the thing for home', () => {
	const at = (does: 'read' | 'take', place = PLACE, c = fightContent) => Object.keys(place.rooms).filter((r) => c.rooms[r]!.uses?.some((u) => u.does === does)), kinds = (s: Shift) => f(s).things.map((t) => t.kind), page = (id: string) => placeAt(places, stations, stations.indexOf(id)).madeOf.page!;
	const [KEEP, { thing: KIND }] = Object.entries(fightContent.keeps).find(([, k]) => k.at === ID)! as [string, { thing: string }];
	/** The weapon that's in the cabinet down there, which is something left to find as well. */
	const [ARMS, FOUND] = Object.entries(fightContent.weapons).find(([, w]) => w.from === ID)!;
	/** On that station's platform, with the lights on. */
	const lit = (more = {}, now = {}, id = ID, c = fightContent) => Shift.wake(c, camp(id, more), { kind: 'day', lines: LINES, lit: [id], tools: had, tool: BOOTS, ...now })!;
	/** Stands her by it. */
	const by = (s: Shift, does: string) => { const use = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === does); if (!use) return undefined; Object.assign(f(s).player, { x: use.x, y: use.y + 4 }); return s.near?.does; };
	test('are in the place below, and the platform only has the way down to them', () => {
		const s = below(had, at('take')[0]!);
		expect(kinds(s)).toContain(KIND);
		expect(by(s, 'take')).toBe('take');
		const up = lit();
		expect(f(up).kind).toBe('stop');
		expect(kinds(up)).toContain(PLACE.door);
		for (const kind of [KIND, page(ID)]) expect(kinds(up)).not.toContain(kind);
		for (const does of ['read', 'take']) expect(by(up, does)).toBeUndefined();
		expect(by(up, 'down')).toBe('down');
	});
	test('the page can be read without any tool, and both can be got to in one visit', () => {
		const [read] = at('read'), [take] = at('take');
		expect(reach(PLACE, fightContent.barriers, [])).toContain(read);
		const s = below([], read!);
		expect(f(s).room).toBe(read);
		expect(kinds(s)).toContain(page(ID));
		expect(by(s, 'read')).toBe('read');
		const both = below(had, read!);
		to(both, take!);
		expect(f(both).room).toBe(take);
	});
	test('both can be got to on dry land once the place has turned, for anyone who missed them the first time', () => {
		const all = Object.entries(fightContent.beyond).filter(([, place]) => place.turns);
		expect(all.length).toBeGreaterThan(0);
		for (const [id, place] of all) for (const does of ['read', 'take'] as const) for (const room of at(does, place)) expect(reach({ ...place, rooms: { ...place.rooms, ...place.turns!.rooms } }, fightContent.barriers, []), id).toContain(room);
	});
	test('what she takes is gone from there, and back again if she goes down before she\'s home', () => {
		const room = at('take')[0]!, s = below(had, room);
		by(s, 'take');
		expect(s.take()).toBe(KEEP);
		expect([kinds(s).includes(KIND), s.near, s.take()]).toEqual([false, null, null]);
		const [way] = ways(room).find(([, d]) => d.to && !d.by)!;
		out(s, way); calm(s); out(s, OTHER[way]);
		expect([f(s).room, kinds(s).includes(KIND)]).toEqual([room, false]);
		// The same trip, picked up from camp.
		expect(s.camp()!.carrying).toEqual([KEEP]);
		const again = lit(s.camp()!, { owns: [ARMS] });
		expect([again.run.carrying, kinds(again).includes(KIND), again.hides]).toEqual([[KEEP], false, false]);
		// She really goes down, and the next trip starts with what this one brought home.
		s.run.health = 1;
		f(s).player.safe = 0;
		put(s, 'crawler', f(s).player.x + 3, f(s).player.y, { stun: 0, timer: 0, second: 0 });
		run(s, 12);
		expect([s.run.end, s.run.carrying, s.brought]).toEqual(['down', [KEEP], []]);
		const next = below(had, room, { has: s.brought });
		expect(kinds(next)).toContain(KIND);
		by(next, 'take');
		expect(next.take()).toBe(KEEP);
	});
	test('it isn\'t there twice for anyone who has it at home', () => {
		const s = below(had, at('take')[0]!, { has: [KEEP] });
		expect(kinds(s)).not.toContain(KIND);
		expect(by(s, 'take')).toBeUndefined();
	});
	test('the way down knows while there\'s something left to take home', () => {
		const owns = [ARMS];
		expect(lit({}, { owns }).hides).toBe(true);
		expect(lit({ carrying: [KEEP] }).hides).toBe(true);
		expect(lit({ carrying: [KEEP] }, { owns }).hides).toBe(false);
		expect(lit({}, { owns, has: [KEEP] }).hides).toBe(false);
		// Only on the platform. Down there she can see for herself.
		expect(below(had).hides).toBe(false);
	});
	test('they move down with a station\'s place as soon as there\'s a file for one, and stay on the platform till then', () => {
		const [other, keep] = Object.entries(fightContent.keeps).map(([id, k]) => [k.at, id] as const).find(([where, k]) => where && !fightContent.keeps[k]!.hidden && !Object.values(fightContent.rooms).some((r) => r.at === where) && stations.includes(where))! as [string, string], kind = fightContent.keeps[keep]!.thing!;
		const more = structuredClone(fightContent), none = structuredClone(fightContent);
		delete none.beyond[other];
		more.beyond[other] = structuredClone(PLACE);
		// Moving it down takes its spot off the platform too.
		for (const r of Object.values(more.rooms)) if (r.at === other) r.things = r.things.filter((t) => t.role !== 'keep');
		more.weapons.another = { ...FOUND, from: other };
		const before = lit({}, {}, other, none), after = lit({}, {}, other, more);
		expect(before.hides).toBe(false);
		for (const does of ['read', 'take']) expect(by(before, does)).toBe(does);
		expect(kinds(before)).toEqual(expect.arrayContaining([kind, page(other)]));
		expect(after.hides).toBe(true);
		for (const does of ['read', 'take']) expect(by(after, does)).toBeUndefined();
		for (const k of [kind, page(other)]) expect(kinds(after)).not.toContain(k);
		expect(checkBeyond(more, ids)).toEqual([]);
		// The same rooms, and her own station's page and thing in them.
		by(after, 'down');
		after.goDown();
		const go = (room: string) => { const seen = new Map<string, Way[]>([[f(after).room, []]]); for (const [r, path] of seen) for (const [way, d] of ways(r)) if (d.to && !d.barred && !seen.has(d.to)) seen.set(d.to, [...path, way]); for (const way of seen.get(room)!) { calm(after); out(after, way); } calm(after); };
		go(at('read')[0]!);
		expect(kinds(after)).toContain(page(other));
		go(at('take')[0]!);
		expect(kinds(after)).toContain(kind);
		by(after, 'take');
		expect(after.take()).toBe(keep);
	});
	test('she reads and takes what there is on the way round, and brings it back up', () => {
		// Nothing down there can stop her, so it's about finding the way and not about how hard the place is.
		for (const seed of [1, 2, 3]) { const s = lit({ seed: seed * 77 + 5 }); Object.assign(s.run, { health: 1e6, full: 1e6 }); expect(explore(s, new Bot(seed, 1))).toMatchObject({ up: expect.any(Number), down: false }); expect(s.run.carrying).toEqual([KEEP]); }
	}, 60_000);
});

describe('mistakes in the files', () => {
	const spotted = (does: string) => Object.keys(PLACE.rooms).find((r) => fightContent.rooms[r]!.uses?.some((u) => u.does === does))!, without = (c: FightContent, does: string) => { const r = c.rooms[spotted(does)]!; r.uses = r.uses!.filter((u) => u.does !== does); if (does === 'read') r.things = r.things.filter((t) => t.role !== 'page'); };
	const broken = (change: (c: FightContent) => void) => { const c = structuredClone(fightContent); change(c); return checkBeyond(c, ids).join('\n'); };
	const water = Object.keys(fightContent.barriers).find((id) => fightContent.barriers[id]!.fills)!, spur = Object.keys(PLACE.rooms).find((r) => ways(r).some(([, d]) => !d.to))!;
	test('there are none', () => expect(broken(() => {})).toBe(''));
	test.each<[string, (c: FightContent) => void, string]>([
		['a room for a station that isn\'t there', (c) => { Object.values(c.rooms).find((r) => r.kind === 'station')!.at = 'place-nowhere'; }, 'there\'s no station called "place-nowhere"'],
		['a tool from nowhere', (c) => { c.tools[BOOTS]!.from = 'place-nowhere'; }, 'no station called "place-nowhere"'],
		['a barrier that needs a tool there isn\'t', (c) => { c.barriers[water]!.needs = ['ladder']; }, 'no tool called "ladder"'],
		['a line that makes a noise nobody\'s heard', (c) => { Object.values(c.barriers).find((b) => b.climbs)!.climbs!.sound = 'yodel'; }, 'yodel'],
		['a barrier that\'s in the way two ways', (c) => { c.barriers[water]!.door = Object.values(c.barriers).find((b) => b.door)!.door; }, 'it\'s one or the other'],
		['a barrier that says too much', (c) => { c.barriers[water]!.says = 'This water is much too deep to walk in'; }, 'is the most'],
		['deep water that takes a tool nobody can get', (c) => { c.barriers[water]!.needs = [Object.keys(c.tools).find((id) => !c.tools[id]!.from)!]; }, 'she could never get to'],
		['deep water that takes a retired tool', (c) => { c.tools[BOOTS]!.hidden = true; }, 'she could never get to'],
		['a place at no station', (c) => { c.beyond['place-nowhere'] = c.beyond[ID]!; }, 'no station called that'],
		['a door with no way back', (c) => { const [way, d] = ways(PLACE.in).find(([, x]) => x.to && !x.by)!; delete c.beyond[ID]!.rooms[d.to!]![OTHER[way]]; }, 'coming back doesn\'t lead here'],
		['a doorway where the room has none', (c) => { delete c.rooms[spur]!.back; }, 'nowhere for a way out at the back'],
		['a room nobody could get to', (c) => { const room = c.beyond[ID]!.rooms[spur]!; for (const [way, d] of Object.entries(room) as [Way, Door][]) if (d.to) { delete c.beyond[ID]!.rooms[d.to]![OTHER[way]]; delete room[way]; } }, `never get to ${spur}`],
		['a place with nowhere for the station\'s page', (c) => without(c, 'read'), 'the station\'s page is down there, so exactly one of its rooms needs a "read" spot, and 0 have one'],
		['a page that takes a tool to get to', (c) => { without(c, 'read'); const r = c.rooms[spotted('take')]!; r.uses!.push({ does: 'read', x: 60, y: 90, reach: 20 }); r.things.push({ role: 'page', x: 60, y: 84 }); }, `the station's page is in ${spotted('take')}, which takes a tool to get to`],
		['somewhere to read with nothing there', (c) => { const r = c.rooms[spotted('read')]!; r.things = r.things.filter((t) => t.role !== 'page'); }, 'go together'],
		['a place with nowhere for what there is to take home', (c) => without(c, 'take'), `${Object.values(fightContent.keeps).find((k) => k.at === ID)!.name} is down there, so exactly one of its rooms needs a "take" spot, and 0 have one`],
		['somewhere to take it that she can\'t get to', (c) => { c.rooms[spotted('take')]!.uses!.find((u) => u.does === 'take')!.y = 30; }, 'she can\'t get to its take'],
		['something in a doorway', (c) => { const r = c.rooms[spur]!; r.things.push({ thing: 'column', x: r.back!, y: r.top + 12 }); }, 'in the way of a door']
	])('%s', (_, change, says) => expect(broken(change)).toContain(says));
});

describe('a place that turns once the tool in it is found', () => {
	const turning = all.filter(([, place]) => place.turns), content = fightContent;
	test('there\'s one', () => expect(turning.length).toBeGreaterThan(0));
	describe.each(turning)('%s', (HERE, place) => {
		const [tool, { thing: kind }] = Object.entries(content.tools).find(([, t]) => t.from === HERE)!, own = Object.keys(place.rooms), ROOM = own.find((r) => content.rooms[r]!.uses?.some((u) => u.does === 'tool'))!, use = content.rooms[ROOM]!.uses!.find((u) => u.does === 'tool')!;
		const state = (s: Shift) => ({ content, run: s.run }), isTurned = (s: Shift) => turned(state(s)), open = (s: Shift, room = f(s).room) => (Object.entries(waysFrom(state(s), room)) as [Way, Door][]).filter(([, d]) => d.to && !d.barred && (!d.by || content.barriers[d.by]!.needs.every((n) => s.run.tools.includes(n))));
		/** Every room she could walk to from this one. */
		const from = (s: Shift, room: string) => { const seen = new Set([room]); for (const r of seen) for (const [, d] of open(s, r)) seen.add(d.to!); return seen; };
		/** Right by the tool, with everything calm. */
		const by = (more: Partial<Parameters<typeof start>[1]> = {}) => { const s = below([], ROOM, more, HERE); Object.assign(f(s).player, { x: use.x, y: use.y + 8 }); s.step(STILL); return s; };
		const take = (s: Shift) => { expect(s.takeTool()).toBe(tool); return run(s, 4); };

		test('nobody gets to a room they can\'t get out of, before or after', () => {
			for (const tools of [[], [tool]]) {
				const s = below(tools, undefined, {}, HERE), there = from(s, place.in);
				expect(isTurned(s)).toBe(!!tools.length);
				expect(there.has(ROOM)).toBe(true);
				for (const room of there) expect(from(s, room).has(place.in), `${tools.length ? 'after' : 'before'}, ${room}`).toBe(true);
			}
			// With what it takes, everything's open, and it's the same place.
			const s = below(Object.keys(content.tools), undefined, {}, HERE);
			expect([...from(s, place.in)].sort()).toEqual([...own].sort());
		});
		test('nothing\'s locked until she has it, and then the way she came is gone and the way out takes the tool', () => {
			const s = by(), before = open(s).map(([, d]) => d.to);
			expect([isTurned(s), before.length > 0]).toEqual([false, true]);
			const said = take(s);
			expect(said.map((h) => h.type)).toEqual(expect.arrayContaining(['rumble', 'turned']));
			const after = Object.values(waysFrom(state(s), ROOM));
			expect(after.filter((d) => before.includes(d.to) && !d.by)).toEqual([]);
			expect(open(s).length).toBeGreaterThan(0);
			for (const [, d] of open(s)) expect(content.barriers[d.by!]!.needs).toContain(tool);
			expect(f(s).room).toBe(ROOM);
			// And it can be walked, all the way back to the stairs.
			to(s, place.in);
			expect(f(s).room).toBe(place.in);
			const up = content.rooms[place.in]!.uses!.find((u) => u.does === 'up')!;
			Object.assign(f(s).player, { x: up.x, y: up.y + 8 });
			// The nests on the way are still there, so it stays behind.
			expect(settle(s).goUp()).toBe(tool);
			expect([f(s).kind, s.run.tools]).toEqual(['stop', []]);
		});
		test('she\'s never standing in what comes in, and it doesn\'t hurt her when it does', () => {
			for (let x = 12; x < f(by()).width; x += 24) {
				const s = by();
				s.takeTool();
				Object.assign(f(s).player, { x });
				run(s, 4);
				expect([s.run.health, f(s).room], `${x}`).toEqual([s.run.full, ROOM]);
			}
		});
		test('dying in there leaves it where it was with nothing turned, and once it\'s hers it\'s turned from the start, with the case empty', () => {
			const s = by();
			take(s);
			Object.assign(s.run, { health: 1 }); f(s).player.safe = 0;
			hurt({ content, run: s.run, fight: f(s) }, { x: 0, y: 0 }, 'crawler');
			run(s, 3);
			expect([s.run.phase === 'fight' && f(s).over !== 'down', s.run.tools]).toEqual([false, []]);
			const anew = below([], ROOM, {}, HERE);
			expect([isTurned(anew), f(anew).things.some((t) => t.kind === kind)]).toEqual([false, true]);
			const again = below([tool], ROOM, {}, HERE);
			expect([isTurned(again), f(again).things.some((t) => t.kind === kind), f(again).things.some((t) => t.kind === content.tools[tool]!.leaves)]).toEqual([true, false, true]);
			Object.assign(f(again).player, { x: use.x, y: use.y + 8 });
			again.step(STILL);
			expect([again.near, again.takeTool()]).toEqual([null, null]);
		});
		test('it can be crossed and got out of by a bot, whether she finds the tool there or has it already', () => {
			for (const tools of [[], [tool]]) for (let seed = 1; seed < 4; seed++) {
				const s = Shift.wake(content, { ...(camp(HERE) as object), seed: seed * 77 } as never, { kind: 'day', lines: LINES, lit: [HERE], tools, tool: tools[0] ?? null })!;
				Object.assign(s.run, { health: 1e6, full: 1e6 });
				const trip = explore(s, new Bot(seed));
				expect([trip.up !== null, s.run.tools], `${seed}`).toEqual([true, [tool]]);
			}
		});
		test('nothing\'s woken in a quiet room, however long she stays', () => {
			const quiet = own.filter((r) => content.rooms[r]!.quiet);
			expect(quiet).toContain(ROOM);
			for (const room of quiet) { const s = below([tool], room, {}, HERE); f(s).nextWave = 0; run(s, 40); expect([room, f(s).growth.length, s.run.health]).toEqual([room, 0, s.run.full]); }
		});
		const END = own.find((r) => content.rooms[r]!.fits === 'end' && content.rooms[r]!.nests);
		const after = place.turns!.rooms, sides = END ? (Object.entries(after[END]!) as [Way, Door][]).filter(([, d]) => d.to) : [];
		/** In the end for the first time, by one of the ways in: from the platform, or from where the tool was if that's the only way that doesn't go through it. */
		const enter = (way: Way, more: Partial<Parameters<typeof start>[1]> = {}) => {
			const next = after[END!]![way]!.to!, seen = new Set([place.in]);
			for (const room of seen) for (const { to } of Object.values(after[room] ?? place.rooms[room]!)) if (to && to !== END) seen.add(to);
			const s = seen.has(next) ? below([tool], next, more, HERE) : by(more);
			if (!seen.has(next)) { take(s); to(s, next); }
			out(s, OTHER[way]);
			expect(f(s).room).toBe(END);
			return s;
		};
		test.runIf(END)('the nests are only there once she has it, and never keep her in', () => {
			expect(from(below([], undefined, {}, HERE), place.in).has(END!)).toBe(false);
			for (const [way] of sides) for (const [on] of sides) {
				const s = enter(way);
				expect(f(s).nests).toBeGreaterThan(0);
				Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest) });
				Object.assign(s.run, { health: 1e6 });
				out(s, on);
				expect([f(s).room, s.run.phase], `in by the ${way}, out by the ${on}`).toEqual([after[END!]![on]!.to, 'fight']);
			}
		});
		test.runIf(END)('growth over a way out takes a push to get through, until the nests are gone', () => {
			const over = sides.filter(([way]) => grown({ content, fight: f(enter(way)) }, way));
			expect(over.length).toBeGreaterThan(0);
			for (const [way] of over) {
				const s = enter(way), at = spot({ content, fight: f(s) }, way), long = () => { let t = 0; Object.assign(f(s).player, at); while (f(s).room === END && f(s).over !== 'through' && t < 3) { s.step(PUSH[way]); t += STEP; } return t; };
				calm(s);
				expect(long()).toBeGreaterThan(0.6);
				const free = enter(way);
				burn(free);
				expect(grown({ content, fight: f(free) }, way)).toBe(false);
			}
		});
		test.runIf(END)('burning them out pays once, and the water\'s quiet from then on', () => {
			const s = enter(sides[0]![0]), pays = worth(content, HERE), had_ = s.run.found.length;
			burn(s);
			expect([burnt(s.run), s.run.health, s.run.found.length - had_]).toEqual([true, s.run.full, pays.finds]);
			run(s, 4);
			for (let i = 0; i < pays.powers; i++) { expect(s.run).toMatchObject({ phase: 'choose', from: 'beyond' }); s.choose(s.run.offers[0]!); }
			expect(s.run.phase).toBe('fight');
			for (const [way] of sides) {
				const later = enter(way, { opened: [...s.run.opened] }), wet = f(later).things.filter((t) => content.things[t.kind]!.live);
				expect([f(later).nests, f(later).growth.length, f(later).things.some((t) => content.things[t.kind]!.grows)]).toEqual([0, 0, false]);
				// Stood in the middle of it, for as long as it likes.
				for (const t of wet) { Object.assign(f(later).player, { x: (t.fills![0] + t.fills![1]) / 2, y: t.y, charge: 0 }); expect(did(run(later, 12), 'current')).toBe(0); }
				run(later, every * 2);
				expect([f(later).growth.length, later.run.phase, later.run.found.length, later.run.health]).toEqual([0, 'fight', 0, later.run.full]);
			}
			// And so is all the rest of it down there.
			const live = (opened: string[]) => own.filter((room) => f(below([tool], room, { opened }, HERE)).things.some((t) => content.things[t.kind]!.live && !t.still));
			expect([live([]).length > 1, live([HERE])]).toEqual([true, []]);
		});
	});
	test('what sleeps in the high grass can\'t be seen or shot at till it wakes', () => {
		const covered = (r: { things?: { thing?: string; x: number; y: number }[] }, at: { x: number; y: number }) => !!r.things?.some((t) => t.thing && content.things[t.thing]!.hides && Math.hypot(t.x - at.x, t.y - at.y) < content.things[t.thing]!.size);
		const [HERE, place] = all.find(([, p]) => content.rooms[p.in]!.sleeps?.some((e) => covered(content.rooms[p.in]!, e)))!, r = content.rooms[place.in]!, s = below([], undefined, {}, HERE);
		const { kind, x, y } = r.sleeps!.find((e) => covered(r, e))!, e = put(s, kind, x, y, { asleep: true }), sim = { content, run: s.run, fight: f(s) }, full = e.health;
		expect(unseen(sim, e)).toBe(true);
		Object.assign(f(s).player, { x: x - 70, y });
		run(s, 1);
		expect([e.asleep, e.health]).toEqual([true, full]);
		e.asleep = false;
		expect(unseen(sim, e)).toBe(false);
	});
	test('water with current in it is live again and again, wherever in the room it is', () => {
		const wet = Object.keys(content.things).find((id) => content.things[id]!.live)!;
		for (const fills of [[0, 104], [208, 392]] as const) for (const tools of [[], [BOOTS]]) {
			const s = below(tools), { width } = f(s);
			f(s).things = [];
			thing(s, wet, (fills[0] + fills[1]) / 2, 130, 30);
			Object.assign(f(s).things[0]!, { fills: [...fills] });
			Object.assign(f(s).player, { x: (fills[0] + fills[1]) / 2, y: 130, charge: 0, safe: 0 });
			let shocks = 0;
			for (let t = 0; t < 9; t += STEP) { s.run.health = 5; shocks += did(run(s, STEP, { x: 0.01, y: 0 }), 'current'); f(s).player.x = (fills[0] + fills[1]) / 2; }
			expect(width).toBeGreaterThan(104);
			expect(shocks, `${fills}`).toBeGreaterThan(2);
		}
	});
});
