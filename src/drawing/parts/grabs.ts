import { rests } from '../../rules/parts.ts';
import { type Doing, mark, off, place, SEAT, SETTLES, whose, winding } from '../../rules/parts/grabs.ts';
import type { Fight, Sim } from '../../rules/state.ts';
import { TILT } from '../../rules/surroundings.ts';
import { block, line } from '../paint.ts';
import type { Draw } from '../parts.ts';

// A carousel, who it's about to take, and where it's going to throw them. Whatever's aboard is drawn with everybody else, and goes round in
// among the horses.

/** How high the platform is, how far up from it the ring of bulbs is, and how wide and deep that is. */
const DECK = 5, HIGH = 74, RING = { wide: 38, deep: 8 };
/** How many horses, how many coats they come in, and how high they go up and down. */
const HORSES = 6, COATS = 4, BOBS = 2.5;
/** How many times round each of these looks the same as it goes, with four frames for every one of them. */
const SAME = { base: 24, drum: 8, crown: 16 }, FRAMES = 4;
/** How many bulbs there are in the curb, how far apart they are along a line to somebody, and how far in from its edge the curb is. */
const CURB = 72, ALONG = 9, IN = 3.5;
/** How often whatever's in the mirrors blinks, and for how long. */
const BLINKS = 3.1, SHUT = 0.15;
/** How long the horse that threw her off takes to swing back in. It goes out for as long as it's settled on her. */
const BACK = 0.4;
/** The bands of the target, from the outside in, as shares of how far out it goes. */
const BANDS = [1, 0.72, 0.42, 0.16];

