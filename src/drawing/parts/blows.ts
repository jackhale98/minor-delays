import { reaches, spraying } from '../../rules/hose.ts';
import { BUILDS, type Doing, downwind } from '../../rules/parts/blows.ts';
import { rests } from '../../rules/parts.ts';
import { block, dice, line, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Fans on the wall, and the wind they make. Paper on the floor stirs first, as they get going. Then there are streaks in the air, longer and
// more of them as it builds, and everything that's loose goes the same way as they do.

/** How far up the wall from the floor the middle of a fan is, and how big it is. */
const FAN = { up: 37, size: 13 };
/** How fast one turns, in turns a second: when it's off, and with the wind up. */
const TURNS = { off: 0.08, on: 2.6 };
/** The paper: how many pieces for each of these pixels along, how far up it stirs, and how often. */
const PAPER = { apart: 32, fast: 7 };
/** The streaks: how many pixels along there's one for, how fast they go, how long the shortest and longest are, and how easy to see. */
const STREAKS = { apart: 13, fast: 230, short: 26, long: 52, seen: 0.55 };
/** This long before there's any wind to feel there are a few of them up by the wall. */
const FIRST = 1.1;
/** What she fires with it behind her: how long a tail that has, in seconds, and how high off the floor it's drawn. */
const TAIL = { long: 0.075, up: 5 };
/** What it takes off whatever's hit with it behind: how many bits, how far they go and for how long. */
const BITS = { many: 5, far: 34, lasts: 0.3 };
/** The water in the washer's jet: how far apart the white in it is, and how fast that goes. */
const JET = { apart: 26, fast: 520, long: 14 };
/** Where it comes out, from where she stands. */
const HAND = { out: 15, up: 12 };

export const draw: Draw<Doing> = ({ g, art: { palette }, calm }) => {
	let turned = 0, last: number | null = null, wind = 0;
	/** What's been hit with the wind behind it a moment ago, and the sparks that have gone on past what they were for. */
	let hits: { x: number; y: number; at?: number }[] = [], sparks: { x: number; y: number; at?: number }[] = [];
	/** How far they've got up to speed, from none to all of it. They're quick to, and slow to stop. */
	const speed = ({ part, now }: Doing) => (now.left <= 0 ? 1 : now.left < part.warns ? 1 - now.left / part.warns : Math.max(0, 1 - (part.every + part.warns - now.left) / 1.5));
	const fan = (x: number, y: number, on: number) => {
		const { size } = FAN;
		oval(g, palette.k!, x, y, size + 1, size + 1);
		oval(g, palette.G!, x, y, size, size);
		oval(g, palette.k!, x, y, size - 2, size - 2);
		oval(g, '#04161b', x, y, size - 3, size - 3);
		const at = calm ? 0.4 : turned * Math.PI * 2;
		for (let i = 0; i < 4; i++) for (let r = 2; r < size - 3; r += 0.5) for (let w = 0; w <= 1; w += 0.25) {
			const a = at + i * Math.PI / 2 + r * 0.05 + w * 0.62;
			block(g, palette[w > 0.7 ? 'g' : 'G']!, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, 1);
		}
		// A lamp in the middle, which is on once it's going.
		block(g, palette.k!, x - 3, y - 3, 6, 6);
		block(g, palette[on > 0.05 ? 'a' : 'A']!, x - 2, y - 2, 4, 4);
		if (on > 0.05) block(g, palette.l!, x - 1, y - 1, 2, 2);
	};
	/** One sheet of paper: flat, or with a corner up. */
	const paper = (x: number, y: number, up: number, kind: number) => {
		const wide = 8 + kind % 3, high = 5 + (kind >> 1) % 2;
		g.globalAlpha = 0.4;
		block(g, '#04161b', x, y + 1, wide, high);
		g.globalAlpha = 0.85;
		block(g, palette.M!, x, y - up, wide, high);
		block(g, palette.m!, x, y - up, wide, 1);
		for (const row of [2, 4]) block(g, palette.G!, x + 1, y - up + row, wide - 2 - row / 2, 1);
		if (up) { block(g, palette.m!, x + (kind % 2 ? wide - 3 : 0), y - up - 2, 3, 2); block(g, palette.w!, x + (kind % 2 ? wide - 2 : 0), y - up - 3, 2, 1); }
		g.globalAlpha = 1;
	};
	return {
		happen(h) {
			if (h.type === 'hit' && h.weak && hits.length < 8) hits.push({ x: h.x, y: h.y });
			if (h.type === 'arc' && wind > 0.5 && sparks.length < 8 && downwind(h, { y: h.toY })) sparks.push({ x: h.toX, y: h.toY });
		},
		wall({ fight }, here) {
			wind = here.now.much;
			const on = rests(fight) ? 0 : speed(here);
			if (last !== null && fight.time > last) turned += Math.min(0.1, fight.time - last) * (TURNS.off + (TURNS.on - TURNS.off) * on * on);
			last = fight.time;
			for (const x of here.part.fans) fan(x, fight.top - FAN.up, on);
		},
		laid({ fight }, { part, now }) {
			const { width, top, bottom, time } = fight, roll = dice('paper'), high = bottom - top - 4, stirs = !rests(fight) && now.left < part.warns, blows = now.much > 0;
			for (let i = 0; i < width / PAPER.apart; i++) {
				const x = 14 + roll() * (width - 34), from = roll() * high, goes = 0.7 + roll() * 0.7, off = roll(), kind = Math.floor(roll() * 8), y = top + (from + now.gone * goes) % high;
				const flaps = stirs && (calm || Math.sin((time * PAPER.fast + off * 7)) > (blows ? -0.6 : 0.1)) ? (blows ? 2 : 1) : 0;
				paper(Math.round(x + (blows && !calm ? Math.sin(time * 5 + off * 9) * 3 : 0)), Math.round(y), flaps, kind);
			}
		},
		// Over everybody, so there's no missing which way it's going.
		glow(s, { now }) {
			const { fight } = s, p = fight.player;
			if (rests(fight)) return;
			const old = (all: typeof hits) => all.filter((h) => { const gone = fight.time - (h.at ??= fight.time); return gone >= 0 && gone < BITS.lasts; });
			[hits, sparks] = [old(hits), old(sparks)];
			for (const [n, h] of hits.entries()) {
				const roll = dice(`hit ${n} ${Math.round(h.x)}`), gone = (fight.time - h.at!) / BITS.lasts;
				g.globalAlpha = 1 - gone;
				for (let i = 0; i < BITS.many; i++) block(g, palette[i % 2 ? 'w' : 'h']!, h.x + (roll() - 0.5) * 22, h.y - 8 + gone * BITS.far * (0.6 + roll()), 1, 3 + roll() * 5);
			}
			for (const { x, y, at } of sparks) { g.globalAlpha = 1 - (fight.time - at!) / BITS.lasts; for (const side of [-5, 0, 5]) line(x + side / 2, y, x + side, y + 16 + Math.abs(side), (px, py) => block(g, py % 3 ? '#59b8ff' : '#ffffff', px, py, 1, 1)); }
			g.globalAlpha = 1;
			// What she fires with it behind her has a long tail, and the water goes white.
			if (now.much > 0.5) {
				for (const o of fight.shots) if (o.vy > 0 && downwind(p, o)) for (const [side, color] of [[-1, palette.a!], [0, '#ffffff'], [1, palette.a!]] as const) line(o.x + side, o.y - TAIL.up, o.x + side - o.vx * TAIL.long * (side ? 0.6 : 1), o.y - TAIL.up - o.vy * TAIL.long * (side ? 0.6 : 1), (px, py) => block(g, color, px, py, 1, 1));
				const jet = s.content.weapons[s.run.weapon]?.stop?.find((part) => part.do === 'jet');
				if (jet && spraying(fight) && Math.sin(p.jet!.angle) > 0.2) {
					const { angle } = p.jet!, far = reaches(s, p, angle, jet.range), from = { x: p.x + p.face * HAND.out, y: p.y - HAND.up }, dx = p.x + Math.cos(angle) * far - from.x, dy = p.y + Math.sin(angle) * far - from.y, long = Math.hypot(dx, dy), x = dx / long, y = dy / long;
					const on = (at: number, side: number): [number, number] => [from.x + x * at - y * side, from.y + y * at + x * side];
					for (let at = calm ? 14 : 8 + (fight.time * JET.fast) % JET.apart; at < long; at += JET.apart) for (const side of [-6, 6]) line(...on(at, side), ...on(Math.min(long, at + JET.long), side), (px, py) => block(g, '#ffffff', px, py, 1, 1));
				}
			}
			const early = now.left > 0 && now.left < FIRST ? 1 - now.left / FIRST : 0, much = Math.max(now.much, now.left <= 0 && now.left > -BUILDS ? 0.35 : 0, early * 0.35);
			if (!much) return;
			const { width, top, bottom, time } = fight, roll = dice('wind'), high = bottom - top + 30, reach = early ? 46 : high;
			for (let i = 0; i < width / STREAKS.apart; i++) {
				const x = roll() * width, off = roll(), when = roll(), fast = 0.8 + roll() * 0.4, long = (STREAKS.short + (STREAKS.long - STREAKS.short) * roll()) * (0.5 + much / 2);
				if (when > 0.25 + much) continue;
				const y = calm ? off * reach : (off * high + time * STREAKS.fast * fast) % high, foot = top - 16 + y, sways = calm ? off * 6 : time * 2 + off * 6;
				// It snakes, and it's thin at both ends. Rain comes down straight.
				for (let up = 0; up < long; up++) {
					const at = foot - up, ends = Math.min(1, (at - top + 34) / 20, (top - 16 + reach - at) / 16), thin = up < 5 || up > long * 0.7;
					if (ends <= 0) continue;
					g.globalAlpha = STREAKS.seen * ends * Math.min(1, 0.4 + much) * (1 - 0.6 * up / long);
					block(g, palette.w!, x + Math.sin(at * 0.11 + sways) * 3.4, at, thin ? 1 : 2, 1);
				}
				// With less movement it stays where it is, and says which way it's going with an arrow.
				if (calm) { const end = x + Math.sin(foot * 0.11 + sways) * 3.4; for (const up of [1, 2, 3]) for (const side of [-1, 1]) block(g, palette.w!, end + side * up, foot - up, 1, 1); }
			}
			g.globalAlpha = 1;
		},
		lights: ({ fight }, here) => (rests(fight) || speed(here) < 0.05 ? [] : here.part.fans.map((x): [number, number, number] => [x, fight.top - FAN.up, 30]))
	};
};
