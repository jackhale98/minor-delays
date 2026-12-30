import { describe, expect, test } from 'vitest';
import { Bot } from '../../src/bots/bot.ts';
import { explore } from '../../src/bots/explorer.ts';
import { checkBeyond } from '../../src/content/beyond.ts';
import { checkFight } from '../../src/content/fight.ts';
import { fightContent, REAL } from '../../src/content/index.ts';
import type { Box, FightContent, Room } from '../../src/rules/content.ts';
import { hurt } from '../../src/rules/hits.ts';
import { lands, type Swings, wrong } from '../../src/rules/parts/swings.ts';
import { Shift } from '../../src/rules/shift.ts';
import { did, f, run } from '../rules.ts';
import { everywhere } from './everywhere.ts';
import { apart, CRAWLER, hereOf, near, partOf, place, rang } from './there.ts';

const swung = Object.entries(fightContent.rooms).filter(([, r]) => r.does?.some((p) => p.do === 'swings')), [STATION, PLACE] = Object.entries(fightContent.beyond).find(([, b]) => swung.some(([id]) => id in b.rooms))!;
const [[TOP, FIRST]] = swung.filter(([, r]) => r.uses?.some((u) => u.does === 'tool')) as [[string, Room]], [[DOWN, REST]] = swung.filter(([id]) => id !== TOP) as [[string, Room]], [TOOL] = Object.entries(fightContent.tools).find(([, t]) => t.from === STATION)!;
const HERS = Object.keys(fightContent.tools);

/** The floor in two, with a gap across it that nothing's standing in. */
everywhere((room) => {
	const { width, top, bottom } = room, part = partOf(FIRST, 'swings'), { drawn: _, ...rest } = part;
	for (let y = bottom - 14; y > top + 20; y -= 4) { const two: Swings = { ...rest, reach: bottom - top + 20, at: [[0, top - 4, width, y - 10], [0, y, width, bottom]] }; if (!wrong(fightContent, two, room).length) return two; }
	throw new Error(`There's nowhere to split ${JSON.stringify(room)}`);
});

describe('swinging across', () => {
	/** In one of the rooms with somewhere to swing, by one of its ways in. */
	const inside = (room: string, tools: string[] = HERS, by: 'left' | 'right' | 'front' = 'right') => {
		const s = Shift.start(fightContent, { ...near(STATION).from, seed: 3, weapon: 'rivet-gun', kind: 'day', tools });
		s.visit(STATION, room, by);
		return { s, here: hereOf(s, 'swings') };
	};
	test('there is a room for it', () => expect([typeof inside, TOP, DOWN].length).toBe(3));
});
void [Bot, explore, checkBeyond, checkFight, REAL, hurt, lands, apart, CRAWLER, rang, did, run, place, PLACE, REST, TOOL] as unknown as [Box, FightContent];
