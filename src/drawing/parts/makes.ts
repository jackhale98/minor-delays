import type { Doing } from '../../rules/parts/makes.ts';
import { rests } from '../../rules/parts.ts';
import type { ThingHere } from '../../rules/state.ts';
import { block } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A belt with whatever's on it going by, and a machine at the end that puts it together.

/** How far apart the slats on the belt are, how far down its drawing they go, and how deep they are. */
const SLATS = { each: 11, row: 2, deep: 7 };
/** How many times a second the machine comes down, how long the shutter stays up, and how long it's stopped for with nothing to show for it. */
const BEATS = 4, OPEN = 1.1, JAMS = 1;

/** How deep the line on the floor is, and how much the floor behind it lights up. */
const LINE = { deep: 2, glows: 0.16 };

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm }) => {
	const find = (all: ThingHere[], kind?: string) => all.find((t) => t.kind === kind);
	const corner = (t: ThingHere, frame = 'whole') => { const { image } = sprites.still('things', t.kind, frame); return { image, x: Math.round(t.x) - Math.floor(image.width / 2), y: Math.round(t.y) - image.height }; };
	/** What the machine's up to, once it's been made to do anything. */
	const doing = ({ now }: Doing, time: number): string => {
		if (now.works !== null) return calm || Math.floor(time * BEATS) % 2 ? 'works1' : 'works2';
		return now.last === 'made' && now.ago < OPEN ? 'open' : now.last === 'jammed' && now.ago < JAMS ? 'jams' : 'whole';
	};
	return {
		// The floor on the belt's side of the line comes up while she's on it, which is when she's aiming at the belt.
		laid({ fight }, { part }) {
			const press = find(fight.things, part.press), left = press?.box?.[2] ?? part.to, top = part.row + 1, { player: p } = fight;
			if (rests(fight) || !p || p.y >= part.line || p.x < left) return;
			g.globalAlpha = LINE.glows;
			block(g, palette.w!, left, top, fight.width - left, part.line - LINE.deep - top);
			g.globalAlpha = 1;
			block(g, palette.y!, left, part.line - LINE.deep, fight.width - left, LINE.deep);
		},
		stands({ fight }, here) {
			const { part, now } = here, belt = find(fight.things, part.belt), press = find(fight.things, part.press), out: [number, () => void][] = [];
			if (belt) out.push([belt.y + 0.1, () => {
				const { image, x, y } = corner(belt), goes = !rests(fight) && now.set && now.works === null ? now.set.x : 0, left = Math.max(x, part.to);
				for (let at = left + (((goes - left) % SLATS.each) + SLATS.each) % SLATS.each; at < Math.min(x + image.width, fight.width); at += SLATS.each) { block(g, palette.j!, at, y + SLATS.row, 2, SLATS.deep); block(g, palette.q!, at, y + SLATS.row, 1, SLATS.deep); }
			}]);
			const frame = rests(fight) ? 'whole' : doing(here, fight.time);
			if (press && frame !== 'whole') out.push([press.y + 0.1, () => { const { image, x, y } = corner(press, frame); g.drawImage(image, x, y); }]);
			return out;
		},
		lights({ fight }, { part, now }) {
			const out: [number, number, number][] = [];
			// So she can see what's coming, right along it.
			for (const e of fight.growth) if (now.set?.ids.includes(e.id)) out.push([e.x, e.y - 22, 34]);
			if (!rests(fight)) out.push([part.out.x, part.out.y - 24, now.works !== null ? 58 : 40]);
			return out;
		}
	};
};
