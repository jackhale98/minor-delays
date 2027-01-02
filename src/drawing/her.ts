import { note, type Notes } from '../art/grids.ts';
import { dashes, safe } from '../rules/fight.ts';
import { head, heavy, lands, STOP, stopsAt, worthIt } from '../rules/heft.ts';
import { gift, SETTLES } from '../rules/hits.ts';
import { pressure, spraying } from '../rules/hose.ts';
import type { Fight, Run, ThingHere } from '../rules/state.ts';
import { bogged, wading } from './beyond.ts';
import { fallsShort, jetOf } from './hose.ts';
import { block, oval } from './paint.ts';
import type { Steps } from './parts.ts';
import type { Picture } from './picture.ts';
import { pose, type Pose, STEPS, STRIDE } from './pose.ts';
import { glow, type Look } from './sprites.ts';
import { climbing, leftward, shines } from './stairs.ts';
import { tall } from './things.ts';
import { NOSE, spurts, type Washer } from './washer.ts';
import type { Water } from './water.ts';

export const PERSON = 'track-walker';
/** How far out the ring round her feet is that says how far something heavy's wound up. It's wider than a mark of where something's about to land on her, so both can be seen. */
const AROUND = { across: 19, deep: 10, dots: 16 };
/** How much higher she is for each row she goes up the picture, on steps that go straight up it. */
const CLIMBS = 0.65;
/** How far down her boots go in a soft floor. */
const BOOTS = 5;
/** The mark over her head, the way it's drawn in comics. */
const CROSS = [[0, 2, 3, 1], [2, 0, 1, 3], [5, 2, 3, 1], [5, 0, 1, 3], [0, 5, 3, 1], [2, 5, 1, 3], [5, 5, 3, 1], [5, 5, 1, 3]] as const;
/** The ring at her feet while whatever hurt her is about to be sorry. */
const SORE = { on: '#ff5a4d', off: '#b3322c' };

/** Her, what she's holding, what she pulls along behind her, and what the floor round her says about it. */
export class Her {
	constructor(private readonly pic: Picture, private readonly water: Water) {}

