import { BITS, type Doing, own, type Spot, type Thrower } from '../../rules/parts/lobs.ts';
import { clamp } from '../../rules/hits.ts';
import type { Growth, Sim } from '../../rules/state.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// Growth that throws things. One that can see her has its eye on her, and one that can't is looking about. What it's going to throw is held up over it,
// with a ring round wherever that would land, which is on whatever's in the way if something is.

/** How far over its middle it holds one, how high they go on the way, how many times a second they turn over, and how many different ones there are. */
const HELD = 36, ARC = 34, TURNS = 9, KINDS = 5;
/** How much of the picture one of them takes up, to each side and up. */
const WHO = { half: 17, high: 36 };
/** How long before it lets go it shakes, and how many bits go how far when it lands. */
const SHAKES = 0.25, FLIES = { many: 9, far: 20, up: 14 };
/** How high up the front of what's in the way the ring is, how long the next heap takes to come down, from how far up, and what it throws up when it does. */
const FACE = 11, DOWN = 0.3, FROM = 190, DUST = { many: 18, lasts: 0.45, out: 0.5 };
/** Which pixels of each four by four are in, for a shadow that gets darker by the pixel. */
const ORDER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], SHADOW = '#020b0e';

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm, once }) => {
	const junk = (look: number, time: number) => sprites.still('things', 'junk', `${1 + look % KINDS}${!calm && Math.floor(time * TURNS) % 2 ? 'b' : 'a'}`).image;
	const put = (pic: HTMLCanvasElement, x: number, y: number) => g.drawImage(pic, Math.round(x - pic.width / 2), Math.round(y - pic.height / 2));
	const of = ({ now }: Doing, e: Growth): Thrower | undefined => (e.stun > 0 ? undefined : now.all.find(({ id }) => id === e.id));
	/** Round where one's going, as wide as it reaches, with its shadow inside. It's in dashes until it's on its way. */
	const ring = (x: number, y: number, wide: number, deep: number, color: string, every: boolean, turned: number, shows: ((x: number, y: number) => boolean) | null = null, filled = !shows) => {
		if (filled) { g.globalAlpha = every ? 0.5 : 0.28; oval(g, SHADOW, x, y, wide, deep); g.globalAlpha = 1; }
		const n = Math.round((wide + deep) * 1.6), dots = (out: number, c: string) => { for (let i = 0; i < n; i++) if (every || (i + turned) % 8 < 5) { const a = i / n * Math.PI * 2, left = x + Math.cos(a) * (wide + out), top = y + Math.sin(a) * (deep + out); if (!shows || shows(left, top)) block(g, c, left - 1, top - 1, 2, 2); } };
		dots(1, palette.k!);
		dots(0, color);
	};
	const round = (part: Doing['part'], o: Spot & { sent: boolean }, time: number, shows: ((x: number, y: number) => boolean) | null = null) => ring(o.x, o.y + 2, part.reach, part.reach * 0.55, o.sent ? '#ffffff' : palette.P!, o.sent, calm ? 0 : Math.floor(time * 14), shows);
	/** What's standing between that and whoever's looking at it: its left, top, right and bottom. */
	const before = ({ fight }: Sim, { part }: Doing, y: number): [number, number, number, number][] => [
		...fight.things.flatMap((t): [number, number, number, number][] => { if (t.y <= y || !t.box) return []; const pic = sprites.still('things', t.kind, 'whole').image; return [[t.x - pic.width / 2, t.y + 2 - pic.height, t.x + pic.width / 2, t.y + 2]]; }),
		...fight.growth.flatMap((e): [number, number, number, number][] => (e.kind === part.who && e.y > y ? [[e.x - WHO.half, e.y - WHO.high, e.x + WHO.half, e.y + 2]] : []))
	];
	/** Everywhere one's going to land, whether it's on its way yet or not. */
	const aimed = ({ fight }: Sim, { now }: Doing): (Spot & { sent: boolean })[] => [...now.all.flatMap(({ id, holds }) => (holds && fight.growth.some((e) => e.id === id && e.stun <= 0) ? [{ ...holds, sent: false }] : [])), ...now.air.filter(({ left }) => left > 0).map((o) => ({ ...o, sent: true }))];
	/** The last load that was on its way, and when it was last seen to be. */
	let load: { n: number; at: number } | null = null;
	return {
		looks({ fight }, here, e) {
			const at = of(here, e), p = fight.player, x = p.x - e.x, y = p.y - e.y;
			if (!at || (!at.sees && !at.holds)) return null;
			return { look: 'plain', as: `${e.health < e.full / 2 ? 'worn-' : ''}${at.holds ? 'holds' : 'sees'}-${Math.abs(x) > Math.abs(y) ? x < 0 ? 'l' : 'r' : y < 0 ? 'u' : 'd'}` };
		},
		floor(s, here) {
			const { part, now } = here, { time } = s.fight;
			for (const o of aimed(s, here)) if (o.on === undefined) round(part, o, time);
			if (!now.tips) return;
			load = { n: now.tips.n, at: time };
			// Somebody's on their way with another load.
			const to = own(s)[now.tips.n]!, [left, top, right, bottom] = to.box!, w = right - left + 8, h = bottom - top + 8, share = Math.min(13, 3 + Math.floor((1 - now.tips.left / part.tips!.warns) * 11));
			g.drawImage(once(part, `shadow ${share} ${w} ${h}`, () => { const [canvas, pen] = blank(w, h); pen.fillStyle = SHADOW; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2 < 1 && ORDER[(y % 4) * 4 + x % 4]! < share) pen.fillRect(x, y, 1, 1); return canvas; }), left - 4, top - 4);
			ring((left + right) / 2, (top + bottom) / 2, w / 2 + 1, h / 2 + 1, now.tips.left < 0.6 && Math.floor(now.tips.left * 12) % 2 ? '#ffffff' : palette.y!, false, calm ? 0 : Math.floor(time * 12), null, false);
		},
		stands(s, here) {
			const { fight } = s, { part } = here;
			return [
				...fight.growth.flatMap((e): [number, () => void][] => { const holds = e.health > 0 && of(here, e)?.holds; return holds ? [[e.y + 1, () => put(junk(holds.look, 0), e.x + (!calm && holds.left < SHAKES ? Math.floor(fight.time * 30) % 2 * 2 - 1 : 0), e.y - HELD)]] : []; }),
				// On the front of whatever's going to get it instead.
				...aimed(s, here).flatMap((o): [number, () => void][] => { const t = o.on === undefined ? undefined : fight.things.find(({ id }) => id === o.on); if (!t) return []; const wide = part.reach * 0.62, [left, , right] = t.box!, x = clamp(o.x, left + wide - 4, right - wide + 4); return [[t.y + 1, () => ring(x, t.y - FACE, wide, wide, o.sent ? '#ffffff' : palette.P!, o.sent, calm ? 0 : Math.floor(fight.time * 14))]]; })
			];
		},
		glow(s, here) {
			const { fight } = s, { part, now } = here;
			// She has to see it whatever's in front of her.
			for (const o of aimed(s, here)) if (o.on === undefined) { const all = before(s, here, o.y); if (all.length) round(part, o, fight.time, (x, y) => all.some(([left, top, right, bottom]) => x > left && x < right && y > top && y < bottom)); }
			for (const o of now.air) {
				const t = fight.things.find(({ id }) => id === o.on), y = o.on === undefined ? o.y : (t?.y ?? o.y) - FACE;
				if (o.left > 0) { const far = 1 - o.left / o.of, from = o.from.y - HELD; put(junk(o.look, fight.time), o.from.x + (o.x - o.from.x) * far, from + (y - from) * far - Math.sin(far * Math.PI) * ARC); continue; }
				const far = -o.left / BITS;
				if (calm) continue;
				for (let i = 0; i < FLIES.many; i++) { const a = i / FLIES.many * Math.PI * 2 + o.look, out = FLIES.far * Math.sqrt(far) * (0.6 + (i * 7 % 5) / 8); block(g, palette[['G', 'g', 'O', 'k'][i % 4]!]!, o.x + Math.cos(a) * out, y + Math.sin(a) * out * 0.5 - Math.sin(far * Math.PI) * FLIES.up, far < 0.5 ? 3 : 2, 2); }
			}
			const since = load && !now.tips ? fight.time - load.at : -1;
			if (since >= 0 && since < DUST.lasts && !calm) {
				const { x, y, box } = own(s)[load!.n]!, far = since / DUST.lasts, half = (box![2]! - box![0]!) / 2;
				for (let i = 0; i < DUST.many; i++) { const a = i / DUST.many * Math.PI * 2, out = 1 + Math.sqrt(far) * DUST.out, wide = far < 0.5 ? 4 : 2; block(g, palette[i % 3 ? 'c' : 'C']!, x + Math.cos(a) * half * out, y - 6 + Math.sin(a) * 9 * out - far * 5, wide, wide); }
			}
			if (!now.tips || now.tips.left > DOWN) return;
			const to = own(s)[now.tips.n]!, pic = sprites.still('things', to.thing!, 'whole').image;
			g.drawImage(pic, Math.round(to.x - pic.width / 2), Math.round(to.y + 2 - pic.height - (now.tips.left / DOWN) ** 1.4 * FROM));
		},
		lights(s, here) { return [...aimed(s, here).map((o): [number, number, number] => [o.x, o.y, here.part.reach + 10]), ...(here.now.tips ? [((b) => [(b[0]! + b[2]!) / 2, (b[1]! + b[3]!) / 2, 34] as [number, number, number])(own(s)[here.now.tips.n]!.box!)] : [])]; }
	};
};
