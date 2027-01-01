import { afterEach, describe, expect, test, vi } from 'vitest';
import { art } from '../src/art/index.ts';
import { fightContent } from '../src/content/index.ts';
import { Scene } from '../src/drawing/scene.ts';
import { BEAT, BEATS, waking } from '../src/drawing/waking.ts';
import { Bot, buttons } from '../src/bots/bot.ts';
import { bosses } from '../src/music/index.ts';
import { body, nameless, seen, vigor } from '../src/rules/boss.ts';
import type { Behavior } from '../src/rules/content.ts';
import { hurt } from '../src/rules/hits.ts';
import { archways } from '../src/rules/home.ts';
import { nailed } from '../src/rules/parts/glazes.ts';
import { MEANS, Shift } from '../src/rules/shift.ts';
import type { Input } from '../src/rules/state.ts';
import { LINES, ways } from './bosses.ts';
import { f, run, settle, STILL } from './rules.ts';

// A boss getting up. It's the same for all of them: three bars, on the beat, and nothing counts until it's up.

const boss = (s: Shift) => f(s).boss!, its = (s: Shift) => fightContent.enemies[boss(s).kind]!, takes = (s: Shift) => (its(s).behavior as Extract<Behavior, { do: 'boss' }>).wakes;
/** Just as it stirs, with this much else still alive in there. */
function stirs(there: () => Shift, others = 0): Shift {
	const s = there(), some = f(s).growth.find((e) => e.nest);
	f(s).growth = f(s).growth.filter((e) => e.nest);
	if (some) for (let i = 0; i < others; i++) f(s).growth.push({ ...structuredClone(some), id: 900 + i, nest: false, asleep: true, x: 60 + i * 30, y: f(s).bottom - 20 });
	for (const e of f(s).growth) if (e.nest) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
	f(s).nextWave = 1e6;
	for (let i = 0; i < 600 && boss(s).wakes === null; i++) { if (!boss(s).riding) Object.assign(f(s).player, { x: boss(s).x + 40, y: boss(s).y + 60 }); s.step(STILL); }
	expect([boss(s).wakes! > 0, boss(s).id]).toEqual([true, null]);
	return s;
}
const until = (s: Shift, wakes: number) => { while (boss(s).id === null && boss(s).wakes! > wakes) s.step(STILL); };

