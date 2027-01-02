import type { Art } from '../art/check.ts';
import { note } from '../art/grids.ts';
import { flight } from '../rules/fling.ts';
import { clamp, frozen } from '../rules/hits.ts';
import type { Fight, Growth, Over } from '../rules/state.ts';
import { bogged, sunk, wading } from './beyond.ts';
import { GETS } from './effects.ts';
import { type Dying, gone } from './growing.ts';
import { block } from './paint.ts';
import type { Picture } from './picture.ts';
import type { Look, Sprite } from './sprites.ts';
import type { Water } from './water.ts';

/** How high growth goes that's been sent up over everything. */
const FLIES = 46;
/** How long spit lasts in the rules, and how fast it sinks to the height it's really at. */
const SPIT = { left: 4, sinks: 5 };

/** How high to draw spit. In the rules it's always near the floor. On screen it leaves from as high up as the art says, and sinks. */
export function rise(art: Art, o: Fight['spits'][number]): number { return o.y - note(art.enemies[o.by]?.notes ?? {}, 'mouth', 0) * Math.exp((o.left - SPIT.left) * SPIT.sinks); }

/** Growth, wherever it's got to. Bosses are in bosses.ts. */
export class Growths {
	constructor(private readonly pic: Picture, private readonly water: Water) {}

