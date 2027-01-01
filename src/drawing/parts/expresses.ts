import { clamp } from '../../rules/hits.ts';
import { along, CAR, type Coming, CASE, caseAt, covered, type Doing, type Expresses, frontOf, isOpen, openness, type Rolling, rolls, STANDS, type Standing } from '../../rules/parts/expresses.ts';
import type { Fight, Sim } from '../../rules/state.ts';
import type { Side, Waiter } from '../../rules/waiting.ts';
import { Ink, walk } from '../arms.ts';
import { marks } from '../boss.ts';
import { block, letter, line, oval, stamp } from '../paint.ts';
import type { Draw } from '../parts.ts';
import { blank, glow } from '../sprites.ts';
import { DEAD, EMPTY, type TrainId, Trains } from '../trains.ts';

// A boss in a train, on the track along the top or the one along the bottom, and everybody who's waiting for it. It goes by, or it stands there with
// one door open. These drawings are rough: they're for finding out how it plays.

type Spot = { x: number; y: number };
/** From the bottom of the floor to the roof of a train on the near track, and how tall one is. */
const UNDER = 3, TALL = 58;
/** How far down the screen the bottom of its name is. */
const NAME = 41;
/** What streams out of each door: how far down the door each one starts, how far back it's blown, how much of the half it reaches across, how thick it is and how it waves. */
const STREAMS = [[20, 70, 0.3, 9, 1.3], [28, 104, 0.62, 10, 1.7], [36, 92, 0.96, 11, 1.1], [44, 116, 0.8, 9, 1.9], [51, 62, 0.45, 8, 1.4]] as const;
/** Its eyes: how far from the middle of a window, and how big. */
const EYE = { across: 9, down: 7 };
/** How much of the top of a window the train's own sign has. It's behind what's in there. */
const SIGN = 5;
/** The signs over the far track: where along the room there's one, and its box. */
const SIGNS = { at: [128, 332], wide: 96, y: 25, tall: 17 };
/** The sign at each of its doors when it stands there: on its roof on the near track, and by its step on the far one, where its name's in the way of the roof. */
const DOOR = { wide: 34, roof: 0, step: 57, tall: 11, in: 15, top: 17, deep: 38 };
/** How long the screen takes to go from one track to the other. */
const LOOKS = 0.45;
/** Something thrown: how long before it lands it's in the air, and how high it goes. */
const THROWN = { from: 0.6, up: 30 };
const KINDS = ['whole', 'cup', 'hat', 'box'];

