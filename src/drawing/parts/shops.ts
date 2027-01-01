import { drawn } from '../../art/customer.ts';
import { type Frame, note } from '../../art/grids.ts';
import { body, FLAT } from '../../rules/boss.ts';
import { clamp } from '../../rules/hits.ts';
import { BAG, COAT, type Danger, type Doing, LAST, offers, RISES, RUN, type Shopping, softens, would } from '../../rules/parts/shops.ts';
import type { Happened, Sim } from '../../rules/state.ts';
import { block, letter, line, oval, ring, stamp } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank } from '../sprites.ts';

// The customer, its bag, the polishers, and the sign on the wall that says what it's down to. The drawings are in its room's folder, and src/art/customer.ts says
// what they're called and what's in their notes. The arm with the bag is drawn here, so that it can reach. What's marked on the floor is exactly what gets hit.

type At = { x: number; y: number };
/** What the sign says at each price. */
const SIGNS = ['SALE', '25% OFF', '50% OFF', '75% OFF'], SOLD = 'SOLD';
/** How long before it lands the bag's on its way down, how long a hit shows, and how long each drawing of a pose does. */
const FALLS = 0.17, FLASH = 0.09, EACH = 0.14;
/** Where the sign hangs. */
const SIGN = { x: 186, y: 24 };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const draw: Draw<Doing> = ({ g, art, once, calm }) => {
	const { palette } = art;
	let sheet: Record<string, Frame> = {};
	/** Where the bag is now, when the picture was last drawn, when it was last hit, and which price the sign says and since when. */
	let hand: At | null = null, was = 0, struck = -9, said = -1, since = -9;
	const image = ({ part }: Doing, name: string, how: '' | 'left' | 'white' | 'white left' = ''): { image: HTMLCanvasElement; foot: [number, number]; notes: Frame['notes'] } => {
		const f = sheet[name]!, wide = f.rows[0]!.length, high = f.rows.length, foot: [number, number] = [note(f.notes, 'foot', wide / 2), note(f.notes, 'foot', high, 1)], left = how.endsWith('left');
		return { foot: left ? [wide - 1 - foot[0], foot[1]] : foot, notes: f.notes, image: once(part, `${name} ${how}`, () => {
			const [c, on] = blank(wide, high);
			if (left) { on.translate(wide, 0); on.scale(-1, 1); }
			stamp(on, palette, f, Math.floor(wide / 2), high);
			if (how.startsWith('white')) { on.globalCompositeOperation = 'source-in'; on.fillStyle = '#ffffff'; on.fillRect(0, 0, wide, high); }
			return c;
		}) };
	};
	/** How one's put down: bent over by `lean` at the top, squashed to `tall` of its height, turned round, or all white. */
	interface Put { lean?: number; tall?: number; left?: boolean; white?: boolean }
	/** A drawing with its foot there. */
	const puts = (here: Doing, name: string, x: number, y: number, { lean = 0, tall = 1, left = false, white = false }: Put = {}) => {
		const { image: i, foot } = image(here, name, white ? (left ? 'white left' : 'white') : left ? 'left' : ''), band = lean ? 6 : i.height;
		for (let row = 0; row < i.height; row += band) {
			const h = Math.min(band, i.height - row), top = Math.round(y - (foot[1] - row) * tall), low = Math.round(y - (foot[1] - row - h) * tall);
			g.drawImage(i, 0, row, i.width, h, Math.round(x) - foot[0] + Math.round(lean * clamp((foot[1] - row) / foot[1], 0, 1) ** 1.3), top, i.width, Math.max(1, low - top));
		}
	};
	/** Where what a note's about is, with its drawing put down like that. `nth` is for a note with more than one. */
	const at = (here: Doing, name: string, which: string, x: number, y: number, { lean = 0, tall = 1, left = false }: Put = {}, nth = 0): At => {
		const { foot, notes } = image(here, name), row = note(notes, which, 0, nth * 2 + 1);
		return { x: Math.round(x) + (note(notes, which, 0, nth * 2) - foot[0]) * (left ? -1 : 1) + lean * clamp((foot[1] - row) / foot[1], 0, 1) ** 1.3, y: Math.round(y) - (foot[1] - row) * tall };
	};
	/** The one of a pose's drawings for now, and whether it's turned round. One that faces a way leans by itself. */
	const posed = (now: Shopping, name: string, size: number, time: number): { name: string; faces: boolean; left: boolean } => {
		const all = drawn(sheet, name, size), id = all[calm ? 0 : Math.floor(time / EACH) % all.length]!, faces = sheet[id]!.notes.faces?.[0] === 'right';
		return { name: id, faces, left: faces && now.way < 0 };
	};
	/** An arm from there to there, bowed up in the middle. */
	const arm = (from: At, to: At, thick: number, bow = 24) => {
		const n = Math.max(8, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 3)), mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - bow + Math.abs(from.y - to.y) / 3 };
		const all = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return { x: u * u * from.x + 2 * u * t * mid.x + t * t * to.x, y: u * u * from.y + 2 * u * t * mid.y + t * t * to.y, r: thick * (1 - t * 0.35) }; });
		for (const [color, more, up] of [[palette.k!, 1.5, 0], [palette.p!, 0, 0]] as const) for (const { x, y, r } of all) oval(g, color, x, y - up, r + more, r + more);
		for (const { x, y, r } of all) block(g, palette.P!, x - r * 0.3, y - r * 0.6, Math.max(2, r * 0.8), Math.max(1, r * 0.5));
	};
	const bag = (here: Doing, x: number, y: number) => { const { image: i, foot, notes } = image(here, 'bag'); g.drawImage(i, Math.round(x) - note(notes, 'hand', 0), Math.round(y) - note(notes, 'hand', 0, 1)); return foot; };
	/** How far up its handles are off the floor when it's standing on it. */
	const holds = (here: Doing) => { const { foot, notes } = image(here, 'bag'); return foot[1] - note(notes, 'hand', 0, 1); };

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
	/** The coat on the floor, once there's nobody much in it. */
	const cloth = ({ part }: Doing) => once(part, 'cloth', () => {
		const [c, on] = blank(COAT.x * 2 + 8, COAT.y * 2 + 8);
		const edge = (a: number) => 1 + 0.03 * Math.sin(a * 7) + 0.025 * Math.sin(a * 11 + 1);
		for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
			const dx = (x - c.width / 2) / COAT.x, dy = (y - c.height / 2) / COAT.y, r = Math.hypot(dx, dy) / edge(Math.atan2(dy, dx));
			if (r > 1) continue;
			const u = (((x + y * 0.5) | 0) % 30 + 30) % 30, v = (((y * 1.6 - x * 0.12) | 0) % 30 + 30) % 30, across = u < 9, down = v < 9, fold = Math.sin(x * 0.07 + Math.sin(y * 0.15) * 1.6) > 0.72;
			const color = r > 0.965 ? 'k' : u === 19 || v === 19 ? 'O' : across && down ? 'M' : across || down ? 'N' : fold ? 'i' : 'n';
			block(on, palette[color]!, x, y, 1, 1);
		}
		return c;
	});
	const sign = (time: number, price: number, sold: boolean) => {
		const text = sold ? SOLD : SIGNS[price]!, [c, on] = blank(44, 7), t = time - since, turns = !calm && t < 0.5 ? Math.abs(Math.cos(t / 0.5 * Math.PI * 3)) : 1;
		// There's no percent sign in the alphabet the stations use.
		const [n, ...rest] = text.split('% '), wide = rest.length ? letter(null, n!, 0, 0, '') + 2 + 3 + 5 + letter(null, rest[0]!, 0, 0, '') : letter(null, n!, 0, 0, '');
		let x = 22 - wide / 2;
		const w = letter(null, n!, 0, 0, '');
		letter(on, n!, x + w / 2, 1, palette['!']!);
		if (rest.length) { x += w + 2; for (const [i, j] of [[0, 0], [2, 1], [1, 2], [0, 3], [2, 4]] as const) block(on, palette['!']!, x + i, 1 + j, 1, 1); x += 3 + 5; letter(on, rest[0]!, x + letter(null, rest[0]!, 0, 0, '') / 2, 1, palette['!']!); }
		const big = Math.round((wide * 2 + 14) * turns), left = Math.round(SIGN.x - big / 2);
		for (const side of [-1, 1]) block(g, palette.K!, SIGN.x + side * (wide - 4), 14, 1, SIGN.y - 14);
		block(g, palette['!']!, left, SIGN.y, big, 20);
		block(g, palette.w!, left + 2, SIGN.y + 2, Math.max(0, big - 4), 16);
		if (big > 20) g.drawImage(c, 22 - wide / 2, 0, wide, 7, left + 7 * turns, SIGN.y + 4, wide * 2 * turns, 14);
	};
	/** The next of its blows to land, and the one that's just landed. */
	const blow = (now: Shopping) => now.dangers.filter((d): d is Extract<Danger, { do: 'slam' | 'slap' }> => (d.do === 'slam' || d.do === 'slap')).sort((a, b) => a.left - b.left)[0];

	return {
		happen(h: Happened) { if (h.type === 'hit' && h.kind === 'everything-must-go' && !h.hard) struck = was; },
		wall(s, { now }) {
			sheet = art.places[s.content.rooms[s.fight.room]!.theme!]!;
			const { time } = s.fight;
			if (said !== now.price) { if (said >= 0) since = time; said = now.price; }
			sign(time, now.price, now.is === 'gone');
		},
		laid(_, here) {
			const { now } = here;
			if (now.price < LAST || now.is === 'wobbles' || now.is === 'down' || now.is === 'marked') return;
			g.globalAlpha = 0.35; oval(g, palette.k!, now.coat.x, now.coat.y + 3, COAT.x, COAT.y); g.globalAlpha = 1;
			if (sheet.coat) { puts(here, 'coat', now.coat.x, now.coat.y); return; }
			const c = cloth(here);
			g.drawImage(c, Math.round(now.coat.x - c.width / 2), Math.round(now.coat.y - c.height / 2));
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
			for (const o of now.polishers) all.push([o.y - 3, () => {
				const dead = o.is === 'dead', shake = dead || calm ? 0 : Math.floor(time * 30) % 2, name = dead ? 'polisher-dead' : 'polisher-goes', how = { left: o.way < 0 }, spot = (which: string, nth = 0) => at(here, name, which, o.x, o.y + 3, how, nth);
				g.globalAlpha = 0.4; oval(g, palette.k!, o.x, o.y + 2, 24, 6); g.globalAlpha = 1;
				puts(here, name, o.x + (o.is === 'starts' ? shake : 0), o.y + 3 - shake, how);
				if (dead) return;
				const lamp = spot('lamp'), far = lamp.x + o.way * 42;
				g.globalAlpha = 0.35; fill(palette.w!, [[lamp.x, lamp.y], [far, o.y - 9], [far, o.y + 9], [lamp.x, lamp.y + 7]]); g.globalAlpha = 1;
				for (let k = 0; k < 4; k++) { const t = (time * 4 + k / 4) % 1; block(g, palette.w!, o.x - o.way * (22 + t * 16), o.y - 4 + k * 3, 6, 1); }
				// The cables, for as long as she's on them.
				if (o.is === 'starts') for (const [nth, color] of [palette['!']!, palette.k!].entries()) { const to = spot('plugs', nth), far = Math.max(1, Math.abs(to.x - p.x) + Math.abs(to.y - p.y)); let n = 0; line(p.x, p.y - 9, to.x, to.y, (x, y) => { const t = n++ / far; block(g, color, x, y + Math.sin(Math.min(1, t) * Math.PI) * 8, 2, 2); }); if (Math.floor(time * 24) % 2) block(g, '#ffffff', to.x - 1, to.y - 3, 4, 4); }
			}]);
			const e = body(fight), flash = time - struck < FLASH;
			if (now.is === 'gone') return all;
			if (now.is === 'asleep' || !e) {
				const { boss } = fight, wakes = boss?.wakes ?? null;
				if (!boss) return all;
				all.push([boss.y + 2, () => {
					g.globalAlpha = 0.45; oval(g, palette.k!, boss.x, boss.y + 2, 62, 9); g.globalAlpha = 1;
					const up = wakes === null ? 0 : clamp(1 - wakes / 2.4, 0, 1), shake = wakes !== null && !calm && wakes > 2.4 && Math.floor(time * 20) % 2 && Math.floor(time * 2) % 2 ? 1 : 0;
					if (up > 0) puts(here, drawn(sheet, 'walks', 0)[0]!, boss.x, boss.y, { tall: mix(0.6, 1, up ** 0.6), lean: calm ? 0 : Math.sin(time * 9) * 5 * (1 - up) });
					else {
						puts(here, 'asleep', boss.x + shake, boss.y);
						// It looks before it gets up.
						if (wakes !== null && wakes < 4.4) for (const nth of [0, 1]) { const { x, y } = at(here, 'asleep', 'eyes', boss.x, boss.y, {}, nth), to = Math.sign(p.x - boss.x) * 2; block(g, palette.w!, x - 5, y - 4, 11, 8); block(g, palette.o!, x - 2 + to, y - 3, 6, 6); block(g, palette.k!, x + to, y - 1, 2, 3); }
					}
				}]);
				return all;
			}
			const last = now.price === LAST, heap = now.is === 'down' || now.is === 'marked', run = now.dangers.find((d) => d.do === 'run'), whirl = now.dangers.find((d) => d.do === 'whirl'), drag = now.dangers.find((d) => d.do === 'drag'), hits = blow(now), yank = now.dangers.find((d) => d.do === 'yank');
			// Its eyes only swirl while there's hurting it.
			const open = softens(s, here, e) > 0, size = now.is === 'marked' ? now.price - 1 : now.price, { name, faces, left } = posed(now, now.is === 'down' ? 'heap' : now.is === 'marked' || now.is === 'wobbles' ? now.is : now.is === 'dizzy' && open ? 'dizzy' : last ? 'alone' : run && !hits ? 'runs' : 'walks', size, time);
			const pace = run && run.left <= 0 ? 22 : last ? 16 : 7, walks = now.is === 'walks' || now.is === 'turns', bob = walks && !calm ? Math.abs(Math.sin(time * pace)) * (last ? 3 : 2) : 0;
			let lean = calm ? 0 : Math.sin(time * pace) * 3;
			if (now.is === 'wobbles') lean = Math.sin(time * 26) * 20;
			else if (now.is === 'dizzy') lean = Math.sin(time * 6) * 15;
			else if (run) lean = run.left > 0 ? -run.way * 12 * (1 - run.left / run.of) : run.way * 24;
			else if (whirl) lean = Math.sin(time * (whirl.left > 0 ? 8 : 18)) * 8;
			else if (hits && hits.left > 0 && hits.left < 0.5) lean = -Math.sign(hits.x - now.x) * 10;
			else if (yank) lean = Math.sign(now.x - now.coat.x || 1) * 10 * (1 - yank.left / yank.of);
			if (faces) lean = 0;
			// It's bent over until it's steady.
			const rise = now.is === 'rises' && !run ? mix(0.35, 0.82, clamp(1 - now.left / RISES.warns, 0, 1) ** 1.6) + (calm ? 0 : Math.sin(time * 15) * 0.02) : 1;
			// The bag: up over its head, down where it lands, along the floor, round and round, or hanging from its hand.
			const how: Put = { lean, tall: rise, left }, y = now.y - bob, held = !last && !heap && now.is !== 'wobbles', high = held ? holds(here) : 0;
			if (held) {
				const cuff = at(here, name, 'cuff', now.x, y, how), up = at(here, name, 'over', now.x, y, how);
				let to = { x: cuff.x + 22, y: now.y - high + 2 }, snap = false, depth = now.y + 3;
				if (hits) {
					const t = hits.left > 0 ? clamp(1 - hits.left / FALLS, 0, 1) ** 1.6 : 1;
					to = { x: mix(up.x, hits.x, t), y: mix(up.y, hits.y - high + 6, t) };
					snap = t > 0;
					if (t > 0) depth = Math.max(depth, hits.y + 2);
				} else if (drag) { const far = Math.hypot(drag.toX - drag.x, drag.toY - drag.y) || 1, t = drag.been / far; to = { x: mix(drag.x, drag.toX, t), y: mix(drag.y, drag.toY, t) - high + 6 }; snap = true; depth = Math.max(depth, to.y + high); }
				else if (whirl) { const a = time * (whirl.left > 0 ? 3 + 6 * (1 - whirl.left / whirl.of) : 11), r = whirl.left > 0 ? mix(60, 122, 1 - whirl.left / whirl.of) : 122; to = { x: now.x + Math.cos(a) * r, y: now.y + Math.sin(a) * r * FLAT - high }; snap = true; depth = now.y + Math.sin(a) * r * FLAT; }
				else if (run) to = { x: now.x - run.way * 96, y: now.y - high - (run.left > 0 ? 10 : 24) };
				hand = !hand || snap ? to : { x: mix(hand.x, to.x, Math.min(1, dt * 11)), y: mix(hand.y, to.y, Math.min(1, dt * 11)) };
				const h = hand;
				all.push([depth, () => {
					if (now.is === 'rises' && now.since < 0.6) return;
					if (whirl && whirl.left <= 0 && !calm) for (let k = 1; k < 5; k++) { const a = time * 11 - k * 0.22; g.globalAlpha = 0.4 - k * 0.08; oval(g, palette.H!, now.x + Math.cos(a) * 122, now.y + Math.sin(a) * 122 * FLAT - 18, 18 - k * 2, 16 - k * 2); g.globalAlpha = 1; }
					if (hits || drag || whirl) { g.globalAlpha = 0.4; oval(g, palette.k!, h.x, hits && hits.left > 0 ? hits.y : h.y + high, 22, 7); g.globalAlpha = 1; }
					arm(cuff, { x: h.x, y: h.y - 2 }, 9 - now.price, hits || whirl ? 8 : 16);
					bag(here, h.x, h.y);
					oval(g, palette.k!, h.x, h.y, 7, 6); oval(g, palette.P!, h.x, h.y, 6, 5);
				}]);
			} else hand = null;
			// In a heap it's low enough for her to be in the thick of it, and she's drawn on top.
			const low = heap ? now.y - 14 : now.y + 2, { image: its, foot } = image(here, name), wide = heap ? its.width * 0.4 : last ? its.width * 0.38 : its.width * 0.3, tall = foot[1] * 0.78;
			// Somebody behind it is drawn on top, as bright as ever, and on its feet it's thin enough then to see the floor through.
			const behind = [p, ...fight.growth.filter((o) => o !== e)].filter((o) => o.y < low && o.y > now.y - tall && Math.abs(o.x - now.x) < wide).map((o) => o.y - 0.1);
			all.push([Math.min(low, ...behind), () => {
				g.globalAlpha = 0.45; oval(g, palette.k!, now.x, now.y + 2, heap ? 130 : last ? 26 : 96, heap ? 14 : last ? 6 : 11);
				g.globalAlpha = behind.length && !heap ? 0.55 : 1;
				if (heap) {
					const jolt = flash && !calm ? (Math.floor(time * 40) % 2 ? 2 : -2) : now.is === 'down' && now.left < 0.7 && !calm ? Math.floor(time * 24) % 2 : 0;
					puts(here, name, now.x + jolt, now.y + 8, { left });
					if (flash) { g.globalAlpha = 0.22; puts(here, name, now.x + jolt, now.y + 8, { left, white: true }); }
				} else {
					puts(here, name, now.x, y, how);
					const ticket = `ticket-${now.price}`;
					// It's the right way round whichever way that is.
					if (sheet[ticket] && sheet[name]!.notes.ticket) { const { image: i } = image(here, ticket), spot = at(here, name, 'ticket', now.x, y, how); g.drawImage(i, Math.round(spot.x - i.width / 2), Math.round(spot.y - i.height / 2)); }
				}
				g.globalAlpha = 1;
				if (now.is === 'dizzy' && open) for (let k = 0, over = at(here, name, 'stars', now.x, y, how); k < 5; k++) { const a = time * 5 + k / 5 * Math.PI * 2, x = over.x + Math.cos(a) * 30, y = over.y + Math.sin(a) * 8; block(g, palette.y!, x - 2, y, 5, 1); block(g, palette.y!, x, y - 2, 1, 5); }
			}]);
			// Its own hands, once it has nothing to hold.
			if (last && !heap) for (const d of now.dangers) if (d.do === 'slap') all.push([Math.max(d.y, now.y) + 3, () => {
				const t = d.left > 0 ? clamp(1 - d.left / 0.14, 0, 1) ** 1.5 : 1, up = clamp(1 - d.left / d.of, 0, 1);
				const from = [0, 1].map((nth) => at(here, name, 'arms', now.x, y, how, nth)).sort((a, b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x))[0]!;
				arm(from, { x: mix(now.x + (d.x - now.x) * 0.5 * up, d.x, t), y: mix(now.y - 20 - 46 * up, d.y - 3, t) }, 6, 14);
				if (t > 0.9) { oval(g, palette.k!, d.x, d.y - 3, 13, 8); oval(g, palette.p!, d.x, d.y - 4, 12, 7); }
			}]);
			// It's marked down, and the ticket says so.
			if (now.is === 'marked') all.push([now.y + 60, () => {
				const t = 1.5 - now.left, spot = at(here, name, 'stamp', now.x, now.y + 8, { left }), k = calm ? 1 : t < 0.18 ? 1.8 - t / 0.18 * 0.8 : 1, [c, on] = blank(40, 22), text = SIGNS[now.price]!.split('% ');
				block(on, palette['!']!, 0, 0, 40, 22); block(on, palette.w!, 2, 2, 36, 18);
				const w = letter(on, text[0]!, 16, 4, palette['!']!); for (const [i, j] of [[0, 0], [2, 1], [1, 2], [0, 3], [2, 4]] as const) block(on, palette['!']!, 16 + w / 2 + 3 + i, 4 + j, 1, 1);
				letter(on, text[1]!, 20, 12, palette['!']!);
				const wide = Math.round(80 * k), tall = Math.round(44 * k);
				g.drawImage(c, Math.round(spot.x - wide / 2), Math.round(spot.y - tall / 2), wide, tall);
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
			const all: [number, number, number][] = [[SIGN.x, SIGN.y + 10, 46], ...now.polishers.map(({ x, y, is }): [number, number, number] => [x, y - 10, is === 'dead' ? 30 : 48])];
			if (now.is !== 'gone' && now.is !== 'asleep') all.push([now.x, now.y - 40, 130], [now.x, now.y, 110]);
			else if (s.fight.boss) all.push([s.fight.boss.x, s.fight.boss.y - 50, s.fight.boss.wakes === null ? 40 : 90]);
			for (const d of now.dangers) if ('x' in d) all.push([d.x, d.y, 50]);
			return all;
		}
	};
};