describe.each(ways)('%s, getting up', (_, there) => {
	test('takes three bars of its music, and has a name and its health coming up for the last two', () => {
		const s = stirs(there), tune = bosses[its(s).tune!]!;
		expect(60 / tune.speed).toBeCloseTo(BEAT, 6);
		expect(tune.pieces.wakes!.bars * tune.bar).toBe(BEATS);
		expect(takes(s)).toBeCloseTo(BEATS * BEAT, 2);
		expect([seen(f(s)), vigor(f(s))]).toEqual([false, 0]);
		expect(nameless(f(s))).toBeCloseTo(BEATS * BEAT / 3, 1);
		until(s, BEATS * BEAT * 2 / 3 - 0.02);
		expect([seen(f(s)), nameless(f(s))]).toEqual([true, 0]);
		expect(vigor(f(s))).toBeLessThan(0.02);
		until(s, 0);
		expect([!!body(f(s)), seen(f(s)), vigor(f(s))]).toEqual([true, true, 1]);
	});
	test('is never less of a warning than it was: 3 seconds, and 1.7 of them with its name up', () => {
		const s = stirs(there);
		expect(takes(s)).toBeGreaterThan(3);
		expect(takes(s) - nameless(f(s))).toBeGreaterThan(1.7);
	});
	test('leaves her alone, wherever she goes, and there\'s nothing of it to hit', () => {
		const s = stirs(there), { player } = f(s), spots = new Set<number>(), health = s.run.health;
		player.safe = 0;
		for (let i = 0; boss(s).id === null; i++) {
			const input: Input = { x: i % 120 < 60 ? 1 : -1, y: i % 40 < 20 ? 0.5 : -0.5 };
			s.step(input);
			spots.add(Math.round(player.x));
			if (boss(s).id === null) expect([body(f(s)), boss(s).marks, f(s).growth, f(s).spits, f(s).coming]).toEqual([undefined, [], [], [], []]);
		}
		expect(spots.size).toBeGreaterThan(30);
		expect(s.run.health).toBe(health);
	});
	test('takes everything else in there with it', () => {
		const s = there(), room = f(s).growth.some((e) => e.nest);
		if (!room) return;
		const all = stirs(there, 5), into = f(all).happened.filter((h) => h.type === 'die' && h.into);
		expect(into.length).toBeGreaterThanOrEqual(5);
		for (const h of into) expect(h).toMatchObject({ into: { x: boss(all).x, y: boss(all).y } });
		expect(f(all).growth).toEqual([]);
	});
	test('closing the page halfway is all right, and it\'s asleep when she\'s back', () => {
		for (const wakes of [5, 3, 0.4]) {
			const s = stirs(there);
			until(s, wakes);
			// At home there's nothing to come back to. She's just at home.
			const { lit, opened } = s.run, camp = s.camp();
			if (!camp) continue;
			const back = Shift.wake(fightContent, JSON.parse(JSON.stringify(camp)), { kind: 'day', lines: LINES, lit, tools: Object.keys(fightContent.tools), opened: [...opened] })!;
			run(back, 1);
			expect([back.run.fight!.boss?.wakes ?? null, back.run.fight!.over]).toEqual([null, null]);
		}
	});
	test('dying halfway is all right, and it isn\'t up after that', () => {
		const s = stirs(there);
		until(s, 2.5);
		s.run.health = 1;
		f(s).player.safe = 0;
		hurt({ content: s.content, run: s.run, fight: f(s) }, { x: f(s).player.x + 5, y: f(s).player.y }, 'test');
		expect(s.run.health).toBe(0);
		for (let i = 0; i < 600 && s.run.fight; i++) s.step(STILL);
		expect(s.run.end ?? f(s).over).toBe('down');
	});
	test('the fight after it is the same one, however long it took', () => {
		/** The first 25 seconds from when it's up, played by a bot that's only just picked up the phone. */
		const fight = (wakes: number) => {
			const s = stirs(there);
			boss(s).wakes = wakes;
			until(s, 0);
			Object.assign(f(s).player, { x: boss(s).riding ? 100 : boss(s).x + 40, y: f(s).bottom - 15, vx: 0, vy: 0, still: 1, moved: 0, charge: 0, safe: 0 });
			s.run.health = s.run.full = 60;
			const bot = new Bot(7, 1);
			for (let i = 0; i < 25 * 60; i++) { buttons(s, bot); s.step(bot.input(s)); }
			const { x, y } = f(s).player;
			return { health: s.run.health, its: vigor(f(s)), stage: boss(s).stage, turn: boss(s).turn, dice: s.run.seed, x: Math.round(x), y: Math.round(y) };
		};
		const now = fight(BEATS * BEAT);
		expect(now.its).toBeLessThan(1);
		expect(fight(3)).toEqual(now);
	});
	test('she can walk out halfway, and it starts all over if she comes back', () => {
		const s = there(), { x, y } = f(s).player, { room } = f(s), [arch] = archways({ content: s.content, run: s.run, fight: f(s) });
		// There's no getting off a train that's moving.
		if (boss(s).riding) return;
		const woken = stirs(there), push = arch ? { x: 0, y: -1 } : { x: x < 40 ? -1 : 1, y: 0 };
		until(woken, 3);
		// Some of them only have stairs out.
		const up = fightContent.rooms[room]!.uses?.find((u) => u.does === 'up');
		if (nailed(f(woken)) || (!arch && up && !fightContent.rooms[room]!.leads)) {
			Object.assign(f(woken).player, { x: up!.x, y: up!.y });
			run(woken, MEANS);
			if (nailed(f(woken))) woken.press();
			run(woken, 0.5);
			expect([nailed(f(woken)), boss(woken).id]).toEqual([false, null]);
			settle(woken).goUp();
			expect(f(woken).room).not.toBe(room);
			// There's no way down yet to one that's still being tried out.
			if (fightContent.beyond[woken.run.at.station]?.hidden) return;
			const down = fightContent.rooms[f(woken).room]!.uses!.find((u) => u.does === 'down')!;
			Object.assign(f(woken).player, { x: down.x, y: down.y });
			woken.goDown();
			expect([f(woken).room, boss(woken).wakes, boss(woken).id]).toEqual([room, null, null]);
			return;
		}
		Object.assign(f(woken).player, arch ? { x: arch.x, y: arch.y + 1 } : { x, y });
		run(woken, 1, push);
		expect(f(woken).room).not.toBe(room);
		// passage.test.ts goes back in through the arch.
		if (arch) return;
		for (let i = 0; i < 120 && f(woken).room !== room; i++) run(woken, 0.02, { x: -push.x, y: -push.y });
		expect([f(woken).room, boss(woken).wakes, boss(woken).id]).toEqual([room, null, null]);
	});
});

