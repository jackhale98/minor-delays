import { expect, test } from 'vitest';
import { body } from '../src/rules/boss.ts';
import { fightContent } from '../src/content/index.ts';
import { offShot } from '../src/rules/parts.ts';
import type { Fight, Shot } from '../src/rules/state.ts';
import { ways } from './bosses.ts';
import { f, STILL } from './rules.ts';

// Bosses are drawn a good way behind where they stand. Rivets used to stop in the air around them.

test.each(ways)('%s: what she fires gets as far as its skin, and all of it lands', (_, there) => {
	const s = there(), boss = () => f(s).boss!, { size, skin } = fightContent.enemies[boss().kind]!;
	expect(skin).toBeLessThan(size);
	f(s).nextWave = 1e6;
	const hold = (dx: number, dy: number) => { s.run.health = s.run.full; for (const e of f(s).growth) if (e.nest) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 }); Object.assign(f(s).player, { x: Math.max(20, Math.min(f(s).width - 20, boss().x + dx)), y: Math.min(f(s).bottom, boss().y + dy) }); };
	for (let i = 0; i < 1500 && !(body(f(s)) && !(boss().wakes! > 0)); i++) { hold(boss().riding ? -120 : 40, 60); s.step(STILL); }
	// One that comes and goes takes longer, and it's gone on a little by the time this looks.
	const moves = (fightContent.enemies[boss().kind]!.behavior as { afoot?: boolean }).afoot, steps = moves ? 900 : 240;
	let fired = 0;
	for (const [dx, dy] of boss().riding ? [[-90, -20], [-130, 0], [-170, 40]] as const : [[60, 60], [-50, 70], [0, 60]] as const) for (let i = 0; i < steps; i++) {
		hold(dx, dy);
		boss().marks = [];
		if (boss().riding) boss().riding!.open = 3;
		// Up in the roof there's nothing to hit.
		if (boss().roost) { boss().roost!.down = true; Object.assign(boss(), { doing: 'slumps', left: 3 }); }
		const e = body(f(s))!, was: Shot[] = [...f(s).shots];
		s.step(STILL);
		for (const o of was) if (!f(s).shots.includes(o) && offShot(s.run as { fight: Fight }, o, e) < size + 3) { fired++; expect(offShot(s.run as { fight: Fight }, o, e), `${dx}, ${dy}`).toBeLessThan(Math.max(skin!, 8) + (moves ? 11 : 0)); }
		else if (!f(s).shots.includes(o)) expect(o.left, 'it ran out, and never got near').toBeLessThanOrEqual(0);
	}
	expect(fired).toBeGreaterThan(20);
});

test.each(ways)('%s: it stays where it is, whatever\'s rolled into it', (_, there) => {
	const s = there(), boss = () => f(s).boss!;
	// One that lives in the roof goes where it likes up there.
	if (boss().roost) return;
	// And one that's on its feet goes after her.
	if ((fightContent.enemies[boss().kind]!.behavior as { afoot?: boolean }).afoot) return;
	f(s).nextWave = 1e6;
	const at = new Set<string>();
	for (let i = 0; i < 60 * 45; i++) {
		s.run.health = s.run.full;
		for (const e of f(s).growth) if (e.nest) Object.assign(e, { health: 0.01, rust: 1, rusting: 1 });
		if (!boss().riding && boss().wakes === null) Object.assign(f(s).player, { x: boss().x + 40, y: boss().y + 60 });
		s.step(STILL);
		const e = body(f(s));
		if (e && !boss().within) at.add(`${e.x},${e.y}`);
	}
	// Where it comes up, and where the wall holds it to from then on.
	expect(at.size).toBeLessThan(3);
});
