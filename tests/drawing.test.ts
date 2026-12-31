import { describe, expect, test, vi } from 'vitest';
import { art } from '../src/art/index.ts';
import { checkArt, checkLayouts } from '../src/art/check.ts';
import type { Layout } from '../src/art/places.ts';
import { atHour, readPalette, readSheet, stack } from '../src/art/grids.ts';
import { fightContent } from '../src/content/index.ts';
import { holding, lay, spread } from '../src/drawing/pages.ts';
import { flashes, frameOf, pose, remember, selling, watch } from '../src/drawing/pose.ts';
import { Sprites } from '../src/drawing/sprites.ts';
import { Street } from '../src/drawing/street.ts';
import { Trains } from '../src/drawing/trains.ts';
import { camera, fit, tilt } from '../src/drawing/view.ts';
import { STEP } from '../src/rules/fight.ts';
import type { Input } from '../src/rules/state.ts';
import { board, COIL, empty, f, line, put, RIVET, start, stations } from './rules.ts';

/** A canvas nobody looks at. */
const page = () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) });

describe('the art', () => {
	test('there\'s nothing wrong with it', () => expect(checkArt(art, fightContent)).toEqual([]));
	test('what\'s missing or misdrawn is said', () => {
		const broken = structuredClone(art), more = structuredClone(fightContent);
		more.weapons.hammer = more.weapons['rivet-gun']!;
		delete broken.enemies.eel!.frames.move1;
		broken.enemies.crawler!.frames.move1!.rows[0] = 'P?';
		broken.people['track-walker']!.frames.walk1!.notes.weapon![0] = 'sideways';
		delete broken.weapons['rivet-gun']!.frames.down!.notes.muzzle;
		broken.weapons['third-rail-coil']!.frames.level!.notes.pin = [3];
		delete broken.weapons['rivet-gun']!.frames.flash!.notes.pin;
		broken.people['track-walker']!.frames.walk2!.notes.lantern = ['upside-down', 1, 1];
		// Any kit that's dealt out, and any that's laid out by hand.
		for (const kinds of Object.values(broken.rooms)) for (const room of Object.values(kinds)) if ('kinds' in room) Object.values(room.kinds)[0]!.worn.push('wide+ghost'); else { room.bays[0]!.push('gohst'); room.looks = { column: 'collumn' }; }
		const said = checkArt(broken, more).join('\n');
		for (const text of ['There\'s no art/weapons/hammer.txt', 'art/enemies/eel: it needs a frame called [move1]', 'aren\'t all the same length', '? isn\'t in the palette', 'holds a weapon "sideways"', 'carries a lantern "upside-down"', 'art/weapons/rivet-gun [down]: it needs a "muzzle" note', 'art/weapons/third-rail-coil [level]: it needs a "pin" note', 'art/weapons/rivet-gun [flash]: it needs a "pin" note', 'calls for ghost, and', 'calls for gohst, and', 'calls for art/things/collumn.txt']) expect(said).toContain(text);
	});
	test('so is a layout that wouldn\'t fit its room, or wouldn\'t reach the end of it', () => {
		const layouts = Object.entries(art.rooms).flatMap(([place, kinds]) => Object.entries(kinds).filter(([, r]) => !('kinds' in r)).map(([kind]) => [place, kind] as const));
		for (const [place, kind] of layouts) {
			// Only the layouts get looked at again, and only this place's: looking over all the art takes a second, and there are two of these for every layout.
			const wrong = (change: (room: Layout) => void) => { const room = structuredClone(art.rooms[place]![kind]) as Layout; change(room); return checkLayouts({ ...art, rooms: { [place]: { ...art.rooms[place], [kind]: room } } }, fightContent).join('\n'); }, where = `art/places/${place}/kit.json: ${kind} is`;
			expect(wrong((r) => { r.width += 40; r.bays.push(r.bays[0]!); })).toContain(`${where} ${(art.rooms[place]![kind] as Layout).width + 40} wide, and the room's`);
			expect(wrong((r) => { r.bays = r.bays.slice(1); })).toContain('wide, and its bays only reach');
		}
		const lost = structuredClone(art);
		lost.rooms[layouts[0]![0]]!.attic = structuredClone(lost.rooms[layouts[0]![0]]![layouts[0]![1]]!);
		expect(checkArt(lost, fightContent).join()).toContain('attic is for a room there isn\'t');
		const cars = structuredClone(art), [car] = Object.keys(cars.rooms).filter((id) => cars.rooms[id]!.car);
		cars.rooms[car!]!.car!.width += 10;
		expect(checkArt(cars, fightContent).join()).toContain(`art/places/${car}/kit.json: car is`);
	});
	test('so is a chalk mark for something nobody can find', () => {
		const broken = structuredClone(art), marks = Object.values(broken.rooms).flatMap((kinds) => Object.values(kinds)).flatMap((r) => ('also' in r ? [...r.also ?? [], ...r.stands ?? []] : [])), chalk = marks.find((t) => t.until)!;
		chalk.until = 'pianola';
		expect(checkArt(broken, fightContent).join()).toContain(`${chalk.draw} waits for "pianola"`);
	});
	test('so is something that fills the end of a room and doesn\'t say how', () => {
		const id = Object.values(fightContent.barriers).find((b) => b.fills)!.fills!.thing, says = (notes: Record<string, (string | number)[]>) => { const broken = structuredClone(art); Object.assign(broken.things[id]!, { notes }); return checkArt(broken, fightContent).join('\n'); }, needs = `art/things/${id}: it fills one end of a room, so it needs a "fills" note`;
		expect(says({})).toContain(needs);
		expect(says({ fills: ['sideways'] })).toContain(needs);
		expect(says({ water: ['t', 'T'] })).toContain(needs);
		expect(says({ fills: ['air'] })).not.toContain(needs);
	});
	test('so is a page that can\'t be written on', () => {
		const wrong = (change: (whole: { notes: Record<string, (string | number)[]> }, pages: typeof art.pages) => void) => { const broken = structuredClone(art); change(broken.pages.plaque!.frames.whole!, broken.pages); return checkArt(broken, fightContent).join('\n'); };
		for (const [change, said] of [
			[(_, pages) => { pages.scroll = pages.plaque!; }, 'there\'s no content/things/scroll.json to find it on'],
			[({ notes }) => { notes.across = [1, 2, 3]; }, 'its "across" note needs numbers in lots of 2'],
			[({ notes }) => { notes.page = [0, 0, 5, 9999]; }, 'its "page" note needs numbers in lots of 4'],
			[({ notes }) => { delete notes.down; }, 'its "down" note needs numbers'],
			[({ notes }) => { notes.title = ['?']; }, 'its "title" note needs a letter from the palette'],
			[({ notes }) => { notes.clear = [1, 2]; }, 'it needs "wide"'],
			[({ notes }) => { delete notes.wide; }, 'it needs "wide"']
		] as [Parameters<typeof wrong>[0], string][]) expect(wrong(change)).toContain(said);
	});
	test('something for home without a sign is refused, and so are a fifth sign and a tool that doesn\'t fit the case', () => {
		const keeps = Object.values(fightContent.keeps).flatMap((k) => (k.thing && art.things[k.thing]!.notes.sign ? [k.thing] : [])), [tool] = Object.values(fightContent.tools).flatMap((t) => t.thing ?? []), wrong = (change: (own: typeof art) => void) => { const own = structuredClone(art); change(own); return checkArt(own, fightContent).join('\n'); };
		expect(wrong((own) => { delete own.things[keeps[0]!]!.notes.sign; })).toContain(`art/things/${keeps[0]}: it's something for home, so it needs a cardboard sign`);
		// The one a place draws its own way too.
		expect(wrong((own) => { const id = keeps[0]!, plain = structuredClone(own.things[id]!); delete plain.notes.sign; own.things['drawn-again'] = plain; const room = own.rooms.flooded!['flooded-tank']!; if (!('kinds' in room)) room.looks = { [id]: 'drawn-again' }; })).toContain('art/things/drawn-again: it\'s something for home');
		expect(wrong((own) => { keeps.slice(0, 5).forEach((id, i) => { own.things[id]!.notes.sign = [`SIGN${i}`]; }); })).toMatch(/there are \d different signs on things for home, and 4 is the most/);
		expect(wrong((own) => { own.things[tool!]!.notes.sign = ['FREE']; })).toContain(`art/things/${tool}: only something for home has a sign on it`);
		for (const grow of [(rows: string[]) => rows.map((r) => r.padEnd(21, 'k')), (rows: string[]) => [...rows, ...Array<string>(9).fill(rows[0]!)]]) expect(wrong((own) => { const { whole } = own.things[tool!]!.frames; whole!.rows = grow(whole!.rows); })).toContain('and the case tools lie in only has room for 20 by 17');
		expect(wrong((own) => { delete own.tools.case; })).toContain('There\'s no art/tools/case.txt');
		expect(wrong((own) => { delete own.people['track-walker']!.frames.found!.notes.holds; })).toContain('it needs a "holds" note');
	});
	test('a sign says what its note says it does', () => {
		const LETTERS: Record<string, string> = { F: 'kkk kcc kkc kcc kcc', R: 'kkc kck kkc kck kck', E: 'kkk kcc kkc kcc kkk', W: 'kccck kccck kckck kckck ckckc', O: 'kkk kck kck kck kkk', K: 'kck kck kkc kck kck', S: 'kkk kcc kkk cck kkk', N: 'kcck kkck kckk kcck kcck', B: 'kkc kck kkc kck kkc', U: 'kck kck kck kck kkk', G: 'kkk kcc kck kck kkk', ' ': 'c c c c c' };
		const signed = Object.entries(art.things).filter(([, { notes }]) => notes.sign);
		for (const [id, { notes, frames }] of signed) {
			const letters = [...notes.sign!.join(' ')].map((c) => LETTERS[c]!.split(' ')), word = Array.from({ length: 5 }, (_, y) => letters.map((l) => l[y]).join('c')), { rows } = frames.whole!;
			expect(rows.some((_, y) => [...rows[0]!].some((_, x) => word.every((r, j) => rows[y + j]?.startsWith(r, x)))), id).toBe(true);
		}
	});
	test('a file is notes, then frames with notes of their own', () => {
		expect(readSheet('# hello\nfeet 24\n\n[a]\nweapon down 3 -4\n.k\nkk\n[b]\nk')).toEqual({ notes: { feet: [24] }, frames: { a: { notes: { weapon: ['down', 3, -4] }, rows: ['.k', 'kk'] }, b: { notes: {}, rows: ['k'] } } });
		expect(readPalette('# key  color\nk  #10181c  ink')).toEqual({ k: '#10181c' });
		expect(() => readSheet('[a]\nk\n[a]\nk')).toThrow('Two frames are called a');
	});
	test('the view through something is as late as it is outside, and nothing round it changes', () => {
		expect(atHour(['NNNN', 'NNpN', 'NccN', 'NNNN'], { out: [1, 1, 2, 2], night: ['N', 'K', 'c', 'B'] }, 'night')).toEqual(['NNNN', 'NKpN', 'NBBN', 'NNNN']);
		const [id, { notes, frames }] = Object.entries(art.things).find(([, t]) => t.notes.out)!, [x, y, wide, high] = notes.out!.map(Number) as [number, number, number, number], wrong = (change: (own: typeof notes) => void) => { const own = structuredClone(art); change(own.things[id]!.notes); return checkArt(own, fightContent).join('\n'); };
		for (const hour of ['dusk', 'night']) for (const { rows } of Object.values(frames)) {
			const then = atHour(rows, notes, hour), differ = then.flatMap((row, j) => [...row].flatMap((letter, i) => (letter === rows[j]![i] ? [] : [[i, j]])));
			expect(differ.length).toBeGreaterThan(wide * high / 2);
			expect(differ.every(([i, j]) => i! >= x && i! < x + wide && j! >= y && j! < y + high)).toBe(true);
		}
		expect(wrong((own) => { delete own.night; })).toContain('needs a "night" note');
		expect(wrong((own) => { own.dusk = ['N', '?']; })).toContain('needs a "dusk" note');
		expect(wrong((own) => { own.out = [x, y, 999, high]; })).toContain('a view that\'s inside every frame');
	});
	test('an outline goes once round what\'s drawn, and later layers cover earlier ones', () => {
		const p = stack([{ rows: ['aa'], x: 0, y: 0 }, { rows: ['b'], x: 1, y: 0 }], 'k');
		expect(p).toEqual({ x: -1, y: -1, width: 4, height: 3, at: ['', 'k', 'k', '', 'k', 'a', 'b', 'k', '', 'k', 'k', ''] });
		expect(stack([{ rows: ['...', '..a', '...'], x: 5, y: 5 }])).toEqual({ x: 7, y: 6, width: 1, height: 1, at: ['a'] });
		expect(stack([{ rows: ['..'], x: 3, y: 3 }], 'k')).toEqual({ x: 0, y: 0, width: 0, height: 0, at: [] });
	});
});

