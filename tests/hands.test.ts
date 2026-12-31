import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { art } from '../src/art/index.ts';
import { home } from '../src/content/index.ts';
import { pose, remember, watch } from '../src/drawing/pose.ts';
import { Sprites } from '../src/drawing/sprites.ts';
import { stage } from '../src/play/look.ts';
import { swap } from '../src/rules/cabinet.ts';
import { STEP } from '../src/rules/fight.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Input } from '../src/rules/state.ts';
import { ALL, CRAWLER, near } from './parts/there.ts';
import { f, put, start, STILL, WEAPONS } from './rules.ts';

// What's in her hands can change in the middle of anything: at a cabinet, at the workbench, or when the room does.

const page = () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) });
beforeAll(() => { vi.stubGlobal('document', { createElement: page }); });
afterAll(() => { vi.unstubAllGlobals(); });

const [ROOM, { uses }] = Object.entries(ALL.rooms).find(([, r]) => r.uses?.some((u) => u.does === 'swap') && r.does?.some((p) => p.do === 'rattles'))!, [AT] = Object.entries(ALL.beyond).find(([, b]) => b.rooms[ROOM])!, BOARD = uses!.find((u) => u.does === 'swap')!;
const sprites = new Sprites(art), [WHO] = Object.keys(art.people) as [string], PAIRS = WEAPONS.flatMap((a) => WEAPONS.filter((b) => b !== a).map((b) => [a, b] as const));
/** Long enough for a dash, for what comes down at the end of it, and for her to get that up again. */
const FRAMES = 36;

/** Everything it takes to draw her, a step at a time. */
function drawn(s: Shift) {
	const m = remember();
	return (input: Input): void => {
		s.step(input);
		watch(m, f(s), STEP);
		const now = pose(m, f(s)), it = sprites.person(WHO, s.run.weapon, now);
		sprites.tip(WHO, s.run.weapon, now);
		sprites.grip(WHO, now);
		expect(it.image).toBeTruthy();
	};
}
/** By the cabinet with that in her hands and the other one in there, wound up, and something next to her or not. */
function by(has: string, other: string, beside: boolean): Shift {
	const s = stage(ALL, { seed: 3, weapon: has, kind: 'day', lines: near(AT).from.lines, lit: [AT], owns: WEAPONS }, { line: home.line, station: home.station }, { room: ROOM, at: AT, hour: '', weapon: '', growth: '' });
	s.run.beyond!.hung = other;
	s.run.health = s.run.full = 1e6;
	Object.assign(f(s).player, { x: BOARD.x, y: BOARD.y + 8, charge: 1, fire: 0 });
	if (beside) for (const x of [14, 66]) put(s, CRAWLER, BOARD.x + x, BOARD.y + 8, { health: 1e6, full: 1e6 });
	return s;
}

describe('another weapon in the middle of something', () => {
	test.each(PAIRS)('%s, then %s, on any frame of a dash or a swing', (has, other) => {
		for (const beside of [true, false]) for (const first of [{ x: 1, y: 0, dash: true }, { x: 0, y: 0, special: true }, STILL]) for (let at = 0; at < FRAMES; at++) {
			const s = by(has, other, beside), step = drawn(s);
			step({ x: 1, y: 0 });
			step(first);
			for (let i = 0; i < at; i++) step(STILL);
			expect(swap({ content: s.content, run: s.run, fight: f(s) })?.id).toBe(other);
			const p = f(s).player, { x } = p;
			expect([p.heft, p.jet, p.volley, p.charge]).toEqual([undefined, undefined, null, 0]);
			for (let i = 0; i < 20; i++) step(STILL);
			// And she can still walk.
			for (let i = 0; i < 20; i++) step({ x: 1, y: 0 });
			expect(p.x).toBeGreaterThan(x + 5);
		}
	}, 60000);
	test('at the workbench, and going down to the platform, she has let go of the last one', () => {
		for (const [has, other] of PAIRS) for (let at = 0; at < FRAMES; at += 3) {
			const s = start(has, { lights: true }), step = drawn(s), p = f(s).player;
			Object.assign(p, { heft: { falls: 0, stays: 0.2 }, charge: 1 });
			step(STILL);
			s.getReady({ weapon: other });
			expect([s.run.weapon, p.heft, p.charge]).toEqual([other, undefined, 0]);
			step(STILL);
		}
	});
});
test('she just stands there when there\'s no drawing of what she\'s doing', () => {
	const own = structuredClone(art), all = new Sprites(own), at = (frames: string[], weapon: string) => all.person(WHO, weapon, { frames, left: false, light: 'low', flash: false });
	for (const weapon of WEAPONS) for (const frame of [...Object.keys(art.people[WHO]!.frames), 'nothing-like-it']) expect(at([frame], weapon).image).toBeTruthy();
	const [weapon] = WEAPONS as [string], held = art.people[WHO]!.frames.fire1!.notes.weapon![0] as string;
	delete own.weapons[weapon]!.frames[held];
	const plain = new Sprites(own), draw = (frame: string) => plain.person(WHO, weapon, { frames: [frame], left: false, light: 'low', flash: false }), { x, y, image: { width, height } } = draw('fire1'), stood = draw('stand1');
	expect([x, y, width, height]).toEqual([stood.x, stood.y, stood.image.width, stood.image.height]);
});
