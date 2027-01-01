import { type Doing, type Flat, near, ripe, type Rolls, spot, stand, track } from '../../rules/parts/rolls.ts';
import { clamp } from '../../rules/hits.ts';
import { rests } from '../../rules/parts.ts';
import { TILT } from '../../rules/surroundings.ts';
import type { Fight, Growth } from '../../rules/state.ts';
import type { Draw } from '../parts.ts';

// Flat trucks on rails, and the arches in the back wall they go round behind. The rails are drawn in the floor of the place.

/** The arches, and what's past them. Its numbers go with the drawing of the wall. */
const ARCH = { half: 34, tall: 52, rail: 6 };
/** How long the dust hangs at the middle arch. */
const DUST = 0.45;
const WAYS = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'];

export const draw: Draw<Doing> = ({ g, sprites, calm }) => {
	/** A drawing with the middle of its foot there, or only its bottom `rows` or left `columns`. */
	const put = (thing: string, name: string, x: number, y: number, { rows, columns }: { rows?: number; columns?: number } = {}) => {
		const { image, x: left, y: up } = sprites.still('things', thing, name), h = rows ?? image.height, w = columns ?? image.width;
		if (h > 0 && w > 0) g.drawImage(image, 0, image.height - h, w, h, Math.round(x) + left, Math.round(y) + up + image.height - h, w, h);
	};
	/** Whichever's round there, with how many it had a moment ago, and when somebody last dropped off it. */
	let had: { nest: number | null; many: number } | null = null, dropped = -1;
	/** How far to one side one that's swelling has rocked, more and faster until they're out. */
	const strain = ({ time }: Fight, part: Rolls, f: Flat): number => { const fat = 1 - f.swell / part.swells.for; return calm ? 0 : Math.sin(time * (14 + fat * 18)) * (0.8 + fat * 2.2); };
	const nestOf = (growth: readonly Growth[], f: Flat) => growth.find((e) => e.id === f.nest && e.health > 0);
	return {
		/** Past the arches: the wall over there, and whichever's gone. The room's own wall goes on top, with its boards. */
		past({ fight }, { part, now }) {
			const { around: [l, , r] } = part, { top, growth } = fight, { all, floor } = track(part, top), middle = (l + r) / 2, wide = r - l + 120;
			g.save();
			g.beginPath();
			g.rect(middle - wide / 2, top - ARCH.tall, wide, ARCH.tall);
			g.clip();
			put('loop-behind', 'whole', middle, top);
			for (const f of now.flats) if (f.gone && nestOf(growth, f)) put('truck-past', 'whole', l - 30 + (r - l + 60) * (f.at - floor) / (all - floor), top - ARCH.rail);
			g.restore();
		},
		/** The way it'll come in: its posts fill up as it gets nearer, and are full when it's there. */
		wall({ fight }, { part, now }) {
			const { around: [l, , r] } = part, { top } = fight, { all, floor } = track(part, top), back = now.flats.find((f) => f.ready);
			if (!back) return;
			const far = back.gone ? clamp((back.way > 0 ? back.at - floor : all - back.at) / (all - floor), 0, 1) : 0, x = back.way > 0 ? r : l;
			put('arch-lit', far > 0.9 ? 'full' : 'empty', x, top);
			if (far <= 0.9) put('arch-lit', 'filled', x, top, { rows: Math.round(50 * far) });
		},
		floor(s, here) {
			const { part, now } = here, { top } = s.fight;
			// Somebody's dropped off the one going by the middle arch.
			const gone = now.flats.find((f) => f.gone && f.ready), { around: [l, , r] } = part;
			if (gone && had?.nest === gone.nest && gone.many < had.many) dropped = s.fight.time;
			had = gone ? { nest: gone.nest, many: gone.many } : null;
			const since = s.fight.time - dropped;
			if (dropped >= 0 && since >= 0 && since < DUST) put('arch-dust', `puff${1 + Math.floor(since / DUST * 3)}`, (l + r) / 2, top + 10);
			// Where it'll stop, for her to be beside.
			const back = now.flats.find((f) => f.ready);
			if (back) { const c = spot(part, top, stand(part, top, back.way > 0 ? 0 : part.many - 1)); put('truck-stop', 'whole', c.x, c.y + 13); }
			// Which way it'd go from here.
			const at = rests(s.fight) || s.fight.over ? null : near(s, here);
			if (at) for (let i = 0; i < 3; i++) {
				const on = at.f.at + at.way * (part.long * 0.8 + i * 14 + (calm ? 0 : (s.fight.time * 24) % 14)), c = spot(part, top, on), to = spot(part, top, on + at.way * 3), turn = Math.round(Math.atan2((to.y - c.y) * TILT, to.x - c.x) / (Math.PI / 4));
				if (c.y > top + 3) put('truck-way', `${ripe(at.f) ? 'lit-' : ''}${WAYS[(turn + 8) % 8]}`, c.x, c.y + 4);
			}
			for (const f of now.flats) if (!f.gone) { const c = spot(part, top, f.at); g.globalAlpha = 0.4; put('truck-shadow', 'whole', c.x, c.y + 13); g.globalAlpha = 1; }
		},
		stands({ fight }, { part, now }) {
			return now.flats.filter((f) => !f.gone).flatMap((f): [number, () => void][] => {
				const c = spot(part, fight.top, f.at), nest = nestOf(fight.growth, f), open = f.open > 0 && !!nest, fat = f.swell > 0 ? 1 - f.swell / part.swells.for : 0, on = calm || Math.floor(fight.time * 8) % 2 === 0;
				const rock = f.swell > 0 ? strain(fight, part, f) : 0, worn = !!nest && nest.health < nest.full / 2;
				const looks = !nest ? 'empty' : f.way ? (calm || Math.floor(f.at / 5) % 2 ? 'roll2' : 'roll1') : f.swell <= 0 ? 'still' : Math.abs(rock) < 1 ? 'ready' : rock < 0 ? 'rock-left' : 'rock-right';
				return [[c.y - 3, () => put('flat-truck', looks, c.x, c.y)],
					// It's straining at its door, and the light in there gets out round it, further and further.
					...(f.swell > 0 ? [[c.y + 1, () => put('nest-straining', `${worn ? 'worn-' : ''}${Math.min(4, 1 + Math.floor(fat * 4))}`, c.x + rock, c.y - 2)] as [number, () => void]] : []),
					// Its door's open, and how much longer for.
					...(open ? [[c.y + 1, () => {
						const share = Math.min(1, f.open / part.opens);
						put('open-mark', on ? 'on' : 'blink', c.x, c.y - 3);
						put('open-mark', 'bar', c.x, c.y - 50, { columns: 1 + Math.round(45 * share) });
					}] as [number, () => void]] : [])];
			});
		},
		/** The one to shove, and the way it'll come back, show up across a dark room. */
		lights({ fight }, { part, now }) {
			const fat = now.flats.find((f) => f.swell > 0), back = now.flats.find((f) => f.ready), { around: [l, , r] } = part, all: [number, number, number][] = [];
			if (fat) { const c = spot(part, fight.top, fat.at); all.push([c.x, c.y - 20, 44]); }
			if (back) all.push([back.way > 0 ? r : l, fight.top - 20, 50]);
			return all;
		},
		shut: (_, { now }, e) => { const f = now.flats.find((o) => o.nest === e.id); return !!f && f.open <= 0; },
		shakes: ({ fight }, { part, now }, e) => { const f = now.flats.find((o) => o.nest === e.id); return f && f.swell > 0 ? strain(fight, part, f) : 0; },
		away: (_, { now }, e) => !!now.flats.find((f) => f.nest === e.id)?.gone
	};
};