describe('the view', () => {
	test('game pixels are always whole, and the room always fits', () => {
		for (const [name, w, h, dots] of [['small phone', 568, 260, 2], ['phone', 667, 290, 2], ['Home Screen', 852, 393, 3], ['iPad', 1180, 820, 2], ['iPad mini', 1133, 744, 2], ['laptop', 1440, 900, 1], ['desktop', 2560, 1440, 1]] as const) {
			const v = fit(w * dots, h * dots);
			expect(Number.isInteger(v.scale), name).toBe(true);
			expect(v.rows, name).toBeGreaterThanOrEqual(170);
			expect(v.columns, name).toBeGreaterThanOrEqual(300);
			expect(v.columns * v.scale - w * dots, name).toBeLessThan(v.scale);
		}
		expect(fit(852 * 3, 393 * 3)).toEqual({ scale: 6, columns: 426, rows: 197, drop: 8 });
	});
	test('the camera follows you, stops at the walls, and keeps clear of a notch', () => {
		expect(camera(224, 448, 300)).toBe(74);
		expect([camera(0, 448, 300), camera(448, 448, 300)]).toEqual([0, 148]);
		expect([camera(0, 448, 300, 30), camera(448, 448, 300, 30, 10)]).toEqual([-30, 158]);
		expect(camera(100, 448, 600)).toBe(-76);
		// Beside the buttons at the far right, and in the middle of the screen everywhere else.
		expect([0, 224, 448].map((x) => camera(x, 448, 300, 0, 0, 100))).toEqual([0, 74, 248]);
		expect(camera(448, 448, 300, 30, 10, 100)).toBe(258);
		// A room that fits stays put until you're past the middle of it.
		expect([100, 224, 440].map((x) => camera(x, 448, 460, 0, 0, 100))).toEqual([-6, -6, 88]);
		expect([100, 440].map((x) => camera(x, 448, 600, 0, 0, 100))).toEqual([-76, -52]);
	});
	test('the picture goes down a platform with her, and with the sign up it waits until she\'s nearly at the bottom of the screen', () => {
		const top = 66, bottom = 174, tall = 255, down = Array.from({ length: bottom - top }, (_, i) => top + i);
		expect([72, 100, 118, 146, 172].map((y) => tilt(y, bottom, 174, tall))).toEqual([0, 8, 26, 54, 80]);
		expect([72, 100, 118, 146, 172].map((y) => tilt(y, bottom, 174, tall, 1))).toEqual([0, 0, 0, 0, 26]);
		// Every phone there is, and whatever's between the two as it goes from one to the other.
		for (let rows = 170; rows < tall; rows++) for (const stays of [0, 0.3, 0.7, 1]) {
			const at = down.map((y) => tilt(y, bottom, rows, tall, stays));
			expect(at.every((cy, i) => cy >= 0 && cy <= tall - rows && down[i]! - cy <= Math.max(rows - 28, bottom - 1 - tall + rows)), `${rows} ${stays}`).toBe(true);
			expect(at.slice(1).every((cy, i) => cy - at[i]! >= 0 && cy - at[i]! <= 1), `${rows} ${stays}`).toBe(true);
		}
		expect([0, 1].map((stays) => tilt(118, bottom, 273, tall, stays))).toEqual([-9, -9]);
	});
	test('the whole bus is on the screen beside the buttons, or the end she\'s nearer to', () => {
		const street = new Street(art, 'day', false, ''), nose = 16, floor = 276, tail = 15, drawn = { from: -nose, image: { width: nose + floor + tail } } as Parameters<Street['camera']>[2];
		/** How much of each end is past the edge of the screen, or under the buttons. */
		const past = (x: number, columns: number, clear: { left: number; right: number; buttons: number }) => { const left = street.camera(x, floor, drawn, columns, clear); return [Math.max(0, left + nose), Math.max(0, floor + tail - left - (columns - clear.right - clear.buttons))]; };
		for (const columns of [426, 445, 640]) for (const x of [0, 138, 276]) {
			const [front, back] = past(x, columns, { left: 0, right: 0, buttons: 104 }) as [number, number];
			expect(front, `${columns}, ${x}`).toBe(0);
			// The buttons are round, so the bumper can be in the corner of one.
			expect(back, `${columns}, ${x}`).toBeLessThan(5);
		}
		const small = { left: 0, right: 0, buttons: 97 };
		expect([past(10, 379, small)[0], past(266, 379, small)[1]! < nose]).toEqual([0, true]);
	});
});

