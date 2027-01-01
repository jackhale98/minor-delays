import { CUSTOMER, LOOKS, OFF, shut, SLEEVES, swirls, TURNS } from '../../art/customer.ts';
import { type Frame, note } from '../../art/grids.ts';
import { beaten } from '../../rules/beyond.ts';
import { body, FLAT } from '../../rules/boss.ts';
import { clamp } from '../../rules/hits.ts';
import { BAG, COAT, type Danger, type Doing, LAST, offers, RISES, RUN, type Shopping, softens, would } from '../../rules/parts/shops.ts';
import type { Happened, Sim } from '../../rules/state.ts';
import { block, line, oval, ring, stamp } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// The customer, its bag, the polishers, and the sign on the wall that says what it's down to. The drawings are in its room's folder, and src/art/customer.ts has
// what they're called and what's in their notes. The arm with the bag is drawn here, so that it can reach. What's marked on the floor is exactly what gets hit.

type At = { x: number; y: number };
/** How long before it lands the bag's on its way down, and a hand is, how long what's landed is still landing, and how long a hit shows. */
const FALLS = 0.17, SLAPS = 0.14, LANDS = 0.12, FLASH = 0.09;
/** Where the sign hangs, how long each drawing of it turning shows, and how many of those there are. Then where the stairs are, for whoever's had enough. */
const SIGN = { x: 186, y: 14, turn: 0.08, turns: 4, lights: 20 }, STAIRS = { x: 96, y: 107, up: 30, takes: 0.5 };
/** Where in the heap whoever leaves was, at each price, how long that one thinks about it, and how long it has to get to the stairs. */
const LEAVES = { from: [0, -104, -76, 58], thinks: 0.35, step: 0.12, takes: 1.9, pace: 150 };
/** How long it looks before it gets up, and each part of getting up. */
const WAKES = { looks: 4.4, up: 2.4, step: 1.2 };
/** How long each drawing shows of what's left of it at the end. The last one stays. */
const ENDS = [0.25, 0.4, 0.6];
/** How long a polisher that's run into something, or been knocked out, smokes for. */
const SPENT = 0.6;
/** How far out the middle of the bag goes round, how far out the fist is at the sides, and how high. */
const ROUND = { bag: 123, fist: 84, high: 46 };
/** How much of whoever's behind it shows through, because a pale line round them wouldn't show up on that coat. */
const THIN = 0.5;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const draw: Draw<Doing> = ({ g, art, once, calm, top, behind }) => {
	const { palette } = art;
	let sheet: Record<string, Frame> = {};
	/** Where its fist is now, when the picture was last drawn, when it was last hit, and which price the sign says and since when. */
	let hand: At | null = null, was = 0, struck = -9, said = -1, since = -9;
	/** The side its bag's on, where the heap was when it was last marked down, when it was beaten, and where its coat was pulled from and when. */
	let side = 1, heaped: At = { x: 0, y: 0 }, ended = -1, pulled = { x: 0, y: 0, way: 1, at: -9 }, pulls = false;
	/** When it was last seen to move, and where that was. Then what each polisher was up to, and when it stopped. */
	let moved = { x: 0, y: 0, at: -9 };
	const ready = new Set<string>(), rows: { is: string; back: boolean; at: number }[] = [];
	/** Which of a few drawings it is now, if each shows for that long. */
	const step = (time: number, each: number, n: number) => (calm ? 0 : Math.floor(time / each) % n);

	const image = ({ part }: Doing, name: string, how: '' | 'white' | 'shut' = ''): { image: HTMLCanvasElement; foot: [number, number]; notes: Frame['notes'] } => {
		const f = sheet[name]!, wide = f.rows[0]!.length, high = f.rows.length;
		return { foot: [note(f.notes, 'foot', wide / 2), note(f.notes, 'foot', high, 1)], notes: f.notes, image: once(part, `${name} ${how}`, () => {
			const [c, on] = blank(wide, high);
			stamp(on, palette, how === 'shut' ? shut(f) : f, Math.floor(wide / 2), high);
			if (how === 'white') { on.globalCompositeOperation = 'source-in'; on.fillStyle = '#ffffff'; on.fillRect(0, 0, wide, high); }
			return c;
		}) };
	};
	/** How one's put down: bent over by `lean` at the top, squashed to `tall` of its height, turned round, or all white, or with its eyes shut. */
	interface Put { lean?: number; tall?: number; left?: boolean; how?: 'white' | 'shut' }
	/** How far over a row of it is then. */
	const bends = (lean: number, foot: number, row: number) => (lean ? lean * clamp((foot - row) / foot, 0, 1) ** 1.3 : 0);
	/** A drawing with its foot there, or whichever note it's held by. */
	const puts = (here: Doing, name: string, x: number, y: number, { lean = 0, tall = 1, left = false, how }: Put = {}, by = 'foot') => {
		const { image: i, notes } = image(here, name, how), from = [note(notes, by, 0), note(notes, by, 0, 1)] as const, band = lean ? 6 : i.height;
		g.save();
		g.translate(Math.round(x), 0);
		if (left) { g.scale(-1, 1); g.translate(-1, 0); }
		for (let row = 0; row < i.height; row += band) {
			const h = Math.min(band, i.height - row), top = Math.round(y - (from[1] - row) * tall), low = Math.round(y - (from[1] - row - h) * tall);
			g.drawImage(i, 0, row, i.width, h, Math.round(bends(lean, from[1], row)) * (left ? -1 : 1) - from[0], top, i.width, Math.max(1, low - top));
		}
		g.restore();
	};
	/** Where what a note's about is, with its drawing put down like that. `nth` is how many numbers into the note. */
	const at = (here: Doing, name: string, which: string, x: number, y: number, { lean = 0, tall = 1, left = false }: Put = {}, nth = 0): At => {
		const { foot, notes } = image(here, name), row = note(notes, which, 0, nth + 1);
		return { x: Math.round(x) + (note(notes, which, 0, nth) - foot[0]) * (left ? -1 : 1) + bends(lean, foot[1], row), y: Math.round(y) - (foot[1] - row) * tall };
	};
	/** How high off the floor its handles are, for one of the bags. */
	const high = (here: Doing, name: string) => { const { foot, notes } = image(here, name); return foot[1] - note(notes, 'hand', 0, 1); };
	/** An arm from there to there, bowed up in the middle, with what's in its hand, and the end of its sleeve over where it starts. */
	const arm = (here: Doing, from: At, to: At, { thick, bow, bag, left = false, end = 'fist', sleeve = '' }: { thick: number; bow: number; bag?: string; left?: boolean; end?: string; sleeve?: string }) => {
		const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - bow / 2 + Math.abs(from.y - to.y) / 3 }, n = Math.max(6, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 8));
		const all = ([[from, from, mid, to], [from, mid, to, to]] as const).flatMap(([a, b, c, d], half) => Array.from({ length: n }, (_, i) => {
			const t = (i + half) / n, on = (k: 'x' | 'y') => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
			return { x: on('x'), y: on('y'), r: thick * (1 - 0.38 * (half + t) / 2) };
		}));
		for (const [color, x, y, much, more] of [[palette.k!, 0, 0, 1, 1], [palette.d!, 0, 0, 1, 0], [palette.p!, -0.14, -0.24, 0.76, 0], [palette.P!, -0.25, -0.52, 0.3, 0]] as const) all.forEach((o, i) => { if (color !== palette.P || i % 4 < 3) oval(g, color, o.x + x * o.r, o.y + y * o.r, o.r * much + more, o.r * much + more); });
		if (bag) puts(here, bag, to.x, to.y, { left }, 'hand');
		puts(here, end, to.x, to.y);
		if (!sleeve) return;
		const sets = all.find(({ x, y }) => Math.hypot(x - from.x, y - from.y) > 7) ?? to, x = sets.x - from.x, up = Math.atan2(sets.y - from.y, Math.abs(x)) / (Math.PI / 4);
		puts(here, `${sleeve}${SLEEVES[clamp(Math.round(up) + 2, 0, SLEEVES.length - 1)]!}`, from.x, from.y, { left: x < 0 });
	};

	/** Row by row, so it's in whole pixels like everything else. */
	const fill = (color: string, corners: [number, number][]) => {
		const ys = corners.map(([, y]) => y), low = Math.ceil(Math.min(...ys)), high = Math.floor(Math.max(...ys));
		for (let y = low; y <= high; y++) { const xs = corners.flatMap(([x0, y0], i) => { const [x1, y1] = corners[(i + 1) % corners.length]!; return (y0 <= y) !== (y1 <= y) ? [x0 + (y - y0) / (y1 - y0) * (x1 - x0)] : []; }); if (xs.length > 1) { const a = Math.round(Math.min(...xs)); block(g, color, a, y, Math.round(Math.max(...xs)) - a, 1); } }
	};
	const chevrons = (color: string, from: number, to: number, y: number, way: number, time: number, apart = 40, big = 5) => { const off = calm ? 0 : Math.floor(time * 90) % apart; for (let x = Math.min(from, to) + (way > 0 ? off : apart - off); x < Math.max(from, to); x += apart) for (let i = 0; i < big; i++) for (const up of [-1, 1]) block(g, color, x - way * i * 2, y + up * i * 2, 2, 2); };
	/** What's about to be hit. It fills as the moment comes, and goes white when it's too late to change your mind. */
	const marks = (s: Sim, now: Shopping, d: Danger, fills = 1) => {
		const { width, bottom, time } = s.fight, part = clamp(1 - d.left / d.of, 0, 1), sure = d.left < 0.2, color = sure ? '#ffffff' : palette.a!;
		if (d.do === 'slam' || d.do === 'slap' || d.do === 'up' || d.do === 'stomp') {
			if (d.left <= 0) return;
			const r = 'reach' in d ? d.reach : d.wide, flat = 'deep' in d ? d.deep / d.wide : FLAT;
			g.globalAlpha = (0.3) * fills; oval(g, palette.o!, d.x, d.y, r, r * flat);
			g.globalAlpha = (0.55) * fills; oval(g, palette.a!, d.x, d.y, r * part, r * flat * part);
			g.globalAlpha = 1;
			for (const more of [0, 1]) ring(g, color, d.x, d.y, r - more, r * flat - more);
		} else if (d.do === 'drag') {
			const far = Math.hypot(d.toX - d.x, d.toY - d.y) || 1, x = (d.toX - d.x) / far, y = (d.toY - d.y) / far, spot = (on: number, off: number): [number, number] => [d.x + x * on - y * off, d.y + y * on + x * off], corners = [spot(d.been - BAG.deep, -BAG.deep), spot(far + BAG.deep, -BAG.deep), spot(far + BAG.deep, BAG.deep), spot(d.been - BAG.deep, BAG.deep)];
			g.globalAlpha = (0.28 + part * 0.2) * fills; fill(palette.o!, corners); g.globalAlpha = 1;
			corners.forEach((c, i) => line(...c, ...corners[(i + 1) % 4]!, (px, py) => block(g, color, px, py, 1, 1)));
			for (let on = d.been + 12 + (calm ? 0 : (time * 60) % 22); on < far; on += 22) for (let i = 0; i < 4; i++) for (const up of [-1, 1]) block(g, color, ...spot(on - i * 2, up * i * 2), 2, 2);
		} else if (d.do === 'whirl') {
			const on = d.left <= 0, grow = on ? d.far : mix(d.near, d.far, part);
			for (const [c, a, far] of [[palette.o!, 0.3, d.far], [palette.a!, on ? 0.25 : 0.5, grow]] as const) {
				g.globalAlpha = (a) * fills;
				for (let k = -Math.floor(far * FLAT); k <= far * FLAT; k++) { const w = Math.sqrt(Math.max(0, far * far - (k / FLAT) ** 2)), n = Math.sqrt(Math.max(0, d.near * d.near - (k / FLAT) ** 2)); if (n) { block(g, c, now.x - w, now.y + k, w - n, 1); block(g, c, now.x + n, now.y + k, w - n, 1); } else block(g, c, now.x - w, now.y + k, w * 2, 1); }
			}
			g.globalAlpha = 1;
			for (const r of [d.near, d.near + 1, d.far, d.far - 1]) ring(g, on ? '#ffffff' : color, now.x, now.y, r, r * FLAT);
		} else if (d.do === 'run') {
			const low = now.y + RUN.deep >= bottom - 2 ? bottom + 60 : now.y + RUN.deep, from = now.x - d.way * 20, to = d.way > 0 ? width : 0, x = Math.min(from, to), wide = Math.abs(to - from), c = d.sure ? (d.left < 0.25 ? '#ffffff' : palette.a!) : palette.A!;
			g.globalAlpha = ((d.sure ? 0.26 : 0.14) + part * 0.14) * fills; block(g, palette.o!, x, now.y - RUN.deep, wide, low - now.y + RUN.deep); g.globalAlpha = 1;
			for (const y of [now.y - RUN.deep, low - 1]) block(g, c, x, y, wide, d.sure ? 2 : 1);
			chevrons(c, from, to, now.y, d.way, time);
		} else {
			const { x, y } = now.coat;
			g.globalAlpha = (0.25 + part * 0.45) * fills; oval(g, palette.a!, x, y, COAT.x * part, COAT.y * part); g.globalAlpha = 1;
			for (const more of [0, 1, 2]) ring(g, color, x, y, COAT.x - more, COAT.y - more);
			// It's pulled tight from wherever it's got hold of it.
			for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; line(now.x, now.y, x + Math.cos(a) * COAT.x * 0.94, y + Math.sin(a) * COAT.y * 0.94, (px, py) => { if ((px + py) % 3) block(g, color, px, py, 1, 1); }); }
		}
	};
	/** Its eyes, on whatever it's after. */
	const watches = (here: Doing, name: string, x: number, y: number, how: Put, after: At) => {
		const far = after.x - x, way = LOOKS[2 + (Math.abs(far) < 45 ? 0 : Math.sign(far) * (Math.abs(far) > 130 ? 2 : 1))]!;
		for (const [which, pair] of [['top', 'top'], ['eyes', 'pair']] as const) for (let i = 0; i < (sheet[name]!.notes[which]?.length ?? 0); i += 2) { const to = at(here, name, which, x, y, how, i); puts(here, `${pair}-${way}`, to.x, to.y); }
	};
	/** The swirls it has for eyes, going round. */
	const dazes = (here: Doing, name: string, x: number, y: number, put: Put, time: number) => swirls(sheet[name]!).forEach(([, , size], i) => { const to = at(here, name, 'swirls', x, y, put, i * 3); puts(here, `swirl-${size}-${step(time, 0.12, TURNS)}`, to.x, to.y); });
	/** The ticket on its hat. On a small screen that can be off the top, and then it's as high as there's room for. */
	const ticket = (here: Doing, name: string, price: number, x: number, y: number, how: Put) => { if (price && sheet[name]!.notes.ticket) { const to = at(here, name, 'ticket', x, y, how), it = `ticket-${OFF[price]}`; puts(here, it, to.x, Math.max(to.y, top() + 2 + image(here, it).foot[1])); } };
	/** Whoever's behind it shows through, with a dark line round them. It's as wide as it goes both ways from its middle, and as tall. */
	const covers = (s: Sim, here: Doing, name: string, x: number, y: number) => {
		const { image: i, foot } = image(here, name), wide = Math.round(Math.min(foot[0], i.width - foot[0]) * 0.9) * 2;
		behind(s, { x, y }, once(here.part, `as big as ${wide} ${foot[1]}`, () => blank(wide, foot[1])[0]), THIN);
	};
	/** The next of its blows to land, or the one that's just landed. */
	const blow = (now: Shopping) => now.dangers.filter((d): d is Extract<Danger, { do: 'slam' | 'slap' }> => d.do === 'slam' || d.do === 'slap').sort((a, b) => a.left - b.left)[0];
	/** A heap that's near the right wall's turned round, or half of it's through that. */
	const turned = (s: Sim, x: number) => x > s.fight.width - 223;

	return {
		happen(h: Happened) { if (h.type === 'hit' && h.kind === 'everything-must-go' && !h.hard) struck = was; },
		wall(s, here) {
			sheet = art.places[s.content.rooms[s.fight.room]!.theme!]!;
			const { now } = here, { time } = s.fight, sold = now.is === 'gone' || (!s.fight.boss && beaten(s.content, s.run)), says = sold ? LAST + 1 : now.price;
			if (said !== says) { if (said >= 0) { since = time; if (!sold) heaped = { x: now.x, y: now.y }; } said = says; }
			const turn = Math.floor((time - since) / SIGN.turn);
			puts(here, !calm && turn < SIGN.turns ? `sign-turns-${turn % 2}` : `sign-${sold ? 'sold' : OFF[now.price] || 'sale'}`, SIGN.x, SIGN.y);
		},
		laid(s, here) {
			const { now } = here, { time } = s.fight, yank = now.dangers.find((d) => d.do === 'yank'), goes = time - pulled.at, puller = { left: now.x < now.coat.x };
			if (now.is === 'asleep') return;
			// What was in the bag, once somebody's gone off in that.
			if (now.price === LAST) puts(here, 'spill', heaped.x, heaped.y + 8, { left: turned(s, heaped.x) });
			if (yank) { pulled = { ...now.coat, way: puller.left ? -1 : 1, at: -9 }; pulls = true; } else if (pulls) { pulled.at = time; pulls = false; }
			if (now.is === 'gone') { if (ended < 0) ended = time; puts(here, 'coat', now.x, now.y); return; }
			if (now.price < LAST) return;
			if (!yank && goes >= 0 && goes < 0.2) { puts(here, `coat-goes-${goes < 0.1 ? 0 : 1}`, pulled.x, pulled.y, { left: pulled.way < 0 }); return; }
			if (now.is === 'wobbles' || now.is === 'down' || now.is === 'marked') return;
			g.globalAlpha = 0.35; oval(g, palette.k!, now.coat.x, now.coat.y + 3, COAT.x, COAT.y); g.globalAlpha = 1;
			if (yank) puts(here, `coat-pulled-${yank.left > yank.of / 2 ? 0 : 1}`, now.coat.x, now.coat.y, puller); else puts(here, 'coat', now.coat.x, now.coat.y);
		},
		floor(s, here) {
			const { now } = here, { time } = s.fight, offered = !!offers(s, here);
			for (const d of now.dangers) marks(s, now, d);
			now.polishers.forEach((o, i) => {
				if (o.is === 'runs' || s.fight.over) return;
				const on = o.is === 'starts', mine = now.by === i && offered, from = o.x + o.way * 26, end = o.ends[o.way > 0 ? 1 : 0];
				if (!on && !mine) { g.globalAlpha = 0.5; chevrons(palette.w!, from, from + o.way * 22, o.y, o.way, 0, 11, 4); g.globalAlpha = 1; return; }
				g.globalAlpha = on ? 0.3 : 0.16; block(g, palette.w!, Math.min(from, end), o.y - 9, Math.abs(end - from), 18); g.globalAlpha = on ? 1 : 0.7;
				chevrons(palette.w!, from, end, o.y, o.way, time, 26, 4);
				g.globalAlpha = 1;
			});
		},
		stands(s, here) {
			const { now } = here, { fight } = s, { time, player: p } = fight, all: [number, () => void][] = [], dt = clamp(time - was, 0, 0.1);
			was = time;
			const shade = (x: number, y: number, wide: number, deep: number, much = 0.45) => { g.globalAlpha = much; oval(g, palette.k!, x, y, wide, deep); g.globalAlpha = 1; };
			now.polishers.forEach((o, i) => {
				const before = (rows[i] ??= { is: o.is, back: o.back, at: -9 });
				if (o.is === 'dead' && (before.back || before.is === 'starts')) before.at = time;
				Object.assign(before, { is: o.is, back: o.back });
				all.push([o.y - 3, () => {
					const how = { left: o.way < 0 }, name = o.is === 'dead' ? (time - before.at < SPENT ? 'polisher-spent' : 'polisher-dead') : o.is === 'starts' ? `polisher-starts-${step(time, 0.07, 2)}` : `polisher-${o.back ? 'home' : 'goes'}-${step(time, 0.1, 2)}`, spot = (which: string, nth = 0) => at(here, name, which, o.x, o.y + 2, how, nth);
					shade(o.x, o.y + 2, 24, 5, 0.4);
					puts(here, name, o.x, o.y + 2, how);
					if (o.is === 'dead' || o.back) return;
					const lamp = spot('lamp'), far = lamp.x + o.way * 42;
					g.globalAlpha = 0.35; fill(palette.w!, [[lamp.x, lamp.y - 3], [far, o.y - 9], [far, o.y + 9], [lamp.x, lamp.y + 4]]); g.globalAlpha = 1;
					// The cables, for as long as she's on them.
					if (o.is === 'starts') for (const [nth, color] of [palette['!']!, palette.k!].entries()) { const to = spot('plugs', nth * 2), far = Math.max(1, Math.abs(to.x - p.x) + Math.abs(to.y - p.y)); let n = 0; line(p.x, p.y - 9, to.x, to.y, (x, y) => { const t = n++ / far; block(g, color, x, y + Math.sin(Math.min(1, t) * Math.PI) * 8, 2, 2); }); }
				}]);
			});
			// Whoever's had enough goes up the stairs while the rest are getting themselves together. There's no hitting that one, and it's not after her.
			const gone = time - since, who = said > LAST ? 0 : said, from = { x: heaped.x + LEAVES.from[Math.max(0, who)]! * (turned(s, heaped.x) ? -1 : 1), y: heaped.y + 2 }, takes = Math.min(LEAVES.takes, Math.hypot(STAIRS.x - from.x, STAIRS.y - from.y) / LEAVES.pace), on = clamp((gone - LEAVES.thinks) / takes, 0, 1), climbs = (gone - LEAVES.thinks - takes) / STAIRS.takes;
			if (who > 0 && gone >= 0 && climbs < 1) {
				const x = mix(from.x, STAIRS.x, on), y = mix(from.y, STAIRS.y, on);
				all.push([y, () => {
					const up = clamp(climbs, 0, 1);
					if (!up) shade(x, y + 1, 24, 4, 0.4);
					g.globalAlpha = 1 - up;
					puts(here, `leaves-${who - 1}-${gone < LEAVES.thinks ? 0 : 1 + step(gone, LEAVES.step, 2)}`, x, y - up * STAIRS.up, { left: STAIRS.x < from.x });
					g.globalAlpha = 1;
				}]);
			}
			const e = body(fight), flash = time - struck < FLASH;
			if (now.is === 'gone') {
				const t = time - ended, k = calm ? ENDS.length : ENDS.filter((to) => t >= to).length, name = `beaten-${k}`;
				all.push([now.y + 2, () => { puts(here, name, now.x, now.y + 4); ticket(here, name, LAST, now.x, now.y + 4, {}); }]);
				return all;
			}
			if (now.is === 'asleep' || !e) {
				const { boss } = fight, { lair } = s.content.rooms[fight.room]!;
				if (!boss) { if (lair && beaten(s.content, s.run)) all.push([lair.y + 2, () => { shade(lair.x, lair.y + 2, 35, 4); puts(here, 'sold', lair.x, lair.y); }]); return all; }
				const wakes = boss.wakes ?? Infinity, name = wakes > WAKES.looks ? 'asleep' : wakes > WAKES.up ? 'wakes-0' : wakes > WAKES.step ? 'wakes-1' : 'wakes-2', shake = wakes < Infinity && wakes > WAKES.looks && !calm && Math.floor(time * 20) % 2 && Math.floor(time * 2) % 2 ? 1 : 0;
				all.push([boss.y + 2, () => { shade(boss.x, boss.y + 2, wakes > WAKES.up ? 45 : 80, 6); puts(here, name, boss.x + shake, boss.y); }]);
				// There's a lot of it, so it's painted a little at a time before it's wanted.
				const next = Object.keys(CUSTOMER).find((n) => !ready.has(n)); if (next) { ready.add(next); image(here, next); }
				return all;
			}
			if (Math.hypot(now.x - moved.x, now.y - moved.y) > 0.1) moved = { x: now.x, y: now.y, at: time };
			const last = now.price === LAST, heap = now.is === 'down' || now.is === 'marked', run = now.dangers.find((d) => d.do === 'run'), whirl = now.dangers.find((d) => d.do === 'whirl'), drag = now.dangers.find((d) => d.do === 'drag'), next = blow(now), yank = now.dangers.find((d) => d.do === 'yank'), stomp = now.price === 0 ? now.dangers.find((d) => d.do === 'stomp') : undefined;
			// It's got to have the bag back before that goes up again.
			const hits = drag && next && next.left > 0 ? undefined : next;
			/** Whether there's hurting it now. Its eyes swirl then, and never otherwise. */
			const open = softens(s, here, e) > 0, walks = now.is === 'walks' || now.is === 'turns';
			if (hits || drag) side = Math.sign((hits ?? drag)!.x - now.x) || side;
			let name = `price-${now.price}`, left = side < 0, lean = 0, bob = 0;
			/** Where its fist is going, with what, and whether it's there this moment and not on its way. */
			let to: At = now, bag = 'bag', snap = false, depth = now.y + 3, how: { thick: number; bow: number; left?: boolean; sleeve?: string } = { thick: 9 - now.price, bow: 14, left, sleeve: 'sleeve-' };
			const cuff = () => at(here, name, 'cuff', now.x, y, put), up = () => { const c = cuff(); return { x: c.x + 14 * side, y: c.y - 20 }; };
			let y = now.y, put: Put = { left };
			if (heap) { name = `heap-${now.price}`; left = turned(s, now.x); }
			else if (now.is === 'wobbles') { if (last) { name = `small-trips-${now.left > 0.25 ? 0 : 1}`; left = now.way < 0; } else { name = `wobble-${now.price}`; lean = Math.sin(time * 26) * 20; } }
			else if (last) {
				left = now.way < 0;
				if (next) { left = next.x < now.x; name = `small-slaps-${next.left > SLAPS ? 0 : 1}`; }
				else if (yank) { left = now.x < now.coat.x; name = `small-hauls-${step(time, 0.09, 2)}`; }
				else if (now.is === 'walks' && now.left > 0.35) name = `small-puffs-${step(time, 0.3, 2)}`;
				else name = time - moved.at < 0.1 && now.is !== 'rises' ? `small-runs-${step(time, 0.08, 4)}` : 'small';
			} else if (hits) { name += hits.left > FALLS ? '-up' : '-down'; }
			else if (stomp) name = `price-0-stomp-${stomp.left > 0.25 ? 0 : stomp.left > 0 ? 1 : 2}`;
			else if (drag) name += '-back';
			else if (run) { left = run.way < 0; side = run.way; name = run.left <= 0 ? `price-2-runs-${step(time, 0.07, 4)}` : run.sure ? 'price-2-sure' : `price-2-aims-${step(time, 0.12, 2)}`; }
			else if (now.is === 'dizzy') { if (open) name = `price-1-dizzy-${step(time, 0.35, 2)}`; else lean = calm ? 0 : Math.sin(time * 6) * 8; }
			else if (walks && !calm) bob = time - moved.at < 0.1 ? Math.abs(Math.sin(time * 7)) * 2 : 0;
			/** How far round the bag is, from its right and toward us. */
			const round = whirl && !hits && !heap && !last ? time * (whirl.left > 0 ? 3 + 6 * (1 - whirl.left / whirl.of) : 11) : null, quarter = round === null ? 0 : Math.round(round / (Math.PI / 2)) % 4;
			if (round !== null) { name = `price-1-spins-${quarter}`; left = false; }
			// It gets up from nothing, and it sways until it's steady.
			const rise = now.is === 'rises' && !run ? mix(0.35, 1, clamp(1 - now.left / RISES.warns, 0, 1) ** 1.6) : 1;
			if (now.is === 'rises' && !run && round === null && !calm) lean = Math.sin(time * 9) * 5;
			y = now.y - bob; put = { lean, tall: rise, left };
			const held = !last && !heap && now.is !== 'wobbles';
			if (held) {
				const s2 = left ? -1 : 1;
				to = { x: now.x + 118 * s2, y: now.y + 2 - high(here, 'bag') };
				if (hits) {
					if (hits.left > FALLS) { to = up(); bag = 'bag-up'; how.bow = 8; }
					else {
						const t = hits.left > 0 ? clamp(1 - hits.left / FALLS, 0, 1) ** 1.6 : 1, from = up();
						bag = hits.left > 0 ? 'bag-falls' : hits.left > -LANDS ? 'bag-lands' : 'bag-lies';
						to = { x: mix(from.x, hits.x, t), y: mix(from.y, hits.y - high(here, bag), t) };
						snap = true; depth = Math.max(depth, hits.y + 2); how.bow = 10;
					}
				} else if (stomp) { if (stomp.left > 0 && stomp.left <= 0.25) { to = up(); bag = 'bag-up'; how.bow = 8; } else to = { x: now.x + 108 * s2, y: now.y + 2 - high(here, 'bag') }; snap = true; }
				else if (drag) {
					// It's pulled by its handles, so those are in front of it.
					const far = Math.hypot(drag.toX - drag.x, drag.toY - drag.y) || 1, t = drag.been / far, { foot, notes } = image(here, 'bag-drags'), x = mix(drag.x, drag.toX, t), floor = mix(drag.y, drag.toY, t);
					bag = 'bag-drags'; how = { ...how, bow: 10, left: !left }; to = { x: x - (note(notes, 'hand', 0) - foot[0]) * s2, y: floor - high(here, bag) }; snap = true; depth = Math.max(depth, floor + 2);
				} else if (round !== null) {
					const sides = quarter % 2 === 0, floor = now.y + Math.sin(round) * ROUND.bag * FLAT;
					bag = (['bag-out', 'bag-falls', 'bag-out', 'bag-up'] as const)[quarter]!;
					to = { x: now.x + Math.cos(round) * (sides ? ROUND.fist : ROUND.bag), y: floor - (sides ? ROUND.high : high(here, bag)) };
					how = { ...how, bow: 6, left: quarter === 2 }; snap = true; depth = quarter === 3 ? now.y : Math.max(now.y + 3, floor);
				} else if (run) { bag = 'bag-drags'; to = { x: now.x - 76 * run.way, y: now.y - 24 }; how = { thick: 6, bow: 4, left }; snap = true; }
				else if (now.is === 'dizzy') { to = { x: now.x + 92 * s2, y: now.y + 2 - high(here, 'bag-lies') }; bag = 'bag-lies'; how.bow = -6; }
				// It's never on its way across its own face.
				hand = !hand || snap || (hand.x - now.x) * s2 < 0 ? to : { x: mix(hand.x, to.x, Math.min(1, dt * 11)), y: mix(hand.y, to.y, Math.min(1, dt * 11)) };
				const h = hand, from = cuff();
				all.push([depth, () => {
					if (now.is === 'rises' && now.since < 0.6 && !hits) return;
					if (hits || drag || round !== null) shade(round !== null ? now.x + Math.cos(round) * ROUND.bag : hits ? hits.x : h.x, round !== null ? now.y + Math.sin(round) * ROUND.bag * FLAT : hits ? hits.y : h.y + high(here, bag), 28, 7, 0.4);
					arm(here, from, h, { ...how, bag });
				}]);
			} else hand = null;
			// In a heap she can be in the thick of it.
			const low = heap ? now.y - 14 : now.y + 2;
			all.push([low, () => {
				// That one's ahead of itself, so its shadow's in the drawing.
				if (!heap && name !== 'small-trips-1') shade(now.x, now.y + 2, last ? 30 : run ? 85 : 95, last ? 5 : 8);
				const jolt = heap && !calm ? (flash ? (Math.floor(time * 40) % 2 ? 2 : -2) : now.is === 'down' && now.left < 0.7 ? Math.floor(time * 24) % 2 : 0) : 0, x = now.x + jolt, foot = heap ? now.y + 8 : y;
				// Its eyes only swirl while it can be hurt, and while it's being marked down it can't.
				puts(here, name, x, foot, heap && !open ? { ...put, how: 'shut' } : put);
				if (open) dazes(here, name, x, foot, put, time);
				else if (rise === 1 && !last && !heap) watches(here, name, x, foot, put, hits ?? p);
				ticket(here, name, now.price, x, foot, put);
				if (heap && flash) { g.globalAlpha = 0.22; puts(here, name, x, foot, { ...put, how: 'white' }); g.globalAlpha = 1; }
				covers(s, here, name, now.x, low);
			}]);
			// Its own hand, once it has nothing to hold.
			if (last && !heap && now.is !== 'wobbles' && next) all.push([Math.max(next.y, now.y) + 3, () => {
				const t = next.left > 0 ? clamp(1 - next.left / SLAPS, 0, 1) ** 1.5 : 1, from = cuff(), up = clamp((1 - next.left / next.of) * 4, 0, 1), back = { x: from.x - 14 * (left ? -1 : 1) * up, y: from.y - 60 * up };
				arm(here, from, { x: mix(back.x, next.x, t), y: mix(back.y, next.y, t) }, { thick: 6, bow: t ? 10 : 4, end: t > 0.9 ? 'palm-1' : 'palm-0', sleeve: 'sleeve-small-' });
			}]);
			// It's marked down, and the ticket says so.
			if (now.is === 'marked') all.push([now.y + 60, () => {
				const t = 1.5 - now.left, k = calm || t > 0.18 ? 1 : 1.8 - t / 0.18 * 0.8, { image: i, foot } = image(here, `marked-${OFF[now.price]}`);
				g.drawImage(i, Math.round(now.x + 42 - foot[0] * k), Math.round(now.y - 70 - foot[1] * k), Math.round(i.width * k), Math.round(i.height * k));
			}]);
			return all;
		},
		/** What's about to land shows through whatever's standing on it. So does what starting that one this moment would bring down. */
		glow(s, { now }) {
			if (s.fight.over) return;
			for (const d of now.dangers) marks(s, now, d, 0.4);
			const o = now.polishers[now.by];
			if (!o || !would(s, now, o)) return;
			// Round the bottom one of them, above its feet, and round the polisher, because either can be off the edge of the picture.
			const last = now.price === LAST;
			for (const [x, y, w, high] of [[now.x, now.y, last ? 30 : 44, last ? 46 : 42], [o.x, o.y + 2, 32, 40]] as const) for (const i of [-1, 1]) for (const low of [false, true]) {
				const cx = Math.round(x + i * w), cy = Math.round(low ? y - 4 : y - high);
				for (const [color, more] of [[palette.k!, 1], ['#ffffff', 0]] as const) { block(g, color, (i > 0 ? cx - 10 : cx) - more, cy - more, 11 + more * 2, 2 + more * 2); block(g, color, (i > 0 ? cx - 1 : cx) - more, (low ? cy - 8 : cy) - more, 2 + more * 2, 10 + more * 2); }
			}
		},
		lights(s, { now }) {
			const all: [number, number, number][] = [[SIGN.x, SIGN.y + SIGN.lights, 46], ...now.polishers.map(({ x, y, is }): [number, number, number] => [x, y - 10, is === 'dead' ? 30 : 48])];
			if (now.is !== 'gone' && now.is !== 'asleep') all.push([now.x, now.y - 40, 130], [now.x, now.y, 110]);
			else if (s.fight.boss) all.push([s.fight.boss.x, s.fight.boss.y - 50, s.fight.boss.wakes === null ? 40 : 90]);
			for (const d of now.dangers) if ('x' in d) all.push([d.x, d.y, 50]);
			return all;
		}
	};
};
