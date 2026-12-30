import { type Doing, placeIn, pulling } from '../../rules/parts/hauls.ts';
import { rests } from '../../rules/parts.ts';
import type { Growth, ThingHere } from '../../rules/state.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Something big, hauled along by two of them in a yoke, and whoever's looking out of it.

/** How far one goes for its wheels to look the way they do in the next drawing. How often a foot comes down in the yoke. */
const TURNS = 2.6, STEPS = 2.4;
/** How far up the chain is at each end of it, and the yoke, on somebody's neck and off it. */
const CHAIN = { coach: 13, yoke: 15 }, NECK = 16, DROPPED = 1;
/** How long whoever's in there stays at one window, and how long before they're all up against the glass and hopping. */
const LOOKS = 3.2, HOPS = 7;

export const draw: Draw<Doing> = ({ g, art: { palette, things }, sprites, calm }) => {
	const find = (all: ThingHere[], { part }: Doing) => all.find((t) => t.kind === part.thing && t.box);
	const notes = (thing: string, name: string) => (things[thing]!.notes[name] ?? []).map(Number);
	const corner = (t: ThingHere): [number, number] => { const { image } = sprites.still('things', t.kind, 'whole'); return [Math.round(t.x) - Math.floor(image.width / 2), Math.round(t.y) - image.height]; };
	/** A face at a window, from the left and top of the glass. */
	const face = (x: number, y: number, up: number, blinks: boolean) => {
		block(g, palette.d!, x + 1, y + 10 - up, 8, up);
		block(g, palette.p!, x + 1, y + 9 - up, 8, 1);
		if (!blinks) for (const eye of [2, 6]) { block(g, palette.h!, x + eye, y + 11 - up, 2, 2); block(g, palette.k!, x + eye + 1, y + 12 - up, 1, 1); }
	};
	const windows = (time: number, here: Doing, t: ThingHere) => {
		const [x, y, each, many] = notes(t.kind, 'panes'), [left, top] = corner(t), { near } = here.now;
		if (many === undefined) return;
		for (let i = 0; i < here.part.inside; i++) {
			const at = time / LOOKS + i * 0.37, nth = calm ? 0 : Math.floor(at), pane = (i * 2 + nth * 3) % many, up = near ? 6 + (calm ? 0 : Math.floor(time * HOPS + i) % 2) : calm ? 6 : Math.min(6, Math.floor((at % 1) * 30), Math.floor((1 - (at % 1)) * 30));
			if (up > 2) face(left + x! + pane * each!, top + y!, up, !near && !calm && (at * 5) % 1 < 0.06);
		}
	};
	const wheels = (t: ThingHere) => {
		const all = notes(t.kind, 'wheels'), row = all.pop()!, [left, top] = corner(t), { image } = sprites.still('things', 'coach-wheel', `turn-${((Math.floor(t.x / TURNS) % 3) + 3) % 3 + 1}`);
		for (const x of all) g.drawImage(image, left + x - Math.floor(image.width / 2), top + row - Math.floor(image.height / 2));
	};
	return {
		looks(s, here, e: Growth) { return here.now.team.includes(e.id) && pulling(s, here).includes(e) ? { look: 'plain', as: `pulls${calm ? 1 : Math.floor(s.fight.time * STEPS + here.now.team.indexOf(e.id) * 0.5) % 2 + 1}` } : null; },
		stands(s, here) {
			const t = find(s.fight.things, here);
			if (!t) return [];
			const done = here.now.there || rests(s.fight), all: [number, () => void][] = [[t.y + 0.05, () => { wheels(t); if (!done) windows(s.fight.time, here, t); }]];
			if (here.now.there) return all;
			// The yoke, and the chain back from it. On the road when there's nobody to wear it.
			const [a, b] = [placeIn(t, 0), placeIn(t, 1)], worn = pulling(s, here).length > 0, { image } = sprites.still('things', 'yoke-beam', 'whole'), mid = (a.y + b.y) / 2, up = worn ? NECK : DROPPED, x = Math.round(a.x) - 5;
			all.push([worn ? b.y + 0.1 : a.y - 3, () => {
				const from = t.box![2] - 2, high = (k: number) => mid - (CHAIN.coach + ((worn ? CHAIN.yoke : 2) - CHAIN.coach) * k) + (worn ? 0 : Math.sin(k * Math.PI) * 4);
				for (let i = from; i < x; i += 3) { const y = high((i - from) / (x - from)); block(g, palette.k!, i, y - 1, 3, 3); block(g, palette[(i - Math.floor(from)) % 2 ? 'g' : 'G']!, i, y, 2, 1); }
				g.drawImage(image, x - 4, Math.round(mid - up - image.height / 2));
			}]);
			return all;
		},
		lights({ fight }, here) { const t = find(fight.things, here); return t ? [[t.x - 46, t.y - 30, 54], [t.x + 46, t.y - 30, 54], [t.box![2] + 24, t.y - 20, 40]] : []; }
	};
};