describe('on screen', () => {
	afterEach(() => { vi.unstubAllGlobals(); });
	/** Draws all of it, with a canvas that only remembers how dark it was and how far the picture was moved, on every frame. */
	function watch(there: () => Shift, calm: boolean) {
		const frames: { beats: number; dark: number; at: string }[] = [], now = { dark: 0, at: '' };
		const pen: unknown = new Proxy({}, {
			get: (_, name) => (/^create.*Gradient$/.test(String(name)) ? () => ({ addColorStop() {} }) : name === 'measureText' ? () => ({ width: 6 }) : name === 'setTransform' ? (_a: number, _b: number, _c: number, _d: number, x: number, y: number) => { if (x || y) now.at = `${x},${y}`; } : /^(create|get)ImageData$/.test(String(name)) ? (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-1)! * n.at(-2)! * 4) }) : () => {}),
			set: (_, name, to) => { const [, dark] = (name === 'fillStyle' && /^rgba\(\d+,\d+,\d+,([\d.]+)\)$/.exec(String(to))) || []; if (dark) now.dark = Math.max(now.dark, Number(dark)); return true; }
		}), canvas = () => ({ width: 0, height: 0, getContext: () => pen }) as unknown as HTMLCanvasElement;
		vi.stubGlobal('document', { createElement: canvas });
		const s = there(), scene = new Scene(canvas(), art, fightContent, calm), here = { name: '', color: '#000', read: 0, sky: 'day' as const }, draw = () => { now.dark = 0; scene.draw(s.run, here, { train: null, stick: null, exits: { down: false, up: false }, name: (id: string) => id }); };
		scene.resize(1136, 520);
		draw();
		if (!boss(s).riding) Object.assign(f(s).player, { x: boss(s).x + 40, y: boss(s).y + 60 });
		for (let i = 0; i < 1200 && boss(s).id === null; i++) {
			for (const e of f(s).growth) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
			s.step(STILL);
			scene.step(s.run, here);
			draw();
			const w = waking(boss(s));
			if (w) frames.push({ beats: w.beats, ...now });
		}
		return frames;
	}
	test.each(ways)('%s: it only ever gets darker until it\'s up, so nothing flashes, and the room jumps on the beat', (_, there) => {
		const frames = watch(there, false), dark = frames.map((x) => x.dark), moves = frames.flatMap((x, i) => (i && x.at !== frames[i - 1]!.at && Math.abs(x.beats % 1) < 0.1 && x.beats > 4 ? [Math.floor(x.beats)] : []));
		expect(frames.length).toBeGreaterThan(300);
		expect(Math.max(...dark)).toBeGreaterThan(0.3);
		for (const [i, d] of dark.entries()) if (i) expect(d, `${frames[i]!.beats}`).toBeGreaterThanOrEqual(dark[i - 1]! - 1e-9);
		expect(new Set(moves).size).toBeGreaterThan(5);
	});
	test.each(ways)('%s: with less motion nothing moves, and the lights and its health still tell it', (_, there) => {
		const frames = watch(there, true).filter((x) => x.beats > 0.5);
		expect(new Set(frames.map((x) => x.at)).size).toBe(1);
		expect(Math.max(...frames.map((x) => x.dark))).toBeGreaterThan(0.3);
	});
	test('it\'s a beat at a time, further on each, and never faster than three a second', () => {
		const all = Array.from({ length: BEATS }, (_, i) => waking({ wakes: BEATS * BEAT - i * BEAT - 1e-6, id: null })!);
		expect(1 / BEAT).toBeLessThan(3);
		expect(all.map((w) => w.bar)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2]);
		for (const [i, w] of all.entries()) if (i) { expect(w.push).toBeGreaterThan(all[i - 1]!.push); expect(w.way).toBe(-all[i - 1]!.way); }
		expect(waking({ wakes: BEATS * BEAT - BEAT * 0.98, id: null })!.push).toBeLessThan(0.01);
		expect([waking({ wakes: null, id: null }), waking({ wakes: -0.01, id: 4 }), waking(null)]).toEqual([null, null, null]);
	});
});