test('shots and lightning start at the tip of the tool, on the side she faces', () => {
	// The browser's part isn't needed to work out where something is.
	const sprites = new Sprites(art);
	for (const weapon of Object.keys(art.weapons)) for (const frame of ['fire1', 'fire2', 'fire3']) {
		const at = (left: boolean) => sprites.tip('track-walker', weapon, { frames: [frame], left, light: 'low', flash: false })!, right = at(false);
		// In front of her, below her chin and above her boots, and mirrored when she turns.
		expect(right.x, `${weapon} ${frame}`).toBeGreaterThan(8);
		expect(right.y).toBeLessThan(-5);
		expect(right.y).toBeGreaterThan(-15);
		expect(at(true)).toEqual({ x: -1 - right.x, y: right.y });
	}
	const bare = structuredClone(art);
	delete bare.people['track-walker']!.frames.fire1!.notes.weapon;
	expect(new Sprites(bare).tip('track-walker', RIVET, { frames: ['fire1'], left: false, light: 'low', flash: false })).toBeNull();
});

describe('which frame she\'s in', () => {
	const watching = (weapon = RIVET, s = empty(weapon)) => {
		const m = remember();
		Object.assign(m, { x: f(s).player.x, y: f(s).player.y });
		const go = (seconds: number, input: Input = { x: 0, y: 0 }) => { for (let t = 0; t < seconds; t += STEP) { s.step(input); if (s.run.fight) watch(m, f(s), STEP); } return pose(m, f(s)); };
		return { s, m, go, p: f(s).player };
	};
	test('she stands, walks, and holds the lantern up once she\'s charged', () => {
		const { go } = watching();
		expect(go(0.1)).toMatchObject({ frames: [expect.stringMatching(/^stand/)], light: 'low', left: false });
		expect(go(0.2, { x: -1, y: 0 })).toMatchObject({ frames: [expect.stringMatching(/^walk/)], light: 'some', left: true });
		expect(go(1.2, { x: 1, y: 0 })).toMatchObject({ frames: [expect.stringMatching(/^full/), expect.stringMatching(/^walk/)], light: 'full', left: false });
	});
	test('her feet move with the ground, however hard the stick is pushed', () => {
		for (const push of [0.4, 1]) {
			const { go, p, m } = watching(), from = p.x, seen: string[] = [];
			for (let i = 0; i < 60; i++) { const [name] = go(STEP / 2, { x: push, y: 0 }).frames; if (seen.at(-1) !== name) seen.push(name!); }
			expect(m.walked).toBeCloseTo(p.x - from, 5);
			expect(Math.abs(seen.length - 1 - (p.x - from) / 5.5)).toBeLessThanOrEqual(1);
		}
	});
	test('she kicks with each shot, and the lantern runs down with the release', () => {
		const { s, go, p } = watching();
		put(s, 'crawler', p.x + 100, p.y, { health: 1e6, full: 1e6 });
		go(1.3, { x: 1, y: 0 });
		const lights = new Set<string>(), frames = new Set<string>();
		for (let i = 0; i < 40; i++) { const { frames: [name], light, flash } = go(STEP / 2); lights.add(light); frames.add(name!); expect(flash).toBe(name === 'fire2'); }
		expect([...lights]).toEqual(['full', 'more', 'some', 'low']);
		expect(frames).toContain('fire2');
		expect(frames).toContain('fire3');
	});
	test('the weapon comes up before the first shot and goes down after the last', () => {
		const { s, go, p } = watching(), seen: string[] = [];
		put(s, 'crawler', p.x + 100, p.y, { health: 1e6, full: 1e6 });
		const look = (steps: number) => { for (let i = 0; i < steps; i++) { const [name] = go(STEP / 2).frames; if (seen.at(-1) !== name) seen.push(name!); } };
		go(1.3, { x: 1, y: 0 });
		look(12);
		expect(seen.slice(0, 3)).toEqual(['stop1', 'raise', 'fire2']);
		f(s).growth = [];
		look(150);
		const last = seen.lastIndexOf('raise');
		expect(seen.slice(last - 1, last + 2)).toEqual([expect.stringMatching(/^fire/), 'raise', expect.stringMatching(/^stand/)]);
		// Never between shots.
		expect(seen.filter((name) => name === 'raise')).toHaveLength(2);
	});
	test('walking lowers the weapon, so it comes up again', () => {
		const { s, go, p } = watching();
		put(s, 'crawler', p.x + 100, p.y, { health: 1e6, full: 1e6 });
		go(1.3, { x: 1, y: 0 }); go(0.3); go(0.3, { x: -1, y: 0 });
		expect(go(0.05).frames[0]).toBe('raise');
	});
	test('she comes round facing us when she turns at a run, but not for a wobble of the thumb', () => {
		const { go } = watching(), seen: string[] = [], look = (x: number, seconds: number) => { for (let t = 0; t < seconds; t += STEP) { const [name] = go(STEP / 2, { x, y: 0 }).frames; if (seen.at(-1) !== name) seen.push(name!); } };
		look(1, 0.4); look(-1, 0.3);
		expect(seen.filter((name) => /turn/.test(name))).toEqual(['turn1', 'turn2']);
		look(1, 1.2); seen.length = 0; look(-1, 0.3);
		expect(seen.slice(0, 2)).toEqual(['fullturn1', 'fullturn2']);
		seen.length = 0;
		for (let i = 0; i < 12; i++) look(i % 2 ? 1 : -1, STEP);
		expect(seen.filter((name) => /turn1/.test(name)).length).toBeLessThan(3);
	});
	test('a dash away from what she was shooting isn\'t a turn, and she never faces backward after it', () => {
		const { s, go, p } = watching(), seen: ReturnType<typeof go>[] = [];
		put(s, 'crawler', p.x - 60, p.y, { health: 1e6, full: 1e6 });
		go(0.5, { x: 1, y: 0 }); go(0.6);
		expect(p.face).toBe(-1);
		seen.push(go(STEP / 2, { x: 1, y: 0, dash: true }));
		for (let i = 0; i < 25; i++) seen.push(go(STEP / 2, { x: 1, y: 0 }));
		expect(seen.map(({ left }) => left)).not.toContain(true);
		expect(seen.filter(({ frames: [name] }) => /turn/.test(name!))).toEqual([]);
	});
	test('held at a wall she has a foot on the floor', () => {
		const { go } = watching();
		expect(go(9, { x: 1, y: 0 }).frames).toEqual(['full2', 'walk2']);
	});
	test('at the end of a run her heel digs in, and a step or two just ends', () => {
		// With nothing in her hands to shoot with, as she is at home.
		const after = (seconds: number) => { const { s, go } = watching(), seen: string[] = []; go(seconds, { x: 1, y: 0 }); f(s).player.charge = 0; for (let i = 0; i < 20; i++) { const [name] = go(STEP / 2).frames; if (seen.at(-1) !== name) seen.push(name!); } return seen; };
		expect(after(0.5).slice(0, 3)).toEqual(['stop1', 'stop2', expect.stringMatching(/^stand/)]);
		expect(after(0.05)[0]).toMatch(/^stand/);
	});
	test('a frame can have its own drawing of the lantern', () => {
		vi.stubGlobal('document', { createElement: page });
		const own = structuredClone(art), pose = { frames: ['thrown'], left: false, light: 'low', flash: false } as const, wide = () => new Sprites(own).person('track-walker', RIVET, { ...pose, frames: ['thrown'] }).image.width;
		own.tools.lantern!.frames.long = { rows: ['k'.repeat(90)], notes: {} };
		expect(wide()).toBeLessThan(60);
		own.people['track-walker']!.frames.thrown!.notes.lantern = ['long', 6, 9];
		expect(wide()).toBeGreaterThan(90);
		vi.unstubAllGlobals();
	});
	test('a hit knocks her back, facing what hit her, and doesn\'t touch the lantern', () => {
		for (const side of [1, -1]) {
			const { s, go, p } = watching(COIL);
			go(0.7, { x: 1, y: 0 });
			Object.assign(p, { safe: 0, trail: [] });
			put(s, 'crawler', p.x + side * 4, p.y, { stun: 0 });
			expect(go(STEP * 1.5, { x: 1, y: 0 })).toMatchObject({ frames: ['hurt'], left: side < 0, light: 'more' });
		}
	});
	test('a dash faces where it goes, even if she was facing the other way', () => {
		const { go, p } = watching();
		p.face = 1;
		expect(go(STEP / 2, { x: -1, y: 0, dash: true })).toMatchObject({ frames: ['dash', 'walk1'], left: true });
	});
	test('she braces if she\'s still when the train brakes, and is thrown if she isn\'t', () => {
		const brake = (input: Input) => { const s = start(); board(s); const w = watching(RIVET, s); Object.assign(f(s), { nextWave: 1e6, jolt: null, things: [] }); w.go(0.3, input); f(s).braking = 0.01; return w.go(0.1, input).frames[0]; };
		expect(brake({ x: 0, y: 0 })).toBe('braced');
		expect(brake({ x: 1, y: 0 })).toBe('thrown');
	});
	test('out of health, she goes down and stays down', () => {
		const { s, m, go, p } = watching();
		s.run.health = 1;
		p.safe = 0;
		put(s, 'crawler', p.x + 4, p.y, { stun: 0 });
		expect(go(STEP / 2).frames[0]).toBe('down1');
		go(0.6);
		expect(pose(m, f(s)).frames[0]).toBe('down3');
	});
});

