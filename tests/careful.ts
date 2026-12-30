import { FLAT, FRONT, keepOff, walk } from '../src/rules/boss.ts';
import { drumOf } from '../src/rules/runaway.ts';
import { SPEED } from '../src/rules/fight.ts';
import { gift } from '../src/rules/hits.ts';
import type { Shift } from '../src/rules/shift.ts';
import type { Input } from '../src/rules/state.ts';
import { fromWater, inside, rim, WALL } from '../src/rules/surroundings.ts';

/** Someone who only wants not to be hit. She sees a mark `notices` seconds after it's there, thinks a second ahead, and never dashes. */
export class Careful {
	#next = 0; #way: [number, number] = [0, 0];
	constructor(readonly notices = 0.3) {}

	static readonly #ways: [number, number][] = [[0, 0], ...Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)])];
	/** How badly it goes from here: how much of the way she's in trouble, and then how far she ends up from the middle. */
	#cost(shift: Shift, legs: [number, number][]): number {
		const f = shift.run.fight!, { content, run } = shift, boots = !!gift({ content, run }, 'boots'), at = { x: f.player.x, y: f.player.y }, dt = 0.05, water = f.things.filter((t) => content.things[t.kind]!.wet), solid = f.things.filter((t) => content.things[t.kind]!.solid);
		const marks = f.boss!.marks.filter((m) => m.of - m.left >= this.notices || m.left <= 0), sparks = f.sparks.filter((s) => s.left < 2.6 - this.notices);
		const edges = marks.some((m) => m.do === 'fire') ? water.flatMap((w) => rim({ ...w, size: w.size - 2 })).filter((_, i) => i % 4 === 0) : [];
		const drum = f.boss!.riding?.drum === 'rolls' ? drumOf({ content, fight: f }) : undefined, its = content.enemies[f.boss!.kind]!.behavior, pace = its.do === 'boss' ? its.rides?.pace ?? 0 : 0;
		let trouble = 0, t = 0;
		for (const [i, [dx, dy]] of legs.entries()) for (let n = [5, 6, 13][i]!; n > 0; n--) {
			const speed = water.some((w) => inside(w, at)) ? SPEED.wade : SPEED.walk, before = t;
			t += dt;
			at.x = Math.min(f.width - WALL, Math.max(WALL, at.x + dx * speed * dt));
			at.y += dy * speed * SPEED.deep * dt;
			for (const w of solid) if (Math.hypot(at.x - w.x, at.y - w.y) < w.size + 4) { trouble += 0.2; }
			keepOff({ content, fight: f }, at);
			at.y = Math.min(f.bottom - 1, Math.max(f.top + 4, at.y));
			for (const m of marks) {
				if (m.do === 'strike') { if (m.left > before && m.left <= t && Math.hypot(at.x - m.x, (at.y - m.y) / FLAT) < m.reach + 3) trouble += 50 - 20 * t; continue; }
				if (m.do === 'fire') { if (t > m.left && t < m.left + m.burns + dt && fromWater({ content, fight: f }, at) > -2) trouble += 50 - 20 * t; continue; }
				// The brakes only throw someone who's moving, and what they send down the deck only goes along its lane.
				if (m.do === 'brakes' || m.do === 'swerves') {
					if ((dx || dy) && m.left > before - 0.05 && m.left < t + 0.2) trouble += m.do === 'brakes' ? 30 - 10 * t : 1;
					if (m.do === 'brakes' && m.loose && t > m.left && t < m.left + 1.2 && Math.abs(at.y - m.y) < m.deep + 5) trouble += 10 - 4 * t;
					continue;
				}
				if (m.do === 'crowds') { const from = m.x - Math.max(0, t) * pace - 4; if (at.x > from && at.x < m.x + m.long + 4 && Math.abs(at.y - m.y) < m.deep + 4) trouble += 10 - 4 * t; continue; }
				if (m.do !== 'sweep') continue;
				if (Math.abs(at.y - m.y) >= m.deep / 2 + 2) continue;
				const long = m.long ?? 0, met = (x: number, speed: number, since: number) => { const behind = (x + speed * since - at.x) * Math.sign(speed); return since > 0 && behind > -FRONT - Math.abs(speed) * dt - 2 && behind < FRONT + long + Math.abs(speed) * dt + 2; };
				if (met(m.x, m.speed, t - Math.max(0, m.left))) trouble += 50 - 20 * t;
				// It goes out of the room and swings back the way it came.
				const gone = Math.max(0, m.left) + ((m.speed > 0 ? f.width - m.x : m.x) + long) / Math.abs(m.speed);
				if (m.returns && met(m.speed > 0 ? f.width : 0, -m.speed, t - gone - m.returns)) trouble += 50 - 20 * t;
			}
			if (drum && drum.x < at.x + 20 && Math.abs(at.y - drum.y) < drum.size + 11) trouble += 10 - 4 * t;
			for (const s of sparks) if (s.left - t < 1.5 && s.left - t > 0 && Math.hypot(at.x - s.x, (at.y - s.y) * 1.5) < 21) trouble += 50 - 20 * t;
			if (!boots) for (const w of water) if (inside({ ...w, size: w.size + 3 }, at)) trouble += w.live !== null && w.live > before && w.live <= t ? 50 - 20 * t : 0.05;
			trouble += dx || dy ? 0.002 : 0;
		}
		// Water's a long walk, so she sets off while there's time.
		const fire = marks.find((m) => m.do === 'fire' && m.left > t);
		if (fire && fromWater({ content, fight: f }, at) > -2) { const spare = fire.left - t - Math.min(...edges.map((e) => walk(at, e))); if (spare < 0.5) trouble += 10 * (0.5 - spare); }
		// Not in a corner, and with somewhere to go.
		return trouble + Math.abs(at.x - f.width / 2) * 0.0008 + Math.abs(at.y - 132) * 0.001;
	}
	input(shift: Shift): Input {
		if ((this.#next -= 1 / 60) <= 0) {
			this.#next = 0.1;
			let best = Infinity;
			for (const a of Careful.#ways) for (const b of Careful.#ways) for (const c of Careful.#ways) { const cost = this.#cost(shift, [a, b, c]); if (cost < best) { best = cost; this.#way = a; } }
		}
		return { x: this.#way[0], y: this.#way[1] };
	}
}
