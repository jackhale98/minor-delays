import { expect, test } from 'vitest';
import { allIn, bouts, fight, judge, kitFor, savedIn, score } from '../src/bots/fights.ts';
import later from '../src/bots/later.json' with { type: 'json' };
import { fightContent, home } from '../src/content/index.ts';
import { bossOf } from '../src/rules/boss.ts';
import { roomOf } from '../src/rules/cars.ts';
import type { FightContent } from '../src/rules/content.ts';

const all = bouts(), of = (kind: string) => all.filter((b) => b.kind === kind);

test('every station with a fight of its own is in the list, and every boss', () => {
	const at = of('station').map((b) => b.at), { beyond, enemies } = fightContent;
	expect(at).toEqual(expect.arrayContaining(Object.keys(beyond).filter((id) => beyond[id]!.lights)));
	expect(at).not.toContain(home.station);
	expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
	const bosses = Object.keys(enemies).filter((id) => enemies[id]!.behavior.do === 'boss' && !enemies[id]!.hidden);
	expect(of('end').length + of('held').length).toBe(bosses.length);
});
test('so is every room with nests that\'s past the first one, and every kind of car that\'s turned into somewhere', () => {
	const { beyond, rooms, fleets } = fightContent, inner = Object.entries(beyond).filter(([at, b]) => b.lights && !b.hidden && !bossOf(fightContent, at)).flatMap(([, b]) => Object.keys(b.rooms).filter((id) => id !== b.in && rooms[id]!.nests));
	expect(inner.length).toBeGreaterThan(0);
	expect(of('room').map((b) => b.room)).toEqual(expect.arrayContaining(inner));
	expect(of('ride').flatMap((b) => b.room ?? [])).toEqual(Object.values(fleets).flatMap((f) => Object.keys(f?.special ?? {}).filter((id) => !rooms[id]!.hidden)));
});
test('how they last went is kept in a file for each station and each kind of ride, so two people at two stations never change the same one', () => {
	const files = import.meta.glob<{ fights: Record<string, unknown> }>('../src/bots/fights/*.json', { eager: true, import: 'default' }), kept = Object.entries(files).flatMap(([path, { fights }]) => Object.keys(fights).map((id) => [id, path.slice(path.lastIndexOf('/') + 1, -5)]));
	expect(kept.length).toBeGreaterThan(0);
	for (const [id, file] of kept) expect([id, savedIn(id!)]).toEqual([id, file]);
	for (const { id, kind, at } of all) if (kind === 'station' || kind === 'room' || kind === 'end') expect([id, savedIn(id)]).toEqual([id, at]);
	const rides = of('ride').map((b) => savedIn(b.id));
	expect(new Set(rides).size).toBe(rides.length);
});
test('a ride in one kind of car is all in that kind', () => {
	for (const { line, room } of of('ride').filter((b) => b.room)) for (const car of ['1424', '0708', 'a trip/3']) expect(roomOf(allIn(fightContent, line, room!), line, car)).toBe(room);
});
test('on a line that opens after the others, she has everything from the first stop', () => {
	for (const line of later) { expect(of('ride').some((b) => b.line === line)).toBe(true); for (const b of all) if (b.line === line) expect([b.id, kitFor(b, 'rivet-gun').bought]).toEqual([b.id, 'everything']); }
});
test('somebody farther out has more, and nobody goes with a power that does nothing there', () => {
	const near = of('station').toSorted((a, b) => a.far - b.far), last = near.at(-1)!;
	expect(kitFor(near[0]!, 'rivet-gun')).toMatchObject({ bought: 'nothing' });
	expect(kitFor(last, 'rivet-gun').bought).toBe('everything');
	const { powers } = kitFor(last, 'rivet-gun');
	expect(Object.keys(powers)).toHaveLength(Math.ceil(last.stops / 2));
	for (const id of Object.keys(powers)) expect([id, fightContent.powers[id]!.hidden, fightContent.powers[id]!.riding, fightContent.powers[id]!.needs]).toEqual([id, undefined, undefined, undefined]);
});
test('the same fight goes the same way twice, and one with half its growth is easier', () => {
	const b = of('station')[0]!, kit = { weapon: 'rivet-gun', skill: 1, ...kitFor(b, 'rivet-gun') }, soft = structuredClone(fightContent) as FightContent;
	for (const e of Object.values(soft.enemies)) e.health /= 4;
	expect(fight(b, 5, kit)).toEqual(fight(b, 5, kit));
	const seeds = [1, 2, 3, 4], was = seeds.map((seed) => fight(b, seed, kit)), now = seeds.map((seed) => fight(b, seed, kit, soft));
	expect(judge(now)).toMatchObject({ won: 100 });
	expect(score(now, was).seconds).toBeLessThan(0);
});
test('a ride, the end of a place, a room past the first one and a room at home can each be played to the end', () => {
	for (const b of [of('ride')[0]!, of('end')[0]!, of('room')[0]!, of('held')[0]!]) expect([b.id, fight(b, 3, { weapon: 'third-rail-coil', skill: 1, bought: 'everything', powers: { 'deep-lungs': 1 } }).stuck]).toEqual([b.id, false]);
});
test('whatever somebody should look at gets said', () => {
	const went = (won: boolean, hurt: number, seconds: number, stuck = false) => Array.from({ length: 10 }, () => ({ won, hurt, seconds, stuck, hurtBy: {} }));
	expect(judge(went(true, 2, 60)).odd).toEqual([]);
	expect(judge(went(true, 0, 60)).odd).toEqual(['hardly gets touched']);
	expect(judge(went(false, 6, 60)).odd).toEqual(['never wins']);
	expect(judge(went(false, 0, 480, true)).odd).toEqual(['never finished 10 of 10', 'never wins']);
	expect(judge(went(true, 2, 300)).odd).toEqual(['takes 300 seconds']);
});