describe('a thing in the room', () => {
	test('catches the light now and then until it\'s been read, unless it\'s broken', () => {
		const seen = (glints: boolean, health: number | null = null) => Array.from({ length: 300 }, (_, i) => frameOf(health, 4, glints, i / 50)).filter((s) => s !== 'whole');
		expect(seen(true).length).toBeGreaterThan(5);
		expect(seen(true).length).toBeLessThan(20);
		expect(new Set(seen(true))).toEqual(new Set(['glint']));
		expect(seen(false)).toEqual([]);
		expect(new Set(seen(true, 1))).toEqual(new Set(['worn']));
	});
	test('that sells things has a light on when there\'s enough to buy one, and drops what\'s bought', () => {
		const uses = fightContent.rooms.home!.uses!.find((u) => u.does === 'machine')!, id = fightContent.rooms.home!.things.find((t) => 'thing' in t && t.x === uses.x && t.up === uses.up)!, { frames } = art.things[(id as { thing: string }).thing]!;
		expect([selling(frames, null, false), selling(frames, null, true)]).toEqual([null, 'ready']);
		const shown = Array.from({ length: 200 }, (_, i) => selling(frames, i / 50, true)!);
		expect(shown.filter((s, i) => s !== shown[i - 1])).toEqual(['out1', 'out2', 'out3', 'out4', 'ready']);
		// Long enough to see what it is.
		expect(shown.filter((s) => s === 'out4').length / 50).toBeGreaterThan(1);
		expect(selling(art.things.workbench!.frames, 0, true)).toBeNull();
	});
});

