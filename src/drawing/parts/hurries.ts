import { clamp } from '../../rules/hits.ts';
import { alone, catches, type Doing, type Folk, HEADS, lit, open } from '../../rules/parts/hurries.ts';
import { rests } from '../../rules/parts.ts';
import type { Growth, Sim } from '../../rules/state.ts';
import { block, letter, line, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank, glow } from '../sprites.ts';

// The sign that says where the next train is, the two doorways, what comes up through them before there's a train, and everybody who's waiting for it.
// It has to show without its light as well: the doors blow open, and bits of paper blow in. That's for anybody who's in the sun, and those don't move for anybody who'd rather things didn't.

/** Everybody there is, and what comes off what they've got on when it's hit. */
const KINDS = [['coat', 'c'], ['phones', 'u'], ['helmet', 'w'], ['sandwich', 'e'], ['tie', 'u'], ['pillow', 'N'], ['kid', 'y'], ['phone', 'T']] as const;
/** Different ones round the same nest. */
const kind = ({ who }: Folk) => KINDS[(who + (who >> 2) * 3) % KINDS.length]!;
/** The sign: its top row, how wide and how tall, and how far out its two arrows are. */
const SIGN = { y: 39, wide: 112, tall: 13, arrow: 49 };
/** A doorway, from the middle of its foot: the top row of the plate over it, and the way through. How far its doors are open at each share of the time there's a light in there. */
const DOOR = { up: 47, name: 3, half: 17, tall: 34, ajar: 0.2, wide: 0.5 };
/** The train at the bottom of it: how tall, how many seconds before its doors open it comes in, how long it takes to go, and how long the doorway stays open after. */
const TRAIN = { tall: 26, in: 0.9, out: 0.9, shuts: 1.3, far: 90, gets: 0.45 };
/** The light on the floor: how far down the room, and how much wider there. */
const SPILL = { long: 104, wider: 30 };
/** The bits of paper that blow in, and how long one takes. */
const SCRAPS = { many: 9, far: 92, lasts: 1.7 };
/** How long somebody looks round after something's hit what they've got on. */
const CROSS = 0.7;