	/** The tip of the tool, in the room. Standing, firing brings it up, whatever frame she was in a moment ago. Walking, it stays where it is. */
	tip(run: Run, fight: Fight): { x: number; y: number } | null {
		const p = fight.player, short = this.#short(run, fight), how = pose(this.pic.who, fight, short), at = this.pic.sprites.tip(PERSON, run.weapon, p.still > 0 ? { ...how, frames: ['fire1', ...how.frames], left: short === null ? p.face < 0 : how.left } : how);
		return at && { x: p.x + at.x, y: p.y + at.y };
	}
	/** Which way her water's falling short of the boss, if it is. */
	#short(run: Run, fight: Fight): number | null { return fallsShort({ content: this.pic.content, run, fight }); }
	pose(run: Run, fight: Fight): Pose {
		const how = pose(this.pic.who, fight, this.#short(run, fight));
		if (this.pic.holds) return { ...how, frames: ['found', 'stand1'], left: fight.player.face < 0, flash: false };
		// With nothing else to do she looks at what's on the wall.
		return how.frames[0]!.startsWith('stand') && this.pic.parts.reads({ content: this.pic.content, run, fight }) !== null ? { ...how, frames: ['reads', ...how.frames] } : how;
	}
	/** What she's on her way over, if it stands up off the floor. Right up against it she's still on the floor. */
	upon(fight: Fight): ThingHere | undefined { const { x, y } = fight.player; return fight.things.find((t) => t.box && this.pic.content.things[t.kind]!.over && !this.pic.art.things[t.kind]!.notes.laid && x > t.box[0] && x < t.box[2] && y > t.box[1] && y < t.box[3]); }
	#steps(fight: Fight): Steps | null { return this.pic.parts.steps({ content: this.pic.content, fight }); }
	you(run: Run, fight: Fight, edge?: Look): void {
		// A weapon she's just found is up over her head, so it isn't in her other hand too.
		const p = fight.player, how = this.pose(run, fight), hurt = this.pic.holds ? 9 : this.pic.who.hurt, has = this.pic.holds === run.weapon ? '' : run.weapon;
		const on = this.#steps(fight);
		if (on) { if (edge || on.much <= 0) return; const { g } = this.pic; g.globalAlpha = on.much; this.pic.put(this.pic.sprites.person(PERSON, has, { ...how, frames: [`walk${1 + Math.floor(Math.abs(on.up) / 2) % STEPS}`, 'walk1'], flash: false }, 'plain'), p.x, p.y - on.up); g.globalAlpha = 1; return; }
		if (edge) return this.pic.put(this.pic.sprites.person(PERSON, run.weapon, how, edge), p.x, p.y);
		if (hurt > 0.3 && p.safe > 0 && hurt < 1.1 && !fight.over && this.pic.blink(16)) return;
		// Going up steps, she comes up out of it.
		const wet = this.water.deep(fight, p), up = (wet?.up ?? 7) - (fight.steps ? Math.max(0, fight.steps.path[1]![1] - p.y) * CLIMBS : 0), deep = up > 0 ? wet : null, over = this.upon(fight), her = () => this.pic.put(this.pic.sprites.person(PERSON, has, how, hurt < 0.07 && !this.pic.calm ? 'white' : 'plain'), p.x, over ? Math.min(p.y, over.y - tall(this.pic, over) + 6) : p.y);
		if (over) return her();
		if (deep) return wading(this.pic.g, p.x, p.y, up, 14, deep.letters, this.pic.art.palette, fight.time, this.pic.calm, her);
		const down = this.pic.parts.sunk({ content: this.pic.content, fight }, p) * BOOTS;
		if (down >= 1) return bogged(this.pic.g, p.x, p.y, down, 12, this.pic.art.palette, her);
		this.pic.shadow(p.x, p.y - 1, 14);
		her();
	}
	/** She holds up what she's found, and everything else goes dark. */
	found(run: Run, fight: Fight, tool: string, cx: number, cy: number): void {
		const { g } = this.pic, p = fight.player, how = this.pose(run, fight), at = this.pic.sprites.holds(PERSON, how), { notes, frames } = this.pic.art.things[tool]!, tall = frames.whole!.rows.length, x = p.x + at.x, y = p.y + at.y;
		g.globalAlpha = 0.62;
		block(g, '#04161b', cx, cy, this.pic.view.columns, this.pic.view.rows);
		g.globalCompositeOperation = 'lighter';
		for (const r of [26, 46]) g.drawImage(glow(this.pic.art.palette.a!, r), Math.round(x) - r, Math.round(y - tall / 2) - r);
		g.globalCompositeOperation = 'source-over';
		g.globalAlpha = 1;
		this.pic.put(this.pic.sprites.still('things', tool, 'whole', how.left), x, y + 1 - note(notes, 'foot', 0));
		this.you(run, fight);
	}
	/** The ring at her feet, and where something heavy would come down. */
	rings(run: Run, fight: Fight): void {
		const { g } = this.pic, { palette } = this.pic.art, p = fight.player;
		if (this.#steps(fight)) return;
		this.#heavy(run, fight);
		// It's red while she's angry, and fills again as she stands if that's worth something.
		const stood = p.still > 0 && gift({ run, content: this.pic.content }, 'settle') ? Math.min(1, p.still / SETTLES) : 0, has = pressure(p), water = !!jetOf({ content: this.pic.content, run }), weighs = !!heavy({ content: this.pic.content, run });
		// How far something heavy's wound up is how big it'll be when she stops, so it has to be plain on any floor.
		if (weighs && !fight.over && !safe(fight)) for (let i = 0, n = AROUND.dots; i < n; i++) {
			const a = -Math.PI / 2 + i / n * Math.PI * 2;
			if (i < Math.round((stood || has) * n)) block(g, palette.k!, Math.round(p.x + Math.cos(a) * AROUND.across) - 2, Math.round(p.y + Math.sin(a) * AROUND.deep) - 1, 5, 4);
		}
		if (!fight.over && !safe(fight)) for (let i = 0, n = weighs ? AROUND.dots : 16; i < n; i++) {
			const a = -Math.PI / 2 + i / n * Math.PI * 2, on = i < Math.round((stood || has) * n), sore = p.sore > 0 && (p.sore > 1 || this.pic.blink(8)), { across, deep } = weighs ? AROUND : { across: 12, deep: 6 };
			g.globalAlpha = on || sore ? 1 : 0.35;
			block(g, sore ? (on ? SORE.on : SORE.off) : on ? weighs && has >= 1 ? '#ffffff' : palette[stood ? 'w' : has >= 1 ? 'l' : water ? 'T' : 'y']! : '#04161b', Math.round(p.x + Math.cos(a) * across) - (weighs ? 1 : 0), Math.round(p.y + Math.sin(a) * deep), weighs ? 3 : 2, weighs ? 2 : 1);
			g.globalAlpha = 1;
		}
		// Something going round it says the next release is a hard one.
		if (p.primed && !fight.over) for (let i = 0; i < 4; i++) for (const back of [0, 1, 2]) {
			const a = (this.pic.calm ? 0 : fight.time * 5) + i * Math.PI / 2 - back * 0.22;
			block(g, back === 0 ? '#ffffff' : palette.T!, Math.round(p.x + Math.cos(a) * 18) - 1, Math.round(p.y + Math.sin(a) * 9), back === 2 ? 1 : 2, back === 2 ? 1 : 2);
		}
	}

	/**
	 * Where something heavy would come down. If she stopped, that's an oval as wide as it'd reach, so it grows as she winds up, and it's filled in once there's something it'd land on. If she dashed, it's
	 * four thin corners, and only when there's something there to land on.
	 */
	#heavy(run: Run, fight: Fight): void {
		const s = { content: this.pic.content, run, fight }, part = heavy(s), p = fight.player, up = !!p.heft?.stop && p.heft.falls > 0, g = this.pic.g, { palette } = this.pic.art;
		if (!part || fight.over || safe(fight) || p.thrown > 0 || (p.heft && !up)) return;
		if (up || (p.wound && p.charge >= STOP.least)) {
			const { x, y, reach, to } = stopsAt(s, part, p.charge, up ? p.heft!.falls : STOP.waits + STOP.raises), deep = reach * 0.55, color = p.charge >= 1 ? '#ffffff' : palette.y!, n = Math.round(reach * 3);
			g.globalAlpha = to ? 0.34 : 0.12;
			oval(g, color, x, y, reach, deep);
			g.globalAlpha = 1;
			// A dark edge all the way round, or it'd be lost on sand.
			for (const [c, edge] of [[palette.k!, 1], [color, 0]] as const) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; block(g, c, Math.round(x + Math.cos(a) * reach) - 1 - edge, Math.round(y + Math.sin(a) * deep) - edge, 2 + 2 * edge, 1 + 2 * edge); }
		}
		if (up || dashes(s) < 1 || !worthIt(s, part)) return;
		const { x, y } = lands(s, part), wide = head(s, part) + 4, deep = Math.round(wide * 0.6);
		g.globalAlpha = 0.6;
		for (const [color, edge] of [[palette.k!, 1], [palette.s!, 0]] as const) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
			block(g, color, Math.round(x + sx * wide) - (sx > 0 ? 3 : 0) - edge, Math.round(y + sy * deep) - edge, 4 + 2 * edge, 1 + 2 * edge);
			block(g, color, Math.round(x + sx * wide) - edge, Math.round(y + sy * deep) - (sy > 0 ? 1 : 0) - edge, 1 + 2 * edge, 2 + 2 * edge);
		}
		g.globalAlpha = 1;
	}
	/** Whether there's anything flat on the floor that says to get out of the way, near enough to the pressure washer for that to cover it up. A part's are anywhere. */
	warned(fight: Fight): boolean {
		const at = this.pic.hose.washer?.at, near = (x: number, y: number, reach = 0) => Math.abs(x - at!.x) < reach + 16 && Math.abs(y - at!.y) < reach + 18;
		return !!at && (!!fight.boss?.marks.length || this.pic.parts.marks({ fight }) || fight.sparks.some((s) => near(s.x, s.y, 18)) || fight.coming.some((m) => near(m.x, m.y, 8)) || fight.things.some((t) => t.shorts !== undefined && near(t.x, t.y, t.size)) || fight.growth.some((e) => { const b = this.pic.content.enemies[e.kind]!.behavior; return e.stage === 1 && (b.do === 'mend' || (b.do === 'hang' && near(e.ax, e.ay, b.reach))); }));
	}
	/** The pressure washer and the hose to it, and how far down the room they are. It's behind any growth it's in the way of, and anything she could pick up. */
	rolling(run: Run, fight: Fight): [number, () => void][] {
		const { washer } = this.pic.hose;
		if (!washer?.at || this.pic.climbs !== null || this.pic.holds) return [];
		const { bait } = fight, deep = washer.depth([...fight.growth.map((e) => this.pic.growing.place(e)), ...[...fight.hearts, ...(bait ? [bait] : [])].map(({ x, y }) => ({ x, y, depth: y }))]);
		return [[Math.min(deep, fight.player.y) - 0.1, () => this.pic.hose.draw({ content: this.pic.content, run, fight }, this.pic.sprites.grip(PERSON, this.pose(run, fight)))], [deep, () => this.#washer(fight, washer)]];
	}
	/** The washer itself, with the water jumping out of it when there's as much as it'll hold. */
	#washer(fight: Fight, washer: Washer): void {
		const { x, y } = washer.at!, { way, left, up } = washer, has = pressure(fight.player), full = has >= 0.995, on = spraying(fight) || this.pic.hose.short, shudders = !this.pic.calm && (full || on) && Math.floor(fight.time * (on ? 26 : 16)) % 2 === 0, s = this.pic.sprites.washer(way, has, washer.turn, shudders, left), deep = this.water.deep(fight, { x, y }), it = () => this.pic.put(s, x, y - up);
		if (deep) return wading(this.pic.g, x, y, deep.up ?? 6, 22, deep.letters, this.pic.art.palette, fight.time, this.pic.calm, it);
		this.pic.shadow(x, y - 1, way === 'side' ? 21 : 16);
		it();
		if (!full) return;
		const { rows, notes } = this.pic.art.tools.washer!.frames[way]!, leaks = notes.leaks!.map(Number);
		for (let i = 0; i < leaks.length; i += 2) { const col = leaks[i]! - rows[0]!.length / 2; spurts(this.pic.g, this.pic.art.palette, Math.round(x + (left ? -col : col)), y - up - rows.length + leaks[i + 1]!, fight.time, this.pic.calm); }
	}
	/** The light down the stairs, and her on her way up them, with the rail on this side in front of her. */
	upstairs(run: Run, fight: Fight, t: ThingHere, drawing: string): void {
		const { notes } = this.pic.art.things[drawing]!, p = fight.player;
		if (notes.street) shines(this.pic.g, this.pic.art.palette, t, notes, this.pic.sky, this.pic.camera, this.pic.view.columns);
		// There can be stairs at both ends, and she's only on the ones she's by.
		const far = (o: ThingHere) => Math.hypot(o.x - p.x, o.y - p.y), climbs = (o: ThingHere) => !!this.pic.art.things[this.pic.dressed?.layout.looks?.[o.kind] ?? o.kind]!.notes.climbs;
		if (this.pic.climbs === null || fight.things.some((o) => o !== t && climbs(o) && far(o) < far(t))) return;
		const { x, y, walked } = climbing(t, notes, p, this.pic.climbs), left = leftward(notes);
		this.#hauls(t, notes, fight, { x, y, walked }, left);
		this.pic.put(this.pic.sprites.person(PERSON, run.weapon, { ...this.pose(run, fight), frames: [`walk${1 + Math.floor(walked / STRIDE) % STEPS}`, 'walk1'], left, flash: false }, 'plain'), x, y);
		this.pic.put(this.pic.sprites.still('things', drawing, 'rail'), t.x, t.y);
	}
	/** The pressure washer comes up the stairs after her, bumping on every step. */
	#hauls(t: ThingHere, notes: Notes, { player: p }: Fight, { x, y, walked }: { x: number; y: number; walked: number }, left: boolean): void {
		const from = this.pic.hose.washer?.at, long = 34, part = Math.min(1, walked / long);
		if (!from) return;
		const at = walked > long ? climbing(t, notes, p, this.pic.climbs! * (walked - long) / walked) : { x: from.x + (p.x - from.x) * part, y: from.y + (p.y - from.y) * part }, bump = !this.pic.calm && Math.floor(walked / 5) % 2 ? 1 : 0, has = pressure(p), way = left ? -1 : 1;
		this.pic.hose.taut({ x: x - 8 * way, y: y - 8 }, { x: at.x + NOSE.side * way, y: at.y - 5 - bump }, has);
		this.pic.put(this.pic.sprites.washer('side', has, (1 + Math.floor(walked / 4) % 2) as 1 | 2, false, left), at.x, at.y - bump);
	}
	/** She's angry, over whatever's standing round her. */
	angry(fight: Fight): void {
		const { g } = this.pic;
		const { player: p } = fight;
		if (p.sore > 0 && !fight.over && !this.#steps(fight) && (p.sore > 1 || this.pic.blink(8))) for (const [x, y, w, h] of CROSS) block(g, SORE.on, Math.round(p.x) + 4 + x, Math.round(p.y) - 33 + y, w, h);
	}
}
