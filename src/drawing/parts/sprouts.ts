import { aloft } from '../../rules/habits.ts';
import { type Cap, type Doing, SHRIVELS, type Sprouts, THINS, wide } from '../../rules/parts/sprouts.ts';
import { block, line, oval } from '../paint.ts';
import { rise } from '../growths.ts';
import type { Draw } from '../parts.ts';

// Mushrooms taller than she is, and the dust that comes out of them. She only sees as far as her lamp goes in it. Past that everybody's a shadow, and whatever's flying at her is on top of it, so it never hides what's about to hurt her.

const KIND = 'big-mushroom', LOOKS = ['whole', 'button', 'flat', 'lopsided'];
/** Nothing's there at first but some straw that's stirring, so it's never whatever fell there turning into one. Then it's up in no time, goes too far, and can't keep still. */
const COMES = { waits: 0.45, rises: 0.16, far: 0.3, beats: 17, calms: 4.5, leans: 4 };
/** What a bump does to one before it shrivels: how far down it's pushed, and for how long. */
const BUMPED = { down: 0.4, lasts: 0.3 };
/** What's thrown about as it comes up: how many bits, how far, how high and for how long. */
const STRAW = { bits: 9, far: 20, high: 24, lasts: 0.6 };
/** How many slices it leans in. */
const SLICES = 8;

/** How thick the dust is, how far over the floor it goes up, and how flat it lies. */
const THICK = 0.8, UP = 16, FLAT = 0.72;
/** How many seconds it takes to close in and to clear, and with less movement on. It's never there from one moment to the next. */
const CLOSES = 0.55, CALMLY = 1.1;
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
	const closes = calm ? CALMLY : CLOSES;
	/** How tall it is next to what it'll be, and how far its top's over to one side. */
	function stance(c: Cap): { tall: number; lean: number } {
		const since = c.age - COMES.waits, up = clamp(since / COMES.rises), fades = Math.exp(-Math.max(0, since - COMES.rises) * COMES.calms), sways = Math.max(0, since - COMES.rises) * COMES.beats;
		let tall = up * (1 + (calm ? 0 : Math.cos(sways) * COMES.far * fades * up)), lean = calm ? 0 : Math.sin(sways * 0.62) * COMES.leans * fades;
		if (c.goes !== undefined) { const t = c.goes / SHRIVELS; tall *= (1 - t ** 2) * (1 - Math.sin(clamp(c.goes / BUMPED.lasts) * Math.PI) * BUMPED.down); lean += t * 5; }
		return { tall, lean };
	}
	function straw(c: Cap, x: number, y: number): void {
		const since = c.age - COMES.waits, stirs = clamp(c.age / COMES.waits);
		for (let i = 0; i < 7; i++) { const a = part01(c.id * 7 + i), dx = Math.round((a - 0.5) * 20 * stirs), up = since < 0 && !calm ? Math.round(Math.abs(Math.sin(c.age * 26 + i)) * 2) : 0; line(x + dx, y - up, x + dx + (i % 2 ? 4 : -4), y - up - (i % 3), (px, py) => block(g, palette[i % 3 ? 'c' : 'C']!, px, py, 1, 1)); }
		if (since < 0 || since > STRAW.lasts) return;
		const t = since / STRAW.lasts;
		for (let i = 0; i < STRAW.bits; i++) { const a = part01(c.id * 13 + i) * 2 - 1; block(g, palette[i % 3 ? 'c' : 'B']!, x + a * STRAW.far * t, y - Math.sin(t * Math.PI) * STRAW.high * (0.4 + part01(c.id + i) * 0.6), i % 2 ? 3 : 2, 1); }
	}
	function cloud(c: CanvasRenderingContext2D, part: Sprouts, here: Doing): void {
		for (const o of here.now.puffs) {
			const r = wide(part, o), t = calm ? 0 : o.age;
			c.globalAlpha = Math.min(clamp(o.age / closes), clamp((part.lasts - o.age) / THINS));
			for (let i = 0; i < 9; i++) { const a = i * 0.7 + t * 0.2, far = i ? r * 0.5 : 0, big = i ? r * 0.52 : r * 0.7; oval(c, palette.A!, o.x + Math.cos(a) * far, o.y - UP + Math.sin(a) * far * FLAT, big, big * FLAT); }
			for (let i = 0; i < SPECKS.puff; i++) { const a = part01(i + o.x) * Math.PI * 2 + t * 0.15, far = Math.sqrt(part01(i * 3 + o.y)) * r * 0.95; block(c, palette[i % 3 ? 'V' : 'I']!, o.x + Math.cos(a) * far, o.y - UP + Math.sin(a) * far * FLAT - t * 2, i % 5 ? 1 : 2, 1); }
		}
		c.globalAlpha = 1;
	}
	return {
		stands(s, { now }) {
			return now.caps.map((c) => [c.y, () => {
				const x = Math.round(c.x), y = Math.round(c.y), { tall, lean } = stance(c);
				if (tall > 0.04) {
					const sprite = sprites.still('things', KIND, LOOKS[c.id % LOOKS.length]!, Math.floor(c.id / LOOKS.length) % 2 > 0), { width, height } = sprite.image, high = Math.round(height * tall), across = Math.round(width * (1 + (1 - Math.min(1.3, tall)) * 0.35)), foot = y + sprite.y + height;
					if (tall === 1 && Math.abs(lean) < 0.5) { g.drawImage(sprite.image, x + sprite.x, y + sprite.y); behind(s, { x, y }, sprite.image); }
					else for (let i = 0; i < SLICES; i++) {
						const from = Math.round(height * i / SLICES), to = Math.round(height * (i + 1) / SLICES), top = Math.round(high * i / SLICES), end = Math.round(high * (i + 1) / SLICES);
						if (end > top) g.drawImage(sprite.image, 0, from, width, to - from, x - (across >> 1) + Math.round(lean * (1 - (i + 0.5) / SLICES)), foot - high + top, across, end - top);
					}
				}
				straw(c, x, y);
			}] as [number, () => void]);
		},
		glow(s, here) {
			const { part, now } = here, { fight } = s, p = fight.player, inside = now.puffs.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < wide(part, o) + (deep > 0 ? LEAVES : -EDGE)), step = fight.time - at;
			// A new room, or she's been away from it.
			if (step < 0 || step > 1) deep = 0; else deep = clamp(deep + (inside ? step : -step) / closes);
			at = fight.time;
			if (!now.puffs.length && !deep) return;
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
		}
	};
};
