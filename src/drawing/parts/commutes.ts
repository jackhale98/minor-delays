import { announced, type Doing, doorsOf, edgeOf, MENDED, rolls } from '../../rules/parts/commutes.ts';
import { rests } from '../../rules/parts.ts';
import type { Growth, Sim } from '../../rules/state.ts';
import type { Side, Waiter } from '../../rules/waiting.ts';
import { block, letter, oval, stamp } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { UNDER } from '../rooms.ts';
import { blank, glow } from '../sprites.ts';
import { type TrainId, Trains } from '../trains.ts';

// Trains that end here, on both sides of the platform, the sign that says which one's next and is often wrong, and everybody who's waiting.
// A nest is a cabinet with its door shut, until there's a train in at its end of the platform. See commutes.ts in the rules.

/** How far off the end of the platform a train starts, and how many cars it has. */
const FAR = 760, CARS = 4;
/** How full each train is, from the first on. She can see that before anybody's off it. */
const FULLER = ['quiet', 'busy', 'packed'];
/** The tops of a cabinet's two insulators, from its middle and its foot, and how often one of them sparks when it's charged. */
const SPARKS = { out: 8, up: 29, every: 0.13 };
/** The two signs over the platform, which always say the same: how far each is from halfway between where the trains stop, their top row, how wide and how tall, and what's on them. */
const SIGNS = { apart: 84, y: 33, wide: 104, tall: 17, says: 'READING', arrow: 40 };
/** The others who are waiting, and how many different ones there are. */
const KINDS = ['whole', 'cup', 'hat', 'box'];
/** How long a suitcase takes to go in through the door, and how high it goes on the way. */
const GOES_IN = { lasts: 0.3, high: 16 };
/** How much of the drawing of whoever carries it is the case, from its top, and how far up a cabinet the middle of its door is. */
const CASE = 11, DOOR = 14;
/** The row of the sign that's still telling her when nothing else is moving, from the top of a train on either track to its headlight. */
const HEADLIGHT = 40;