describe('a tool and something for home', () => {
	/** When something's on over a minute, and for how long each time. */
	const runs = (on: (t: number) => boolean) => { const all: { at: number; lasts: number }[] = []; for (let i = 0, was = false; i < 6000; i++) { const is = on(i / 100); if (is && !was) all.push({ at: i / 100, lasts: 0 }); if (is) all.at(-1)!.lasts += 0.01; was = is; } return all; };
	test('the lamp on a tool\'s case flashes twice and rests, which nothing else does', () => {
		const lamp = runs(flashes), gaps = (all: { at: number }[]) => all.slice(1).map((r, i) => Math.round((r.at - all[i]!.at) * 10) / 10);
		expect(gaps(lamp).slice(0, 40).map((s) => (s < 0.5 ? 'again' : s > 0.9 ? 'rest' : s))).toEqual(Array.from({ length: 40 }, (_, i) => (i % 2 ? 'rest' : 'again')));
		// A page to read catches the light once and rests, so its gaps are all alike.
		expect(new Set(gaps(runs((t) => frameOf(null, undefined, true, t) === 'glint'))).size).toBe(1);
		// Three flashes in any one second is where it starts to be a danger to some people.
		expect(lamp.every((r) => lamp.filter((o) => o.at >= r.at && o.at < r.at + 1).length < 3)).toBe(true);
	});
	test('every tool lies in the same case', () => {
		vi.stubGlobal('document', { createElement: page });
		const own = structuredClone(art), sprites = new Sprites(own), { back, front } = own.tools.case!.frames, [tool] = Object.values(fightContent.tools).flatMap((t) => t.thing ?? []), size = (s: { image: { width: number; height: number }; x: number; y: number }) => [s.image.width, s.image.height, s.x, s.y];
		own.things.key = { notes: {}, frames: { whole: { rows: ['g'.repeat(20), 'g'.repeat(20)], notes: {} } } };
		expect(size(sprites.cased(tool!, false))).toEqual([26, back!.rows.length + front!.rows.length, -13, 1 - back!.rows.length - front!.rows.length]);
		for (const lit of [true, false]) expect(size(sprites.cased('key', lit))).toEqual(size(sprites.cased(tool!, !lit)));
		expect(sprites.cased(tool!, true)).not.toBe(sprites.cased(tool!, false));
		vi.unstubAllGlobals();
	});
});

