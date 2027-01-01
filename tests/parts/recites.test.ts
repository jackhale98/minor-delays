import { describe, expect, test } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { wrong } from '../../src/rules/parts.ts';
import type { Recites } from '../../src/rules/parts/recites.ts';
import type { Happened } from '../../src/rules/state.ts';
import { goIn } from '../../src/rules/beyond.ts';
import { getOffAt } from '../../src/play/trial.ts';
import { f, light, start, STILL } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { ALL, hereOf, hush, near, outAndBack, partOf, place, rang } from './there.ts';

const [ID, ROOM] = Object.entries(fightContent.rooms).find(([, r]) => r.does?.some((p) => p.do === 'recites'))!, AT = Object.keys(fightContent.beyond).find((s) => fightContent.beyond[s]!.rooms[ID])!, PART = partOf(ROOM, 'recites'), [X, Y] = PART.at as [number, number];
// By the back wall, as far as it can be from anything else she could use.
everywhere((room): Recites => {
	const y = room.top + 14, off = (x: number) => Math.min(...(room.uses ?? []).map((u) => Math.hypot(u.x - x, u.y - y) - u.reach), Infinity), xs = Array.from({ length: 21 }, (_, i) => Math.round(room.width * (0.2 + i * 0.03)));
	return { ...PART, at: [room.uses?.length ? xs.sort((a, b) => off(b) - off(a))[0]! : Math.round(room.width / 2), y] };
});

/** In there with the nests still up. Then with nothing left in it, by the machine. */
const there = () => { const s = start(undefined, { ...near(AT).from, seed: 3 }, ALL); getOffAt(s, AT); s.run.beyond = { place: AT, seconds: 0, taken: [], rooms: {} }; goIn(s.content, s.run, ID, null); return hush(s); };
const won = () => { const s = there(); light(s); if (s.run.phase === 'choose') s.choose(s.run.offers[0]!); place(s, X, Y); return s; };
const run = (s: ReturnType<typeof won>, seconds: number): Happened[] => { const all: Happened[] = []; for (let t = 0; t < seconds; t += 1 / 60) { s.step(STILL); all.push(...f(s).happened); } return all; };

describe('an old recording', () => {
	test('there\'s nothing to play while there\'s a fight on', () => {
		const s = there();
		place(s, X, Y);
		expect(s.near?.does).not.toBe('press');
		s.press();
		expect(hereOf(s, 'recites').now.left).toBe(0);
	});
	test('it\'s played from beside the machine, and nowhere else', () => {
		const s = won();
		expect(s.near).toMatchObject({ does: 'press', says: PART.button });
		place(s, X + PART.reach + 2, Y);
		expect(s.near?.says).not.toBe(PART.button);
	});
	test('it says all of it once, for as long as it takes, and then she can play it again', () => {
		const s = won();
		s.press();
		const heard = run(s, PART.lasts - 0.5), said = heard.filter((h) => h.type === 'voice');
		expect(said).toMatchObject([{ says: PART.says, for: PART.lasts }]);
		expect([rang(heard, PART.sounds!.comes!), rang(heard, PART.sounds!.over!), s.near?.does]).toEqual([1, 0, undefined]);
		expect([rang(run(s, 1), PART.sounds!.over!), s.near?.says]).toEqual([1, PART.button]);
	});
	test('it\'s still in there when she comes back', () => {
		const s = outAndBack(won());
		place(s, X, Y);
		expect(s.near?.says).toBe(PART.button);
	});
	test('the machine has to be somewhere she can stand', () => {
		expect(wrong(fightContent, { ...PART, at: [X, ROOM.top - 10] }, ROOM)).toHaveLength(1);
		expect(wrong(fightContent, PART, ROOM)).toEqual([]);
	});
});