export const draw: Draw<Doing> = ({ g, art, sprites, calm, once }) => {
	const { palette } = art, made = new Map<string, HTMLCanvasElement>(), whole = FULLER.map((load): TrainId => ({ trip: 'ends', direction: 1, station: 0, cars: [], loads: Array<string>(CARS).fill(load) }));
	const which = ({ now }: Doing) => whole[Math.min(now.turn, whole.length) - 1]!;
	let both: Record<Side, Trains> | null = null;
	const trains = (s: Sim, part: Doing['part'], side: Side): Trains => (both ??= Object.fromEntries(([-1, 1] as const).map((way) => [way, new Trains(art, s.content, s.run.at.line, sprites.line?.[1] ?? palette.o!, s.fight.width, doorsOf(part, way))])) as Record<Side, Trains>)[side];
	const waiter = (name: string, right: boolean): HTMLCanvasElement => {
		const key = `${name}/${right}`, kept = made.get(key);
		if (kept) return kept;
		const frame = art.things.waiting!.frames[name]!, [image, on] = blank(frame.rows[0]!.length, frame.rows.length);
		if (right) { on.translate(image.width, 0); on.scale(-1, 1); }
		stamp(on, palette, frame, Math.floor(image.width / 2), image.height);
		made.set(key, image);
		return image;
	};
	/** How far a train has to be moved from where that drawing would stop it, so its last door's at the last of its doors here. */
	const from = (t: Trains, who: TrainId, doors: number[], off: number) => { const { at, left } = t.stop(who); return Math.round(doors.at(-1)! - t.doors.at(-1)! - left - at * t.pitch - off * FAR); };
	const open = ({ part, now }: Doing) => Math.max(0, Math.min(1, Math.min(-now.left * 4, (part.stands + now.left) * 4)));
	/** How far down the room that track's trains are drawn. */
	const row = (s: Sim, side: Side) => (side < 0 ? 0 : s.fight.bottom + UNDER);
	const train = (s: Sim, here: Doing) => {
		const off = rolls(here), { part, now } = here;
		if (off === null) return;
		const t = trains(s, part, now.side), who = which(here);
		g.save(); g.translate(0, row(s, now.side)); t.draw(g, who, from(t, who, doorsOf(part, now.side), off), open(here), 0, s.fight.width, now.side > 0); g.restore();
	};
	/** How far on the light on the rails is, out of 1. */
	const lit = ({ fight }: Sim, { part, now }: Doing) => (!rests(fight) && !fight.over && now.turn && now.left < part.lamp && now.left > 0 ? 1 - now.left / part.lamp : 0);
	const going = (now: Doing['now']) => (now.mended && now.mended.ago < GOES_IN.lasts ? now.mended : null);
	const waits = (w: Waiter, time: number) => {
		const image = waiter(KINDS[w.who % KINDS.length]!, w.face > 0), up = w.goes && !calm ? Math.floor(time * 9 + w.who) % 2 : 0;
		g.globalAlpha = 0.35; oval(g, palette.k!, w.x, w.y, image.width / 2, 2.5); g.globalAlpha = 1;
		g.drawImage(image, Math.round(w.x - image.width / 2), Math.round(w.y) - image.height + 1 - up);
	};
	/** On its way in over the sill, and smaller the further in it is. */
	const goesIn = ({ part }: Doing, n: Growth, { x, y, ago }: NonNullable<Doing['now']['mended']>) => {
		const { image } = sprites.growth({ id: part.carries, sheet: art.enemies[part.carries]! }, 'move1'), far = ago / GOES_IN.lasts, size = 1 - far * 0.5, w = image.width * size, h = CASE * size, cx = x + (n.x - x) * far, cy = y - 18 + (n.y - DOOR - (y - 18)) * far - Math.sin(far * Math.PI) * GOES_IN.high;
		g.drawImage(image, 0, 0, image.width, CASE, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h));
	};
	/** They're down once the platform's lit, and one of them's hers to take. */
	const hung = ({ fight }: Sim) => fight.kind !== 'stop';
	/** Halfway between the two places a train stops. */
	const middle = ({ back, front }: Doing['part']) => Math.round((back.reduce((a, x) => a + x, 0) / back.length + front.reduce((a, x) => a + x, 0) / front.length) / 2);
	const signs = (s: Sim, part: Doing['part']) => (hung(s) ? [-1, 1].map((way) => middle(part) + way * SIGNS.apart) : []);
	/** A sign with nothing on it. */
	const board = (part: Doing['part']) => once(part, 'board', () => {
		const { wide, tall } = SIGNS, [image, on] = blank(wide, tall);
		block(on, palette.k!, 0, 0, wide, tall); block(on, palette.G!, 1, 1, wide - 2, tall - 2); block(on, palette.g!, 1, 1, wide - 2, 1); block(on, palette.q!, 1, tall - 2, wide - 2, 1);
		block(on, palette.k!, 3, 3, wide - 6, tall - 6);
		// The lamps that aren't on.
		for (let y = 4; y < tall - 4; y += 2) for (let x = 4; x < wide - 4; x += 2) block(on, '#1a2426', x, y, 1, 1);
		for (const x of [1, wide - 2]) for (const y of [1, tall - 2]) block(on, palette.k!, x, y, 1, 1);
		return image;
	});
	return {
		shut: ({ fight }, { now }, e) => !!e.nest && !rests(fight) && !now.open.includes(e.id),
		reads: (s) => (hung(s) ? SIGNS.y - 4 : null),
		wall(s, here) { if (here.now.side < 0) train(s, here); },
		// Where everybody's about to get off, once there's a light on the rails.
		floor(s, here) {
			const { part, now } = here, much = lit(s, here), y = edgeOf(s.fight, now.side);
			if (!much) return;
			for (const x of doorsOf(part, now.side)) for (let dy = 0; dy < part.rush; dy++) {
				const half = Math.round(Math.sqrt(part.rush ** 2 - dy ** 2)), at = y - now.side * dy;
				g.globalAlpha = 0.12 + much * 0.14;
				block(g, palette.o!, x - half, at, half * 2, 1);
				g.globalAlpha = 1;
				const next = dy + 1 < part.rush ? Math.round(Math.sqrt(part.rush ** 2 - (dy + 1) ** 2)) : 0;
				if (dy % 8 < 5) for (const side of [-1, 1]) block(g, now.left > part.lamp - 0.2 ? '#ffffff' : palette.a!, side < 0 ? x - half : x + next, at, Math.max(1, half - next), 1);
			}
		},
		stands(s, here) {
			const { now } = here, { fight } = s, all: [number, () => void][] = [], bringing = going(now), into = bringing && fight.growth.find((e) => e.id === bringing.id);
			for (const w of now.crowd ?? []) all.push([w.y, () => waits(w, fight.time)]);
			if (into) all.push([into.y + 1, () => goesIn(here, into, bringing)]);
			if (now.side > 0) all.push([fight.bottom + 20, () => train(s, here)]);
			return all;
		},
		lights(s, here) {
			const { part, now } = here, { fight } = s, holes: [number, number, number][] = signs(s, part).map((x) => [x, SIGNS.y + 8, 56]), off = rolls(here), edge = edgeOf(fight, now.side) - now.side * 20;
			for (const w of now.crowd ?? []) holes.push([w.x, w.y - 8, 20]);
			for (const e of fight.growth) if (now.open.includes(e.id) || now.charged.includes(e.id)) holes.push([e.x, e.y - 14, 48]);
			if (off !== null) for (const x of doorsOf(part, now.side)) holes.push([x - off * FAR, row(s, now.side) + 34, 60], [x - off * FAR, edge, 54]);
			const much = lit(s, here);
			if (much) for (const x of doorsOf(part, now.side)) holes.push([x, edge, 30 + 40 * much]);
			return holes;
		},
		glow(s, here) {
			const { now, part } = here, { fight } = s, { y, wide, says, arrow } = SIGNS, on = announced(here) && !rests(fight), blink = calm || part.warns - now.left > 0.8 || Math.floor(fight.time * 8) % 2 === 0, much = lit(s, here);
			for (const x of signs(s, part)) {
				for (const at of [x - wide / 2 + 8, x + wide / 2 - 10]) { block(g, palette.k!, at - 1, 0, 4, y); block(g, palette.G!, at, 0, 2, y); }
				g.drawImage(board(part), x - wide / 2, y);
				letter(g, says, x, y + 6, on ? palette.a! : palette.A!);
				// Which track it says, the one along the back or the one along the front.
				if (on && blink) for (const side of [-1, 1]) for (let k = 0; k < 5; k++) block(g, palette.a!, x + side * arrow - k, y + 8 + now.said * (2 - k), 1 + k * 2, 1);
			}
			g.globalCompositeOperation = 'lighter';
			if (much) { g.globalAlpha = 0.25 + much * 0.45; const front = doorsOf(part, now.side).at(-1)! + 90 - (rolls(here) ?? 1) * FAR; g.drawImage(glow(palette.y!, 44), Math.round(Math.max(-20, front)) - 44, row(s, now.side) + HEADLIGHT - 44); }
			// One that's had a suitcase glows until the next train's in, and spits sparks from its top.
			for (const e of fight.growth) if (now.charged.includes(e.id) && !(now.mended?.id === e.id)) {
				const tick = Math.floor(fight.time / SPARKS.every), side = (tick * 7 + e.id) % 3 - 1;
				g.globalAlpha = calm ? 0.4 : 0.34 + 0.12 * Math.sin(fight.time * 9);
				g.drawImage(glow(palette.y!, 34), Math.round(e.x) - 34, Math.round(e.y) - DOOR - 34);
				g.globalAlpha = 1;
				if (side && !calm) for (let i = 0; i < 3; i++) block(g, i % 2 ? palette.y! : '#ffffff', Math.round(e.x) + side * (SPARKS.out + i * 2 * ((tick >> 1) % 2 ? 1 : -1)), Math.round(e.y) - SPARKS.up - i * 2 - tick % 2, 1, 1);
			}
			const n = now.mended && now.mended.ago >= GOES_IN.lasts && fight.growth.find((e) => e.id === now.mended!.id);
			if (n) { g.globalAlpha = 1 - (now.mended!.ago - GOES_IN.lasts) / (MENDED - GOES_IN.lasts); g.drawImage(glow(palette.y!, 40), Math.round(n.x) - 40, Math.round(n.y) - DOOR - 40); }
			g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
		}
	};
};
