import { describe, expect, test, vi } from 'vitest';
import { art } from '../src/art/index.ts';
import { Bot, play } from '../src/bots/bot.ts';
import { checkBeyond } from '../src/content/beyond.ts';
import { fightContent, home, lines, rails, rideable } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { getOffAt } from '../src/play/trial.ts';
import { inSight } from '../src/rules/beyond.ts';
import type { FightContent } from '../src/rules/content.ts';
import { hurt } from '../src/rules/hits.ts';
import type { Round } from '../src/rules/parts/circles.ts';
import { Shift } from '../src/rules/shift.ts';
import { trackOf } from '../src/rules/track.ts';
import { apart, arrive, clear, CRAWLER, goOn, near, place } from './parts/there.ts';
import { f, light, plain, put, RIVET, run, settle, start, STILL } from './rules.ts';

// The stations whose nests are in a room of their own. What those rooms do is in parts/.

const HOME = home.station;

/** Somebody getting off looks round before she does anything. The bots don't, so nothing else would say. */
test('nothing touches her for the first three seconds anywhere, if she stands still', () => {
	const rooms = Object.values(fightContent.rooms), own = [...lines.values()].flatMap(({ line }) => line.stations.map(({ id }) => id)).filter((id) => id !== HOME && (fightContent.beyond[id] || rooms.some((r) => r.kind === 'station' && r.at === id)));
	expect(own.length).toBeGreaterThan(10);
	const hits = own.flatMap((station) => Array.from({ length: 12 }, (_, seed) => seed + 1).flatMap((seed) => {
		const s = start(RIVET, { ...near(station).from, seed }), had = () => { const { health } = s.run; for (let t = 0; t < 3; t += 1 / 60) s.step(STILL); return s.run.health < health ? [`${station}, ${f(s).room}`] : []; };
		getOffAt(s, station);
		// Off the train, and then in the room its nests are in, if that's somewhere else.
		return [...had(), ...(f(s).nests ? [] : (goOn(s), had()))];
	}));
	expect([...new Set(hits)].map((at) => `${at}: ${hits.filter((h) => h === at).length} of 12`)).toEqual([]);
});

test('one whose room is hidden is like any other', () => {
	const own = Object.entries(plain.beyond).filter(([, b]) => b.lights);
	expect(own.length).toBeGreaterThan(0);
	for (const [station, place] of own) {
		const s = start(RIVET, near(station).from);
		getOffAt(s, station);
		expect(f(s)).toMatchObject({ kind: 'station', does: [], lights: null });
		expect(f(s).nests).toBeGreaterThan(0);
		light(s);
		expect(f(s).kind).toBe('stop');
		expect(f(s).things.map((t) => t.kind)).not.toContain(place.door);
		const { x, y } = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === 'down')!;
		Object.assign(f(s).player, { x, y: y + 12 });
		expect(s.near).toBeNull();
	}
});

