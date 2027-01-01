import { type At, type Doing, GOOD, hum, manyOf, off, offers, pipeAt, type Rings, sounding, spread, SWING } from '../../rules/parts/rings.ts';
import { rests } from '../../rules/parts.ts';
import type { Growth } from '../../rules/state.ts';
import { block, line, ring } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A row of pipes with a hammer between each and the next, the levers that swing them, and whoever a pipe has rung. Every pipe has a color of its own, and whoever it rang has that until they've stopped.

/** The pipes' colors, from the longest. None of them is a pink. */
const INKS = ['u', 'T', 'F', 'e', 'y', 'L', 'c', 'g'];
/** How far down the beam is, and where the hammers' middles are. How far they swing at the most, and how near a pipe is when they hit it. */
const BEAM = 1, HEAD = 24, SWINGS = 11, GAP = 5;
/** The lever: how long it is, how far over it goes, and how far up its foot it turns. */
const LEVER = { long: 27, over: 21, up: 6 };
/** How long a pipe goes on shaking once it's rung somebody, and a push shows. */
const SHAKES = 1.1, SHOWS = 0.45;
/** Whoever's waiting to come across: how far up their eyes are from the edge, and how often they blink. */
const WAITS = { up: 13, blinks: 2.7 };
/** A hit on a nest that hums lands twice over: a star in the pipe's color, and another one this long after. How long each one shows, how big it is, and where the two are. One nest has no more than one pair at a time. */
const TWICE = { after: 0.09, shows: 0.2, size: 10, at: [[-7, -20], [8, -9]] as const };
const eased = (n: number) => 1 - (1 - n) * (1 - n);

