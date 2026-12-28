import { expect, test } from 'vitest';
import { art } from '../src/art/index.ts';
import { fightContent } from '../src/content/index.ts';
import { gone, Growing } from '../src/drawing/growing.ts';
import { STEP } from '../src/rules/fight.ts';
import type { Growth } from '../src/rules/state.ts';
import { empty, f, put } from './rules.ts';

const watching = () => {
	const s = empty(), g = new Growing(fightContent), p = f(s).player;
	s.run.health = 1e6;
	const go = (seconds: number) => { for (let t = 0; t < seconds; t += STEP) { s.step({ x: 0, y: 0 }); for (const h of f(s).happened) g.happen(h, f(s)); g.step(f(s), STEP); } };
	return { s, g, p, go, look: (e: Growth) => g.frame(e, art.enemies[e.kind]!) };
};

test('something that only touches you gets ready, opens up before it gets to you, and grabs', () => {
	const { s, p, go, look } = watching(), e = put(s, 'crawler', p.x + 60, p.y, { stun: 0, health: 1e6, full: 1e6 }), seen: string[] = [], at: number[] = [];
	p.safe = 0;
	for (let i = 0; i < 400 && seen.at(-1) !== 'strike'; i++) { go(STEP / 2); const name = look(e).replace(/\d/, ''); if (seen.at(-1) !== name && name !== 'hurt') { seen.push(name); at.push(Math.hypot(e.x - p.x, e.y - p.y)); } }
	expect(seen.filter((name, i) => seen.indexOf(name) === i)).toEqual(['move', 'ready', 'poised', 'strike']);
	// It hurts from 9 pixels away.
	expect(at[seen.indexOf('ready')]).toBeGreaterThan(25);
	expect(at[seen.indexOf('poised')]).toBeGreaterThan(14);
	// Just after a hit it can't hurt her, so it stays closed and doesn't hide her.
	go(0.4);
	expect(look(e)).toMatch(/^(move|ready|hurt)/);
});
test('a crowd doesn\'t all open up at once', () => {
	const { s, p, g, look } = watching(), all = Array.from({ length: 10 }, (_, i) => put(s, 'crawler', p.x + Math.cos(i) * 14, p.y + Math.sin(i) * 14, { stun: 0 }));
	p.safe = 0;
	for (let i = 0; i < 9; i++) { g.step(f(s), STEP); expect(all.filter((e) => look(e).startsWith('poised'))).toHaveLength(3); }
});
test('a warning shows even while it\'s being hit', () => {
	const { s, g, p, go, look } = watching(), e = put(s, 'lamp-eater', p.x + 100, p.y, { stun: 0, stage: 1, timer: 0.5, health: 1e6, full: 1e6 });
	g.step(f(s), STEP);
	g.happen({ type: 'hit', id: e.id, kind: e.kind, x: e.x, y: e.y }, f(s));
	go(STEP / 2);
	expect(look(e)).toMatch(/^poised/);
});
test('growth comes out of the front of a nest, and what dies is left behind for a moment', () => {
	const { s, g, p, go } = watching(), nest = put(s, 'nest', p.x + 90, p.y - 10, { nest: true, stun: 0 }), e = put(s, 'crawler', nest.x + 18, nest.y, { stun: 0.4 });
	expect(g.happen({ type: 'spawn', id: e.id, kind: e.kind, x: e.x, y: e.y }, f(s))).toMatchObject({ x: nest.x, y: nest.y + 4 });
	expect(g.place(e)).toMatchObject({ x: nest.x, y: nest.y + 4 });
	expect(g.place(e).depth).toBeGreaterThan(nest.y);
	go(0.45);
	expect(g.place(e)).toEqual({ x: e.x, y: e.y, depth: e.y });
	g.happen({ type: 'die', id: e.id, kind: e.kind, x: e.x, y: e.y }, f(s));
	expect(g.last(g.dying[0]!)).toBe('dying1');
	expect(g.last({ ...g.dying[0]!, age: gone(art.enemies.crawler!.notes) })).toBe('dying3');
});
test('a nest that has lost half its health looks it', () => {
	const { s, g, go, look } = watching(), nest = put(s, 'nest', 200, 120, { nest: true, second: 2 });
	expect(look(nest)).toMatch(/^move/);
	nest.health = nest.full / 2 - 1;
	expect(look(nest)).toMatch(/^worn-move/);
	// Its door doesn't come back each time it's hit.
	go(STEP);
	g.happen({ type: 'hit', id: nest.id, kind: nest.kind, x: nest.x, y: nest.y }, f(s));
	go(STEP);
	expect(look(nest)).toMatch(/^worn-/);
});
test('a nest\'s young never start behind it', () => {
	const { s } = watching(), nest = put(s, 'nest', 200, 120, { nest: true, stun: 0, timer: 0.1, health: 1e6, full: 1e6 }), born: number[] = [];
	f(s).player.x = 420;
	for (let i = 0; i < 60 * 90; i++) { s.step({ x: 0, y: 0 }); for (const h of f(s).happened) if (h.type === 'spawn' && Math.abs(h.x - nest.x) < 20) born.push(h.y - nest.y); f(s).growth = [nest]; s.run.health = 1e6; }
	expect(born.length).toBeGreaterThan(9);
	expect(Math.min(...born)).toBeGreaterThanOrEqual(0);
});
