import { pressure, reaches } from '../rules/hose.ts';
import { carries } from '../rules/key.ts';
import { both, ends, middle as doorway } from '../rules/parts/ends.ts';
import { byWay, locks } from '../rules/parts/locks.ts';
import { fed } from '../rules/parts/switches.ts';
import type { Fight, Growth, Input, Sim, ThingHere } from '../rules/state.ts';
import { body, FLAT, keepOff, walk } from '../rules/boss.ts';
import { atPlatform, DASH, dashes, SPEED } from '../rules/fight.ts';
import { aloft, guarded, hookable } from '../rules/habits.ts';
import { clamp, gift, idle } from '../rules/hits.ts';
import { helps, raises, shielded, soon, stills } from '../rules/parts.ts';
import { holding } from '../rules/parts/doors.ts';
import { heads } from '../rules/parts/swings.ts';
import { random } from '../rules/random.ts';
import { brakes, drumOf, LANE } from '../rules/runaway.ts';
import type { Boarding, Shift } from '../rules/shift.ts';
import { beside, edge, fromWater, inside, nearLine, parted, rim } from '../rules/surroundings.ts';
import { trackOf } from '../rules/track.ts';
import { Explorer, press, presses } from './explorer.ts';
import { best, stops, wastes } from './heavy.ts';
import { heavy } from '../rules/heft.ts';

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** How many seconds off the bots notice something coming, and how much time they leave to spare. */
const NOTICES = 0.9, SPARE = 0.4;
/** How long it'll fight its way along a tunnel before it walks on, in seconds. */
const PATIENCE = 180;
/** Seconds until something the room does is at a spot. What only wants her to stand still isn't counted. */
const due = (s: Sim, at: { x: number; y: number }, seems = false) => Math.min(Infinity, ...soon(s, at, seems).flatMap(({ left, still }) => (still ? [] : [left])));

/** With something heavy: how charged it likes to be before it goes, how much it has to do to be worth it, how far off growth has to be to be where a dash would land, and how long it wants there before anything the room does. */
const PACES = 0.5, HEAVY = { charge: 0.75, does: 3, off: 56, until: 0.6, gets: 100 };
/** Water with current in it, or that's about to have. */
const sparks = (t: ThingHere): boolean => t.live !== null || t.shorts !== undefined;
/** How far behind growth something can be and still be what it's sent into. */
const BACKED = 56;
/** Whether there's something behind it for water to send it into: the edge of the floor, something solid, or growth that won't budge. */
function backed(s: Sim, from: { x: number; y: number }, e: Growth): boolean {
	const d = apart(from, e) || 1, x = (e.x - from.x) / d, y = (e.y - from.y) / d;
	for (let far = 8; far <= BACKED; far += 8) {
		const at = { x: e.x + x * far, y: e.y + y * far };
		if (at.x < 14 || at.x > s.fight.width - 14 || at.y < s.fight.top + 3 || at.y > s.fight.bottom || s.fight.things.some((t) => s.content.things[t.kind]!.solid && beside(t, at, 3)) || s.fight.growth.some((o) => o !== e && s.content.enemies[o.kind]!.rooted && apart(o, at) < s.content.enemies[o.kind]!.size + 4)) return true;
	}
	return s.content.enemies[e.kind]!.rooted === true;
}

/** Which way it's shorter out of a lane, up or down the floor, where there's room for her and nothing else is reaching in. */
function outOf(f: Fight, p: { y: number }, lane: number, wide: number): 1 | -1 {
	const near = f.boss!.marks.find((m) => m.do === 'crowds'), top = f.top + 4 + (near?.side === -1 ? near.deep : 0), bottom = f.bottom - 1 - (near?.side === 1 ? near.deep : 0);
	return lane - wide < top ? 1 : lane + wide > bottom ? -1 : p.y < lane ? -1 : 1;
}

/** The middle of a room to stay near, which isn't the middle of it all where stairs take up one end. */
const middleOf = ({ things, width, top }: Fight): number => { const from = Math.max(0, ...things.flatMap(({ box }) => (box && box[0] <= 0 && box[1] < top ? [box[2]] : []))), to = Math.min(width, ...things.flatMap(({ box }) => (box && box[2] >= width && box[1] < top ? [box[0]] : []))); return (from + to) / 2; };