export const draw: Draw<Doing> = ({ g, art, sprites, calm, once }) => {
	const { palette } = art, seats = art.things['lobby-train']!.notes.seats!.map(Number), row = seats.pop()!;
	/** Nests that were hit through somebody since the last time this was drawn, who's just been hit, and what came off them. */
	const hits: number[] = [], cross = new Map<number, number>();
	let bits: { x: number; y: number; vx: number; vy: number; left: number; color: string }[] = [], then = 0;
	const put = (kind: string, frame: string, x: number, y: number, flip = false) => { const s = sprites.still('things', kind, frame, flip); g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); };
	/** How far along the light is, out of 1, in this doorway. */
	const much = (s: Sim, here: Doing, way: number): number => { const { part, now } = here; return rests(s.fight) || way !== now.way || !now.turn ? 0 : lit(here) ? clamp(1 - now.left / part.warns, 0.04, 1) : now.ago < TRAIN.shuts ? 1 - now.ago / TRAIN.shuts : 0; };
	const frame = (share: number) => (share >= DOOR.wide ? 'wide' : share >= DOOR.ajar ? 'ajar' : 'shut');
	/** With somebody on the way through it isn't shut, light or no light. */
	const held = (s: Sim, { part, now }: Doing, way: number) => !!now.folk?.some((w) => (w.way === way && (w.is === 'below' || (w.is === 'runs' && w.goes))) || (w.is === 'waits' && w.goes && Math.hypot(w.x - part.ways[way]!, w.y - s.fight.top) < 26)) || now.after.some((a) => a.way === way);
	const gone = ({ now }: Doing) => now.ago < TRAIN.out;
	/** How far from its stop the train is, or null if there isn't one. It comes from the right and goes off to the left. */
	const train = (here: Doing): number | null => { const { left, ago, turn } = here.now; return !turn ? null : open(here) ? 0 : lit(here) && left < TRAIN.in ? (left / TRAIN.in) ** 2 * TRAIN.far : gone(here) ? -((ago / TRAIN.out) ** 2) * TRAIN.far : null; };
	/** One of them from behind, going down: only the top of it. */
	const back = (x: number, y: number, size = 1) => {
		const w = Math.round(5 * size);
		block(g, palette.k!, x - w - 1, y - 4, w * 2 + 2, 6); block(g, palette.k!, x - w + 1, y - 6, w * 2 - 2, 2);
		block(g, palette.P!, x - w, y - 4, w * 2, 6); block(g, palette.P!, x - w + 1, y - 5, w * 2 - 2, 1); block(g, palette.p!, x + w - 2, y - 4, 2, 6);
		for (const a of [-3, 2]) { block(g, palette.p!, x + a, y - 8, 1, 3); block(g, palette.h!, x + a, y - 9, 1, 1); }
	};
	const face = (x: number, y: number) => { block(g, palette.P!, x - 5, y - 2, 10, 5); for (const a of [-3, 1]) { block(g, palette.k!, x + a, y - 1, 2, 2); block(g, palette.h!, x + a, y - 1, 1, 1); } };
	/** What's through the doorway: the light, whoever's gone down, and then the train. */
	const inside = (s: Sim, here: Doing, way: number, share: number) => {
		const { now } = here, x = here.part.ways[way]!, top = s.fight.top - DOOR.tall, at = way === now.way && !rests(s.fight) ? train(here) : null;
		g.save(); g.beginPath(); g.rect(x - DOOR.half, top, DOOR.half * 2, DOOR.tall); g.clip();
		block(g, palette.k!, x - DOOR.half, top, DOOR.half * 2, DOOR.tall);
		// Brighter the further down.
		if (share) for (let y = 0; y < DOOR.tall; y += 2) { g.globalAlpha = clamp(share * 1.5 - (1 - y / DOOR.tall) * 0.6, 0.06, 1); block(g, palette[y > DOOR.tall * 0.55 ? 'y' : 'a']!, x - DOOR.half, top + y, DOOR.half * 2, 2); }
		g.globalAlpha = 1;
		const foot = s.fight.top - 1, below = (now.folk?.filter((w) => w.is === 'below' && w.way === way).length ?? 0) + now.after.filter((a) => a.is === 'below' && a.way === way).length, stop = at === null ? 0 : Math.round(at);
		const heads = (many: number, goes: number) => { for (let i = Math.min(many, 9) - 1; i >= 0; i--) { const to = x + ((i * 4) % 9 - 4) * 3.4, up = calm ? 0 : Math.round(Math.abs(Math.sin(s.fight.time * 7 + i * 2))); back(Math.round(to + (x - to) * goes), Math.round(foot - 1 - (i % 2) * 3 - up - goes * 6), 1 - goes * 0.45); } };
		if (at !== null) {
			const doors = open(here) && now.left > 0.25 - here.part.stands ? 'open' : 'shut', gets = clamp(-now.left / TRAIN.gets, 0, 1), t = sprites.still('things', 'lobby-train', doors);
			g.drawImage(t.image, Math.round(x + stop - t.image.width / 2), s.fight.top - TRAIN.tall);
			// Whoever got on looks out.
			if (open(here) && gets < 1 && now.on) heads(now.on, gets);
			else if ((open(here) && gets >= 1) || gone(here)) [2, 1, 3, 0, 4].slice(0, Math.ceil(now.on / 2)).forEach((i) => face(Math.round(x + stop - t.image.width / 2 + seats[i]!), s.fight.top - TRAIN.tall + row));
			if (lit(here) && now.left > 0) heads(below, 0);
		} else heads(below, 0);
		g.restore();
	};
	/** Out of the doorway, along the floor, and how far it's got. */
	const scrap = (i: number, time: number) => { const t = calm ? (i + 0.5) / SCRAPS.many : (time / SCRAPS.lasts + i / SCRAPS.many) % 1, a = ((i * 5) % SCRAPS.many / (SCRAPS.many - 1) - 0.5) * 1.7; return { t, x: Math.sin(a) * SCRAPS.far * t, y: 4 + Math.cos(a) * SCRAPS.far * t - Math.sin(t * Math.PI) * 15 }; };
	/** A few of them look at the doorway she's just run for, with nothing in it. That's all they do. */
	const wonders = ({ who, is }: Folk, { now }: Doing) => !!now.heads && is === 'waits' && who % 4 === (who >> 2) % 4;
	const asks = (x: number, y: number) => {
		block(g, palette.k!, x - 5, y - 1, 11, 11); block(g, palette.k!, x - 1, y + 10, 3, 2); block(g, palette.w!, x - 4, y, 9, 9); block(g, palette.w!, x, y + 9, 1, 2);
		for (const [dx, dy, wide, tall] of [[-2, 1, 4, 1], [2, 2, 1, 2], [0, 4, 2, 1], [0, 5, 1, 1], [0, 7, 1, 1]] as const) block(g, palette.k!, x + dx, y + dy, wide, tall);
	};
	const who = (s: Sim, w: Folk, here: Doing) => {
		const { now, part } = here;
		const [name] = kind(w), { time } = s.fight, turned = wonders(w, here), late = cross.has(w.who), to = turned ? part.ways[now.heads!.way]! > w.x : late ? s.fight.player.x > w.x : w.face > 0;
		const runs = w.is === 'runs' && w.goes, about = w.is === 'runs' && !w.goes, moves = w.goes || runs, hop = calm ? 0 : runs ? Math.abs(Math.sin(time * 15 + w.who)) * 4 : moves ? Math.abs(Math.sin(time * 9 + w.who)) * 2 : about || turned ? Math.max(0, Math.sin(Math.min(Math.PI, (turned ? HEADS.lasts - now.heads!.left : part.turns - w.left) * 9))) * 3 : name === 'phones' ? Math.floor(time * 2.5) % 2 : 0;
		g.globalAlpha = 0.35; oval(g, palette.k!, w.x, w.y, 8, 2.5); g.globalAlpha = 1;
		put('hurriers', name + (runs ? '-run' : late || turned || about ? '-look' : ''), w.x, w.y + 1 - Math.round(hop), to);
	};
	/** One that's been left behind waves something white after them. Later it only hangs there. */
	const waves = (s: Sim, here: Doing, e: Growth) => {
		const way = Math.sign(here.part.ways[here.now.way]! - e.x) || 1, x = Math.round(e.x) + way * 17, y = Math.round(e.y) - 20, up = lit(here) || here.now.ago < 3.5, wag = !calm && up ? Math.round(Math.sin(s.fight.time * 11 + e.id) * 3) : 0, tip = { x: x + way * 7 + wag, y: y - (up ? 19 : -3) };
		line(x, y, tip.x, tip.y, (a, b) => { block(g, palette.k!, a - 1, b, 4, 1); }); line(x, y, tip.x, tip.y, (a, b) => block(g, palette.P!, a, b, 2, 1));
		const left = up ? Math.min(tip.x, tip.x - wag * 2) - 2 : tip.x - 3;
		block(g, palette.k!, left - 1, tip.y - 2, 10, 9); block(g, palette.w!, left, tip.y - 1, 8, 7); block(g, palette.H!, left + 1, tip.y + 4, 6, 1);
	};
	const sign = (part: Doing['part']) => once(part, 'sign', () => {
		const { wide, tall } = SIGN, [image, on] = blank(wide, tall);
		block(on, palette.k!, 0, 0, wide, tall); block(on, palette.G!, 1, 1, wide - 2, tall - 2); block(on, palette.g!, 1, 1, wide - 2, 1); block(on, palette.k!, 2, 2, wide - 4, tall - 4);
		letter(on, part.board, wide / 2, 4, palette.w!);
		return image;
	});
	const arrow = (x: number, y: number, way: number, color: string) => { for (let k = 0; k < 4; k++) block(g, color, x + way * (4 - k), y - k, 1, 1 + k * 2); block(g, color, way < 0 ? x : x - 4, y - 1, 5, 3); };
	return {
		happen(h) { if (h.type === 'hit' && h.hard) hits.push(h.id); },
		reads: ({ fight }) => (rests(fight) ? null : fight.top - DOOR.up - 1),
		wall(s, here) {
			const { part } = here;
			part.ways.forEach((x, way) => {
				const share = much(s, here, way), doors = frame(held(s, here, way) && !rests(s.fight) ? Math.max(share, DOOR.ajar) : share), shakes = !calm && share && doors !== 'wide' && Math.floor(s.fight.time * 22) % 2 ? 1 : 0;
				if (doors !== 'shut') inside(s, here, way, share);
				put('lobby-door', doors, x + shakes, s.fight.top);
				// A light in the windows, and under the doors, before anything else.
				if (share && doors === 'shut') { g.globalAlpha = 0.35 + share / DOOR.ajar * 0.65; for (const side of [-14, 3]) block(g, palette.y!, x + side + shakes, s.fight.top - DOOR.up + 19, 11, 9); block(g, palette.y!, x - DOOR.half, s.fight.top - 1, DOOR.half * 2, 2); g.globalAlpha = 1; }
				letter(g, part.names[way]!, x, s.fight.top - DOOR.up + DOOR.name, palette.k!);
			});
		},
		floor(s, here) {
			const { part, now } = here, { fight } = s;
			part.ways.forEach((x, way) => {
				const share = much(s, here, way), long = Math.round(SPILL.long * Math.min(1, share * 1.6));
				if (!share) return;
				for (let y = 0; y < long; y += 2) { const half = (frame(share) === 'wide' ? DOOR.half : 9) + y / SPILL.long * SPILL.wider; g.globalAlpha = (0.2 + share * 0.34) * (1 - y / SPILL.long * 0.75); block(g, palette.y!, x - half, fight.top + y, half * 2, 2); }
				g.globalAlpha = 1;
			});
			// Where they're about to run, and then where they are.
			for (const w of now.folk ?? []) if (w.is === 'runs') {
				const x = part.ways[w.way]!, y = fight.top + 4, d = Math.hypot(x - w.x, y - w.y) || 1, soon = w.left < 0.35;
				for (let i = 12; i < d; i += 9) block(g, soon ? '#ffffff' : palette.P!, w.x + (x - w.x) * i / d, w.y - 2 + (y - w.y) * i / d, 3, 1);
			}
		},
		stands(s, here) {
			const { now } = here, { fight } = s, all: [number, () => void][] = [], dt = clamp(fight.time - then, 0, 0.1);
			then = fight.time;
			for (const id of hits.splice(0)) {
				const e = fight.growth.find((o) => o.id === id), w = e && catches(s, here, e, fight.player);
				if (!e || !w) continue;
				const ink = kind(w)[1], way = Math.sign(fight.player.x - w.x) || 1;
				cross.set(w.who, CROSS);
				// Two bits off them for every one that gets by.
				for (let i = 0; i < 6 && bits.length < 60; i++) bits.push({ x: w.x + way * 4, y: w.y - 9, vx: way * (20 + i * 13), vy: -70 + i * 17, left: 0.45, color: i % 3 === 2 ? palette.g! : palette[ink]! });
				bits.push({ x: e.x, y: e.y - 14, vx: way * 20, vy: -40, left: 0.25, color: palette.P! });
			}
			for (const [id, left] of cross) if (left > dt) cross.set(id, left - dt); else cross.delete(id);
			bits = bits.filter((b) => { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 260 * dt; return (b.left -= dt) > 0; });
			for (const w of now.folk ?? []) if (w.is !== 'below') all.push([w.y, () => who(s, w, here)]);
			if (!fight.over && now.turn && alone(s, here)) for (const e of fight.growth) if (e.nest && e.health > 0) all.push([e.y + 0.1, () => waves(s, here, e)]);
			return all;
		},
		shakes: ({ fight }, { part, now }) => (!rests(fight) && now.turn && now.left < TRAIN.in && now.left > -part.stands ? Math.round(Math.random()) : 0),
		lights(s, here) {
			const { part, now } = here, { top } = s.fight, holes: [number, number, number][] = [[part.sign, SIGN.y + 6, 62]];
			if (rests(s.fight)) return holes;
			part.ways.forEach((x, way) => { const share = much(s, here, way); holes.push([x, top - DOOR.up + 6, 26]); if (share) holes.push([x, top - 14, 30 + share * 26], [x, top + 40, 20 + share * 44]); });
			for (const w of now.folk ?? []) if (w.is !== 'below') holes.push([w.x, w.y - 8, 18]);
			return holes;
		},
		glow(s, here) {
			const { part, now } = here, { fight } = s, on = !rests(fight) ? (open(here) ? now.way : null) : Math.floor(fight.time / part.every) % 2, shown = rests(fight) || calm || Math.floor(fight.time * 8) % 2 === 0;
			for (const x of [part.sign - SIGN.wide / 2 + 8, part.sign + SIGN.wide / 2 - 10]) { block(g, palette.k!, x - 1, 36, 4, SIGN.y - 36); block(g, palette.G!, x, 36, 2, SIGN.y - 36); }
			g.drawImage(sign(part), part.sign - SIGN.wide / 2, SIGN.y);
			part.ways.forEach((to, way) => { const side = Math.sign(to - part.sign); arrow(part.sign + side * SIGN.arrow, SIGN.y + 6, side, on === way && shown ? palette.a! : palette.A!); });
			part.ways.forEach((x, way) => {
				const share = much(s, here, way);
				if (!share) return;
				g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25 + share * 0.4;
				g.drawImage(glow(palette.y!, 46), x - 46, fight.top - 16 - 46);
				g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
				if (share < DOOR.ajar || now.ago < TRAIN.shuts) return;
				for (let i = 0; i < SCRAPS.many; i++) { const { t, x: dx, y } = scrap(i, fight.time), wide = (i + (calm ? 0 : Math.floor(t * 12))) % 3; if (t > share * 1.4) continue; g.globalAlpha = Math.min(1, (1 - t) * 4); block(g, palette.k!, x + dx - 1, fight.top + y - 1, wide + 4, 6 - wide); block(g, palette[i % 3 ? 'w' : 'H']!, x + dx, fight.top + y, wide + 2, 4 - wide); }
				g.globalAlpha = 1;
			});
			for (const w of now.folk ?? []) if (wonders(w, here)) asks(Math.round(w.x), Math.round(w.y) - (kind(w)[0] === 'kid' ? 37 : 32) - (calm ? 0 : Math.round(Math.sin(Math.min(Math.PI, (HEADS.lasts - now.heads!.left) * 9)) * 3)));
			for (const b of bits) block(g, b.color, b.x, b.y, 2, 2);
		}
	};
};
