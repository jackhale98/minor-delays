import { note } from '../../art/grids.ts';
import type { Box } from '../../rules/content.ts';
import { rests } from '../../rules/parts.ts';
import { aloft } from '../../rules/habits.ts';
import { called, type Doing, leads, over } from '../../rules/parts/steams.ts';
import type { ThingHere } from '../../rules/state.ts';
import { block, dice, line } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// Something with steam up: its gauge, what comes out of it as that goes round, where the steam's going to be, and the steam.

/** How far round its gauge the needle starts and stops, from straight up, and how long it is. */
const NEEDLE = { from: -2.3, to: 1.5, long: 4 };
/** The lamps round the gauge, which come on one after the other as it climbs: how many, and how far out. */
const LAMPS = { many: 9, out: 10 };
/** Where it counts as being beside it, on the floor while she's there: how easy to see. */
const FAINT = 0.45;
/** What's over the head of whoever's heard the whistle: how far up, and how long it's there at the least. */
const HEARS = { up: 9, lasts: 0.8 };
/** Out of the chimney: how many puffs at once, how long each takes to go, how high it gets, how far it drifts, and how big. */
const CHIMNEY = { many: 4, takes: 2.6, high: 24, drifts: 16, small: 2, big: 5 };
/** Out of the bottom of it, from when there's this much steam up: how far out, how long each takes, and how big. */
const LEAKS = { from: 0.2, out: 24, takes: 0.8, big: 6 };
/** How far the whistle's jet goes. */
const JET = 20;
/** The steam: how far apart it is along and down, how big, how far it rises, how long it takes to come and to go, and how much of what's behind it can't be seen. */
const CLOUD = { along: 12, down: 10, small: 7, big: 12, rises: 9, comes: 0.14, goes: 0.35, thick: 0.86 };
/** It's thin round her, so she never loses herself in it: how much of it's left right by her, and how far off it's as thick as anywhere. */
const THIN = { least: 0.15, near: 12, far: 30 };
/** It flashes this long before it blows, and how fast. */
const FLASH = { from: 0.6, fast: 12 };