/**
 * A middling player. It keeps moving until it's charged, stops when nothing is close, dodges what it can see coming, and forgets its
 * other buttons half the time. A practiced one, with a skill of 1, never forgets them, goes for hearts when it's hurt, and uses what a room
 * gives it unless it's told to ignore that. They're for
 * comparing one version of the game with another and for spotting content that's far too strong or far too weak. They can't say how hard
 * the game is for a person, or whether it's fun.
 */
export class Bot {
	#chance: { seed: number };
	/** How far round its walk it is when it's got nowhere to be. */
	#turn: number;
	/** Which way it's getting out of the way of something the room does, till it's out. */
	#way: { x: number; y: number } | null = null;
	#last: Input = { x: 0, y: 0 };
	#steps = 0;
	/** Where it was, how many times running it has pushed at something and got nowhere, how much longer it's walking around it, and which way. */
	#was = { x: 0, y: 0 }; #pushed = 0; #aside = 0; #side = 1;
	constructor(seed: number, private skill = 0.5, readonly uses = skill >= 1) { this.#chance = { seed }; this.#turn = random(this.#chance) * Math.PI * 2; }

	input(shift: Shift): Input {
		// People don't react sixty times a second.
		if (this.#steps++ % 3) return { x: this.#last.x, y: this.#last.y, ...(this.#last.holds && { holds: true }) };
		const p = shift.run.fight!.player;
		// It's made up its mind where to stop.
		if (p.dashing > 0 && heavy(shift)) return (this.#last = { x: p.dx, y: p.dy });
		this.#pushed = Math.hypot(this.#last.x, this.#last.y) > 0.5 && apart(p, this.#was) < 0.5 ? this.#pushed + 1 : 0;
		this.#was = { x: p.x, y: p.y };
		const { content, run } = shift, up = this.uses && raises({ content, run, fight: run.fight! });
		const act = { ...this.#think(shift), ...(up && { holds: true, dash: false }) };
		// Somebody practiced doesn't stand and wait with something heavy wound up and nothing to land it on. She keeps her feet moving.
		if (this.skill >= 1 && !up && !act.dash && Math.hypot(act.x, act.y) < 0.22 && wastes({ content, run, fight: run.fight! })) act.x = Math.floor(this.#steps / 18) % 2 ? PACES : -PACES;
		return (this.#last = act);
	}

	/** Straight to the nearest door of a train that's already in, along the top or along the bottom. */
	board({ run, content }: Shift, below = false): Input {
		const p = run.fight!.player, door = content.rooms[run.fight!.room]!.doors!.reduce((a, b) => (Math.abs(b - p.x) < Math.abs(a - p.x) ? b : a)), x = door - p.x;
		return { x: Math.abs(x) < 4 ? 0 : Math.sign(x), y: Math.abs(x) < 13 ? (below ? 1 : -1) : 0, ...(below ? { below: 2 } : { doors: 2 }) };
	}

	#think(shift: Shift): Input {
		const act = this.#past(shift, this.#clear(shift, this.#want(shift))), { run: { fight }, content } = shift, f = fight!, p = f.player, d = Math.hypot(act.x, act.y);
		// Whatever else it wants, it doesn't walk out of the water into a fire.
		if (!d || !f.boss?.marks.some((m) => m.do === 'fire' && m.of - m.left > 0.45) || fromWater({ content, fight: f }, p) > 0 || fromWater({ content, fight: f }, { x: p.x + act.x / d * 5, y: p.y + act.y / d * 5 }) <= 0) return act;
		return { ...act, x: 0, y: 0, dash: false };
	}
	/** On a train with something heavy loose on it, it doesn't walk back into that one's way until it's gone by. */
	#past({ run, content }: Shift, act: Input): Input {
		const f = run.fight!, p = f.player, drum = f.boss?.riding && drumOf({ content, fight: f }), m = brakes(f);
		if (!drum || !((m?.loose && m.left < 0.7 && m.left > 0) || (f.boss!.riding!.drum === 'rolls' && drum.x < p.x + 14))) return act;
		const off = p.y - drum.y, wide = drum.size + LANE + 3, to = Math.abs(off) < wide ? outOf(f, p, drum.y, wide) : 0;
		return to ? { ...act, x: 0, y: to } : Math.abs(off + act.y * 12) < wide ? { ...act, y: 0, dash: false } : act;
	}
	/** Out of the way of whatever the room's about to do, to the nearest spots that will still be clear when it gets there, and of those the one most the way it was going. Once it's picked a way it keeps to it. It doesn't walk into it either. */
	#clear({ run, content }: Shift, act: Input): Input {
		const f = run.fight!, p = f.player, s: Sim = { content, run, fight: f }, d = Math.hypot(act.x, act.y);
		// It has something to hold up over its head, so it stays where it was going.
		if (this.uses && shielded(s)) return act;
		if (due(s, p, !this.uses) < NOTICES) {
			const way = this.#way ?? act, room = (at: { x: number; y: number }) => Math.min(...f.growth.map((e) => (e.asleep ? Infinity : apart(e, at))));
			for (const far of [14, 28, 42, 60, 90]) {
				const [to] = Array.from({ length: 16 }, (_, i) => ({ x: p.x + Math.cos(i * Math.PI / 8) * far, y: p.y + Math.sin(i * Math.PI / 8) * far })).filter((at) => at.x > 12 && at.x < f.width - 12 && at.y > f.top + 2 && at.y < f.bottom - 2 && due(s, at, !this.uses) > far / SPEED.walk + SPARE && room(at) > 24).sort((a, b) => (b.x - a.x) * way.x + (b.y - a.y) * way.y);
				if (to) return { ...act, ...(this.#way = { x: (to.x - p.x) / far, y: (to.y - p.y) / far }) };
			}
			return act;
		}
		this.#way = null;
		// It can't walk into a gap in the floor. It can dash into one, if it isn't looking.
		const ahead = (far: number) => ({ x: p.x + act.x / d * far, y: p.y + act.y / d * far }), gap = (at: { x: number; y: number }) => f.things.some((t) => content.things[t.kind]!.over && beside(t, at, 0));
		if (d && act.dash && this.uses && gap(ahead(SPEED.dash * DASH.lasts))) act = { ...act, dash: false };
		return d && !gap(ahead(16)) && due(s, ahead(16), !this.uses) < NOTICES ? { ...act, x: 0, y: 0, dash: false } : act;
	}
	#want({ run, content }: Shift): Input {
		const above = (e: Growth) => aloft({ content }, e);
		const boots = !!gift({ run, content }, 'boots');
		const f = run.fight!, p = f.player, size = (kind: string) => content.enemies[kind]!.size;
		const trails = !!content.weapons[run.weapon]!.moving?.some((part) => part.do === 'trail');
		// With a trail to lay it keeps moving, but a person would also stand and shoot while there's something in range and room to.
		const range = Math.max(0, ...(content.weapons[run.weapon]!.standing ?? []).map((part) => ('range' in part ? part.range : 0)));
		const jet = content.weapons[run.weapon]!.stop?.find((part) => part.do === 'jet');
		const maul = heavy({ content, run });
		const about = f.growth.filter((e) => !idle({ content }, e)), awake = about.filter((e) => !e.asleep), reach = (e: Growth) => apart(e, p) - size(e.kind) + (e.asleep ? 60 : 0), near = about.filter((e) => !above(e) && !parted({ content, run, fight: f }, p, e)).reduce<Growth | null>((best, e) => (!best || reach(e) < reach(best) ? e : best), null), close = near ? apart(near, p) : 999;
		const act: Input = { x: 0, y: 0 };
		// The middle of what floor there is, in front of any walls. One that goes right to the front edge is in a corner, with the floor beside it.
		const middle = (Math.max(f.top, ...f.things.flatMap((t) => (t.box && !content.things[t.kind]!.over && t.box[3] < f.bottom ? [t.box[3]] : []))) + f.bottom) / 2;
		let x = 0, y = 0;
		// Somewhere she'd do well to stay, and whether she's there. Nothing that walks comes in after her, so she needn't step out of its way.
		// With something heavy that's no use for long, unless a dash from there would get to what everything's coming out of.
		const nests = awake.filter((e) => content.enemies[e.kind]!.rooted && !above(e) && !fed({ fight: f }, e)), gets = (h: { x: number; y: number }) => !maul || !nests.length || nests.some((e) => apart(e, h) < HEAVY.gets);
		const help = helps({ content, run, fight: f }).filter((h) => (h.must ? !(h.early && this.uses) : this.uses && (h.hits || gets(h)))), stay = help.find((h) => h.about), kept = !!stay && apart(stay, p) < 2;
		const flee = (from: { x: number; y: number }, by: number) => { const d = apart(from, p) || 1; x += (p.x - from.x) / d * by; y += (p.y - from.y) / d * by; };
		const sidestep = (o: { x: number; y: number }, vx: number, vy: number, by: number) => { const side = Math.sign((p.x - o.x) * vy - (p.y - o.y) * vx) || 1; x += vy * side * by; y -= vx * side * by; };
		let dropping = false, stands = false, across = false, past: { x: number; y: number } | null = null;
		// Nobody has to get out of the way of anything that's stopped.
		const halts = stills({ content, run, fight: f });
		if (!halts) for (const e of awake) {
			const d = apart(e, p), { behavior: b } = content.enemies[e.kind]!;
			// What's overhead only matters once it has picked a spot, and then she has to be off it.
			if (above(e)) { if (b.do === 'hang' && e.stage === 1 && Math.hypot(e.ax - p.x, e.ay - p.y) < b.reach + 7) { flee({ x: e.ax, y: e.ay }, 160); dropping = true; } continue; }
			// Nor does anything on its way down the stairs, until it's off them.
			if ((kept && !content.enemies[e.kind]!.rooted) || e.rides !== undefined) continue;
			if (d < 60) flee(e, 60 - d);
			if ((b.do === 'lunge' || b.do === 'mend') && e.stage > 0 && d < 130) sidestep(e, e.ax, e.ay, 50);
			if (b.do === 'bash' && e.stage === 1 && d < b.reach + 24) flee(e, 90);
			// Past whatever it's hiding behind, or through the cord.
			if (d < 46 && guarded({ content, run, fight: f }, e, p)) past = e;
			const fed = e.on === undefined ? undefined : f.growth.find((o) => o.id === e.on);
			if (fed) { const line = { x: e.x, y: e.y, tipX: fed.x, tipY: fed.y }; if (nearLine(p, line) < 34) past ??= { x: (e.x + fed.x) / 2, y: (e.y + fed.y) / 2 }; }
		}
		// Off what's marked, the shortest way there is. A sweep that's too close to walk away from is one to dash through.
		// As far up as she can get here, with what's in the way.
		const highest = { x: p.x, y: f.top }, nerve = this.skill >= 1;
		keepOff({ content, fight: f }, highest);
		// What's coming across, the rows it takes up, and how long before it's here. Somebody practiced carries on with what she's doing until she has to go.
		const sweeps: { from: number; to: number; here: number }[] = [], on = (at: number) => sweeps.filter(({ from, to }) => at > from && at < to);
		// With something to hold over its head, it doesn't mind what's coming down on it.
		const under = this.uses && shielded({ content, run, fight: f });
		for (const m of f.boss?.marks ?? []) {
			// It takes a moment to notice.
			if (m.of - m.left < (this.skill >= 1 ? 0.25 : 0.45)) continue;
			// Fire is everywhere but the water, so that's where it goes, a little way in, and stays there.
			if (m.do === 'fire') {
				const pool = f.things.filter((t) => content.things[t.kind]!.wet && !t.fills).flatMap((t) => rim({ ...t, size: t.size - 6 })).sort((a, b) => walk(p, a) - walk(p, b))[0];
				if (pool && fromWater({ content, fight: f }, p) > -4) { const d = apart(pool, p) || 1; x += (pool.x - p.x) / d * 400; y += (pool.y - p.y) / d * 400; dropping = true; }
				continue;
			}
			// The drum's going down its lane, so she gets out of that and then stands still for the brakes.
			if (m.do === 'brakes') {
				const off = p.y - m.y, wide = m.deep + 8;
				if (m.left > 0.3 && m.loose && Math.abs(off) < wide) { y += outOf(f, p, m.y, wide) * 170; dropping = true; }
				else if (m.left > 0 && m.left < 0.3) stands = true;
				continue;
			}
			if (m.do === 'swerves') { if (m.left < 0.3) stands = true; continue; }
			if (m.do === 'crowds') { const off = Math.abs(p.y - m.y); if (off < m.deep + 8) { y -= m.side * 150; dropping = true; } continue; }
			const dx = p.x - m.x, dy = p.y - m.y;
			if (m.do === 'strike') {
				if (under || m.left <= 0 || Math.hypot(dx, dy / FLAT) >= m.reach + 5) continue;
				// There's not much of a deck, so it goes up or down it if there's room that way and no drum coming, and along it if not.
				if (f.boss!.riding) {
					dropping = true;
					const drum = f.boss!.riding.drum === 'rolls' ? drumOf({ content, fight: f }) : undefined, wide = m.reach * FLAT + 6, up = outOf(f, p, m.y, wide), to = m.y + up * wide;
					if (to > f.top + 2 && to < f.bottom && !(drum && Math.min(Math.abs(to - drum.y), Math.abs(p.y - drum.y)) < drum.size + LANE + 4)) y += up * 200;
					else x += (Math.abs(dx) > m.reach / 3 ? Math.sign(dx) : p.x > f.width / 2 ? -1 : 1) * 300;
				}
				else if (!(nerve && m.left > (m.reach + 5 - Math.hypot(dx, dy / FLAT)) / (SPEED.walk * SPEED.deep) + SPARE / 2)) { dropping = true; flee(m, 120); y += (dy < 0 ? -1 : 1) * 60; }
				continue;
			}
			const far = dx * Math.sign(m.speed), past = far <= -10 - (m.long ?? 0);
			if (past && !m.returns) continue;
			sweeps.push({ from: m.y - m.deep / 2 - 4, to: m.y + m.deep / 2 + 4, here: past ? Infinity : Math.max(0, m.left) + Math.max(0, far) / Math.abs(m.speed) });
			if (Math.abs(dy) < m.deep / 2 + 4 && m.left <= 0 && !m.long && Math.abs(dx) < 34) across = true;
		}
		const down = (from: number, to: number) => Math.abs(to - from) / (SPEED.walk * SPEED.deep) + SPARE / 2;
		if (on(p.y).length) {
			const [clear = middle] = sweeps.flatMap(({ from, to }) => [from, to]).filter((at) => at > highest.y && at < f.bottom - 3 && !on(at).length).sort((a, b) => Math.abs(a - p.y) - Math.abs(b - p.y));
			if (!nerve || Math.min(...on(p.y).map(({ here }) => here)) < down(p.y, clear)) { dropping = true; y += Math.sign(clear - p.y) * 160; }
		}
		if (!halts) for (const o of f.spits) if (apart(o, p) < 40) sidestep(o, o.vx, o.vy, 0.9);
		for (const spark of f.sparks) if (apart(spark, p) < 34) flee(spark, 60);
		if (!boots) for (const t of f.things) if (sparks(t) && inside(t, p)) flee(t, 120);
		// With something about that makes water live, she stays out of it.
		if (!boots && body(f)) for (const t of f.things) if (content.things[t.kind]!.wet && inside(t, p)) y += (p.y < t.y ? -1 : 1) * 45;
		for (const w of f.wires) if (Math.abs(p.x - w.tipX) < 34) { x += (p.x >= w.tipX ? 1 : -1) * 60; }
		const threat = (!boots && f.things.some((t) => sparks(t) && inside(t, p))) || f.wires.some((w) => Math.abs(p.x - w.tipX) < 20) || dropping;
		if (this.skill >= 1 && run.health < run.full) { const heart = f.hearts.filter((h) => apart(h, p) < 110).sort((a, b) => apart(a, p) - apart(b, p))[0]; if (heart) { const d = apart(heart, p) || 1; x += (heart.x - p.x) / d * 26; y += (heart.y - p.y) / d * 26; } }
		x += (middleOf(f) - p.x) * 0.12;
		y += (middle - p.y) * 0.4;
		if (stay) { x += clamp(stay.x - p.x, -40, 40) * 6; y += clamp(stay.y - p.y, -40, 40) * 6; }
		// Whatever's holding the doors gets shot first, from out in the car.
		const held = f.growth.find((e) => holding(f, e));
		if (held) { x += clamp(held.x - p.x, -40, 40) * 0.6; y += clamp(held.y + 50 - p.y, -30, 30) * 0.6; }
		// A screen's worth a dash when growth is feeding from it, or there are two close enough to stun.
		const lit = f.things.flatMap((t) => { const { flashes } = content.things[t.kind]!, close = flashes && t.spent <= 0 ? awake.filter((e) => !above(e) && apart(e, t) < flashes.reach).length : 0; return close > 1 || (flashes && t.fed) ? [t] : []; }).filter((t) => apart(t, p) < 90).sort((a, b) => apart(a, p) - apart(b, p))[0], charge = lit && this.skill > 0 && p.dashing <= 0 && dashes({ run, content, fight: f }) > 0 ? lit : null;
		if (charge) { x += clamp(charge.x - p.x, -40, 40) * 0.9; if (Math.abs(charge.x - p.x) < 40) y += (charge.y - p.y) * 0.5; }
		const danger = Math.hypot(x, y);
		if (stands || (f.braking > 0 && f.braking < 0.3) || soon({ content, run, fight: f }, p).some(({ left, still }) => still && left > 0 && left < 0.3)) return act;
		const roomy = f.kind === 'station' || f.kind === 'beyond';
		if (roomy) {
			const nest = awake.filter((e) => content.enemies[e.kind]!.rooted && !above(e) && !fed({ fight: f }, e)).sort((a, b) => apart(a, p) - apart(b, p))[0];
			if (nest && !stay && apart(nest, p) > (trails ? 34 : maul ? HEAVY.off : jet ? jet.range * 0.6 : 110)) { x += (nest.x - p.x) * 0.5; y += (nest.y - p.y) * 0.5; }
		}
		if (f.kind === 'tunnel') {
			act.x = run.direction ? 0.5 : -0.5;
			const asleep = f.growth.find((e) => e.asleep && apart(e, p) < 60);
			const wall = f.things.find((t) => content.things[t.kind]!.solid && Math.abs(t.y - p.y) < t.size + 8 && (t.x - p.x) * act.x > 0 && Math.abs(t.x - p.x) < t.size + 24);
			if (wall) act.y = p.y >= wall.y ? 1 : -1;
			else if (asleep) act.y = (p.y > asleep.y ? 1 : -1) * 0.5;
			if (awake.some((e) => apart(e, p) < 90) && p.still < 0.8 && p.charge > 0.5) return { x: 0, y: 0 };
			// Nobody dances with the same one all night. She walks on past it.
			if (f.time > PATIENCE || !awake.some((e) => apart(e, p) < 70)) return act;
		}
		// Doors that are thrown open get one of them locked before anything else, which only takes standing by it.
		const locking = !f.key && carries({ content, run, fight: f }), open = f.rush && locking ? locks(f)?.now.ways.toSorted((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0] : undefined;
		if (open && !threat) {
			if (byWay({ fight: f }) && close > 18) return act;
			const to = { x: open.x + Math.sign(f.width / 2 - open.x) * 34, y: f.top + 26 }, d = apart(to, p) || 1;
			x += (to.x - p.x) / d * 70;
			y += (to.y - p.y) / d * 70;
		}
		// So does one end of a packed car.
		const [end] = locking && ends(f) ? both(f).toSorted((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x)) : [];
		if (end && !threat) { const to = { x: Math.abs(end.x - 36), y: doorway(f) }, d = apart(to, p) || 1; x += (to.x - p.x) / d * 70; y += (to.y - p.y) / d * 70; }
		// Standing still is what gets it to come down.
		if (!threat && danger < 40 && !help.length && f.growth.length && f.growth.every(above) && !f.coming.length) return act;
		if (random(this.#chance) < this.skill) {
			const ready = p.dashing <= 0 && dashes({ run, content, fight: f }) > 0;
			const leap = ready && !threat ? help.find((h) => h.dash) : undefined;
			// So does pulling one down, or getting something back.
			const hung = ready && !threat && gift({ run, content }, 'hooks') ? f.growth.find((e) => hookable({ content, run, fight: f }, e)) : undefined;
			if (hung) { const d = apart(hung, p) || 1; return { x: (hung.x - p.x) / d, y: (hung.y - p.y) / d, dash: true }; }
			if (leap) { const d = apart(leap, p) || 1; return { x: (leap.x - p.x) / d, y: (leap.y - p.y) / d, dash: true }; }
			// With something heavy, a dash is how it hits anything.
			const hits = maul && ready && !help.some((h) => h.must) && !threat && !p.heft && !f.boss?.riding && p.charge >= HEAVY.charge ? best({ content, run, fight: f }, maul, boots, this.uses, (at) => due({ content, run, fight: f }, at) < HEAVY.until) : null;
			if (hits && hits.does >= Math.min(HEAVY.does, near?.health ?? 0)) return { x: hits.x, y: hits.y, dash: true };
			act.dash = ((close < 22 && !kept && !halts) || across) && ready;
			if (charge && !threat && Math.abs(charge.x - p.x) < 16 && p.y - f.top < 46) return { x: (charge.x - p.x) / 46, y: -1, dash: true };
			// Bait that's drawn a few of them in is worth a dash, if that's what sets it off.
			const { bait } = f;
			if (bait && ready && !threat && gift({ run, content }, 'fuse') && apart(bait, p) < 40 && awake.filter((e) => apart(e, bait) < 40).length > 1) { const d = apart(bait, p) || 1; return { x: (bait.x - p.x) / d, y: (bait.y - p.y) / d, dash: true }; }
			if (past && ready && !threat) { const d = apart(past, p) || 1; return { x: (past.x - p.x) / d, y: (past.y - p.y) / d, dash: true }; }
			act.special = close < 70 && p.specialWait <= 0;
			act.bait = (f.growth.length > 4 || !!body(f)) && p.baitWait <= 0;
		}
		// Where the room says she'd do well to stand, if it can still get there and nothing's in its way. It shoots from there until it's time.
		const spot = !threat && (halts || close > 20) ? help.find((h) => !h.about && !h.dash && apart(h, p) / SPEED.walk < h.left) : undefined;
		const over = spot && heads({ content, run, fight: f }, spot);
		if (over) return { ...act, ...over, dash: p.dashing <= 0 && dashes({ content, run, fight: f }) > 0 };
		if (spot && this.#pushed <= 10 && this.#aside <= 0) {
			// If something would be here before she's over its track, she lets it go by first.
			if (spot.charged && apart(spot, p) < (spot.wide ?? 8)) return { ...act, x: Math.floor(this.#steps / 15) % 2 ? 1 : -1 };
			const d = apart(spot, p), waits = this.skill >= 1 && sweeps.some(({ from, to, here }) => !on(p.y).length && Math.min(p.y, spot.y) < to && Math.max(p.y, spot.y) > from && here < down(p.y, p.y < spot.y ? Math.max(to, spot.y) : Math.min(from, spot.y)));
			// With a trail to lay it can't do that standing still, so it carries on as long as it's near enough.
			if (d < (spot.close ?? 8) || !trails || d > (spot.wide ?? 0)) return d < (spot.close ?? 8) ? act : { ...act, x: (spot.x - p.x) / d, y: waits ? 0 : (spot.y - p.y) / d };
		}
		// Pushing at something solid gets it nowhere, so it steps back and out into the open, and tries the other side if that's no better.
		if (this.#pushed > 10) {
			const at = f.things.filter((t) => content.things[t.kind]!.solid).map((t) => edge(t, p)).sort((a, b) => apart(a, p) - apart(b, p))[0];
			this.#side = this.#aside > 0 ? -this.#side : at && p.x < at.x ? -1 : 1;
			this.#aside = 14;
			this.#pushed = 0;
		}
		if (this.#aside-- > 0 && !threat) return { ...act, x: this.#side * 0.5, y: Math.sign(middle - p.y) * 0.85 };
		// In a station there's room to stand and pick things off. On a train the trail does more, as it burns what's spat at her.
		const still = roomy;
		const caught = trails ? f.growth.filter((e) => p.trail.some((t) => apart(t, e) < 12 + size(e.kind))).length : 0;
		const stop = trails ? (caught >= (p.charge > 0.8 ? 1 : 2) && p.charge > 0.4 && close > 15) || (still && close > 40 && close < range && danger < 40) : p.charge > 0.85 && close > 28 && close < 190;
		// Water's best once there's a good head of it, and better still when what it's aimed at has something behind it. Then it stands there until that's gone, or something else gets to it.
		if (jet && !threat && near) {
			const has = pressure(p), others = awake.some((e) => e.id !== p.jet?.on && !above(e) && apart(e, p) < 26 && !content.enemies[e.kind]!.rooted), there = reaches({ content, run, fight: f }, p, Math.atan2(near.y - p.y, near.x - p.x), jet.range) + size(near.kind) + 4 > close, aims = close < jet.range * 0.85 && !others && there;
			if (aims && (p.still > 0 ? has > 0.04 : has >= (this.skill >= 1 && backed({ content, run, fight: f }, p, near) ? 0.45 : 0.85))) return { ...act, x: 0, y: 0 };
		}
		else if (maul && !threat && (p.heft || dashes({ run, content, fight: f }) < 1) && stops({ content, run, fight: f }, maul, HEAVY.charge, this.uses, near ? { x: near.x, y: near.y, size: size(near.kind) } : null)) return { ...act, x: 0, y: 0 };
		else if (!jet && !maul && !threat && (stop || (p.still > 0 && p.still < (!trails ? 0.55 : still && close < range ? 1.3 : 0.12) && close > 24 && danger < 70))) return { ...act, x: 0, y: 0 };
		this.#turn += 0.05;
		const d = Math.hypot(x, y) || 1;
		x /= d; y /= d;
		// It goes after growth to lay its trail around it, but not out of somewhere the room says to stay.
		const leaves = this.uses && !stay && !!near && helps({ content, run, fight: { ...f, player: { ...p, x: near.x, y: near.y } } }).some((h) => h.about);
		if ((trails || (maul && p.charge >= HEAVY.charge && !help.some((h) => h.must))) && near && close > 60 && !threat && !leaves) { x = (near.x - p.x) / close; y = (near.y - p.y) / close; }
		else if (danger < 25) { x += Math.cos(this.#turn); y += Math.sin(this.#turn); }
		const m = Math.hypot(x, y) || 1;
		return { ...act, x: x / m, y: y / m };
	}
}

/** Presses the button that locks one end of a packed car, if it's in reach and the padlock isn't on anything. One for something the room does, it presses if it uses what a room gives it and that'd do any good, or if there's no other way. */
export function buttons(shift: Shift, { uses }: Bot): void {
	const { run, content } = shift, { fight } = run, does = shift.near?.does;
	if (does === 'lock' && !fight!.key && ends(fight!)) shift.lock();
	if (does !== 'press') return;
	if (presses({ run, content, fight: fight! }, uses)) shift.press();
}

export interface Result { /** Whether it lit the station it was sent to, and whether it then got home. */ won: boolean; home: boolean; stuck: boolean; stops: number; health: number; seconds: number; hurtBy: Record<string, number> }

/** Whether she's on the platform of a station whose nests are in a room off it, or in one of its rooms with the lights on or none to put on. Whatever there is to fight in there, she's also got somewhere to go. */
const aside = ({ run: { fight }, content }: Shift): boolean => (fight!.kind === 'beyond' && fight!.lights !== 'off' && !fight!.rush) || (fight!.kind === 'station' && !fight!.nests && !fight!.over && !!content.rooms[fight!.room]!.uses?.some((u) => u.does === 'down'));
/** Plays a shift: out to one station to light it, and home again if `back` is set. If it's lit already, that's only a ride there and back. `service` is the train out, which decides what there is to find on it. */
export function play(shift: Shift, target: number, bot: Bot, seconds = 120, load = 'busy', onFoot = false, back = false, pick: (offers: string[]) => string = ([first]) => first!, service?: string): Result {
	const { run } = shift, explorer = new Explorer(bot);
	// On a line that doesn't stop at home she sets off from where she changed for it. If it forks, it's a train for the end she's going to.
	const { stations, runs } = trackOf(run), to = stations[target]!, from = stations.includes(run.home) ? run.home : shift.here, out = target > stations.indexOf(from) ? 1 : 0, lit = run.lit.includes(to), way = runs.find((all) => all.includes(to))!;
	const train = (direction: 0 | 1): Boarding => ({ trip: `bot-${run.seed}-${direction}`, service: (direction === out && service) || `bot-${run.seed}-${direction}`, direction, to: way.at(direction ? -1 : 0)!, load, cars: [] });
	let steps = 0;
	for (; steps < 60 * 60 * 20 && run.phase !== 'over'; steps++) {
		const done = lit ? run.been.includes(to) : run.cleared.includes(to), direction = done ? (1 - out) as 0 | 1 : out;
		if (done && !back) break;
		if (run.phase === 'choose') shift.choose(pick(run.offers));
		else if (run.phase === 'boarding') shift.board(train(direction), seconds);
		else if (run.phase === 'fork') { if (shift.here === to || (done && shift.here === from)) shift.getOff(); else { const { steps } = shift; shift.ride(seconds, steps[(run.seed + run.stops) % steps.length]?.at); } }
		else if (aside(shift)) { const { use, ...input } = explorer.input(shift); if (use) press(shift); else shift.step(input); }
		else { buttons(shift, bot); shift.step(!atPlatform(run.fight!) ? bot.input(shift) : onFoot ? { x: direction ? 1 : -1, y: run.fight!.player.y < run.fight!.bottom - 8 ? 1 : 0, tunnels: { down: true, up: true } } : bot.board(shift, !!direction)); }
	}
	const won = run.cleared.includes(to);
	return { won, home: run.end === 'home', stuck: run.phase !== 'over' && !(won && !back), stops: run.stops, health: run.health, seconds: steps / 60, hurtBy: run.log.hurtBy };
}
