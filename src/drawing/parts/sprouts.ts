import { note } from '../../art/grids.ts';
import { aloft } from '../../rules/habits.ts';
import { type Cap, type Doing, SHRIVELS, type Sprouts, STIRS, thick, wide } from '../../rules/parts/sprouts.ts';
import { block, line, oval } from '../paint.ts';
import { rise } from '../growths.ts';
import { rests } from '../../rules/parts.ts';
import type { Draw } from '../parts.ts';

// Mushrooms taller than she is, and the dust that comes out of them. She only sees as far as her lamp goes in it. Past that everybody's a shadow, and whatever's flying at her is on top of it, so it never hides what's about to hurt her.

const KIND = 'big-mushroom', LOOKS = ['whole', 'button', 'flat', 'lopsided'];
/** Nothing's there at first but some straw that's stirring, so it's never whatever fell there turning into one. Then it's up in no time, goes too far, and can't keep still. */
const COMES = { rises: 0.16, far: 0.3, beats: 17, calms: 4.5, leans: 4 };
/** What a bump does to one before it shrivels: how far down it's pushed, and for how long. */
const BUMPED = { down: 0.4, lasts: 0.3 };
/** What's thrown about as it comes up: how many bits, how far, how high and for how long. */
const STRAW = { bits: 9, far: 20, high: 24, lasts: 0.6 };
/** What one that's ready lets go of: how many specks, how often, how far up they start, how near and how far to each side, how far they come down and for how long. */
const SHEDS = { specks: 7, every: 2.4, up: 26, near: 8, far: 19, falls: 24, lasts: 1.5 };
/** What comes off somebody who's hit out of the dust: how many spores, how far and for how long, and the flash there is first. */
const HITS = { spores: 22, far: 46, lasts: 0.55, flash: 0.1, wide: 17 };
/** How many slices it leans in. */
const SLICES = 8;

/** How thick the dust is, how far over the floor it goes up, and how flat it lies. */
const THICK = 0.8, UP = 16, FLAT = 0.72;
/** How many seconds it takes to close in and to clear, and with less movement on. It's never there from one moment to the next. */
const CLOSES = 0.55, CALMLY = 1.1;
/** How much of it's left just before it goes, and how it gets thinner toward its edge: how much of the way out, and how much of it's there. */
const LEFT = 0.3, SOFT = [[1.06, 0.16], [0.94, 0.22], [0.82, 0.34], [0.68, 1]] as const;
/** How dark it is itself, so it's near what the room is, and how dark somebody's shadow is in it. */
const DARK = 0.22, SHADOW = 0.68;
/** How far in from its edge she is before it's all she can see, how far out before it isn't, so two in a row are one long one, and how her lamp thins it out: how much of the way, and how much of it goes. */
const EDGE = 14, LEAVES = 5, LAMP = [[1.12, 0.35], [1, 0.6], [0.88, 1]] as const;
/** Specks in it: how many to a puff, how far apart they are when it's all she can see, and how fast they drift. */
const SPECKS = { puff: 34, apart: 26, drifts: 5 };

const part01 = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const clamp = (n: number) => Math.max(0, Math.min(1, n));