export const draw: Draw<Doing> = ({ g, art, sprites, calm }) => {
	const { palette } = art, made = new Map<string, HTMLCanvasElement>();
	let kept: { trains: Trains; alive: TrainId; dead: TrainId } | null = null, ink: Ink | null = null, struck = 0, low = 0, last = 0, said = '', mine: number | null = null;
	const its = (s: Sim, part: Expresses) => (kept ??= (() => {
		const who = (load: string): TrainId => ({ trip: 'express', direction: 1, station: 0, cars: part.cars, loads: part.cars.map(() => load) });
		return { trains: new Trains(art, s.content, s.run.at.line, sprites.line?.[1] ?? palette.o!, s.fight.width, part.doors.map((d) => d - part.doors[0]! + CAR.door)), alive: who(EMPTY), dead: who(DEAD) };
	})());
	/** How far down the room a track's trains are drawn. */
	const row = ({ bottom }: Pick<Fight, 'bottom'>, side: Side) => (side < 0 ? 0 : bottom + UNDER);
	/** How far the whole of it has to be moved for its front to be here. */
	const from = ({ trains }: NonNullable<typeof kept>, who: TrainId, front: number) => { const { at, left } = trains.stop(who); return Math.round(front) - left - at * trains.pitch - CAR.long; };
	const train = (s: Sim, part: Expresses, side: Side, front: number, open: Parameters<Trains['draw']>[3], dead: boolean, inside?: (t: NonNullable<typeof kept>, x: number) => void) => {
		const t = its(s, part), who = dead ? t.dead : t.alive, x = from(t, who, front);
		g.save(); g.translate(0, row(s.fight, side)); t.trains.draw(g, who, x, open, 0, s.fight.width, side > 0); if (!dead) inside?.(t, x); g.restore();
	};
	const flesh = (x: number, y: number, w: number, h: number, time: number, hurts = true) => { const white = hurts && struck > time && !calm; block(g, white ? '#ffffff' : palette.p!, x, y, w, h); if (!white) for (let i = 0; i < w; i += 5) block(g, palette[(i + Math.floor(time * 6)) % 2 ? 'P' : 'd']!, x + i, y + ((i * 7) % h), 3, 3); };
	const eye = (x: number, y: number, to: number, side: Side) => { oval(g, palette.h!, x, y, EYE.across, EYE.down); oval(g, palette.k!, x + to, y + (side < 0 ? 2 : -2), 3, 4); block(g, palette.l!, x + to - 2, y + (side < 0 ? 2 : -2) - 3, 2, 2); };
	const panes = ({ trains, alive }: NonNullable<typeof kept>, x: number, width: number, [a, b]: [number, number]) => trains.lights(alive, x, 0, -40, width + 40).panes.filter(([px, , w]) => px > a && px + w < b);

	/** One that goes by. It fills the windows of the car it's in, and two of them have an eye in. */
	const passing = (s: Sim, { part }: Doing, t: Coming) => {
		const { fight } = s, { front, car } = along(t, part), dead = fight.boss?.gone !== undefined, p = fight.player;
		if (front < -40) return;
		train(s, part, t.side, front, t.shut || dead ? 0 : 1, dead, (kept, x) => {
			const all = panes(kept, x, fight.width, car), middle = (car[0] + car[1]) / 2;
			for (const [px, py, w, h] of all) flesh(px, py - SIGN, w, h + SIGN, fight.time);
			const near = [...all].sort((a, b) => Math.abs(a[0] - middle) - Math.abs(b[0] - middle)), other = near.find(([px]) => Math.abs(px - near[0]![0]) > 30);
			for (const pane of [near[0], other]) if (pane) eye(pane[0] + pane[2] / 2, pane[1] + pane[3] / 2, clamp((p.x - pane[0]) / 30, -4, 4), t.side);
		});
	};
	/** One that stands there. With a door open it's right inside that. */
	const standing = (s: Sim, { part, now }: Doing, t: Standing) => {
		const { fight } = s, front = frontOf(t, part), dead = fight.boss?.gone !== undefined, back = front - part.in * CAR.pitch - CAR.long, wide = openness(t), on = t.been >= STANDS.says && t.been < t.shuts, high = t.side < 0 ? DOOR.step : DOOR.roof;
		// Whatever's thrown out of one of the others is out of it in no time.
		const ajar = (k: number) => (now.cases.some((c) => Math.abs(c.x - part.doors[k]!) < 1 && c.left < 0.1 && c.been < 0.22) ? 0.7 : 0);
		train(s, part, t.side, front, dead ? 0 : (car, k) => (car !== part.in ? 0 : k === t.door ? wide : ajar(k)), dead, (kept, x) => {
			for (const [px, py, w, h] of panes(kept, x, fight.width, [back, back + CAR.long])) flesh(px, py - SIGN, w, h + SIGN, fight.time, false);
			part.doors.forEach((d, k) => {
				const at = Math.round(back + d - part.doors[0]! + CAR.door), half = Math.round(DOOR.in * (k === t.door ? wide : ajar(k)));
				if (half > 1) { if (k === t.door) { flesh(at - half, DOOR.top, half * 2, DOOR.deep, fight.time); if (half > 8) eye(at, DOOR.top + (t.side < 0 ? 15 : 9), clamp((fight.player.x - at) / 20, -4, 4), t.side); } else block(g, palette.k!, at - half, DOOR.top, half * 2, DOOR.deep); }
				const lit = on && k === t.said && (calm || t.been - STANDS.says > 0.8 || Math.floor(fight.time * 8) % 2 === 0);
				block(g, palette.k!, at - DOOR.wide / 2, high, DOOR.wide, DOOR.tall);
				block(g, lit ? palette.a! : '#1a2426', at - DOOR.wide / 2 + 1, high + 1, DOOR.wide - 2, DOOR.tall - 2);
				if (lit) letter(g, 'BOARD', at, high + 3, palette.k!);
			});
		});
	};
	/** What's streaming out of the doors of one, over the half of the floor that's nearest. */
	const streams = (s: Sim, { part }: Doing, t: Coming) => {
		const { fight } = s, { time, top, bottom, width } = fight, { front } = along(t, part), { side } = t, edge = side < 0 ? top : bottom, now = calm ? 0 : time, tall = bottom + TALL + 10, { trains } = its(s, part);
		if (t.shut) return;
		if (ink?.width !== width || ink.height !== tall) ink = new Ink(width, tall);
		for (let i = 0; i < part.cars.length; i++) for (const d of trains.doors) {
			const door = front - i * CAR.pitch - CAR.long + d;
			if (door < -30 || door > width + 130) continue;
			STREAMS.forEach(([down, back, across, thick, waves], k) => {
				const from = { x: door + (k - 2) * 3, y: side < 0 ? down : row(fight, 1) + 12 }, to = { x: door - back, y: edge - side * part.reach * across }, sway = Math.sin(now * 9 * waves + k * 2 + i) * 7;
				ink!.arm(walk([[from, { x: from.x - 14, y: from.y - side * 10 }, { x: door - back * 0.5, y: to.y + sway }, { x: to.x, y: to.y - sway * 0.6 }]]) as Spot[], thick, 3);
			});
		}
		const { d, p, P } = palette;
		ink.onto(g, 0, 0, [d!, p!, P!]);
	};
	const image = (thing: string, name: string, flip = false): HTMLCanvasElement => {
		const key = `${thing}/${name}/${flip}`, had = made.get(key);
		if (had) return had;
		const frame = art.things[thing]!.frames[name]!, [picture, on] = blank(frame.rows[0]!.length, frame.rows.length);
		if (flip) { on.translate(picture.width, 0); on.scale(-1, 1); }
		stamp(on, palette, frame, Math.floor(picture.width / 2), picture.height);
		made.set(key, picture);
		return picture;
	};
	const waits = (w: Waiter, time: number) => {
		const one = image('waiting', KINDS[w.who % KINDS.length]!, w.face > 0), up = w.goes && !calm ? Math.floor(time * 9 + w.who) % 2 : 0;
		g.globalAlpha = 0.35; oval(g, palette.k!, w.x, w.y, one.width / 2, 2.5); g.globalAlpha = 1;
		g.drawImage(one, Math.round(w.x - one.width / 2), Math.round(w.y) - one.height + 1 - up);
	};
	const tumbles = (x: number, y: number, turns: number) => { const one = image('suitcase', 'whole'); g.save(); g.translate(Math.round(x), Math.round(y)); g.rotate(calm ? 0 : Math.round(turns * 8) * Math.PI / 4); g.drawImage(one, -Math.round(one.width / 2), -Math.round(one.height / 2)); g.restore(); };
	/** The way across of a piece of luggage, until it's gone. */
	const lane = (c: Rolling, { width, top, bottom }: Fight) => {
		const far = Math.min(c.far, 600), fills = c.left > 0 ? 0.2 + 0.2 * (1 - c.left / c.of) : 0.2, now = c.left < 0.2, at = c.been * CASE.pace, edge = (side: number): Spot[] => [at, far].map((d) => ({ x: c.x + c.vx * d - c.vy * side * CASE.wide, y: c.y + c.vy * d + c.vx * side * CASE.wide }));
		if (at > far) return;
		const [a, b] = edge(-1) as [Spot, Spot], [d, e] = edge(1) as [Spot, Spot];
		g.save(); g.beginPath(); g.rect(0, top, width, bottom - top); g.clip();
		g.globalAlpha = fills; g.fillStyle = palette.o!; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(e.x, e.y); g.lineTo(d.x, d.y); g.fill();
		g.globalAlpha = 1;
		for (const [from, to] of [[a, b], [d, e]] as const) line(from.x, from.y, to.x, to.y, (x, y) => block(g, now ? '#ffffff' : palette.a!, x, y, 1, 1));
		g.restore();
	};
	const still = ({ fight }: Sim) => fight.boss?.gone === undefined;
	return {
		happen(h) { if (h.type === 'hit' && h.id === mine) struck = -1; },
		frames({ fight }, { part, now }, rows) {
			const near = fight.boss?.gone === undefined && (now.trains.some((t) => t.side > 0 && t.lit !== undefined && along(t, part).car[0] < fight.width) || now.stands.some((t) => t.side > 0 && t.been < t.shuts + STANDS.waits));
			low = clamp(low + (near ? 1 : -1) * Math.max(0, Math.min(0.1, fight.time - last)) / LOOKS, 0, 1);
			last = fight.time;
			return Math.round(clamp(fight.bottom + UNDER + TALL + 2 - rows, 0, fight.top - NAME) * low * low * (3 - 2 * low));
		},
		// The far track, and the sign over it. It says what the voice does, for anybody with the sound off.
		wall(s, here) {
			const { fight } = s, { part, now } = here, { time, boss, width } = fight, t = now.trains.at(-1), there = now.stands.some((t) => t.been < t.shuts + STANDS.waits), dead = now.is === 'gone';
			mine = now.id;
			if (struck < 0) struck = time + 0.07;
			if (t) said = `READING TRACK ${t.said < 0 ? 1 : 2}`;
			const text = dead || there ? 'OUT OF SERVICE' : t ? said : 'READING', on = !t || calm || t.of - t.left > 0.8 || Math.floor(time * 8) % 2 === 0, { wide, y, tall } = SIGNS;
			for (const at of SIGNS.at) {
				for (const x of [at - wide / 2 + 6, at + wide / 2 - 8]) block(g, palette.G!, x, 0, 2, y);
				block(g, palette.k!, at - wide / 2, y, wide, tall); block(g, palette.G!, at - wide / 2 + 1, y + 1, wide - 2, tall - 2); block(g, '#0b0d0c', at - wide / 2 + 3, y + 3, wide - 6, tall - 6);
				if (on) letter(g, text, at, y + 6, palette.a!);
			}
			for (const t of now.trains) if (t.side < 0) passing(s, here, t);
			for (const t of now.stands) if (t.side < 0) standing(s, here, t);
			// The last one, with nothing in it.
			if (dead) { const k = its(s, part); k.trains.draw(g, k.dead, -Math.round(rolls(boss?.gone) * 2200), 0, 0, width); }
		},
		// The half of the floor a train's about to have, once its light's on the rails, where what's thrown off it lands, and the ways across.
		floor(s, { part, now }) {
			const { fight } = s, { width } = fight;
			for (const t of now.trains) if (!t.shut && still(s) && t.lit !== undefined && along(t, part).back < width) {
				const [high, low] = covered(fight, t.side, part.reach), much = clamp(t.lit / t.lamp, 0, 1), to = Math.min(low, fight.bottom), edge = t.side < 0 ? to - 1 : high;
				g.globalAlpha = 0.12 + much * 0.14;
				block(g, palette.o!, 0, high, width, to - high);
				g.globalAlpha = 1;
				for (let x = 0; x < width; x += 8) block(g, t.lit > t.lamp - 0.25 && t.lit < t.lamp ? '#ffffff' : palette.a!, x, edge, 5, 1);
			}
			for (const c of now.cases) lane(c, fight);
			marks(g, palette, fight, calm);
		},
		stands(s, here) {
			const { fight } = s, { now } = here, { boss, player: p, top, bottom } = fight, all: [number, () => void][] = [];
			for (const w of now.crowd ?? []) all.push([w.y, () => waits(w, fight.time)]);
			for (const t of now.trains) {
				if (still(s)) all.push([t.side < 0 ? Math.min(top, p.y - 0.01) : p.y - 0.01, () => streams(s, here, t)]);
				if (t.side > 0) all.push([bottom + 20, () => passing(s, here, t)]);
			}
			for (const t of now.stands) if (t.side > 0) all.push([bottom + 20, () => standing(s, here, t)]);
			for (const c of now.cases) if (c.left <= 0) { const at = caseAt(c); all.push([at.y + 3, () => tumbles(at.x, at.y - 3, c.been * 3 * Math.sign(c.vx || 1))]); }
			for (const m of boss?.marks ?? []) if (m.do === 'strike' && m.left < THROWN.from && m.left > 0) all.push([m.y + 0.5, () => {
				const far = clamp(1 - m.left / THROWN.from, 0, 1), side = m.y > (top + bottom) / 2 ? -1 : 1;
				tumbles(m.x + (1 - far) * 50, m.y + side * (1 - far) * 60 - Math.sin(Math.PI * far) * THROWN.up - 6, 1 - far);
			}]);
			return all;
		},
		lights(s, { part, now }) {
			const { fight } = s, { boss, top, bottom, width } = fight, holes: [number, number, number][] = [];
			for (const at of SIGNS.at) holes.push([at, SIGNS.y + 8, 62]);
			for (const w of now.crowd ?? []) holes.push([w.x, w.y - 8, 20]);
			for (const m of boss?.marks ?? []) if (m.do === 'strike') holes.push([m.x, m.y, m.reach + 12]);
			for (const c of now.cases) for (let d = Math.max(0, c.been * CASE.pace); d < c.far; d += 24) holes.push([c.x + c.vx * d, c.y + c.vy * d, 22]);
			const beside = (side: Side, back: number, front: number) => { for (let at = Math.max(0, back); at < Math.min(front, width); at += 46) holes.push([at, row(fight, side) + 28, 52], [at, side < 0 ? top + 20 : bottom - 20, 46]); };
			for (const t of now.trains) {
				if (t.lit !== undefined && t.left > 0) for (let i = 0; i < 7 * t.lit / t.lamp; i++) holes.push([i * 70, row(fight, t.side) + 38, 50]);
				beside(t.side, along(t, part).back, along(t, part).front);
			}
			for (const t of now.stands) { const front = frontOf(t, part); beside(t.side, front - part.cars.length * CAR.pitch, front); if (isOpen(t)) holes.push([part.doors[t.door]!, row(fight, t.side) + 34, 80]); }
			if (now.is === 'gone') for (let at = 0; at < width; at += 60) holes.push([at, 40, 60]);
			return holes;
		},
		// The light of whatever's coming, on its rails.
		glow(s, { part, now }) {
			const { fight } = s, { width } = fight;
			if (!still(s)) return;
			const shine = (side: Side, front: number, far: number) => {
				const y = row(fight, side) + (side < 0 ? 48 : 26), tip = Math.max(front, 0), reach = 60 + far * (width + 60);
				g.globalCompositeOperation = 'lighter';
				for (let i = 0; i < 6; i++) { g.globalAlpha = 0.05 + far * 0.05; block(g, palette.y!, tip, y - 3 - i, reach * (1 - i / 8), 6 + i * 2); }
				g.globalAlpha = 0.5 + far * 0.4;
				g.drawImage(glow(palette.y!, 40), Math.round(tip) - 40, y - 40);
				g.globalAlpha = 1;
				g.globalCompositeOperation = 'source-over';
			};
			for (const t of now.trains) if (t.lit !== undefined && t.left > -1) shine(t.side, along(t, part).front, clamp(t.lit / t.lamp, 0, 1));
			for (const t of now.stands) if (t.been < STANDS.comes) shine(t.side, frontOf(t, part), 0.2);
		}
	};
};
