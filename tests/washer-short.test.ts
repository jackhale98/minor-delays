import { expect, test } from 'vitest';
import { fightContent as content, lines, rails } from '../src/content/index.ts';
import home from '../content/home.json' with { type: 'json' };
import { fallsShort } from '../src/drawing/hose.ts';
import { fits, Looking } from '../src/play/look.ts';

// With a boss up and out of reach the washer's drawn spraying toward it and falling short. It's only drawn, so the rules have to go on as they did.

const from = { seed: 3, weapon: 'rivet-gun', kind: 'day', lines: Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)])), lit: [home.station], tools: Object.keys(content.tools) };

/** Schedule Adjustment, up and out of its drum unless it's said not, with her standing this far from it with the pressure built and nothing else about. */
function at(far: number, open = 99) {
	const it = new Looking(content, from, { line: home.line, station: home.station }, fits(content, lines, home.station, { room: 'flat-car', at: 'place-orhte', hour: '', weapon: 'fire-hose', growth: '' }));
	const { shift } = it, run = shift.run, fight = run.fight!, boss = () => fight.growth.find((e) => e.id === fight.boss!.id);
	const step = (x: number) => { Object.assign(fight, { growth: boss() ? [boss()!] : [], coming: [], nextWave: 1e6, spits: [] }); Object.assign(fight.player, { x, y: 150, vx: 0, vy: 0, safe: 1e6 }); shift.step({ x: 0, y: 0 }); };
	for (let i = 0; i < 900 && !boss(); i++) step(fight.boss!.x - 60);
	fight.boss!.riding!.open = open;
	const x = boss()!.x - far;
	fight.player.charge = 1;
	for (let i = 0; i < 30; i++) step(x);

	return { run, fight, boss: boss()!, player: fight.player, short: () => fallsShort({ content, run, fight }) };
}

test('out of reach of the boss she sprays toward it, and it costs nothing and does nothing', () => {
	const { player, boss, short, run } = at(190);
	expect(short()).toBeCloseTo(Math.atan2(boss.y - player.y, boss.x - player.x));
	expect([player.jet!.on, player.jet!.left, boss.health, boss.soaked]).toEqual([undefined, player.jet!.of, boss.full, undefined]);
	const before = structuredClone(run);
	short();
	expect(run).toEqual(before);
});
test('nor at one that\'s shut up, where nearer would be no better', () => {
	expect(at(190, 0).short()).toBeNull();
});
test('not in reach, nor with the water out, nor on the move', () => {
	expect(at(80).short()).toBeNull();
	const { player, short } = at(190);
	player.jet!.left = 0;
	expect(short()).toBeNull();
	Object.assign(player.jet!, { left: 1 });
	player.still = 0;
	expect(short()).toBeNull();
});