export const draw: Draw<Doing> = ({ g, art, sprites, calm, behind }) => {
	const { palette } = art;
	let dust: HTMLCanvasElement | null = null, deep = 0, at = -1;
	let hits: { x: number; y: number; id: number; at?: number }[] = [];
	const closes = calm ? CALMLY : CLOSES;
	/** How tall it is next to what it'll be, and how far its top's over to one side. */
	function stance(c: Cap): { tall: number; lean: number } {
		const since = c.age - STIRS, up = clamp(since / COMES.rises), fades = Math.exp(-Math.max(0, since - COMES.rises) * COMES.calms), sways = Math.max(0, since - COMES.rises) * COMES.beats;
		let tall = up * (1 + (calm ? 0 : Math.cos(sways) * COMES.far * fades * up)), lean = calm ? 0 : Math.sin(sways * 0.62) * COMES.leans * fades;
		if (c.goes !== undefined) { const t = c.goes / SHRIVELS; tall *= (1 - t ** 2) * (1 - Math.sin(clamp(c.goes / BUMPED.lasts) * Math.PI) * BUMPED.down); lean += t * 5; }
		return { tall, lean };
	}
	function straw(c: Cap, x: number, y: number, time: number): void {
		const since = c.age - STIRS, stirs = clamp(c.age / STIRS);
		for (let i = 0; i < 7; i++) { const a = part01(c.id * 7 + i), dx = Math.round((a - 0.5) * 20 * stirs), up = since <= 0 && !calm ? Math.round(Math.abs(Math.sin(time * 26 + i)) * 2) : 0; line(x + dx, y - up, x + dx + (i % 2 ? 4 : -4), y - up - (i % 3), (px, py) => block(g, palette[i % 3 ? 'c' : 'C']!, px, py, 1, 1)); }
		if (since <= 0 || since > STRAW.lasts) return;
		const t = since / STRAW.lasts;
		for (let i = 0; i < STRAW.bits; i++) { const a = part01(c.id * 13 + i) * 2 - 1; block(g, palette[i % 3 ? 'c' : 'B']!, x + a * STRAW.far * t, y - Math.sin(t * Math.PI) * STRAW.high * (0.4 + part01(c.id + i) * 0.6), i % 2 ? 3 : 2, 1); }
	}
	/** A few specks out of one that's ready, now and then, so it's something to bump. */
	function sheds(c: Cap, x: number, y: number, time: number): void {
		const t = (time + part01(c.id) * SHEDS.every) % SHEDS.every / SHEDS.lasts, turn = Math.floor((time + part01(c.id) * SHEDS.every) / SHEDS.every);
		if (t > 1) return;
		for (let i = 0; i < SHEDS.specks; i++) { const on = t * 1.5 - i * 0.07; if (on < 0 || on > 1) continue; const a = part01(c.id * 5 + i + turn * 3) * 2 - 1; g.globalAlpha = Math.min(1, (1 - on) * 2); block(g, palette[i % 2 ? 'H' : 'w']!, x + Math.sign(a) * (SHEDS.near + Math.abs(a) * (SHEDS.far - SHEDS.near)) * (1 + on * 0.3) + (calm ? 0 : Math.sin(on * 7 + i) * 1.5), y - SHEDS.up + on * SHEDS.falls, 2, i % 3 ? 1 : 2); }
		g.globalAlpha = 1;
	}
	function cloud(c: CanvasRenderingContext2D, part: Sprouts, here: Doing): void {
		for (const o of here.now.puffs) {
			const r = wide(part, o), t = calm ? 0 : o.age;
			const much = Math.min(clamp(o.age / closes), LEFT + (1 - LEFT) * thick(part, o));
			for (const [share, there] of SOFT) for (let i = 0; i < 9; i++) {
				c.globalAlpha = much * there;
				 const a = i * 0.7 + t * 0.2, far = i ? r * 0.5 : 0, big = (i ? r * 0.52 : r * 0.7) * share; oval(c, palette.A!, o.x + Math.cos(a) * far, o.y - UP + Math.sin(a) * far * FLAT, big, big * FLAT);
			}
			c.globalAlpha = much;
			for (let i = 0; i < SPECKS.puff; i++) { const a = part01(i + o.x) * Math.PI * 2 + t * 0.15, far = Math.sqrt(part01(i * 3 + o.y)) * r * 0.95; block(c, palette[i % 3 ? 'V' : 'I']!, o.x + Math.cos(a) * far, o.y - UP + Math.sin(a) * far * FLAT - t * 2, i % 5 ? 1 : 2, 1); }
		}
		c.globalAlpha = 1;
	}
	/** A hit out of the dust goes off like a puff of its own, over all the rest of it. */
	function bursts(time: number): void {
		hits = hits.filter((h) => { const gone = time - (h.at ??= time); return gone >= 0 && gone < HITS.lasts; });
		for (const h of hits) {
			const gone = time - h.at!, t = gone / HITS.lasts, x = h.x, y = h.y - 9;
			if (gone < HITS.flash) { g.globalAlpha = 0.85; oval(g, palette.H!, x, y, HITS.wide, HITS.wide); }
			g.globalAlpha = 1 - t ** 2;
			for (let i = 0; i < HITS.spores; i++) { const a = (i + part01(h.id + i) * 0.8) / HITS.spores * Math.PI * 2, far = HITS.far * (0.5 + part01(i * 3 + h.id) * 0.5) * (1 - (1 - t) ** 2), big = i % 3 ? 2 : 3; block(g, palette[i % 2 ? 'H' : 'y']!, x + Math.cos(a) * far, y + Math.sin(a) * far * 0.8, big, big); }
		}
		g.globalAlpha = 1;
	}
	return {
		happen(h) { if (h.type === 'hit' && h.weak && hits.length < 8 && !hits.some((o) => o.id === h.id && !o.at)) hits.push({ x: h.x, y: h.y, id: h.id }); },
		stands(s, { part, now }) {
			return now.caps.map((c) => [c.y, () => {
				const x = Math.round(c.x), y = Math.round(c.y), { tall, lean } = stance(c);
				if (tall > 0.04) {
					const sprite = sprites.still('things', KIND, LOOKS[c.id % LOOKS.length]!, Math.floor(c.id / LOOKS.length) % 2 > 0), { width, height } = sprite.image, high = Math.round(height * tall), across = Math.round(width * (1 + (1 - Math.min(1.3, tall)) * 0.35)), foot = y + sprite.y + height;
					if (tall === 1 && Math.abs(lean) < 0.5) g.drawImage(sprite.image, x + sprite.x, y + sprite.y);
					else for (let i = 0; i < SLICES; i++) {
						const from = Math.round(height * i / SLICES), to = Math.round(height * (i + 1) / SLICES), top = Math.round(high * i / SLICES), end = Math.round(high * (i + 1) / SLICES);
						if (end > top) g.drawImage(sprite.image, 0, from, width, to - from, x - (across >> 1) + Math.round(lean * (1 - (i + 0.5) / SLICES)), foot - high + top, across, end - top);
					}
					// From when there's any of it to be behind.
					behind(s, { x, y }, sprite.image, note(art.things[KIND]!.notes, 'thin', 0));
				}
				straw(c, x, y, s.fight.time);
				if (c.age > part.grows && c.goes === undefined && !rests(s.fight)) sheds(c, x, y, s.fight.time);
			}] as [number, () => void]);
		},
		glow(s, here) {
			const { part, now } = here, { fight } = s, p = fight.player, into = Math.max(0, ...now.puffs.filter((o) => Math.hypot(o.x - p.x, o.y - p.y) < wide(part, o) + (deep > 0 ? LEAVES : -EDGE)).map((o) => LEFT + (1 - LEFT) * thick(part, o))), step = fight.time - at;
			// A new room, or she's been away from it.
			if (step < 0 || step > 1 || (rests(fight) && !now.puffs.length)) deep = 0; else deep += Math.max(-step / closes, Math.min(step / closes, into - deep));
			at = fight.time;
			if (!now.puffs.length && !deep) return bursts(fight.time);
			dust ??= document.createElement('canvas');
			const width = fight.width, height = fight.bottom + 90;
			if (dust.width !== width || dust.height !== height) { dust.width = width; dust.height = height; }
			const c = dust.getContext('2d')!;
			c.clearRect(0, 0, width, height);
			cloud(c, part, here);
			// From in there it's everywhere but round her lamp, because that's as far as she can see.
			if (deep > 0) {
				const t = calm ? 0 : fight.time * SPECKS.drifts, { apart } = SPECKS;
				c.globalCompositeOperation = 'destination-over';
				c.globalAlpha = deep;
				for (let j = 0, n = 0; j < height; j += apart) for (let i = 0; i < width; i += apart) { n++; block(c, palette[n % 3 ? 'V' : 'I']!, i + part01(n) * apart + Math.sin(t / 9 + n) * 4, (j + part01(n * 2) * apart + height - t % height) % height, n % 5 ? 1 : 2, 1); }
				block(c, palette.A!, 0, 0, width, height);
			}
			c.globalCompositeOperation = 'source-atop';
			c.globalAlpha = DARK;
			block(c, palette.k!, 0, 0, width, height);
			c.globalAlpha = SHADOW;
			for (const e of fight.growth) if (e.health > 0 && !aloft(s, e)) { const { size } = s.content.enemies[e.kind]!; oval(c, palette.k!, e.x, e.y - size * 0.9, size * 0.95, size); }
			c.globalCompositeOperation = 'destination-out';
			if (deep > 0) for (const [share, clears] of LAMP) { c.globalAlpha = clears * deep; oval(c, '#000000', p.x, p.y - 10, part.sees * share, part.sees * share * FLAT); }
			c.globalAlpha = 1;
			c.globalCompositeOperation = 'source-over';
			g.globalAlpha = THICK;
			g.drawImage(dust, 0, 0);
			g.globalAlpha = 1;
			for (const o of fight.spits) { const y = rise(art, o); block(g, palette.p!, o.x - 3, y - 4, 6, 4); block(g, palette.p!, o.x - 2, y - 5, 4, 6); block(g, palette.h!, o.x - 1, y - 3, 2, 2); }
			bursts(fight.time);
		}
	};
};
