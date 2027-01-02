import { type At, type Doing, GOOD, hum, manyOf, off, offers, pipeAt, type Rings, sounding, spread, SWING } from '../../rules/parts/rings.ts';
import { rests } from '../../rules/parts.ts';
import type { Growth } from '../../rules/state.ts';
import { block, line, ring } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { NOTES } from './plays.ts';

// A row of pipes with a hammer between each and the next, the levers that swing them, and whoever a pipe has rung. Every pipe has a color of its own, and whoever it rang has that until they've stopped.

/** The pipes' colors, from the longest. None of them is a pink. */
const INKS = ['u', 'T', 'F', 'e', 'y', 'L', 'c', 'g'];
/** How far down the beam is, and where the hammers' middles are. How far they swing at the most, and how near a pipe is when they hit it. */
const BEAM = 4, HEAD = 27, SWINGS = 11, GAP = 5;
/** The lever: how long it is, how far over it goes, and how far up its foot it turns. */
const LEVER = { long: 27, over: 21, up: 6 };
/** How long a pipe goes on shaking once it's rung, and a push shows, and one that didn't go with it. */
const SHAKES = 1.1, SHOWS = 0.45, WRONG = 0.8;
/** A nest's door flying open: how long that takes, how long what comes off it shows, where the door's hung from its foot, and how big it is. */
const OPENS = { takes: 0.14, shows: 0.55, left: -13, top: -25, wide: 21, tall: 19 };
/** How long a shut door rattles when something hits it. */
const RATTLES = 0.16;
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
	/** The ones whose doors have just flown open, and those that were hit with them shut. */
	const opened = new Map<number, number>(), knocked = new Map<number, number>();
	const since = (when: Map<number, number>, id: number) => { const ago = was - (when.get(id) ?? -9); return ago < 0 ? 9 : ago; };
	/** A star with so many points to it, as far out as it's got. */
	const star = (color: string, x: number, y: number, r: number) => { for (let i = 0; i <= r; i++) { const w = i < r / 2 ? 2 : 1, d = Math.round(i * 0.6); for (const [dx, dy] of [[i, 0], [-i, 0], [0, i], [0, -i], [d, d], [-d, d], [d, -d], [-d, -d]] as const) block(g, i < r / 3 ? palette.w! : color, x + dx, y + dy, w, w); } };
	const swings = ({ part, now }: Doing) => now.swing * Math.cos(now.at / part.period * Math.PI * 2), lean = (here: Doing) => swings(here) * shown;
	const sounds = (here: Doing) => sounding(here) && shown > 0.5;
	/** A push that didn't go with it: the lever jars against her hand. */
	const bad = ({ now: { last } }: Doing) => (last && !last.good && last.ago < WRONG ? 1 - last.ago / WRONG : 0);
	const jars = (here: Doing) => (calm ? 0 : Math.sin(here.now.last ? here.now.last.ago * 60 : 0) * 6 * bad(here));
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
	/** Its door flying back on its hinge, and what that knocks off it, in the color of what did it. */
	const flies = (e: Growth, color: string, ago: number) => {
		const x = Math.round(e.x), y = Math.round(e.y), turn = ago / OPENS.takes, out = calm ? 0.6 : eased(ago / OPENS.shows);
		if (turn < 1 && !calm) { const wide = Math.max(3, Math.round(OPENS.wide * (1 - turn))); for (const [ink, by] of [[palette.k!, -1], [palette.g!, 0], [palette.Q!, 1]] as const) if (wide > by * 2) block(g, ink, x + OPENS.left + by, y + OPENS.top + by - turn * 3, wide - by * 2, OPENS.tall - by * 2 + turn * 6); }
		g.globalAlpha = Math.min(1, (1 - ago / OPENS.shows) * 1.6);
		for (const k of [0, 1, 2]) ring(g, k ? color : palette.w!, x, y - 15, 20 + out * 24 - k, 17 + out * 20 - k);
		for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * Math.PI * 2; for (let d = 0; d < 9; d++) { const r = 25 + out * 20 + d; block(g, d < 3 ? palette.w! : color, x + Math.cos(a) * r - 1, y - 15 + Math.sin(a) * r * 0.85 - 1, 2, 2); } }
		g.globalAlpha = 1;
	};
	const middle = (e: Growth, size: number): At => ({ x: e.x, y: e.y - (e.nest ? 15 : size * 0.7) });
	return {
		happen(h) {
			if (h.type === 'slam' && h.on === h.id) opened.set(h.id, was);
			if (h.type === 'hit' && h.hard) knocked.set(h.id, was);
			if (h.type === 'hit' && h.weak && was - (struck.get(h.id) ?? -9) > TWICE.after + TWICE.shows) struck.set(h.id, was);
		},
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
				const x = part.from + (i + 0.5) * each, rang = now.rang[i]!, shakes = rang >= 0 && rang < SHAKES && shown > 0.5, dx = shakes && !calm ? Math.sin(rang * 55) * 2.5 * (1 - rang / SHAKES) : pushes, name = `${shakes ? 'rung' : 'tube'}-${i + 1}`;
				block(g, palette.g!, x, BEAM + 6, 1, 4);
				put(part, name, x - 4 + dx, BEAM + 9);
				// Every time they're hit there's a glint off them.
				if (loud && !shakes && Math.abs(over) > GAP && !calm) block(g, palette.l!, x + Math.round(pushes) - 1, BEAM + 12, 1, tall(part, name) - 8);
			}
			for (let i = 0; i < part.many - 1; i++) {
				// After a bad push they're all over the place.
				const x = part.from + (i + 1) * each + (calm ? 0 : Math.sin(time * 50 + i * 2.3) * 4 * bad(here) * shown);
				for (const side of [-2, 2]) line(x + side, BEAM + 6, x + over + side, HEAD - 5, (a, b) => block(g, palette.c!, a, b, 1, 1));
				put(part, 'hammer', x + over - 3, HEAD - 5);
			}
		},
		floor(s, { part, now }) {
			if (now.lane === null) return;
			if (!sounding({ now })) { g.globalAlpha = 0.3; for (let i = 0; i < 3; i++) block(g, palette.g!, now.lane - 20 + i * 4, s.fight.top + i * 4, 40 - i * 8, 3); }
			// Once they're ringing there's a mark for each of them, in the color it'll come over with.
			else for (const x of spread(now.lane, manyOf({ part, now }))) for (let i = 0; i < 4; i++) {
				g.globalAlpha = calm ? 0.95 : 0.7 + 0.3 * Math.max(0, Math.sin(s.fight.time * 9 - i * 1.3));
				const wide = 9 - i * 2, y = s.fight.top + i * 5;
				block(g, palette.k!, x - (wide + 2) / 2, y - 1, wide + 2, 5); block(g, ink(pipeAt(part, x)), x - wide / 2, y, wide, 3);
			}
			g.globalAlpha = 1;
		},
		stands(_, here) {
			const { part, now } = here, ready = off(here) <= GOOD && !now.pushed && now.swing >= SWING.still;
			return part.levers.map(({ x, y }): [number, () => void] => [y + 1, () => {
				const turn = swings(here) * LEVER.over + jars(here), up = Math.sqrt(LEVER.long ** 2 - Math.min(LEVER.long - 4, Math.abs(turn)) ** 2), foot = { x, y: y - LEVER.up }, top = { x: x + turn, y: foot.y - up };
				put(part, 'foot', x - 9, y - 11);
				for (const [dx, color] of [[-1, palette.k!], [2, palette.k!], [0, palette.g!], [1, palette.G!]] as const) line(foot.x + dx, foot.y, top.x + dx, top.y, (a, b) => block(g, color, a, b, 1, 1));
				put(part, ready ? 'now' : 'handle', top.x - 5, top.y - 5);
			}]);
		},
		shut: ({ fight }, here, e) => !!e.nest && !rests(fight) && !hum(here, e),
		keeps: (_, here, e) => !!hum(here, e),
		shakes: (_, here, e) => (hum(here, e) ? Math.sin(here.now.at * 70 + e.id) * (!e.nest ? 1 : was - (struck.get(e.id) ?? -9) < TWICE.after * 2 ? 2.6 : 1.2) : e.nest && since(knocked, e.id) < RATTLES ? Math.sin(since(knocked, e.id) * 90) * 1.4 : 0),
		glow(s, here) {
			const { part, now } = here, { fight } = s, { player: p, time } = fight;
			for (let i = 0; i < part.many; i++) { const ago = now.rang[i]!; if (ago >= 0 && ago < 0.7 && shown > 0.5) for (const k of rests(fight) ? [0, 1, 2, 7, 8] : [0, 6]) { const r = 7 + (calm ? 8 : eased(ago / 0.7) * 30) + k; g.globalAlpha = 1 - ago / 0.7; ring(g, ink(i), part.from + (i + 0.5) * (part.to - part.from) / part.many, BEAM + 28, r, r); } }
			g.globalAlpha = 1;
			// With the lights on there's nobody to ring, so each one that's hit lets go of a note.
			if (rests(fight) && shown > 0.5) for (let i = 0; i < part.many; i++) {
				const ago = now.rang[i]!, gone = ago / SHAKES;
				if (ago < 0 || gone >= 1) continue;
				const x = Math.round(part.from + (i + 0.5) * (part.to - part.from) / part.many + (calm ? 0 : Math.sin(ago * 5 + i) * 4)) - 3, y = Math.round(fight.top - 14 + (calm ? 8 : gone * 30));
				g.globalAlpha = Math.min(1, (1 - gone) * 2);
				for (const [color, dx, dy] of [[palette.k!, -1, 0], [palette.k!, 1, 0], [palette.k!, 0, -1], [palette.k!, 0, 1], [ink(i), 0, 0]] as const) NOTES.forEach((row, j) => { for (let n = 0; n < row.length; n++) if (row[n] === '#') block(g, color, x + n + dx, y + j + dy, 1, 1); });
			}
			g.globalAlpha = 1;
			if (!rests(fight)) for (const e of fight.growth) { const h = hum(here, e), size = s.content.enemies[e.kind]!.size; if (!h) continue; const at = middle(e, size); waves(ink(h.pipe), at.x, at.y, e.nest ? 19 : size + 5, e.nest ? 15 : 7, time + e.id * 0.13); }
			// What hits a nest that hums counts twice, and it's there to be seen twice.
			if (!rests(fight)) for (const e of fight.growth) { const h = e.nest && hum(here, e), since = time - (struck.get(e.id) ?? -9); if (h) for (const [i, [dx, dy]] of TWICE.at.entries()) { const ago = since - i * TWICE.after; if (ago >= 0 && ago < TWICE.shows) star(ink(h.pipe), Math.round(e.x + dx), Math.round(e.y + dy), calm ? TWICE.size : Math.round(TWICE.size * (0.5 + eased(ago / TWICE.shows) / 2))); } }
			if (!rests(fight)) for (const e of fight.growth) if (e.nest && since(opened, e.id) < OPENS.shows) flies(e, ink(hum(here, e)?.pipe ?? 0), since(opened, e.id));
			// What hits a shut one hits its door: that lights up, and nothing behind it does.
			if (!rests(fight)) for (const e of fight.growth) {
				const ago = since(knocked, e.id), x = Math.round(e.x) + OPENS.left, y = Math.round(e.y) + OPENS.top, { wide, tall: high } = OPENS;
				if (!e.nest || hum(here, e) || ago >= RATTLES) continue;
				g.globalAlpha = 1 - ago / RATTLES * 0.6;
				for (const [dx, dy, w, h] of [[0, 0, wide, 2], [0, high - 2, wide, 2], [0, 0, 2, high], [wide - 2, 0, 2, high]] as const) block(g, palette.w!, x + dx, y + dy, w, h);
				g.globalAlpha = 1;
			}
			// What came of a push is at the end of the lever: light going out from it, or two bits knocked off.
			const at = offers(s, here), { last } = now;
			if (!at || !last || last.ago > (last.good ? SHOWS : WRONG) || Math.abs(p.x - at.x) > 60) return;
			const hand = { x: at.x + swings(here) * LEVER.over, y: at.y - LEVER.up - LEVER.long }, gone = last.ago / (last.good ? SHOWS : WRONG);
			g.globalAlpha = 1 - gone;
			if (last.good) for (const k of [0, 3]) ring(g, palette.y!, hand.x, hand.y, 8 + (calm ? 6 : gone * 16) + k, 8 + (calm ? 6 : gone * 16) + k);
			else {
				// The light goes in to it, and it's crossed out.
				const r = calm ? 14 : 24 - eased(gone) * 14, x = Math.round(at.x), y = Math.round(at.y - LEVER.up - LEVER.long - 2);
				for (const k of [0, 1, 4]) ring(g, palette['!']!, x, y, r + k, r + k);
				g.globalAlpha = Math.min(1, (1 - gone) * 2);
				for (const [color, by] of [[palette.k!, 1], [palette.$!, 0]] as const) for (let i = -6; i <= 6; i++) for (const way of [1, -1]) block(g, color, x + i * way - 1 - by, y + i - 1 - by, 3 + by * 2, 3 + by * 2);
			}
			g.globalAlpha = 1;
		},
		lights: (_, { part, now }) => [...part.levers.map(({ x, y }): [number, number, number] => [x, y - 20, 34]), ...(now.rang.some((ago) => ago < SHAKES) || now.swing > SWING.still ? [[(part.from + part.to) / 2, 30, 90] as [number, number, number]] : [])]
	};
};
