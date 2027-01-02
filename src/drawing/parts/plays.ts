import { type Doing, FAST, going, lined, offers, played } from '../../rules/parts/plays.ts';
import { rests } from '../../rules/parts.ts';
import type { Sim, ThingHere } from '../../rules/state.ts';
import { block, line, ring } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A note she plays: how it goes out over the floor, who it'd throw into a nest, and how long until she can play another.

/** Two notes with a bar across them. */
export const NOTES = ['..#####', '..#####', '..#...#', '..#...#', '.##..##', '###.###', '##..##.'];
/** How long its keys stay down. */
const DOWN = 0.7;
/** The note on the floor: how far behind its edge each ring after the first is, and how long the last of it takes to go. */
const RINGS = { apart: 11, many: 4, goes: 0.3, calm: 0.7 };
/** What floats up off it as it dies away: how many at first, how long each takes, and how far it goes up and to the side. There are fewer and fewer, and the last of them is there until she can play again. */
const RISES = { many: 4, takes: 2.2, up: 46, side: 11 };
/** The big one over it when she can: how far up, how much bigger, how far it bobs, and how long it takes to come, with a flash. */
const READY = { up: 78, times: 2, bobs: 2, comes: 0.5 };
/** Over whoever'd go into a nest: how far up, and how fast it bobs. */
const OVER = { up: 11, bobs: 3 };
/** Round a nest that's jammed: how many, how far out, how far up, and how fast they go round. */
const JAMMED = { many: 3, wide: 17, tall: 5, up: 26, turns: 2.6 };
/** How far apart the dots are on the way there. */
const DOTS = 6;

export const draw: Draw<Doing> = ({ g, art, sprites, calm }) => {
	const { palette } = art;
	/** When each of them was last still going, so there's a flash as it's ready. */
	const last = new Map<number, number>();
	const notes = (x: number, y: number, color: string, times = 1) => {
		const left = Math.round(x) - 3 * times, top = Math.round(y) - 7 * times;
		for (const [ink, dx, dy] of [[palette.k!, -1, 0], [palette.k!, 1, 0], [palette.k!, 0, -1], [palette.k!, 0, 1], [color, 0, 0]] as const) NOTES.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') block(g, ink, left + i * times + dx, top + j * times + dy, times, times); });
	};
	/** Those a note would send into a nest, from each one she can play. */
	const all = (s: Pick<Sim, 'content' | 'fight'>, here: Doing) => (rests(s.fight) || s.fight.over ? [] : played(s, here.part).filter((t) => !going(here, t)).flatMap((t) => lined(s, here.part, t)));
	const frame = (t: ThingHere, here: Doing, lit: boolean) => { const n = going(here, t), { frames } = art.things[t.kind]!, name = n && (n.age < DOWN ? 'played' : lit ? null : 'resting'); return name && frames[name] ? name : null; };
	return {
		floor(s, here) {
			const { fight } = s;
			// At home it isn't there until she's brought it back.
			if (!played(s, here.part).length) return;
			// Where they'd go, once she's near enough to play it.
			if (offers(s, here)) {
				g.globalAlpha = 0.8;
				for (const { e, nest } of all(s, here)) { let n = 0; line(e.x, e.y, nest.x, nest.y, (x, y) => { if (n++ % DOTS < 2) block(g, palette.y!, x, y, 1, 1); }); }
				g.globalAlpha = 1;
			}
			// It's on the floor, so it stops at the wall.
			g.save();
			g.beginPath();
			g.rect(0, fight.top, fight.width, fight.bottom - fight.top + 4);
			g.clip();
			for (const n of here.now.notes) {
				const { reach } = here.part, out = n.age * FAST, after = Math.max(0, n.age - reach / FAST);
				if (calm) { if (n.age < RINGS.calm) { g.globalAlpha = 1 - n.age / RINGS.calm; for (const r of [reach, reach - 1]) ring(g, palette.w!, n.x, n.y, r, r); g.globalAlpha = 1; } continue; }
				if (after > RINGS.goes) continue;
				for (let i = 0; i < RINGS.many; i++) {
					const r = Math.min(reach, out) - i * RINGS.apart;
					if (r <= 0) continue;
					g.globalAlpha = (1 - after / RINGS.goes) * (1 - i / RINGS.many);
					for (const wide of i ? [0] : [0, 1, 2]) ring(g, palette[i ? 'a' : 'w']!, n.x, n.y, r - wide, r - wide);
				}
				g.globalAlpha = 1;
			}
			g.restore();
		},
		stands(s, here) {
			return played(s, here.part).flatMap((t): [number, () => void][] => {
				const quiet = rests(s.fight), name = frame(t, here, quiet), n = going(here, t);
				if (!name && !n) return [];
				return [[t.y + 0.1, () => {
					if (name) { const { image, x, y } = sprites.still('things', t.kind, name); g.drawImage(image, Math.round(t.x) + x, Math.round(t.y) + y); }
					const gone = n!.age / here.part.rests;
					for (let i = 0; i < Math.ceil(RISES.many * (1 - gone)); i++) {
						const up = calm ? (i + 0.5) / RISES.many : (n!.age / RISES.takes + i / RISES.many) % 1, side = Math.sin(up * 5 + i * 2) * RISES.side + (i - 1.5) * 9;
						g.globalAlpha = Math.min(1, (1 - up) * 1.6);
						notes(t.x + side, t.y - 34 - up * RISES.up, palette[i % 2 ? 'M' : 'w']!);
					}
					g.globalAlpha = 1;
				}]];
			});
		},
		glow(s, here) {
			// Yellow is for what she can do now: over the piano, and over whoever it'd throw into a nest.
			if (!rests(s.fight) && !s.fight.over) for (const t of played(s, here.part)) {
				const { time } = s.fight;
				if (going(here, t)) { last.set(t.id, time); continue; }
				const was = last.get(t.id), since = was === undefined || was > time ? Infinity : time - was, comes = Math.min(1, since / READY.comes);
				if (comes < 1 && !calm) for (const r of [0, 3]) { g.globalAlpha = 1 - comes; ring(g, palette.y!, t.x, t.y - READY.up + 26, 14 + comes * 44 - r, 14 + comes * 44 - r); }
				g.globalAlpha = 1;
				notes(t.x, t.y - READY.up + 14 - (calm ? 0 : (1 - comes) * 8 + Math.sin(time * OVER.bobs) * READY.bobs), palette.y!, READY.times);
			}
			for (const [i, { e }] of all(s, here).entries()) notes(e.x, e.y - Math.max(10, s.content.enemies[e.kind]!.size * 2) - OVER.up + (calm ? 0 : Math.sin(s.fight.time * OVER.bobs + i) * 1.5), palette.y!);
			for (const e of s.fight.growth) {
				if (e.stun <= 0 || e.health <= 0 || rests(s.fight) || !here.now.notes.some((n) => n.jammed.includes(e.id))) continue;
				for (let i = 0; i < JAMMED.many; i++) { const a = (calm ? 0 : s.fight.time * JAMMED.turns) + i * Math.PI * 2 / JAMMED.many; notes(e.x + Math.cos(a) * JAMMED.wide, e.y - JAMMED.up + Math.sin(a) * JAMMED.tall, palette[i ? 'w' : 'a']!); }
			}
		},
		lights: (s, here) => played(s, here.part).map((t): [number, number, number] => [t.x, t.y - 14, rests(s.fight) || !going(here, t) ? 66 : 30])
	};
};
