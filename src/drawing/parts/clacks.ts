import { rests } from '../../rules/parts.ts';
import { closes, type Doing, GETS, LANDS, middle, offers, posts, quiet, way } from '../../rules/parts/clacks.ts';
import type { Fight, Growth } from '../../rules/state.ts';
import { block, oval } from '../paint.ts';
import type { Draw } from '../parts.ts';

// Steel boxes hung over the tracks in two rows. Nobody gets at the far one. Growth goes up a post to the near one and pulls at the lids, and when she pushes it they all swing and the last one throws somebody off.
// What's in them is in art/things/capsule.txt.

/** How far down the back wall the near row's tops are, and how tall it is. The far row's tops, and how far along that one is. How long a lid is. */
const TOP = 23, TALL = 20, BACK = { top: 6, along: 8 }, LID = 32;
/** How far they tip, in radians: the whole row when it's only leaning the way it would go, the one on the end of it then, the row when it's pushed, and the one on the end. */
const TIPS = { leans: 0.05, last: 0.24, row: 0.13, flies: 0.95 };
/** How long somebody's in the air for once it's thrown off, how long they take to slide along to the next box, and how long what was in one flies about for. */
const FLIES = 0.45, SLIDES = 0.22, BURSTS = 1.5;
/** What each box had in it, and how far up from its feet growth wears that. */
const HAD = ['phones', 'paper', 'photo', 'wool', 'glasses', 'skate', 'tape'], WORN = [7, 15, 15, 14, 5, 15, 15];

