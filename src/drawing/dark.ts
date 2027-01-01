import { note, type Notes, type Palette } from '../art/grids.ts';
import { isBoss } from '../rules/boss.ts';
import { pressure } from '../rules/hose.ts';
import type { Fight, Run } from '../rules/state.ts';
import { openings } from './beyond.ts';
import { gloomOf } from './boss.ts';
import { DIM, lamps } from './flicker.ts';
import { type Growths, rise } from './growths.ts';
import type { Picture } from './picture.ts';
import { UNDER } from './rooms.ts';
import type { Extras } from './scene.ts';
import { blank, glow } from './sprites.ts';
import type { Things } from './things.ts';
import type { View } from './view.ts';
import { waking } from './waking.ts';
import { onward, outAt } from './ways.ts';

const GLOW = 0.26;
/** How far the glow goes round spit, and round her once she's charged. */
export const LAMP = { spit: 11, charged: 26 };
/** The color a kind of growth glows, and how far. */
export const shine = (notes: Notes, palette: Palette): [string, number] => [palette[String(notes.glow?.[0] ?? 'P')]!, note(notes, 'glow', 14, 1)];

/** The dark, and what glows in it. */
export class Dark {
	#shade = blank(1, 1);
	constructor(private readonly pic: Picture, private readonly things: Things, private readonly growth: Growths) {}
	/** For a screen of this size. */
	resize({ columns, rows }: View): void { this.#shade = blank(columns, rows); }

	/** The dark, with holes in it wherever there's light. Hers is wider the more charged the lantern is. */
	over(run: Run, fight: Fight, { train: upper, below, exits }: Extras, cx: number, cy: number): void {
		// A boss getting up makes it dark in the middle of the day as well.
		const gloom = this.pic.boss?.gloom ?? gloomOf(waking(fight.boss)), { back } = fight, usual = fight.dark * (1 - this.pic.lit) * this.pic.dim * (1 - (this.pic.boss?.glow ?? 0) * 0.7), dark = back ? DIM * (1 - this.pic.lit) : usual + (0.97 - usual) * gloom, [red, green, blue] = [1, 3, 5].map((i) => parseInt((this.pic.room!.night ?? '#031118').slice(i, i + 2), 16));
		if (dark < 0.02) return;
		const [canvas, g] = this.#shade, { width, height } = canvas, p = fight.player;
		g.globalCompositeOperation = 'source-over';
		g.clearRect(0, 0, width, height);
		g.fillStyle = `rgba(${red},${green},${blue},${dark})`;
		g.fillRect(0, 0, width, height);
		g.globalCompositeOperation = 'destination-out';
		const light = glow('#000000', 64), hole = (x: number, y: number, r: number) => g.drawImage(light, Math.round(x - cx - r), Math.round(y - cy - r), r * 2, r * 2);
		// Each lamp lights everything under it, from one wall across both tracks to the other.
		if (back) for (const { x, on } of lamps(fight.width, back.x, fight.time, this.pic.calm)) { g.globalAlpha = on; for (let y = 16; y < this.pic.room!.image.height; y += 44) hole(x, y, 62); g.globalAlpha = 1; }
		hole(p.x, p.y - 8, 66 + Math.round(pressure(p) * 22));
		hole(p.x + p.dx * 34, p.y - 6 + p.dy * 26, 56);
		for (const e of fight.growth) if (!e.asleep && !isBoss(this.pic.content, e.kind) && !this.pic.content.enemies[e.kind]!.overhead && !(e.under && this.growth.away(fight, e)) && this.pic.parts.looks({ content: this.pic.content, fight }, e) !== 'back') hole(e.x, e.y - 6, note(this.pic.worn(e).sheet.notes, 'see', 13));
		for (const [x, y, r] of [...this.pic.monsters.lights(fight), ...this.pic.screens.lights(fight), ...this.pic.hose.lights(), ...this.pic.tanks.lights(fight.things), ...this.pic.parts.lights({ content: this.pic.content, run, fight }), ...(this.pic.boss?.lights(fight) ?? [])]) hole(x, y, r);
		for (const o of [...fight.spits, ...fight.shots]) hole(o.x, o.y, 14);
		for (const m of fight.coming) hole(m.x, m.y - 3, 24);
		for (const h of fight.hearts) hole(h.x, h.y, 16);
		for (const w of fight.wires) hole(w.tipX, w.tipY, 34);
		for (const s of fight.sparks) hole(s.x, s.y, 26);
		for (const t of fight.things) {
			if (t.live !== null && t.lean === undefined) { if (t.fills) for (let x = t.fills[0] + 20; x < t.fills[1]; x += 44) { hole(x, fight.top + 26, 44); hole(x, fight.bottom - 20, 44); } else hole(t.x, t.y, t.size + 10); }
			const light = this.things.light(t);
			if (this.pic.tools.has(t.kind) && !this.things.hid(t)) { const { notes } = this.pic.art.tools.case!; hole(t.x, t.y - note(notes, 'see', 0, 1), note(notes, 'see', 0)); }
			if (light) hole(t.x, t.y - Number(light[1]), Number(light[0]));
		}
		for (const { x, y, way, clear } of openings(this.pic.content, run)) if (clear || way === 'back') hole(way === 'left' ? 14 : way === 'right' ? x - 14 : x, way === 'back' ? y - 14 : way === 'front' ? y - 6 : y, 42);
		if (fight.bait && !fight.bait.copy) hole(fight.bait.x, fight.bait.y, 40);
		// The arrow by the only way on, so it's there to see in a power cut.
		const on = onward(this.pic, fight);
		if (on) hole(on.x, on.y + 14, 18);
		if (gloom < 0.5) for (const l of this.pic.room!.lamps) hole(l.x, l.y, Math.round(l.reach * 1.9));
		for (const [trains, train, down] of [[this.pic.trains, upper, 0], [this.pic.lower, below?.train, fight.bottom + UNDER], ...(this.pic.boss?.trains ? [[this.pic.boss.trains, this.pic.boss.train, 0]] as const : [])] as const) if (trains && train) {
			const x = Math.round(train.x), { panes, lamp } = trains.lights(train.who, x, train.doors, cx, cx + width);
			if (train.doors > 0) for (const d of (this.pic.content.rooms[fight.room]!.doors ?? []).slice(0, train.who.loads.length)) hole(train.x + d, down ? fight.bottom - 2 : 52, Math.round(50 * train.doors));
			// The track ahead of it, so you see one coming before it's here.
			if (lamp !== null) { const way = train.who.direction ? 1 : -1; hole(lamp, down + 40, 26); hole(lamp + way * 34, down + 44, 44); }
			// Whatever stands in front of a window keeps its own shade.
			const posts = down ? [] : [...fight.things, ...this.things.stands(run)].map((t) => ({ x: t.x, s: this.pic.sprites.still('things', this.pic.dressed?.layout.looks?.[t.kind] ?? t.kind, 'whole'), y: t.y })).filter(({ y, s }) => !!s && y + s.y < 40 && y + s.y + s.image.height > 40).map(({ x, s }) => [Math.round(x + s.x), s.image.width] as const);
			for (const [px, py, w, h] of panes) for (let from = px; from < px + w;) {
				const post = posts.find(([left, wide]) => left < px + w && left + wide > from), to = post && post[0] > from ? post[0] : post ? from : px + w;
				if (to > from) g.fillRect(from - cx, down + py - cy, to - from, h);
				from = post ? post[0] + post[1] : to;
			}
		}
		for (const [open, x, way] of [[exits.down, 14, -1], [exits.up, fight.width - 14, 1]] as const) if (open) hole(x, outAt(this.pic.content, fight, way), 40);
		for (const [x, y, r] of this.pic.effects.lights()) hole(x, y, r);
		this.pic.g.setTransform(1, 0, 0, 1, 0, 0);
		this.pic.g.drawImage(canvas, 0, 0);
		this.pic.g.setTransform(1, 0, 0, 1, -cx, -cy);
		// Somebody's looking at her.
		if (gloom && fight.boss) this.pic.boss?.eyes?.(fight.boss, 0, fight.time);
	}
	glow(fight: Fight): void {
		const { g } = this.pic, { palette } = this.pic.art, p = fight.player, lamp = (color: string, x: number, y: number, r: number) => g.drawImage(glow(color, r), Math.round(x - r), Math.round(y - r));
		g.globalCompositeOperation = 'lighter';
		g.globalAlpha = GLOW;
		for (const e of fight.growth) if (!e.asleep && !isBoss(this.pic.content, e.kind) && !this.pic.content.enemies[e.kind]!.overhead && !(e.under && this.growth.away(fight, e)) && !this.pic.growing.spent(e)) { const { notes } = this.pic.worn(e).sheet, at = this.pic.growing.place(e), [color, r] = shine(notes, palette); lamp(color, at.x, at.y - note(notes, 'glow', 5, 2) + (this.pic.monsters.hangs(e) ? 0 : note(notes, 'high', 0)), r); }
		for (const o of fight.spits) lamp(palette.p!, o.x, rise(this.pic.art, o) - 2, LAMP.spit);
		// A lit tank or a lamp over the plants, for as long as it lasts.
		for (const t of fight.things) { const light = this.things.light(t); if (light?.[2]) lamp(palette[String(light[2])]!, t.x, t.y - Number(light[1]), Number(light[0])); }
		if (pressure(p) >= 1 && !fight.over) lamp(palette.a!, p.x + p.face * 9, p.y - 26, LAMP.charged);
		if (fight.bait && !fight.bait.copy) lamp(palette.y!, fight.bait.x, fight.bait.y, 34);
		g.globalAlpha = 1;
		g.globalCompositeOperation = 'source-over';
	}
}