export const draw: Draw<Doing> = ({ g, art, sprites, calm, behind }) => {
	const { palette } = art, blink = ({ time }: Fight, times: number) => !calm && Math.floor(time * times) % 2 === 1;
	/** Puts one of its frames with the middle of its bottom row there. */
	const put = ({ part }: Doing, frame: string, x: number, y: number, left = false) => { const { image } = sprites.still('things', part.thing, frame, left); g.drawImage(image, Math.round(x - image.width / 2), Math.round(y) - image.height + 1); return image; };
	const turned = ({ now }: Doing, what: keyof typeof SAME) => `${what}${calm ? 1 : Math.floor(now.round * SAME[what] * FRAMES) % FRAMES + 1}`;
	/** Who it's going for, once it's winding up, with the first of them first. */
	const after = (s: Sim, here: Doing): { x: number; y: number; her: boolean }[] => {
		const { fight } = s;
		if (rests(fight) || !winding(here)) return [];
		const who = here.now.left <= SETTLES ? here.now.picked : whose(s, here);
		return who === 'her' ? [{ x: fight.player.x, y: fight.player.y, her: true }] : (who ?? []).flatMap((id) => { const e = fight.growth.find((o) => o.id === id); return e ? [{ x: e.x, y: e.y, her: false }] : []; });
	};
	/** Where the horse that threw her off got to. */
	let out: { x: number; y: number } | null = null;
	/** The horse that's swung out at her: which one, how far out it is from 0 to 1, and where to. */
	const swung = ({ fight }: Sim, here: Doing): { i: number; far: number; to: { x: number; y: number } } | null => {
		const { part, now } = here, [x, y] = part.at, going = now.picked === 'her' && now.left <= SETTLES, back = (part.every - now.left) / BACK;
		if (rests(fight)) return (out = null);
		if (going) { const p = fight.player, most = Math.min(1, (part.reach - 4) / (off(part, p) || 1)); out = { x: x + (p.x - x) * most, y: y + (p.y - y) * most }; }
		else if (back < 0 || back >= 1) out = null;
		if (!out) return null;
		const a = Math.atan2(out.x - x, (out.y - y) * TILT) / Math.PI / 2, i = ((Math.round((a - now.round) * HORSES) % HORSES) + HORSES) % HORSES;
		return { i, far: going ? (1 - now.left / SETTLES) ** 2 : 1 - back, to: out };
	};
	/** Where whoever's aboard is going to come down, for as long as any of them have still got to. */
	const target = (s: Sim, here: Doing) => (rests(s.fight) || !(here.now.aboard.length || here.now.mark) ? null : { ...mark(s, here), sure: !!here.now.mark });
	/** A round of the floor, a row at a time. */
	const disc = (x: number, y: number, wide: number, color: string) => { const deep = wide / TILT; for (let j = -Math.floor(deep); j <= deep; j++) { const half = Math.sqrt(Math.max(0, 1 - (j / deep) ** 2)) * wide; block(g, color, Math.round(x - half), Math.round(y) + j, Math.round(half * 2), 1); } };
	return {
		floor(s, here) {
			const { fight } = s, { part, now } = here, [x, y] = part.at, on = rests(fight), going = !on && winding(here);
			// The curb is how far it reaches. Its bulbs run round it as it winds up.
			for (let i = 0; i < CURB; i++) {
				const a = i / CURB * Math.PI * 2, bx = x + Math.sin(a) * (part.reach - IN), by = y + Math.cos(a) * (part.reach - IN) / TILT;
				if (by < fight.top + 1 || by > fight.bottom - 2) continue;
				const lit = on ? i % 2 === 0 : going && (calm || (i + Math.floor(now.round * CURB * 4)) % 3 === 0);
				block(g, palette.k!, bx - 1, by - 1, 4, 3);
				block(g, palette[lit ? 'l' : going || on ? 'a' : 'A']!, bx, by, 2, 1);
			}
			const aim = target(s, here);
			if (aim) for (const [i, share] of BANDS.entries()) disc(aim.x, aim.y, part.lands * share, palette[i % 2 ? 'w' : aim.sure && blink(fight, 10) ? 'l' : 'o']!);
			const { image } = sprites.still('things', part.thing, turned(here, 'base'));
			g.drawImage(image, Math.round(x - image.width / 2), Math.round(y - DECK - part.size / TILT) - 2);
		},
		stands(s, here) {
			const { fight } = s, { part, now } = here, [x, y] = part.at, over = y - DECK - HIGH, foot = y - DECK, gone = swung(s, here);
			const horses = Array.from({ length: HORSES }, (_, i): [number, () => void] => {
				const a = (now.round + i / HORSES) * Math.PI * 2, to = Math.cos(a), out = gone?.i === i ? gone : null, far = out?.far ?? 0, inX = x + Math.sin(a) * part.size * SEAT, inY = foot + to * part.size * SEAT / TILT, hx = inX + ((out?.to.x ?? 0) - inX) * far, hy = inY + ((out?.to.y ?? 0) - inY) * far, up = 3 + (calm ? 0 : Math.sin(now.round * Math.PI * 8 + i * 2.1) * BOBS), coat = i % COATS + 1;
				return [out ? hy + 1 : y + to * part.size * SEAT / TILT - 0.5, () => {
					const ring = Math.round(over + to * RING.deep * SEAT) + 3;
					// The pole leans out with it, from the ring it hangs on.
					if (out) for (const [color, by] of [[palette.k!, 1], [palette.y!, 0]] as const) { g.fillStyle = color; line(inX, ring, hx, hy - up - 14, (px, py) => g.fillRect(px - by, py - by, 2 + by * 2, 2 + by * 2)); }
					else block(g, palette.Y!, hx, ring, 1, hy - ring);
					put(here, `${Math.abs(to) > 0.45 ? 'side' : Math.sin(a) > 0 ? 'back' : 'front'}${coat}`, hx, hy - up, to < 0);
				}];
			});
			return [...horses, [y + 0.2, () => {
				const drum = put(here, turned(here, 'drum'), x, foot);
				if (!rests(fight)) { put(here, 'growth', x, foot); put(here, !calm && fight.time % BLINKS < SHUT ? 'blinks' : 'looks', x + (calm ? 0 : Math.round(Math.sin(fight.time * 0.7) * 3)), over + 26); }
				behind(s, { x, y: foot }, drum);
				const { image } = sprites.still('things', part.thing, turned(here, 'crown'));
				g.drawImage(image, Math.round(x - image.width / 2), Math.round(over - image.height + RING.deep + 7));
			}]];
		},
		// Over the dark, because it's light.
		glow(s, here) {
			const { fight } = s, { part, now } = here, [x, y] = part.at;
			const aim = target(s, here);
			if (aim) {
				// The same bulbs, running out to where they're going, and the edge of that over whatever's standing in it.
				const far = off(part, aim), dx = aim.x - x, dy = aim.y - y;
				for (let at = part.size + 6; at < far - part.lands; at += ALONG) { const hot = calm || (Math.floor(at / ALONG) - Math.floor(fight.time * 18)) % 3 === 0; block(g, palette.k!, x + dx * at / far - 1, y + dy * at / far - 1, 4, 3); block(g, palette[hot ? 'l' : 'o']!, x + dx * at / far, y + dy * at / far, 2, 1); }
				if (aim.sure || !blink(fight, 6)) for (let k = 0; k < 60; k++) { const a = k / 60 * Math.PI * 2; block(g, palette[aim.sure ? 'l' : 'o']!, aim.x + Math.cos(a) * part.lands, aim.y + Math.sin(a) * part.lands / TILT, 2, 1); }
			}
			for (const [i, to] of after(s, here).entries()) {
				const far = off(part, to), dx = to.x - x, dy = to.y - y, sure = now.left <= SETTLES, color = to.her ? 'o' : 'a', big = i ? 11 : 14;
				// Bulbs in the floor, running out to whoever it is.
				for (let at = part.size + 6; at < far - big; at += ALONG) { const hot = calm || (Math.floor(at / ALONG) - Math.floor(fight.time * 14)) % 3 === 0; block(g, palette.k!, x + dx * at / far - 1, y + dy * at / far - 1, 4, 3); block(g, palette[hot ? 'l' : color]!, x + dx * at / far, y + dy * at / far, 2, 1); }
				g.globalAlpha = sure ? 0.55 : 0.34;
				for (let j = -big; j <= big; j++) { const wide = Math.sqrt(big * big - j * j) * 1.25, row = Math.round(to.y + j / 2.2); if (j % 2 === 0) block(g, palette[color]!, to.x - wide, row, wide * 2, 1); }
				g.globalAlpha = 1;
				if (sure || !blink(fight, 8)) for (let k = 0; k < 44; k++) { const a = k / 44 * Math.PI * 2; block(g, palette[sure ? 'l' : color]!, to.x + Math.cos(a) * (big * 1.25 + 1), to.y + Math.sin(a) * (big / 2.2 + 1), 2, 1); }
			}
		},
		lights(s, here) {
			const { part, now } = here, [x, y] = part.at, aim = target(s, here), on: [number, number, number][] = [[x, y - DECK - HIGH, 56], [x - 24, y - 8, 46], [x + 24, y - 8, 46], [x, y - 40, 40]];
			return [...on, ...(aim ? [[aim.x, aim.y - 6, part.lands + 18] as [number, number, number]] : []), ...after(s, here).map((to): [number, number, number] => [to.x, to.y - 6, 30]), ...now.aboard.map((o): [number, number, number] => { const at = place(part, now.round, o); return [at.x, at.y, 26]; })];
		}
	};
};