export const draw: Draw<Doing> = ({ g, art: { palette }, sprites, calm, worn }) => {
	const put = (frame: string, x: number, y: number) => { const s = sprites.still('things', 'capsule', frame); g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); };
	const turned = (x: number, y: number, angle: number, paint: () => void) => { g.save(); g.translate(Math.round(x), Math.round(y)); g.rotate(angle); g.translate(-Math.round(x), -Math.round(y)); paint(); g.restore(); };
	/** When each lid came off. One that was off already when she came in isn't news. */
	const off = new Map<number, number>();
	let fresh = true, leans = 0, last = 0;
	/** Who's been hit since the last picture, and when. */
	const struck = new Set<number>(), hits = new Map<number, number>();

	/** Seconds since she last pushed it, if it's still swinging. */
	const since = ({ part, now }: Doing): number => (now.left > 0 ? part.settles - now.left : Infinity);
	/** How far box `i` tips. The one on the end goes right out and comes back. Then the one on the other end does, less far, and so on. */
	function tips(here: Doing, i: number): number {
		const { part, now } = here, t = since(here), end = (to: number) => i === (to > 0 ? part.many - 1 : 0);
		if (t === Infinity) return leans * (leans && end(leans) ? TIPS.last : TIPS.leans) * -1;
		let angle = TIPS.row * now.way * Math.exp(-3.2 * t) * Math.cos(t * 9);
		for (const [from, lasts, to, far] of [[0, 0.62, now.way, 1], [0.62, 0.5, -now.way, 0.5], [1.12, 0.4, now.way, 0.22]] as const) if (end(to) && t >= from && t < from + lasts) angle = Math.sin((t - from) / lasts * Math.PI) * TIPS.flies * far * to;
		// Hung from the top, it goes right when it's turned the other way.
		return -angle * (calm ? 0.35 : 1);
	}
	/** Draws one where its feet are, and returns how tall it is. */
	function grown(e: Growth, frame: string, x: number, y: number, left: boolean, time: number, angle = 0): number {
		const s = sprites.growth(worn(e), frame, left, time - (hits.get(e.id) ?? -1) < 0.08 ? 'struck' : 'plain'), lit = e.fed ? sprites.growth(worn(e), frame, left, 'lit') : null;
		turned(x, y - s.image.height / 2, angle, () => { for (const o of [s, lit]) if (o) g.drawImage(o.image, Math.round(x) + o.x, Math.round(y) + o.y); });
		return s.image.height;
	}
	const steps = (time: number, id: number) => `move${1 + Math.floor(time * 9 + id) % 4}`;
	/** Which end of its lid somebody stands on: the one nearer the middle of the row. */
	const hinge = ({ part }: Doing, i: number): -1 | 1 => (i < part.many / 2 ? 1 : -1);
	/** Whoever's on top of box `i`: at its lid, or going past. */
	function riders(here: Doing, { growth, time }: Fight, i: number): void {
		const { part, now } = here, t = since(here), slid = t < SLIDES ? (1 - t / SLIDES) * part.wide * -now.way : 0;
		for (const u of now.up) {
			const e = growth.find((o) => o.id === u.id), to = middle(part, u.box), there = Math.abs(to - u.x) <= 1, side = hinge(here, i);
			if (!e || u.climb > 0 || Math.max(0, Math.min(part.many - 1, Math.floor((u.x - part.x) / part.wide))) !== i) continue;
			const tugs = there && !now.left && !calm && Math.floor(time * 7 + i) % 2 ? 1 : 0;
			grown(e, now.left ? 'hurt' : there ? `ready${1 + tugs}` : steps(time, e.id), u.x + slid + (there && !slid ? side * 8 : 0), TOP - 1 - tugs, there ? side > 0 : to < u.x, time);
		}
	}
	/** Her pay, on a bit of string. */
	const card = (x: number, y: number, sways: number) => { block(g, palette.k!, x - 1, y - 1, 3, 4); block(g, palette.w!, x, y - 1, 1, 3); put('card', x + sways, y + 9); };
	function box(here: Doing, fight: Fight, i: number): void {
		const { part, now } = here, x = middle(part, i), lid = now.lids[i]!, { time } = fight;
		// An empty one's so light it hangs crooked.
		turned(x, 0, tips(here, i) + (lid >= 1 ? hinge(here, i) * 0.1 : 0), () => {
			for (const at of [x - 10, x + 9]) { block(g, palette.k!, at - 1, 0, 3, TOP); block(g, palette.G!, at, 0, 1, TOP); }
			put(lid >= 1 ? 'open' : lid > 0 ? 'ajar' : 'box', x, TOP + TALL);
			if (lid < 1) {
				const side = hinge(here, i), up = lid * 0.62 + (lid > 0.7 && !calm && Math.floor(time * 14) % 2 ? 0.05 : 0);
				turned(x + side * LID / 2, TOP, side * up, () => put('lid', x, TOP + 1));
				if (!now.paid && now.lit === undefined) card(x, TOP + TALL, calm ? 0 : Math.round(Math.sin(time * 2 + i) * 0.8));
			}
			riders(here, fight, i);
		});
	}
	/** What comes out of one: papers and photographs, all over the place. The lid's down on the track from then on. */
	function bursts(here: Doing, i: number, age: number, time: number): void {
		const x = middle(here.part, i), fell = Math.min(1, age / 0.5), side = hinge(here, i), at = x + side * (4 + fell * 5), y = TOP + (27 + i % 3) * fell ** 2 - Math.sin(fell * Math.PI) * 16;
		turned(at, y, side * fell * (Math.PI * 2 + 0.3), () => put('lid', at, y + 2));
		if (age >= BURSTS) return;
		['photo', 'note', 'tape', 'note', 'photo', 'note'].forEach((what, k) => {
			const t = age / BURSTS, high = TOP - 4 - Math.sin(Math.min(1, t * 1.15) * Math.PI) * (17 + k % 3 * 5) + t * 38, over = x + (k - 2.5) * 15 * Math.min(1, t * 1.6) + (calm ? 0 : Math.sin(time * 6 + k) * 3 * t);
			g.globalAlpha = Math.min(1, (1 - t) * 4);
			if (what === 'note') { block(g, palette.k!, over - 4, high - 3, 8, 7); block(g, palette.w!, over - 3, high - 2, 6, 5); block(g, palette.N!, over - 2, high - 1, 4, 1); block(g, palette.N!, over - 2, high + 1, 3, 1); }
			else turned(over, high, calm ? 0 : (k % 2 ? 1 : -1) * t * 3, () => put(what, over, high + 5));
			g.globalAlpha = 1;
		});
	}
	/** Thrown off the end, and then on its back with its legs going until it's over it. */
	function down({ part }: Doing, e: Growth, left: number, time: number): void {
		const to = e.x > middle(part, part.many / 2) ? 1 : -1, t = Math.min(1, (part.dazes - left) / FLIES);
		oval(g, palette.k!, e.x, e.y, 8 * t, 2 * t);
		if (t < 1) { const x = e.x - to * (LANDS.out + 8) * (1 - t), y = TOP - 8 + (e.y - TOP + 8) * t ** 2 - Math.sin(t * Math.PI) * 22; grown(e, 'hurt', x, y, to < 0, time, to * t * Math.PI * 3); return; }
		const top = e.y - grown(e, calm || Math.floor(time * 8) % 2 ? 'move1' : 'move3', e.x, e.y + 1, to < 0, time, Math.PI + (calm ? 0 : Math.sin(time * 16) * 0.16));
		for (let i = 0; i < 3; i++) { const a = (calm ? 0 : time * 5) + i * Math.PI * 2 / 3, x = e.x + Math.cos(a) * 10, y = top - 3 + Math.sin(a) * 3; block(g, palette.k!, x - 1, y - 1, 4, 4); block(g, palette[i ? 'w' : 'y']!, x, y, 2, 2); }
		block(g, '#04161b', e.x - 9, top - 11, 18, 4);
		block(g, palette.P!, e.x - 8, top - 10, Math.ceil(16 * Math.max(0, Math.min(1, e.health / e.full))), 2);
	}
	/** It stops, looks the other way and then at her, and jumps. */
	function looks({ part }: Doing, e: Growth, left: number, her: { x: number }, time: number): void {
		const t = 1 - left / part.turns, faces = her.x < e.x, hop = t > 0.6 && !calm ? Math.sin((t - 0.6) / 0.4 * Math.PI) * 6 : 0;
		oval(g, palette.k!, e.x, e.y, 8, 2);
		const top = e.y - hop - grown(e, t > 0.6 ? 'ready2' : 'move1', e.x, e.y - hop, t < 0.3 ? !faces : faces, time);
		if (t > 0.45) { block(g, palette.k!, e.x - 2, top - 10, 5, 9); block(g, palette.y!, e.x - 1, top - 9, 3, 4); block(g, palette.y!, e.x - 1, top - 4, 3, 2); }
	}
	return {
		happen(h) { if (h.type === 'hit') struck.add(h.id); },
		looks: (_, __, e) => (e.under ? { look: 'plain', as: 'move1' } : null),
		away: (_, { now }, e) => e.under || now.dazed.some((d) => d.id === e.id) || now.turned.some((d) => d.id === e.id),
		shut: (_, here, e) => closes(here, e),
		wall(s, here) {
			const { fight } = s, { part, now } = here, { time, player } = fight, dt = Math.max(0, Math.min(0.1, time - last)), ends = posts(part);
			last = time;
			for (const id of struck) hits.set(id, time);
			struck.clear();
			now.lids.forEach((lid, i) => { if (lid >= 1 && !off.has(i)) off.set(i, fresh ? -99 : time); });
			fresh = false;
			// It leans the way it would go, while there's any use in pushing it.
			const to = offers(s, here) && !quiet(s, here) ? way(part, player.x) : 0;
			leans += Math.max(-dt * 6, Math.min(dt * 6, to - leans));
			now.lids.forEach((_, i) => put('back', middle(part, i) + BACK.along, BACK.top + 13));
			block(g, palette.k!, ends[0] - 4, 0, ends[1] - ends[0] + 8, 4);
			block(g, palette.q!, ends[0] - 3, 0, ends[1] - ends[0] + 6, 2);
			for (const [i, at] of off) bursts(here, i, time - at, time);
			const all = now.lids.map((_, i) => i);
			for (const i of (leans || now.way) > 0 ? all : all.reverse()) box(here, fight, i);
		},
		stands({ fight }, here) {
			const { part, now } = here, { time, growth, player, top } = fight, high = top + 24;
			return [
				// Rungs up the posts, and whoever's on the way up.
				...posts(part).map((x): [number, () => void] => [high + 0.2, () => { for (let y = 8; y < high - 14; y += 7) { block(g, palette.k!, x - 9, y, 18, 3); block(g, palette.g!, x - 8, y, 16, 1); } }]),
				...now.up.flatMap((u): [number, () => void][] => { const e = growth.find((o) => o.id === u.id), left = u.x < part.x; return !e || u.climb <= 0 ? [] : [[high + 0.5, () => grown(e, steps(time, e.id), u.x, high + (TOP - high) * (1 - u.climb / part.climbs), left, time, left ? Math.PI / 2 : -Math.PI / 2)]]; }),
				...now.dazed.flatMap((d): [number, () => void][] => { const e = growth.find((o) => o.id === d.id); return e ? [[e.y, () => down(here, e, d.left, time)]] : []; }),
				...now.turned.flatMap((d): [number, () => void][] => { const e = growth.find((o) => o.id === d.id); return e && !now.dazed.some((o) => o.id === d.id) ? [[e.y, () => looks(here, e, d.left, player, time)]] : []; }),
				// It wears what it had out of there, with her card in its hand.
				...now.has.flatMap(({ id, box }): [number, () => void][] => { const e = growth.find((o) => o.id === id), i = box % HAD.length, bob = calm ? 0 : Math.floor(time * 9 + id) % 2; return e && !e.under ? [[e.y + 0.1, () => { put(HAD[i]!, e.x, e.y - WORN[i]! - bob); put('card', e.x + (player.x < e.x ? 7 : -7), e.y + 1 - bob); }]] : []; })
			];
		},
		glow({ fight: { player: { x, y } } }, { part, now }) {
			const { lit } = now;
			if (now.paid || lit === undefined) return;
			// What was still up there comes down to her, one after the other.
			now.lids.flatMap((lid, i) => (lid < 1 ? [middle(part, i)] : [])).forEach((from, k, all) => {
				const t = Math.max(0, Math.min(1, (lit - 0.2 - k * 0.5 / all.length) / (GETS - 0.8))), far = t * t * (3 - 2 * t), hung = TOP + TALL + 4;
				const at = (far: number): [number, number] => [from + (x - from) * far, hung + (y - 14 - hung) * far - Math.sin(far * Math.PI) * 16];
				if (t >= 1) return;
				if (t && !calm) for (let n = 1; n < 4; n++) { const [x, y] = at(Math.max(0, far - n * 0.06)); block(g, palette[n > 1 ? 'Y' : 'y']!, x - 1, y - 1, 3, 3); }
				const [ax, ay] = at(far);
				put('card', ax, ay + 4);
			});
		},
		lights: ({ fight }, { part, now }) => (rests(fight) ? [] : [...[1, 3, 5].map((i): [number, number, number] => [middle(part, i), TOP + 11, 66]), ...now.up.map(({ x, climb }): [number, number, number] => [x, TOP - 6 + climb / part.climbs * 50, 24])]),
		reads: () => 0
	};
};