describe('a station whose nests are in a room of their own', () => {
	const own = Object.keys(fightContent.beyond).filter((id) => fightContent.beyond[id]!.lights && !fightContent.beyond[id]!.hidden);
	/** Burns them out, and stays in there. */
	const done = (s: Shift) => { light(s); return s; };
	/** By the way back out, and through it. */
	const goBack = (s: Shift) => { const { x, y } = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!; place(s, x, y); settle(s).goUp(); return s; };
	test.each(own)('%s: she gets off in the dark with growth on the platform, and once that\'s gone there\'s one way to go', (station) => {
		const { from, along } = near(station), s = start(RIVET, from, fightContent);
		getOffAt(s, station);
		expect(s.run.at.station).toBe(station);
		expect(f(s)).toMatchObject({ kind: 'station', nests: 0, does: [] });
		// Enough to be a fight, none of it asleep, on the floor, and none of it on top of her. Something that's carrying a door is in no hurry.
		expect(f(s).growth.length).toBeGreaterThan(2);
		for (const e of f(s).growth) { expect(e).toMatchObject({ asleep: false, nest: false }); expect([apart(e, f(s).player) > (fightContent.enemies[e.kind]!.holds ? 130 : 160), e.y >= f(s).top, e.y <= f(s).bottom, e.x > 0, e.x < f(s).width]).toEqual(Array(5).fill(true)); }
		expect(f(s).dark).toBeGreaterThan(0.3);
		expect(Object.values(s.run.powers).reduce((a, b) => a + b, 0)).toBe(along.length - 1);
		expect(f(s).things.map((t) => t.kind)).toContain(fightContent.beyond[station]!.door);
		// She can't get by it, and what it drops waits for her.
		const { x, y } = fightContent.rooms[f(s).room]!.uses![0]!;
		place(s, x, y + 16);
		expect(s.near).toBeNull();
		s.goDown();
		expect(f(s).kind).toBe('station');
		clear(s);
		f(s).hearts.push({ x: 60, y: f(s).bottom - 20, left: 5 });
		place(s, 300, f(s).top + 30);
		// Standing about doesn't light it, and nothing else comes.
		s.run.health = s.run.full;
		run(s, 20);
		expect([f(s).over, s.run.health, f(s).growth, f(s).hearts.length, s.camp()]).toEqual([null, s.run.full, [], 1, null]);
		place(s, x, y + 16);
		expect(s.near?.does).toBe('down');
		s.goDown();
		expect(f(s)).toMatchObject({ kind: 'beyond', room: fightContent.beyond[station]!.in, lights: 'off' });
		expect(f(s).nests).toBeGreaterThan(1);
		// Out again in the middle of it, there's nobody new on the platform, and what she left is still there.
		goBack(s);
		expect(f(s)).toMatchObject({ kind: 'station', growth: [], coming: [], hearts: [{ x: 60 }] });
		goOn(s);
		done(s);
		goBack(s);
		expect(f(s)).toMatchObject({ kind: 'stop', hearts: [{ x: 60 }] });
	});
	test('who\'s on the platform can be laid out by hand', () => {
		const station = own[0]!, content = structuredClone(fightContent) as FightContent, platform = [{ kind: CRAWLER, x: 500, y: 120 }, { kind: CRAWLER, x: 90, y: 150 }];
		content.beyond[station]!.platform = platform;
		const s = start(RIVET, { home: HOME, lit: [HOME] }, content);
		getOffAt(s, station);
		expect(f(s).growth.map(({ kind, x, y }) => ({ kind, x, y }))).toEqual(platform);
		const said = () => checkBeyond(content, [...lines.values()].flatMap(({ line }) => line.stations.map((s) => s.id))).join('\n');
		expect(said()).toBe('');
		content.beyond[station]!.platform = [{ kind: CRAWLER, x: 500, y: 20 }];
		expect(said()).toContain('isn\'t on the floor');
		content.beyond[station]!.platform = [{ kind: 'nobody', x: 500, y: 120 }];
		expect(said()).toContain('no enemy called "nobody"');
	});
	test('any line can have one', () => {
		// At a station on the line's usual platform. Whatever that has already is swapped for this.
		for (const [line, folder] of rideable) {
			const all = folder.line.stations.map((s) => s.id), from = all[0]!, there = all.find((id) => id !== from && !Object.values(fightContent.rooms).some((r) => r.at === id))!, content = { ...fightContent, beyond: { ...fightContent.beyond, [there]: fightContent.beyond[own[0]!]! } };
			const s = start(RIVET, { lines: { [line]: rails(lines.get(line)!) }, line, home: from, lit: [from] }, content);
			getOffAt(s, there);
			expect(f(s), line).toMatchObject({ kind: 'station', nests: 0 });
			expect(f(s).growth.length, line).toBeGreaterThan(0);
			clear(s);
			const { x, y } = f(s).things.find((t) => t.kind === content.beyond[there]!.door)!;
			place(s, x, y + 4); s.goDown(); goBack(done(s));
			expect([f(s).kind, s.run.at, s.run.cleared], line).toMatchObject(['stop', { line, station: there }, [there]]);
		}
	});
	test.each(own)('%s: she can go in from anywhere she\'s up against the doorway, behind it too', (station) => {
		const s = start(RIVET, near(station).from, fightContent), { door } = fightContent.beyond[station]!, { frames, notes } = art.things[door]!, rows = frames.whole!.rows, wide = Number(notes.door?.[0] ?? rows[0]!.length / 2);
		getOffAt(s, station);
		clear(s);
		const { x, y } = f(s).things.find((t) => t.kind === door)!, high = rows.length - Number(notes.foot![0]);
		for (const lit of [false, true]) {
			if (lit) { place(s, x, y); s.goDown(); light(s); goBack(s); }
			// Once it's lit there's a tent beside it, and between the two it's whichever's nearer.
			const half = lit ? wide - 5 : wide + 6;
			for (let to = x - half; to <= x + half; to += 7) for (let up = Math.max(f(s).top, y - high); up < y + 10; up += 6) { place(s, to, up); expect(s.near?.does, `${lit ? 'lit' : 'dark'}, ${Math.round(to - x)} and ${Math.round(up - y)} from it`).toBe('down'); }
		}
	});
	test.each(own)('%s: lighting it in there is worth what it is on a platform', (station) => {
		const lit = (content: FightContent) => { const s = arrive(station, content); s.run.powers = {}; s.run.paid = 0; s.run.health = 1; for (const e of f(s).growth) Object.assign(e, { health: 0.1, rust: 1, rusting: 1 }); run(s, 1); return s; }, there = lit(fightContent), here = lit(plain);
		expect([there, here].map((s) => f(s).over)).toEqual(['lit', 'lit']);
		// It counts from the moment they come on.
		expect(there.camp()).toMatchObject({ at: { station }, cleared: [station] });
		for (const s of [there, here]) run(s, 3);
		const of = ({ run: { phase, lit, cleared, offers, health, paid, found, skips } }: Shift) => ({ phase, lit, cleared, offers: offers.length, health, paid, found: found.length, skips });
		expect(of(there)).toEqual(of(here));
		expect(there.run.lit).toContain(station);
	});
	test.each(own)('%s: the room\'s still drawn once its lights are on', (station) => {
		/** How wide each picture is that's put down whole. */
		let wide: number[] = [];
		const canvas = () => {
			const pen: unknown = new Proxy({}, { get: (_, name) => (name === 'drawImage' ? (image: { width: number }, ...at: number[]) => { if (at.length === 2) wide.push(image.width); } : /^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? () => ({ width: 6 }) : name === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true });
			return { width: 0, height: 0, getContext: () => pen } as unknown as HTMLCanvasElement;
		};
		vi.stubGlobal('document', { createElement: canvas });
		const s = arrive(station), scene = new Scene(canvas(), art, fightContent), here = { name: '', color: '#123456', read: 0 };
		/** How many as wide as the room there are. Some of what's in there is too, so it's the same number or it's missing something. */
		const across = () => { wide = []; scene.step(s.run, here); scene.draw(s.run, here, { train: null, stick: null, exits: { down: false, up: false }, name: (id) => id }); return wide.filter((w) => w >= f(s).width).length; }, dark = across();
		expect(dark).toBeGreaterThan(0);
		light(s);
		expect([f(s).lights, across()]).toEqual(['on', dark]);
		vi.unstubAllGlobals();
	});
	test.each(own)('%s: with the lights on it\'s safe in there, and she can walk out to a train', (station) => {
		const s = arrive(station), { x, y } = f(s).player;
		light(s);
		expect(f(s)).toMatchObject({ kind: 'beyond', lights: 'on', dark: 0, nests: 0, growth: [], over: null });
		expect(f(s).player).toMatchObject({ x, y });
		expect(s.camp()).toMatchObject({ at: { station }, cleared: [station] });
		s.run.health = s.run.full;
		// Whatever's still moving in there goes by without hurting her.
		for (const at of f(s).does.flatMap(({ part }) => (part.do === 'circles' ? [{ x: f(s).width / 2, y: part.around[3] }] : []))) place(s, at.x, at.y);
		run(s, 40, { ...STILL, overhead: true });
		expect([f(s).growth.length, f(s).coming.length, s.run.health]).toEqual([0, 0, s.run.full]);
		goBack(s);
		expect(f(s)).toMatchObject({ kind: 'stop', dark: 0 });
		expect(s.near?.does).toBe('down');
		s.goDown();
		expect(f(s)).toMatchObject({ kind: 'beyond', lights: 'on', nests: 0, growth: [] });
		expect(f(s).does.every((h) => h.part.do !== 'circles' || !(h.now as Round).going)).toBe(true);
	});
	test.each(own)('%s: what there is to read and take home is in there, and she can\'t have either until the lights are on', (station) => {
		const s = arrive(station), { page } = trackOf(s.run).places[station]!.madeOf, keep = Object.values(fightContent.keeps).find((k) => k.at === station && !k.hidden), things = () => f(s).things.map((t) => t.kind);
		// It's been there all along, unless it waits for the lights.
		expect(things().includes(page!)).toBe(!fightContent.things[page!]!.waits);
		if (keep) expect(things().includes(keep.thing!)).toBe(inSight(fightContent.rooms[f(s).room]!));
		for (const u of fightContent.rooms[f(s).room]!.uses!) if (u.does !== 'up') { place(s, u.x, u.y); expect(s.near?.does ?? 'up').toBe('up'); }
		done(s);
		expect(things()).toContain(page);
		if (keep) expect(things()).toContain(keep.thing);
		for (const does of ['read', ...(keep ? ['take'] : [])]) { const u = fightContent.rooms[f(s).room]!.uses!.find((u) => u.does === does)!; place(s, u.x, u.y); expect(s.near?.does).toBe(does); }
		goBack(s);
		expect(things()).not.toContain(page);
	});
	test.each(own)('%s: whatever its nests dropped is still there with the lights on, out on the platform and back too, and it heals her', (station) => {
		const s = arrive(station), nests = f(s).growth.filter((e) => e.nest), was = f(s), heals = () => { const { length } = f(s).hearts, { x, y } = f(s).hearts[0]!; place(s, x, y); run(s, 0.1); expect(f(s).hearts.length).toBeLessThan(length); expect(s.run.health).toBe(s.run.full - f(s).hearts.length); };
		Object.assign(was, { nextWave: 1e6, coming: [], growth: [...nests] });
		for (const e of nests) Object.assign(e, { health: 0.1, rust: 1, rusting: 1, timer: 1e6, second: 1e6 });
		// Well away from all of them.
		const { up } = Object.fromEntries(s.content.rooms[was.room]!.uses!.map((u) => [u.does, u]));
		for (let i = 0; i < 400 && f(s) === was; i++) { Object.assign(was.player, { x: up!.x, y: up!.y, safe: 99 }); s.step(STILL); }
		const lying = f(s).hearts.length;
		expect([f(s).lights, lying]).toEqual(['on', nests.length * 2]);
		// A walkway takes them to its end, and leaves them there.
		run(s, 60);
		expect(f(s).hearts).toHaveLength(lying);
		s.run.full = 20;
		s.run.health = s.run.full - lying;
		heals();
		const { length } = f(s).hearts;
		expect(length).toBeGreaterThan(0);
		goBack(s);
		run(s, 20);
		goOn(s);
		expect(f(s).hearts).toHaveLength(length);
		run(s, 20);
		while (f(s).hearts.length) heals();
	});
	test.each(own)('%s: a bot rides out to it, finds its way in, lights it and gets home', (station) => {
		const { from, to } = near(station), s = start(RIVET, from, fightContent);
		s.run.health = s.run.full = 1e3;
		expect(play(s, to, new Bot(3), 60, 'busy', false, true)).toMatchObject({ won: true, home: true, stuck: false });
	});
	test.each(own)('%s: a hit never knocks her into leaving, and she can still walk out', (station) => {
		const s = arrive(station), up = s.content.rooms[f(s).room]!.uses!.find((u) => u.does === 'up')!, still = STILL;
		Object.assign(f(s), { growth: f(s).growth.filter((e) => e.nest), coming: [], does: [] });
		s.run.health = s.run.full = 1e3;
		for (const e of f(s).growth) Object.assign(e, { stun: 1e6, timer: 1e6, second: 1e6 });
		// Hit on the far side of her from the stairs, so that's where she goes.
		place(s, up.x + up.reach + 6, up.y);
		f(s).player.safe = 0;
		hurt({ content: s.content, run: s.run, fight: f(s) }, { x: f(s).player.x + 10, y: up.y }, 'crawler');
		const { player: p } = f(s), on = () => Math.hypot(p.x - up.x, p.y - up.y) < up.reach;
		for (let t = 0; t < 0.9; t += 1 / 60) { run(s, 1 / 60, still); expect([p.safe > 0, on() && s.near !== null]).toEqual([true, false]); }
		expect(on()).toBe(true);
		// She needn't step off it. It's hers as soon as she's stopped blinking, and another hit there doesn't take it away.
		run(s, 0.4, still);
		expect([p.safe > 0, s.near?.does]).toEqual([false, 'up']);
		hurt({ content: s.content, run: s.run, fight: f(s) }, { x: p.x + 10, y: p.y }, 'crawler');
		run(s, 0.1, still);
		expect([p.safe > 0, on(), s.near?.does]).toEqual([true, true, 'up']);
	});
	test.each(own)('%s: she can leave in the middle, and it\'s as she left it when she goes back', (station) => {
		const s = arrive(station), { nests } = f(s), [first, second] = f(s).growth.filter((e) => e.nest);
		Object.assign(first!, { health: 0.1, rust: 1, rusting: 1 });
		run(s, 0.5);
		second!.health = 7;
		s.run.health = 3;
		goBack(s);
		expect(f(s)).toMatchObject({ kind: 'station', nests: 0, growth: [], over: null });
		expect([s.run.health, s.camp(), s.near?.does]).toEqual([3, null, 'down']);
		run(s, 5);
		expect([f(s).over, s.run.lit.includes(station)]).toEqual([null, false]);
		goOn(s);
		// It's still out of as many as there were.
		expect(f(s)).toMatchObject({ kind: 'beyond', lights: 'off', nests });
		expect(f(s).growth.filter((e) => e.nest)).toHaveLength(nests - 1);
		expect(f(s).growth.filter((e) => e.nest).map((e) => e.health)).toContain(7);
		done(s);
		expect(s.run.lit).toContain(station);
	});
	test.each(own)('%s: going down in there ends the shift, and nothing\'s lit', (station) => {
		const s = arrive(station);
		s.run.health = 1;
		const e = f(s).growth.find((e) => e.nest)!;
		put(s, CRAWLER, 200, 120, { stun: 0 });
		for (let i = 0; i < 60 * 60 && s.run.phase === 'fight' && !f(s).over; i++) { const c = f(s).growth.find((g) => !g.nest && g.stun <= 0); if (c) place(s, c.x, c.y); s.step(STILL); if (e.health < 1) e.health = 1; }
		run(s, 5);
		expect([s.run.phase, s.run.lit.includes(station)]).toEqual(['over', false]);
	});
	test.each(own)('%s: waking up there is waking on the lit platform, whichever of the two she was in', (station) => {
		const { from } = near(station), s = done(arrive(station));
		for (const camp of [s.camp()!, goBack(s).camp()!]) {
			const again = Shift.wake(fightContent, JSON.parse(JSON.stringify(camp)), { kind: 'day', lines: from.lines, lit: [...from.lit, station] })!;
			expect(again.run.fight).toMatchObject({ kind: 'stop' });
			goOn(again);
			expect(f(again)).toMatchObject({ kind: 'beyond', lights: 'on', growth: [] });
		}
	});
});