	/** With `edge`, that's all there is of it: no shadow, no bar, nothing round it. */
	draw(fight: Fight, e: Growth, x: number, y: number, edge?: Look): void {
		if (this.pic.monsters.hangs(e)) { if (!edge) this.pic.monsters.hang(fight, e); return; }
		const { g } = this.pic, { palette } = this.pic.art, worn = this.pic.worn(e), { sheet } = worn, { behavior, rooted, size } = this.pic.content.enemies[e.kind]!, poised = e.stage === 1 && !e.asleep;
		// A rush shows where it's going, and turns white when it can't be changed any more.
		if (behavior.do === 'lunge' && poised && !edge) { const set = e.timer < 0.3; for (let i = 8; i < 120; i += set ? 5 : 8) block(g, set ? '#ffffff' : palette.P!, e.x + e.ax * i, e.y - 3 + e.ay * i, 2, 2); }
		const how = this.pic.parts.looks({ content: this.pic.content, fight }, e), held = typeof how === 'object' ? how : null, look = typeof how === 'object' ? how?.look : how;
		// With its door shut there's nothing to hurt, so it's not still white from what shut it.
		const shut = this.pic.parts.shut({ content: this.pic.content, fight }, e), name = held && sheet.frames[held.as] ? held.as : this.pic.growing.frame(e, sheet, shut), s = this.pic.sprites.growth(worn, name, this.pic.growing.left(e), edge ? edge : this.pic.effects.flash.has(e.id) && !shut ? 'struck' : look ?? 'plain'), usual = this.pic.sprites.growth(worn, 'move1').image;
		const owes = this.pic.parts.owes({ content: this.pic.content, fight }, e);
		// Stopped dead, all at once, and pale with it.
		const froze = !e.asleep && e.stun > 0 && frozen(fight);
		const jitter = this.pic.calm || e.asleep || froze || held ? 0 : e.stun > 0 ? Math.random() * 2 - 1 : poised ? Math.random() - 0.5 : this.pic.parts.shakes({ fight }, e), hop = this.pic.calm || froze || held || !/move|loot/.test(name) ? 0 : Math.abs(Math.sin(e.phase * 9)) * note(sheet.notes, 'hop', 0), down = this.pic.parts.sunk({ content: this.pic.content, fight }, e) * usual.height, top = y - Math.max(usual.height, s.image.height) + down;
		if (edge) return this.pic.put(s, x, y - hop + (rooted ? 2 : 0));
		if (e.under && held) return;
		if (e.under && !down) return sunk(g, x, y, s.image.height, palette.l!, fight.time, this.pic.calm, () => this.pic.put(s, x, y + 2));
		if (e.flung?.over) return this.#flying(e.flung.over, x, y, s);
		const deep = this.water.deep(fight, { x, y, nest: !!e.nest }), it = () => {
			if (e.asleep) g.globalAlpha *= 0.6;
			this.pic.put(s, x + jitter, y - hop + (rooted ? 2 : 0));
			if (froze) { g.globalAlpha *= 0.6; this.pic.put(this.pic.sprites.growth(worn, name, this.pic.growing.left(e), 'struck'), x, y - hop + (rooted ? 2 : 0)); g.globalAlpha /= 0.6; }
			if (owes > 0) this.pic.put(this.pic.sprites.growth(worn, name, this.pic.growing.left(e), 'rim'), x + jitter, y - hop + (rooted ? 2 : 0));
			// One that's had its fill still has some of the light in it.
			if (e.fed) this.pic.put(this.pic.sprites.growth(worn, name, this.pic.growing.left(e), 'lit'), x + jitter, y - hop);
			if (this.pic.monsters.fed(fight, e)) this.pic.put(this.pic.sprites.growth(worn, name, this.pic.growing.left(e), 'fed'), x + jitter, y - hop);
			if (!e.asleep) return;
			// Its shell is dull, so the soft part of it has to say what it is.
			g.globalAlpha /= 0.6;
			this.pic.put(this.pic.sprites.growth(worn, name, this.pic.growing.left(e), 'soft'), x, y);
		};
		if (down) bogged(g, x, y, down, s.image.width - 4, palette, it);
		else if (deep) wading(g, x, y, deep.up ?? (rooted ? 6 : Math.round(s.image.height * (e.asleep ? 0.25 : 0.4)) + 3), s.image.width - 4, deep.letters, palette, fight.time, this.pic.calm, it);
		else { this.pic.shadow(x, y, rooted ? size * 2.6 : usual.width - 3); const left = this.pic.parts.flat({ content: this.pic.content, fight }, e); if (left < 1) { g.save(); g.translate(Math.round(x), Math.round(y) + 2); g.scale(1 + (1 - left) * 0.25, left); g.translate(-Math.round(x), -Math.round(y) - 2); it(); g.restore(); } else this.#rocking(e, x, y, it); }
		g.globalAlpha = 1;
		this.pic.hose.soaked(e, x, y, size, s.image.height, fight.time);
		if (e.asleep) { const z = (fight.time + e.phase) % 2; if (z < 1.3) block(g, '#cfe0d8', x + 4 + z * 2, y - s.image.height - 2 - z * 5, 2, 1); }
		else if (!this.pic.parts.bare({ content: this.pic.content, fight }, e) && (e.nest || ((e.health < e.full || owes > 0) && e.full > 6))) {
			const w = e.nest ? 32 : 16, { player } = fight;
			// It'd go right across her when she's just behind it.
			if (e.nest && player.y < y && player.y > top - 6 && player.y - 30 < top && Math.abs(player.x - x) < w / 2 + 7) g.globalAlpha = 0.3;
			block(g, '#04161b', x - w / 2 - 1, top - 6, w + 2, 4);
			block(g, palette.P!, x - w / 2, top - 5, Math.ceil(w * clamp(e.health / e.full, 0, 1)), 2);
			if (owes > 0) { const has = Math.ceil(w * clamp(e.health / e.full, 0, 1)), goes = Math.min(has, Math.max(1, Math.round(w * owes / e.full))); block(g, '#ffffff', x - w / 2 + has - goes, top - 5, goes, 2); }
			this.#lost(e, x - w / 2, top - 5, w);
			this.#gained(e, x - w / 2, top - 5, w);
			g.globalAlpha = 1;
		}
	}
	/** Whether it's somewhere she can't see it at all, because of what the room does. Under water she still can, a bit. */
	away(fight: Fight, e: Growth): boolean { return typeof this.pic.parts.looks({ content: this.pic.content, fight }, e) === 'object'; }
	/** Growth going over everything, with a trail behind it and its shadow on the floor below. */
	#flying(over: Over, x: number, y: number, s: Sprite): void {
		const { g } = this.pic;
		this.pic.shadow(x, y, 12);
		for (const [back, bright] of [[0.09, 0.22], [0.045, 0.45], [0, 1]] as const) {
			if (back && this.pic.calm) continue;
			const at = flight(over, over.on - back);
			g.globalAlpha = bright;
			this.pic.put(s, at.x, at.y - at.high * FLIES);
		}
		g.globalAlpha = 1;
	}
	/** What that cost it, in white on its bar until it's still again. */
	#lost(e: Growth, x: number, y: number, wide: number): void {
		const rocks = this.pic.effects.rocks.get(e.id), has = clamp(e.health / e.full, 0, 1);
		if (rocks) block(this.pic.g, '#ffffff', x + Math.ceil(wide * has), y, Math.round(wide * Math.min(1 - has, rocks.took) * Math.min(1, rocks.left * 3)), 2);
	}
	/** What it's just got back, in yellow, filling up from where it was, on a bar that's twice as tall until it has. */
	#gained(e: Growth, x: number, y: number, wide: number): void {
		const { g } = this.pic, { palette } = this.pic.art, gets = this.pic.effects.gets.get(e.id);
		if (!gets) return;
		const part = clamp((GETS - gets.left) / 0.5, 0, 1), has = Math.ceil(wide * clamp(e.health / e.full, 0, 1)), got = Math.max(2, Math.round(wide * gets.got)), was = Math.max(0, has - got), to = was + Math.round((has - was) * part);
		block(g, palette.y!, x - 2, y - 3, wide + 4, 7);
		block(g, palette.k!, x - 1, y - 2, wide + 2, 5);
		block(g, palette.P!, x, y - 1, was, 3);
		block(g, part < 1 || this.pic.calm || Math.floor(gets.left * 12) % 2 ? palette.y! : '#ffffff', x + was, y - 1, to - was, 3);
	}
	/** Draws a nest tipping one way and the other if something's just come down on it, about where it's rooted. */
	#rocking(e: Growth, x: number, y: number, it: () => void): void {
		const rocks = this.pic.effects.rocks.get(e.id), g = this.pic.g;
		if (!rocks || this.pic.calm) return it();
		g.save();
		g.translate(Math.round(x), Math.round(y));
		g.transform(1, 0, Math.sin(rocks.left * 26) * rocks.left * 0.75, 1 - rocks.left * 0.18, 0, 0);
		g.translate(-Math.round(x), -Math.round(y));
		it();
		g.restore();
	}
	/** Growth that has just died, fading at the end. */
	remains(d: Dying): void {
		const worn = this.pic.worn(d), { sheet } = worn, name = this.pic.growing.last(d);
		if (!sheet.frames[name]) return;
		this.pic.g.globalAlpha = clamp((gone(sheet.notes) - d.age) / 0.15, 0, 1);
		this.pic.put(this.pic.sprites.growth(worn, name, d.left), d.x, d.y + (this.pic.content.enemies[d.kind]!.rooted ? 2 : 0));
		this.pic.g.globalAlpha = 1;
	}
	/** Growth that's out on the street. The ones that are only waiting are the smallest there are around here. */
	outThere(fight: Fight, kind: string, x: number, y: number, age: number): void {
		const waits = Object.entries(this.pic.content.enemies).find(([, e]) => e.behavior.do === 'chase' && !e.rooted && !e.hidden)?.[0], who = kind || waits;
		if (!who) return;
		const worn = this.pic.worn({ kind: who }), pose = kind && age < 0.4 && worn.sheet.frames.hurt ? 'hurt' : `move${1 + Math.floor(age * 3) % 2}`;
		this.pic.put(this.pic.sprites.growth(worn, worn.sheet.frames[pose] ? pose : 'move1', x > fight.width / 2), x, y);
	}
}