export const draw: Draw<Doing> = ({ g, art, sprites, calm, comes }) => {
	const { palette } = art, ink = (i: number) => palette[INKS[i % INKS.length]!]!, put = (part: Rings, frame: string, x: number, y: number) => g.drawImage(sprites.still('things', part.draws, frame).image, Math.round(x), Math.round(y)), tall = (part: Rings, frame: string) => art.things[part.draws]!.frames[frame]!.rows.length;
	/** How much of the swing there is to see. With a train coming in they hang still. */
	let shown = 1, was = 0;
	/** The nests that have just been hit while they hummed, and when. */
	const struck = new Map<number, number>();
	/** A star with so many points to it, as far out as it's got. */
	const star = (color: string, x: number, y: number, r: number) => { for (let i = 0; i <= r; i++) { const w = i < r / 2 ? 2 : 1, d = Math.round(i * 0.6); for (const [dx, dy] of [[i, 0], [-i, 0], [0, i], [0, -i], [d, d], [-d, d], [d, -d], [-d, -d]] as const) block(g, i < r / 3 ? palette.w! : color, x + dx, y + dy, w, w); } };
	const lean = ({ part, now }: Doing) => now.swing * Math.cos(now.at / part.period * Math.PI * 2) * shown;
	const sounds = (here: Doing) => sounding(here) && shown > 0.5;
	/** A push that didn't go with it: the lever jars against her hand. */
	const jars = ({ now: { last } }: Doing) => (last && !last.good && last.ago < SHOWS && !calm ? Math.sin(last.ago * 75) * 3 * (1 - last.ago / SHOWS) : 0);
	/** Sound going out to each side of somebody, in one color. */
	const waves = (color: string, x: number, y: number, wide: number, high: number, time: number) => {
		g.fillStyle = color;
		for (const k of [0, 1]) {
			const out = calm ? k * 4 : (time * 11 + k * 5) % 10, r = wide + out, h = high * (0.55 + out / 22);
			g.globalAlpha = calm ? 1 - k * 0.4 : 1 - out / 12;
			for (let i = -Math.round(h); i <= h; i++) { const in_ = Math.round(3 * (i / h) ** 2); for (const way of [-1, 1]) g.fillRect(Math.round(x) + way * (Math.round(r) - in_), Math.round(y) + i, 1, 1); }
		}
		g.globalAlpha = 1;
	};
	const middle = (e: Growth, size: number): At => ({ x: e.x, y: e.y - (e.nest ? 15 : size * 0.7) });
	return {
		happen(h) { if (h.type === 'hit' && h.weak && was - (struck.get(h.id) ?? -9) > TWICE.after + TWICE.shows) struck.set(h.id, was); },
		wall(s, here) {
			const { part, now } = here, { fight } = s, { time } = fight, each = (part.to - part.from) / part.many, to = comes() ? 0 : 1;
			shown = calm ? to : shown + (to - shown) * Math.min(1, Math.max(0, time - was) * 4);
			was = time;
			const over = lean(here) * SWINGS, loud = sounds(here), pushes = Math.max(0, Math.abs(over) - GAP) * Math.sign(over);
			// Whoever's waiting to come over is down in the dark on the far side, behind the pipes.
			if (now.lane !== null && !fight.over) for (const [i, x] of spread(now.lane, manyOf(here)).entries()) {
				const y = fight.top - WAITS.up - (i % 2) * 3, shut = !calm && (time + i * 0.7) % WAITS.blinks < 0.12;
				block(g, palette.k!, x - 5, y - 3, 11, 10); block(g, palette.k!, x - 3, y - 5, 7, 2);
				if (!shut) for (const side of [-3, 1]) block(g, palette.w!, x + side, y, 2, 2);
			}
			put(part, 'beam', part.from - 9, BEAM);
			for (let i = 0; i < part.many; i++) {
				const x = part.from + (i + 0.5) * each, rang = now.rang[i]!, shakes = rang < SHAKES, dx = shakes && !calm ? Math.sin(rang * 55) * 2.5 * (1 - rang / SHAKES) : pushes, name = `${shakes ? 'rung' : 'tube'}-${i + 1}`;
				block(g, palette.g!, x, BEAM + 6, 1, 4);
				put(part, name, x - 4 + dx, BEAM + 9);
				// Every time they're hit there's a glint off them.
				if (loud && !shakes && Math.abs(over) > GAP && !calm) block(g, palette.l!, x + Math.round(pushes) - 1, BEAM + 12, 1, tall(part, name) - 8);
			}
			for (let i = 0; i < part.many - 1; i++) {
				const x = part.from + (i + 1) * each;
				for (const side of [-2, 2]) line(x + side, BEAM + 6, x + over + side, HEAD - 5, (a, b) => block(g, palette.c!, a, b, 1, 1));
				put(part, 'hammer', x + over - 3, HEAD - 5);
			}
		},
		floor(s, { part, now }) {
			if (now.lane === null) return;
			g.globalAlpha = 0.3;
			for (let i = 0; i < 3; i++) block(g, sounding({ now }) ? ink(pipeAt(part, now.lane)) : palette.g!, now.lane - 20 + i * 4, s.fight.top + i * 4, 40 - i * 8, 3);
			g.globalAlpha = 1;
		},
		stands(s, here) {
			const { part, now } = here, ready = off(here) <= GOOD && !now.pushed && now.swing >= SWING.still && !rests(s.fight);
			return part.levers.map(({ x, y }): [number, () => void] => [y + 1, () => {
				const turn = lean(here) * LEVER.over + jars(here), up = Math.sqrt(LEVER.long ** 2 - Math.min(LEVER.long - 4, Math.abs(turn)) ** 2), foot = { x, y: y - LEVER.up }, top = { x: x + turn, y: foot.y - up };
				put(part, 'foot', x - 9, y - 11);
				for (const [dx, color] of [[-1, palette.k!], [2, palette.k!], [0, palette.g!], [1, palette.G!]] as const) line(foot.x + dx, foot.y, top.x + dx, top.y, (a, b) => block(g, color, a, b, 1, 1));
				put(part, ready ? 'now' : 'handle', top.x - 5, top.y - 5);
			}]);
		},
		shut: ({ fight }, here, e) => !!e.nest && !rests(fight) && !hum(here, e),
		keeps: (_, here, e) => !!hum(here, e),
		shakes: (_, here, e) => (hum(here, e) ? Math.sin(here.now.at * 70 + e.id) * (!e.nest ? 1 : was - (struck.get(e.id) ?? -9) < TWICE.after * 2 ? 2.6 : 1.2) : 0),
		glow(s, here) {
			const { part, now } = here, { fight } = s, { player: p, time } = fight;
			for (let i = 0; i < part.many; i++) { const ago = now.rang[i]!; if (ago < 0.7) for (const k of [0, 6]) { const r = 7 + (calm ? 8 : eased(ago / 0.7) * 30) + k; g.globalAlpha = 1 - ago / 0.7; ring(g, ink(i), part.from + (i + 0.5) * (part.to - part.from) / part.many, BEAM + 28, r, r); } }
			g.globalAlpha = 1;
			if (!rests(fight)) for (const e of fight.growth) { const h = hum(here, e), size = s.content.enemies[e.kind]!.size; if (!h) continue; const at = middle(e, size); waves(ink(h.pipe), at.x, at.y, e.nest ? 19 : size + 5, e.nest ? 15 : 7, time + e.id * 0.13); }
			// What hits a nest that hums counts twice, and it's there to be seen twice.
			if (!rests(fight)) for (const e of fight.growth) { const h = e.nest && hum(here, e), since = time - (struck.get(e.id) ?? -9); if (h) for (const [i, [dx, dy]] of TWICE.at.entries()) { const ago = since - i * TWICE.after; if (ago >= 0 && ago < TWICE.shows) star(ink(h.pipe), Math.round(e.x + dx), Math.round(e.y + dy), calm ? TWICE.size : Math.round(TWICE.size * (0.5 + eased(ago / TWICE.shows) / 2))); } }
			// What came of a push is at the end of the lever: light going out from it, or two bits knocked off.
			const at = offers(s, here), { last } = now;
			if (!at || !last || last.ago > SHOWS || Math.abs(p.x - at.x) > 60) return;
			const hand = { x: at.x + lean(here) * LEVER.over, y: at.y - LEVER.up - LEVER.long }, gone = last.ago / SHOWS;
			g.globalAlpha = 1 - gone;
			if (last.good) for (const k of [0, 3]) ring(g, palette.y!, hand.x, hand.y, 8 + (calm ? 6 : gone * 16) + k, 8 + (calm ? 6 : gone * 16) + k);
			else for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 0.4], [1, 0.4]] as const) { const r = 8 + (calm ? 2 : gone * 7); for (let i = 0; i < 4; i++) block(g, palette.M!, hand.x + dx * (r + i), hand.y + dy * (r + i), 2, 2); }
			g.globalAlpha = 1;
		},
		lights: (_, { part, now }) => [...part.levers.map(({ x, y }): [number, number, number] => [x, y - 20, 34]), ...(now.rang.some((ago) => ago < SHAKES) || now.swing > SWING.still ? [[(part.from + part.to) / 2, 30, 90] as [number, number, number]] : [])]
	};
};
