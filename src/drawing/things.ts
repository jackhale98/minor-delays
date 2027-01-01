import type { Art } from '../art/check.ts';
import { note } from '../art/grids.ts';
import type { Lamp } from '../art/places.ts';
import { tucked } from '../rules/beyond.ts';
import { stands, upNow } from '../rules/builds.ts';
import { hung } from '../rules/cabinet.ts';
import { unlockable } from '../rules/home.ts';
import { stationLamps } from '../rules/lamps.ts';
import type { Fight, Run, ThingHere } from '../rules/state.ts';
import { RATTLE } from '../rules/surroundings.ts';
import { trackOf } from '../rules/track.ts';
import { filledAt, wading } from './beyond.ts';
import type { Her } from './her.ts';
import { block, stamp } from './paint.ts';
import type { Picture } from './picture.ts';
import { flashes, frameOf, selling } from './pose.ts';
import type { Sprite } from './sprites.ts';
import type { Water } from './water.ts';
import { quiet } from './ways.ts';

/** A thing drawn more than one way has a "ways" note that lists them, and where it stands decides which it is. One that rolls has a "turns" note: how many drawings there are to once round, and how far it goes for each. */
export function way(art: Art, drawing: string, t: ThingHere): string { const { ways, turns } = art.things[drawing]!.notes, [many, each] = (turns ?? []).map(Number); if (many) return `turn${1 + Math.floor(t.x / each!) % many}`; return ways ? String(ways[(Math.round(t.x) * 7 + Math.round(t.y) * 3) % ways.length]) : 'whole'; }
/** How high something is, up to the first row that's wide enough to stand on. A "top" note says where that is when it's covered in plants. */
export function tall(pic: Picture, t: ThingHere): number {
	if (pic.tools.has(t.kind)) return note(pic.art.tools.case!.notes, 'top', 0);
	const { notes, frames } = pic.art.things[t.kind]!, { rows } = frames[way(pic.art, t.kind, t)] ?? Object.values(frames)[0]!, first = rows.findIndex((r) => r.replaceAll('.', '').length > r.length * 0.4);
	return note(notes, 'top', rows.length - first - note(notes, 'foot', 0));
}

/** What stands, lies or hangs in a room. */
export class Things {
	constructor(private readonly pic: Picture, private readonly water: Water, private readonly her: Her, /** Outlines whoever's behind one. */ private readonly behind: (run: Run, fight: Fight, t: { x: number; y: number }, s: Pick<Sprite, 'image' | 'x' | 'y'>, hides: number, thin?: number) => void) {}

