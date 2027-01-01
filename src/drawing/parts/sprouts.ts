import { type Doing, SHRIVELS, wide } from '../../rules/parts/sprouts.ts';
import { aloft } from '../../rules/habits.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Mushrooms taller than she is, and what comes out of them. It's pale, so whatever's in it is a shadow. Her lamp clears a bit of it round her, and nothing that's flying at her is ever behind it.

/** How tall one gets, and how wide its stalk and its cap are. */
const TALL = 40, STALK = 7, CAP = 26;
/** How thick it is, how far over the floor it goes up, and how flat it lies. */
const THICK = 0.88, UP = 16, FLAT = 0.72;
/** What a shadow in it looks like: how dark, and how long growth takes to turn into one. */
const SHADOW = 0.5;
/** How far in from its edge she is before it's all she can see, and how her lamp thins it out: how much of the way, and how much of it goes. */
const EDGE = 14, LAMP = [[1.12, 0.35], [1, 0.6], [0.88, 1]] as const;

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	let off: HTMLCanvasElement | null = null;
	return {
		stands(_, { part, now }) {
			return now.caps.map((c) => [c.y, () => {
				const up = Math.min(1, c.age / part.grows), down = c.goes === undefined ? 1 : 1 - c.goes / SHRIVELS, tall = Math.round(TALL * up * down), cap = Math.round(CAP * (0.4 + 0.6 * up) * (0.5 + 0.5 * down)), x = Math.round(c.x), y = Math.round(c.y);
				block(g, palette.k!, x - (STALK >> 1) - 1, y - tall, STALK + 2, tall + 1);
				block(g, palette.H!, x - (STALK >> 1), y - tall, STALK, tall);
				block(g, palette.I!, x + 1, y - tall, 3, tall);
				oval(g, palette.k!, x, y - tall, cap / 2 + 1, 9);
				oval(g, palette.c!, x, y - tall, cap / 2, 8);
				oval(g, palette.C!, x, y - tall + 4, cap / 2 - 2, 3);
				for (const [dx, dy] of [[-6, -3], [2, -5], [7, -1]] as const) block(g, palette.w!, x + dx, y - tall + dy, 3, 2);
			}] as [number, () => void]);
		},
		glow(s, { part, now }) {
			if (!now.puffs.length) return;
			const { fight } = s, p = fight.player;
			off ??= document.createElement('canvas');
			if (off.width !== fight.width || off.height !== fight.bottom + 40) { off.width = fight.width; off.height = fight.bottom + 40; }
			const c = off.getContext('2d')!;
			c.clearRect(0, 0, off.width, off.height);
			for (const o of now.puffs) { const r = wide(part, o); for (let i = 0; i < 9; i++) { const a = i * 0.7 + (calm ? 0 : o.age * 0.25), far = i ? r * 0.5 : 0, big = i ? r * 0.52 : r * 0.7; oval(c, palette[i % 3 ? 'I' : 'S']!, o.x + Math.cos(a) * far, o.y - UP + Math.sin(a) * far * FLAT, big, big * FLAT); } }
			// From in there it's everywhere but round her lamp, because that's as far as she can see.
			const deep = Math.max(0, ...now.puffs.map((o) => Math.min(1, (wide(part, o) - Math.hypot(o.x - p.x, o.y - p.y)) / EDGE)));
			if (deep > 0) { c.globalCompositeOperation = 'destination-over'; c.globalAlpha = deep; block(c, palette.I!, 0, 0, off.width, off.height); c.globalAlpha = 1; }
			// Shadows, for whoever's in it.
			c.globalCompositeOperation = 'source-atop';
			for (const e of fight.growth) if (e.health > 0 && !aloft(s, e)) { const { size } = s.content.enemies[e.kind]!; c.globalAlpha = SHADOW; oval(c, palette.k!, e.x, e.y - size * 0.9, size * 0.95, size); }
			c.globalCompositeOperation = 'destination-out';
			if (deep > 0) for (const [share, clears] of LAMP) { c.globalAlpha = clears; oval(c, '#000000', p.x, p.y - 10, part.sees * share, part.sees * share * FLAT); }
			c.globalAlpha = 1;
			c.globalCompositeOperation = 'source-over';
			g.globalAlpha = THICK;
			g.drawImage(off, 0, 0);
			g.globalAlpha = 1;
			for (const o of fight.spits) { block(g, palette.P!, o.x - 2, o.y - 8, 4, 4); block(g, palette.w!, o.x - 1, o.y - 7, 2, 2); }
		}
	};
};
