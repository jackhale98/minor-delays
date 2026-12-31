import { expect, test } from 'vitest';
import { Bot } from '../src/bots/bot.ts';
import { fightContent } from '../src/content/index.ts';
import { soon } from '../src/rules/parts.ts';
import type { Input } from '../src/rules/state.ts';
import { arrive, hush } from './parts/there.ts';
import { empty, f } from './rules.ts';

test('every try starts at a different point of the same walk', () => {
	const goes = (seed: number) => { const { x, y }: Input = new Bot(seed).input(empty()); return `${x.toFixed(2)} ${y.toFixed(2)}`; }, ways = [1, 2, 3, 4, 5, 6].map(goes);
	expect(new Set(ways).size).toBe(ways.length);
	expect(goes(3)).toBe(ways[2]);
});
test('once it\'s getting out of the way of something, it doesn\'t turn back into it', () => {
	// Where what's coming follows her about, so there's nowhere to stand and wait for it.
	const [station] = Object.entries(fightContent.beyond).find(([, b]) => fightContent.rooms[b.in]!.does?.some((p) => p.do === 'lobs'))!;
	let turns = 0, dodged = 0;
	for (const seed of [1, 2]) {
		const s = hush(arrive(station)), bot = new Bot(seed);
		let last: Input | null = null;
		for (let i = 0; i < 60 * 25 && s.run.phase === 'fight'; i++) {
			const act = bot.input(s), near = soon({ content: s.content, run: s.run, fight: f(s) }, f(s).player).some(({ left }) => left < 0.8);
			if (near) dodged++;
			if (near && last && last.x * act.x + last.y * act.y < -0.2) turns++;
			last = near ? act : null;
			s.run.health = s.run.full;
			s.step(act);
		}
	}
	expect(dodged).toBeGreaterThan(60);
	expect(turns).toBe(0);
});
