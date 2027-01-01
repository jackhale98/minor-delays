import { GOOD, hum, off, pipeAt, type Doing, manyOf, sounding, SWING } from '../../rules/parts/rings.ts';
import { rests } from '../../rules/parts.ts';
import { block, ring } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Plain shapes, for trying it out.

const NOTES = ['a', 'b', 'c', 'y', 'o', 'w', 'n', 'M'];
export const draw: Draw<Doing> = ({ g, art, calm }) => {
	const { palette } = art, ink = (i: number) => palette[NOTES[i % NOTES.length]!] ?? palette.w!;
	return {
		wall(s, here) {
			const { part, now } = here, { fight } = s, many = manyOf(here), lean = now.swing * Math.cos(now.at / part.period * Math.PI * 2), loud = sounding({ now });
			block(g, palette.k!, part.from - 6, 8, part.to - part.from + 12, 3);
			for (let i = 0; i < part.many; i++) {
				const x = part.from + (i + 0.5) * (part.to - part.from) / part.many, rang = now.rang[i]!, shake = rang < 1.2 && !calm ? Math.sin(rang * 60) * 2 * (1 - rang / 1.2) : 0, tall = 44 - i * 2;
				block(g, palette.k!, x - 4 + shake, 10, 8, tall + 2);
				block(g, rang < 1.2 || loud ? ink(i) : palette.g!, x - 3 + shake, 11, 6, tall);
				if (rang < 0.6) for (const r of [0, 5]) ring(g, ink(i), x, 34, 8 + rang * 40 + r, 8 + rang * 40 + r);
				const hx = x - 12 + lean * 9;
				block(g, palette.t ?? palette.n!, x - 12, 10, 1, 20);
				block(g, palette.y!, hx - 3, 29, 7, 6);
			}
			if (now.lane !== null && !fight.over) for (let i = 0; i < many; i++) { const x = now.lane + (i - (many - 1) / 2) * 11; block(g, palette.k!, x - 6, 52, 12, 10); block(g, palette.w!, x - 3, 55, 2, 2); block(g, palette.w!, x + 2, 55, 2, 2); }
		},
		floor(s, { part, now }) { if (now.lane !== null) { g.globalAlpha = 0.25; block(g, sounding({ now }) ? ink(pipeAt(part, now.lane)) : palette.g!, now.lane - 22, s.fight.top, 44, 14); g.globalAlpha = 1; } },
		stands(_, here) {
			const { part, now } = here;
			return part.levers.map(({ x, y }): [number, () => void] => [y + 1, () => {
				const lean = now.swing * Math.cos(now.at / part.period * Math.PI * 2), good = off(here) <= GOOD && !now.pushed && now.swing >= SWING.still;
				for (let i = 0; i < 24; i++) block(g, good ? palette.y! : palette.w!, x + lean * i * 0.8 - 1, y - 8 - i, 3, 1);
				block(g, good ? palette.y! : palette.o!, x + lean * 19 - 4, y - 36, 8, 6);
				block(g, palette.k!, x - 16, y - 50, 32, 5); block(g, sounding(here) ? palette.y! : palette.g!, x - 15, y - 49, 30 * now.swing, 3); block(g, palette.w!, x - 15 + 30 * SWING.rings, y - 50, 1, 5);
			}]);
		},
		glow(s, here) { if (!rests(s.fight)) for (const e of s.fight.growth) { const h = hum(here, e); if (!h) continue; const r = s.content.enemies[e.kind]!.size + 5 + (calm ? 0 : (s.fight.time * 14) % 8); ring(g, ink(h.pipe), e.x, e.y - 6, r, r * 0.7); } }
	};
};
