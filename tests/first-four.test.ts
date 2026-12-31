import { expect, test } from 'vitest';
import { fightContent } from '../src/content/index.ts';
import { STEP } from '../src/rules/fight.ts';
import { wave } from '../src/rules/growth.ts';
import { hash } from '../src/rules/random.ts';
import { COIL, empty, f, put, RIVET, thing, away } from './rules.ts';

// The crawler, the eel, the lamp-eater and the nest were here before there were any others. These numbers were made with the game as
// it was then, so they only change if one of the four does. If that's on purpose, put the new number in. The rivet gun's two were made again when it began to hit whatever's right on top of her, and all four when the eel's puddles stopped going through walls and nobody could lean through the end of a car any more.
const FOUR = ['crawler', 'eel', 'lamp-eater', 'nest'];
/** Half a minute with all four in a car, and everything about them boiled down to a number. */
function plays(weapon: string, seed: number, out: number): number {
	const content = structuredClone(fightContent);
	for (const id of Object.keys(content.enemies)) if (!FOUR.includes(id)) delete content.enemies[id];
	const s = empty(weapon, content), fight = f(s);
	Object.assign(s.run, { seed, health: 1e6, full: 1e6 });
	away(s, out);
	Object.assign(fight, { twists: {}, shorts: false, braking: 9 });
	thing(s, 'pole', 150, 112);
	thing(s, 'puddle', 260, 120, 20);
	FOUR.forEach((kind, i) => put(s, kind, 60 + i * 110, 90 + i % 2 * 40, { stun: 0, timer: 1, second: 2, health: 60, full: 60 }));
	let all = 0;
	for (let i = 0; i < 30 / STEP; i++) {
		if (i % 360 === 0) wave({ content, run: s.run, fight }, 3);
		const t = i * STEP, walks = t % 2.2 < 1.3;
		s.step({ x: walks ? Math.cos(Math.floor(t / 2.2) * 2.1) : 0, y: walks ? Math.sin(Math.floor(t / 2.2) * 2.1) : 0, dash: i % 400 === 0, special: i % 700 === 5, bait: i % 900 === 9 });
		if (i % 6 === 0) all = hash(`${all}${JSON.stringify([s.run.seed, s.run.health, s.run.killed, fight.growth.map((e) => [e.kind, e.x, e.y, e.vx, e.health, e.stage, e.timer, e.stun, e.face]), fight.spits.length, fight.coming.length, fight.things.length])}`);
	}
	return all;
}
test('the first four play as they did before there were more', () => {
	expect([plays(RIVET, 1, 1), plays(RIVET, 2, 12), plays(COIL, 3, 1), plays(COIL, 4, 12)]).toEqual([3724265765, 3596553657, 610865566, 1921769916]);
});