export const draw: Draw<Doing> = ({ g, art, calm, once }) => {
	const { palette } = art;
	/** One puff of it, lit from the top. */
	const puff = (part: Doing['part'], r: number) => once(part, `puff ${r}`, () => {
		const [image, pen] = blank(r * 2 + 1, r * 2 + 1);
		for (let y = -r; y <= r; y++) { const half = Math.floor(Math.sqrt((r + 0.4) ** 2 - y * y)); for (let x = -half; x <= half; x++) { const low = y + x * 0.35; block(pen, palette[low < -r * 0.25 ? 'w' : low < r * 0.55 ? 'm' : 'M']!, x + r, y + r, 1, 1); } }
		return image;
	});
	const blow = (part: Doing['part'], x: number, y: number, size: number, seen: number) => { const r = Math.round(size); if (r < 1 || seen <= 0) return; g.globalAlpha = Math.min(1, seen); g.drawImage(puff(part, r), Math.round(x) - r, Math.round(y) - r); g.globalAlpha = 1; };
	const find = (all: ThingHere[], { part }: Doing) => all.find((t) => t.kind === part.from?.thing);
	/** How much steam it's got, from none to all of it. */
	const full = ({ part, now }: Doing) => (now.left === null ? Math.min(1, now.has / part.takes) : now.left > 0 ? 1 : Math.max(0, 1 + now.left / part.lasts));
	/** The edge of all of it together, in dashes that go round. */
	const edge = (blows: readonly Box[], color: string, moves: number) => {
		const dot = (x: number, y: number, outX: number, outY: number, n: number) => { if ((((n + moves) % 10) + 10) % 10 < 5 && !over(blows, { x: x + outX, y: y + outY })) block(g, color, x, y, 1, 1); };
		for (const [l, t, r, b] of blows) {
			for (let x = l; x < r; x++) { dot(x, t, 0, -2, x); dot(x, b - 1, 0, 3, -x); }
			for (let y = t; y < b; y++) { dot(l, y, -2, 0, -y); dot(r - 1, y, 3, 0, y); }
		}
	};
	return {
		// They stand there looking up at it.
		looks: ({ fight }, here, e) => (called(here) && !rests(fight) && e.stun > 0 && over(here.part.blows, e) ? { look: 'plain', as: 'move1' } : null),
		floor({ fight }, { part, now }) {
			if (rests(fight)) return;
			// How far it counts as beside it, for as long as there's any steam up, and along the front of that how much there is.
			if (now.left === null && now.has > 0) {
				const share = Math.min(1, now.has / part.takes);
				g.globalAlpha = FAINT;
				edge(part.blows, palette.y!, 0);
				g.globalAlpha = 1;
				for (const [l, , r, b] of part.blows) { const half = Math.round((r - l) / 2 * share), mid = Math.round((l + r) / 2); block(g, palette.k!, mid - half - 1, b - 3, half * 2 + 2, 4); block(g, palette[share > 0.7 ? 'o' : 'a']!, mid - half, b - 2, half * 2, 2); }
			}
			if (now.left === null || now.left <= 0) return;
			edge(part.blows, now.left < FLASH.from && Math.floor(now.left * FLASH.fast) % 2 ? '#ffffff' : palette.y!, calm ? 0 : Math.floor(fight.time * 12));
		},
		stands({ fight }, here) {
			const { part, now } = here, t = find(fight.things, here), share = rests(fight) ? 0 : full(here), { time } = fight, all: [number, () => void][] = [];
			if (t) all.push([t.y + 0.1, () => {
				const { notes, frames } = art.things[t.kind]!, rows = frames.whole!.rows, left = Math.round(t.x) - Math.floor(rows[0]!.length / 2), top = Math.round(t.y) - rows.length, at = (name: string, n = 0) => ({ x: left + note(notes, name, 0, n), y: top + note(notes, name, 0, n + 1) });
				if (notes.dial) {
					const { x, y } = at('dial'), shakes = calm || share < 0.8 ? 0 : Math.sin(time * 40) * 0.12, a = NEEDLE.from + (NEEDLE.to - NEEDLE.from) * share + shakes;
					for (let i = 0; i < LAMPS.many && share > 0; i++) {
						const round = NEEDLE.from + (NEEDLE.to - NEEDLE.from) * i / (LAMPS.many - 1), px = Math.round(x + Math.sin(round) * LAMPS.out) - 1, py = Math.round(y - Math.cos(round) * LAMPS.out) - 1;
						block(g, palette.k!, px - 1, py - 1, 4, 4);
						block(g, palette[share * LAMPS.many <= i ? 'A' : i < 3 ? 'y' : i < 6 ? 'a' : 'o']!, px, py, 2, 2);
					}
					line(x, y, x + Math.sin(a) * NEEDLE.long, y - Math.cos(a) * NEEDLE.long, (px, py) => block(g, palette.k!, px, py, 1, 1));
				}
				// There's always a little coming out of the top.
				if (notes.chimney) for (let i = 0; i < CHIMNEY.many; i++) {
					const { x, y } = at('chimney'), gone = calm ? (i + 0.5) / CHIMNEY.many : (time / CHIMNEY.takes + i / CHIMNEY.many) % 1, size = CHIMNEY.small + gone * CHIMNEY.big * (0.3 + share);
					blow(part, x + gone * gone * CHIMNEY.drifts, y - 1 - gone * CHIMNEY.high * (0.6 + share * 0.6), size, (1 - gone) * (0.35 + share * 0.6));
				}
				// More and more out of the bottom of it, the nearer it gets.
				if (notes.cocks && share > LEAKS.from && !(now.left !== null && now.left <= 0)) for (const n of [0, 1]) for (let i = 0; i < 3; i++) {
					const x = left + note(notes, 'cocks', 0, n), y = top + note(notes, 'cocks', 0, 2), gone = calm ? (i + 0.5) / 3 : (time / LEAKS.takes + i / 3 + n * 0.4) % 1, much = (share - LEAKS.from) / (1 - LEAKS.from);
					blow(part, x + (n ? 1 : -1) * gone * LEAKS.out * much, y - gone * 3, 1 + gone * LEAKS.big * much, (1 - gone) * 0.9);
				}
				if (part.from && called(here)) {
					const x = t.x + part.from.x, y = t.y - part.from.y;
					for (let i = 0; i < 5; i++) { const gone = calm ? i / 5 : (time * 2.6 + i / 5) % 1; blow(part, x + gone * JET * 0.45, y - gone * JET, 1.4 + gone * 4, 1 - gone * 0.8); }
					// It can be heard, too.
					if (calm || Math.floor(time * 9) % 2) for (const [dx, dy] of [[-11, -6], [-13, 1], [-9, -13]] as const) block(g, palette.w!, x + dx, y + dy, dy > 0 ? 5 : 3, 1), block(g, palette.w!, x - dx + 6, y + dy, dy > 0 ? 5 : 3, 1);
				}
			}]);
			if (now.left === null || now.left > 0 || rests(fight)) return all;
			const p = fight.player, since = -now.left, seen = Math.min(1, since / CLOUD.comes, (part.lasts - since) / CLOUD.goes) * CLOUD.thick;
			part.blows.forEach(([l, top, r, bottom], n) => {
				const roll = dice(`steam ${n}`);
				for (let y = top + 6; y <= bottom; y += CLOUD.down) {
					const row = Array.from({ length: Math.ceil((r - l) / CLOUD.along) }, (_, i) => ({ x: l + (i + 0.5) * CLOUD.along + (roll() - 0.5) * 7, off: roll(), size: CLOUD.small + roll() * (CLOUD.big - CLOUD.small) }));
					all.push([Math.min(y, bottom - 1), () => { for (const { x, off, size } of row) { const turn = calm ? off : (since * 0.9 + off) % 1; const at = Math.min(r - 4, Math.max(l + 4, x)), up = y - 5 - turn * CLOUD.rises, away = Math.hypot(at - p.x, up - p.y + 11), left = Math.min(1, Math.max(THIN.least, (away - THIN.near) / (THIN.far - THIN.near))); blow(part, at, up, size * Math.min(1, 0.4 + since / CLOUD.comes * 0.6) * (1 - turn * 0.25), seen * left); } }]);
				}
			});
			return all;
		},
		// All that hear it look up at the same moment, so there's no missing what they're off to.
		glow(s, here) {
			const { fight } = s;
			if (!called(here) || rests(fight)) return;
			for (const e of fight.growth) {
				const { rooted, size } = s.content.enemies[e.kind]!;
				if (e.health <= 0 || e.asleep || rooted || aloft(s, e) || !leads(e, here) || (over(here.part.blows, e) && here.part.warns - here.now.left! > HEARS.lasts)) continue;
				const x = Math.round(e.x), y = Math.round(e.y) - Math.max(10, size * 2) - HEARS.up;
				block(g, palette.k!, x - 4, y - 7, 8, 12); block(g, palette.y!, x - 3, y - 6, 6, 10); block(g, palette.k!, x - 1, y + 5, 2, 2);
				block(g, palette.k!, x - 1, y - 5, 2, 5); block(g, palette.k!, x - 1, y + 1, 2, 2);
			}
		},
		// Its lamp's always lit, and once it's whistled so is wherever the steam's going to be.
		lights({ fight }, here) {
			const t = find(fight.things, here), own: [number, number, number][] = t ? [[t.x - 78, t.y - 20, 44], [t.x + 50, t.y - 14, 40]] : [];
			return here.now.left === null || rests(fight) ? own : [...own, ...here.part.blows.flatMap(([l, top, r, b]) => [0.2, 0.5, 0.8].map((k): [number, number, number] => [l + (r - l) * k, (top + b) / 2, 44]))];
		}
	};
};