describe('a page up close', () => {
	const room = { width: 230, height: 126 };
	test('stretches by repeating the rows and columns that can repeat', () => {
		expect(spread(6, [[1, 2], [4, 4]], 11)).toEqual([0, 1, 2, 1, 2, 3, 4, 4, 4, 4, 5]);
		expect(spread(4, [[1, 2]], 4)).toEqual([0, 1, 2, 3]);
		expect(spread(4, [[1, 2]], 2)).toEqual([0, 1, 2, 3]);
	});
	test.each(Object.entries(art.pages))('a %s grows with what\'s on it, and keeps its corners', (_, { frames }) => {
		const page = frames.whole!, corners = (rows: string[]) => [rows[0]!.slice(0, 6), rows[0]!.slice(-6), rows.at(-1)!.slice(0, 6), rows.at(-1)!.slice(-6)], [top, right, bottom, left] = page.notes.clear as [number, number, number, number], most = room.height - top - bottom;
		let last = 0;
		for (const words of [10, 60, 90]) {
			const { rows, boxes, fits } = lay(page, room, (widths) => widths.map(() => words));
			expect(new Set(rows.map((r) => r.length)).size).toBe(1);
			expect(rows[0]!.length).toBeLessThanOrEqual(room.width - left - right);
			expect(corners(rows)).toEqual(corners(page.rows));
			expect(rows.length).toBeGreaterThanOrEqual(last);
			expect(rows.length).toBeLessThanOrEqual(most);
			if (fits) for (const b of boxes) expect(b.h).toBeGreaterThanOrEqual(words);
			// Nothing's written across the edge.
			for (const b of boxes) expect(b.x > 0 && b.y > 0 && b.x + b.w < rows[0]!.length && b.y + b.h < rows.length).toBe(true);
			last = rows.length;
		}
		expect(lay(page, room, (widths) => widths.map(() => 400))).toMatchObject({ fits: false, rows: { length: most } });
	});
	test('her hands hold the book by its bottom corners, and a plaque has a lamp', () => {
		const { hands } = art.tools, held = (id: string) => holding(art.pages[id]!.frames.whole!.notes, hands!.frames, { width: 200, height: 100 });
		expect(held('guidebook').map((h) => [h.x < 0, h.x + h.rows[0]!.length > 200, h.y + h.rows.length > 100])).toEqual([[true, false, true], [false, true, true]]);
		expect(held('plaque')).toHaveLength(1);
	});
});