	/** What's there for show, as if it were in the rules. A chalk mark goes once what it's for is there. */
	stands(run: Run): ThingHere[] {
		const { part = 0, width } = this.pic.content.rooms[run.fight!.room]!, show = (kind: string, x: number, y: number): ThingHere => ({ id: 0, kind, x: x - part, y, size: this.pic.content.things[kind]?.size ?? 8, health: null, left: null, live: null, spent: 0 });
		const rest = this.pic.shut?.open ? this.pic.whole!.things.filter((t) => t.thing && (t.x < part || t.x > part + width) && (!t.has || run.has.includes(t.has)) && stands(t, upNow(run))) : [];
		return [...(this.pic.dressed?.layout.stands ?? []).filter(({ until = [] }) => ![until].flat().some((id) => run.has.includes(id))).map(({ draw, x, y }) => show(draw, x, y)), ...rest.map((t) => show(t.thing!, t.x, t.y))];
	}
	/** One lamp for each station on the line, in its order, lit for each one that is. A tag hangs under it while there's still something to find there. When she's thrown the switch at home, its own is out. */
	#board(run: Run, [left, top, wide]: number[], x: number, y: number): void {
		const { sheet } = this.pic.art.home, { stations } = trackOf(run), all = stations.length, few = all <= 13, pitch = few ? 5 : 3, across = all > 22 ? Math.ceil(all / 2) : all;
		const from = x + left! + Math.floor((wide! - across * pitch + (few ? 1 : 0)) / 2), down = y + top!;
		if (!few) block(this.pic.g, '#04161b', from - 1, all > 22 ? down - 1 : down, across * pitch + 1, all > 22 ? 7 : 4);
		const draw = (name: string, i: number, under = 0) => sheet[`booth-lamp-${name}${few ? '' : '-small'}`]!.rows.forEach((row, j) => [...row].forEach((c, k) => { if (c !== '.') block(this.pic.g, this.pic.art.palette[c]!, from + (i % across) * pitch + k, down + (few ? 0 : all > 22 ? Math.floor(i / across) * 3 : 1) + under + j, 1, 1); }));
		for (const [i, { lit, tool, keep }] of stationLamps(this.pic.content, run, stations, this.pic.fight!.kind === 'home').entries()) {
			draw(lit ? 'on' : 'off', i);
			if (tool || keep) draw(tool && keep ? 'tag-both' : tool ? 'tag-tool' : 'tag', i, few ? 4 : 2);
		}
	}
	/** Whether a lamp reaches something that's fixed in place. */
	#under(lamps: Lamp[], t: { x: number; y: number }): boolean { return lamps.some((l) => Math.abs(l.x - t.x) < l.reach && (t.y < this.pic.fight!.top + 36 || Math.hypot(l.x - t.x, l.y - t.y) <= l.reach)); }
	/** Whether the lamp on a tool's case is on. It stays on for anybody who's asked for less movement. */
	get #lamp(): boolean { return this.pic.calm || flashes(this.pic.fight!.time); }
	/** Whether that's a tool she has to spot for herself, with the lamp on its case off. */
	hid(t: ThingHere): boolean { return this.pic.tools.has(t.kind) && !!tucked(this.pic.content.rooms[this.pic.fight!.room]!); }
	/** What light a thing gives off just now: how far it reaches, how high up it is, and its color if it has one. */
	light(t: ThingHere) { return this.pic.tools.has(t.kind) ? (this.#lamp && !this.hid(t) ? this.pic.art.tools.case!.notes.light : undefined) : this.pic.art.things[t.kind]!.notes.light; }
	draw(run: Run, fight: Fight, t: ThingHere): void {
		if (this.pic.tools.has(t.kind)) {
			// With its own lamp on it's as bright as it gets in any room. Without, it's as dark as the wall behind it.
			const hid = this.hid(t), dim = hid && !!this.pic.dressed && !this.pic.dressed.bright && !this.pic.dressed.layout.light?.bright && !this.#under(this.pic.room!.lamps, t), s = this.pic.sprites.cased(t.kind, !hid && this.#lamp, dim ? 'dim' : 'plain');
			this.pic.shadow(t.x, t.y + 1, s.image.width + 2);
			this.pic.put(s, t.x, t.y);
			if (dim && this.pic.lit > 0 && (!this.pic.room!.then || this.#under(this.pic.room!.then, t))) { this.pic.g.globalAlpha = this.pic.lit; this.pic.put(this.pic.sprites.cased(t.kind, false), t.x, t.y); this.pic.g.globalAlpha = 1; }
			return this.behind(run, fight, t, s, note(this.pic.art.tools.case!.notes, 'hides', 0));
		}
		const { g } = this.pic, { health, stairs } = this.pic.content.things[t.kind] ?? {}, drawing = this.pic.dressed?.layout.looks?.[t.kind] ?? (this.pic.where!.open ? this.pic.art.things[t.kind]!.notes.open?.[0]?.toString() : undefined) ?? t.kind, how = frameOf(t.health, health, (this.pic.art.things[drawing]!.notes.fits ? unlockable({ content: this.pic.content, run, fight }).length > 0 : this.pic.unread) && !this.pic.calm && !!this.pic.art.things[drawing]!.frames.glint, fight.time), { arms } = this.pic.art.things[drawing]!.notes, holds = arms && hung(this.pic.content, run), hers = !!holds && this.pic.content.weapons[holds]!.from === run.at.station, worn = arms ? (hers ? 'whole' : 'bare') : selling(this.pic.art.things[drawing]!.frames, this.pic.sold, this.pic.enough) ?? (how !== 'whole' ? how : (quiet(this.pic, fight) || (fight.kind === 'station' && stairs)) && this.pic.art.things[drawing]!.frames.grown ? 'grown' : way(this.pic.art, drawing, t)), still = (id: string, look?: 'dim') => this.pic.sprites.still('things', id, worn, false, look, this.pic.sky), s = still(drawing);
		// Growth is never in the dark, and what stands in the water has it round its foot.
		if (this.pic.content.things[t.kind]?.grows) { const deep = this.water.deep(fight, t), it = () => this.pic.put(s, t.x, t.y); return deep ? wading(g, t.x, t.y, deep.up ?? 5, s.image.width - 6, deep.letters, this.pic.art.palette, fight.time, this.pic.calm, it) : it(); }
		if (!this.pic.art.things[drawing]!.notes.rise && !this.pic.art.things[drawing]!.notes.climbs) this.pic.shadow(t.x, t.y + note(this.pic.art.things[drawing]!.notes, 'shadow', 1), t.size * 2 + 4);
		// Anything fixed is as dark as the wall behind it, until a lamp reaches it or the station comes back on.
		const bright = !this.pic.dressed || this.pic.dressed.bright || !!this.pic.dressed.layout.light?.bright || !!this.pic.art.things[drawing]!.notes.bright || this.#under(this.pic.room!.lamps, t);
		// Some things aren't the same afterwards: the switch is up, and nothing is holding the gate.
		const then = this.pic.lit > 0 ? this.pic.dressed?.layout.lit?.[t.kind] : undefined, after = then ? still(then) : s;
		const shook = !this.pic.calm && t.rattles !== undefined && t.rattles > RATTLE.every - RATTLE.lasts ? (Math.floor(fight.time * 22) % 2 ? 1 : -1) : 0;
		const wades = this.pic.art.things[drawing]!.notes.wades?.map(Number), deep = wades && this.water.deep(fight, t), it = () => {
			if (!then || this.pic.lit < 1) this.pic.put(bright ? s : still(drawing, 'dim'), t.x + shook, t.y);
			if (this.pic.lit > 0 && (then || (!bright && (!this.pic.room!.then || this.#under(this.pic.room!.then, t))))) { const { globalAlpha } = g; g.globalAlpha *= this.pic.lit; this.pic.put(after, t.x + shook, t.y); g.globalAlpha = globalAlpha; }
		};
		if (deep) wading(g, t.x, t.y, wades![0]!, wades![1]!, deep.letters, this.pic.art.palette, fight.time, this.pic.calm, it); else it();
		if (this.pic.art.things[drawing]!.notes.climbs) this.her.upstairs(run, fight, t, drawing);
		const { lamps } = this.pic.art.things[drawing]!.notes;
		if (lamps) this.#board(run, lamps.map(Number), Math.round(t.x) + s.x, Math.round(t.y) + s.y);
		// What she's hung up in a cabinet in place of what was in it.
		if (arms && holds && !hers) { const [x, up] = arms.map(Number); stamp(g, this.pic.art.palette, this.pic.art.weapons[holds]!.frames.dropped!, t.x + x!, t.y - up!); }
		this.behind(run, fight, t, s, note(this.pic.art.things[drawing]!.notes, 'hides', 0), note(this.pic.art.things[drawing]!.notes, 'thin', 0));
	}
	/** Something high enough to hide in. It moves when somebody goes through it, and now and then when something's asleep in it. */
	cover(fight: Fight, t: ThingHere): void {
		const { frames, notes } = this.pic.art.things[t.kind]!, near = (e: { x: number; y: number }) => Math.abs(e.x - t.x) < t.size && Math.abs(e.y - t.y) < t.size * 0.7, p = fight.player, sits = fight.growth.some((e) => e.asleep && near(e));
		const brushed = (near(p) && p.still <= 0) || fight.growth.some((e) => !e.asleep && near(e)), beat = (fight.time + t.x * 0.37) % 2.6, stirs = !this.pic.calm && (brushed || (sits && beat < 0.45)), all = Object.keys(frames), name = way(this.pic.art, t.kind, t), bent = stirs ? `${name}-${Math.floor(fight.time * 9 + t.x) % 2 ? 'left' : 'right'}` : name;
		const bright = !this.pic.dressed || this.pic.dressed.bright || this.#under(this.pic.room!.lamps, t);
		const s = this.pic.sprites.still('things', t.kind, all.includes(bent) ? bent : name, note(notes, 'turns', 0) > 0 && Math.round(t.x) % 2 > 0, bright ? 'plain' : 'dim'), deep = filledAt(fight, t), it = () => this.pic.put(s, t.x, t.y);
		if (deep) wading(this.pic.g, t.x, t.y, 7, s.image.width - 8, this.water.wet(deep), this.pic.art.palette, fight.time, this.pic.calm, it); else it();
	}
}
