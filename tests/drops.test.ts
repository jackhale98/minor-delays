import { expect, test } from 'vitest';
import type { Behavior } from '../src/rules/content.ts';
import { body } from '../src/rules/boss.ts';
import { WALL } from '../src/rules/surroundings.ts';
import { fightContent } from '../src/content/index.ts';
import { ways } from './bosses.ts';
import { f, STILL } from './rules.ts';

// A boss drops something to heal with as it goes on to its next stage. She has to be able to walk to it.

test.each(ways)('%s: what it drops is where she can get it', (_, there) => {
	const s = there(), boss = () => f(s).boss!, its = () => fightContent.enemies[boss().kind]!, { stages } = its().behavior as Extract<Behavior, { do: 'boss' }>;
	// Nothing gets through the coat of one on its feet but its own way, and that's in shops.test.ts.
	if ((its().behavior as Extract<Behavior, { do: 'boss' }>).afoot) return;
	for (const e of f(s).growth) if (e.nest) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
	f(s).nextWave = 1e6;
	const keep = () => { s.run.health = s.run.full; }, step = (seconds: number, done: () => boolean) => { for (let i = 0; i < seconds * 60 && !done(); i++) { keep(); s.step(STILL); } };
	for (let i = 0; i < 600 && boss().wakes === null; i++) { if (!boss().riding) Object.assign(f(s).player, { x: boss().x + 40, y: boss().y + 60 }); keep(); s.step(STILL); }
	step(20, () => !!body(f(s)) && !boss().wakes);
	let dropped = 0;
	for (const [i, stage] of stages.entries()) {
		if (!i) continue;
		f(s).hearts = [];
		step(20, () => { const b = body(f(s)); if (b) b.health = Math.min(b.health, b.full * (stage.from - 0.01)); return boss().stage === i; });
		expect(boss().stage).toBe(i);
		const { hearts, width, top, bottom } = f(s);
		expect(hearts.length).toBe(stage.drops ?? 0);
		dropped += hearts.length;
		for (const h of hearts) expect([h.x >= WALL && h.x <= width - WALL, h.y >= top && h.y <= bottom], `${h.x},${h.y}`).toEqual([true, true]);
	}
	expect(dropped).toBeGreaterThan(0);
});