describe('a train at the platform', () => {
	const { width, doors } = fightContent.rooms.platform!;
	/** A canvas that remembers which pictures were put on it, and how far across. */
	const canvas = () => { const put: [unknown, number][] = [], pen: unknown = new Proxy({}, { get: (_, name) => (name === 'drawImage' ? (image: unknown, x: number) => put.push([image, x]) : name === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true }); return { width: 0, height: 0, put, getContext: () => pen }; };
	test('the car you see at a doorway is the one you step into, both ways', () => {
		vi.stubGlobal('document', { createElement: canvas });
		for (const drawn of [line.id, 'Nobody has drawn it']) for (const direction of [0, 1] as const) for (const count of [1, 2, 3, 6]) for (const trip of ['a', 'b', 'c']) {
			const cars = Array.from({ length: count }, (_, i) => `07${10 + i}`), loads = Array<string>(count).fill('busy');
			for (const door of count > 1 ? [0, 1] : [0]) {
				const s = start();
				f(s).door = door;
				expect(board(s, { trip, direction, to: stations.at(direction ? -1 : 0)!, cars, loads })).toBe(true);
				const trains = new Trains(art, fightContent, drawn, '#0000ff', width, doors!), who = { trip, direction, cars, loads, station: stations.indexOf('place-mvbcl') }, seen = canvas();
				trains.draw(seen.getContext() as CanvasRenderingContext2D, who, 0, 0, 0, width);
				const at = cars.findIndex((_, i) => { const [[image] = []] = (trains.portrait(who, i) as unknown as ReturnType<typeof canvas>).put; return seen.put.some(([shown, left]) => shown === image && trains.doors.some((d) => Math.abs(left + d - doors![door]!) <= 1)); });
				expect(at, `${drawn} ${direction} ${count} ${trip} ${door}`).toBe(s.run.train!.at);
			}
		}
		vi.unstubAllGlobals();
	});
});
