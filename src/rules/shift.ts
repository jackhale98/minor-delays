import type { FightContent, Place, Use } from './content.ts';
import { atPlatform, enter, rideLength, step } from './fight.ts';
import { mix, spawn } from './growth.ts';
import { clamp } from './hits.ts';
import { between, pick, random, settled } from './random.ts';
import type { Input, Run, Sim } from './state.ts';

/** A train as the rules need to know it. */
export interface Boarding { trip: string; direction: 0 | 1; /** The id of the last station it goes to. Not every train runs to the end of the line. */ to: string; load: string; /** The numbers of its cars, or an empty list if the feed doesn't say. */ cars: string[] }
export interface Start {
	seed: number;
	weapon: string;
	kind: string;
	alert?: Run['alert'];
	/** The line's id, its stations in order, and the places along it. Every station here is an MBTA id. */
	line: string;
	stations: string[];
	places: Place[];
	home: string;
	/** Whether the lights are on at home, so it's safe there. */
	lights?: boolean;
	lit: string[];
}

/**
 * One shift, from the home platform to a lit station or a trip home. It's worked out only from how it started and what the player
 * did, step by step, so the same start and the same inputs always give the same shift. `run` is plain data and can be saved whenever.
 */
export class Shift {
	constructor(readonly content: FightContent, readonly run: Run) {}

	static start(content: FightContent, from: Start): Shift {
		const at = (id: string) => { const i = from.stations.indexOf(id); if (i < 0) throw new Error(`${id} isn't on the ${from.line} line`); return i; };
		const run: Run = {
			version: 1, seed: from.seed | 0, ids: 1, weapon: from.weapon, powers: {}, health: 5, full: 5, kind: from.kind, alert: from.alert ?? null,
			line: from.line, stations: [...from.stations], at: at(from.home), home: at(from.home), lit: [...from.lit],
			places: from.stations.map((_, i) => { const p = from.places.find((q) => at(q.from) <= i && i <= at(q.to)); if (!p) throw new Error(`No place covers ${from.stations[i]}`); return { open: p.open, madeOf: p.madeOf }; }),
			train: null, direction: 1, stops: 0, killed: 0, phase: 'fight', offers: [], more: 0, from: null, paid: 0, won: null, log: { hurtBy: {}, byPlace: 0, specials: 0, baits: 0, choices: [], rooms: [] }, fight: null
		};
		const shift = new Shift(content, run);
		enter(content, run, shift.#room(from.lights ? 'home' : 'platform'), run.at, { nextWave: 5 }).fight.player.y = 130;
		return shift;
	}

	get #sim(): Sim { if (!this.run.fight) throw new Error('No fight is going on'); return { content: this.content, run: this.run, fight: this.run.fight }; }
	/** The station you're at. */
	get here(): string { return this.run.stations[this.run.at]!; }
	get #next(): number { return this.run.at + (this.run.direction ? 1 : -1); }
	/** The next stop, or null at the end of the line or the last stop of this train. */
	get next(): string | null { return this.run.train?.to === this.here ? null : this.run.stations[this.#next] ?? null; }

	/** Rooms of a kind. A name, such as a car's number, always gets the same one. */
	#room(kind: string, name = ''): string {
		const room = settled(name, Object.keys(this.content.rooms).filter((id) => { const r = this.content.rooms[id]!; return r.kind === kind && !r.hidden; }));
		if (!room) throw new Error(`No ${kind} in the content`);
		return room;
	}
	/** The layout of the car you'd be in for this stretch. */
	carRoom(stops = this.run.stops): string {
		const { train } = this.run, name = train?.cars.length ? train.cars[stops % train.cars.length]! : `${train?.trip}/${stops}`;
		return this.#room('car', name);
	}

	/** The kind of shift changes while you're on the platform, as when the last train goes or the first one is due. */
	turn(kind: string): void { if (this.run.fight && atPlatform(this.run.fight) && this.content.shifts.kinds[kind]) this.run.kind = kind; }

	/** What she can do from where she's standing. In the dark that's only the switch. */
	get near(): Use | null {
		const { fight } = this.run;
		if (!fight || !atPlatform(fight) || fight.over || this.run.phase !== 'fight') return null;
		const { x, y } = fight.player, uses = this.content.rooms[this.#room('home')]!.uses!.filter((u) => fight.kind === 'home' || u.does === 'lights'), far = (u: Use) => Math.hypot(u.x - x, u.y - y);
		return uses.filter((u) => far(u) <= u.reach).sort((a, b) => far(a) - far(b))[0] ?? null;
	}
	/** Throws the switch at home. In the dark the growth comes, and holding out pays. The time toward the next power starts over. A second tap on the same spot is too soon to be her special. */
	throwSwitch(): void {
		const { run } = this, { fight } = run;
		if (!fight || this.near?.does !== 'lights') return;
		const on = fight.kind === 'platform', p = fight.player, { things } = fight;
		enter(this.content, run, this.#room(on ? 'home' : 'platform'), run.at, { nextWave: 5, waited: run.paid * 60, player: { ...p, charge: 0, trail: [], volley: null, specialWait: Math.max(p.specialWait, 0.6) } });
		// What's at home stays put. What the growth left behind goes with it.
		run.fight!.things = things.filter((t) => t.left === null);
	}
	/** Takes another weapon, or hears about a new alert. Only at home. */
	getReady(more: { weapon?: string; alert?: Run['alert'] }): void {
		if (this.run.fight?.kind !== 'home') return;
		if (more.weapon && this.content.weapons[more.weapon]) this.run.weapon = more.weapon;
		if (more.alert !== undefined) this.run.alert = more.alert;
	}

	step(input: Input): void {
		const { run } = this;
		if (run.phase !== 'fight') return;
		const s = this.#sim, { fight } = s;
		step(s, input);
		if (fight.kind === 'platform' && !fight.over && run.paid < 3 && fight.waited > 60 * (run.paid + 1)) { run.paid++; this.#offer('wait', null); return; }
		if (!fight.over || fight.ending > 0) return;
		if (fight.over === 'arrived') this.#arrive();
		else if (fight.over === 'boarded') run.phase = 'boarding';
		else if (fight.over === 'walked-down' || fight.over === 'walked-up') { run.direction = fight.over === 'walked-up' ? 1 : 0; if (this.next) this.#walk(); else fight.over = null; }
		else { run.won = fight.over === 'lit'; if (run.won && !run.lit.includes(this.here)) run.lit.push(this.here); run.phase = 'over'; }
	}

	/** Through the doors, onto this train. `seconds` is how long the real one takes to the next stop. */
	board(train: Boarding, seconds: number): boolean {
		const { run } = this, to = run.stations.indexOf(train.to);
		if (run.phase !== 'boarding') return false;
		if (to < 0 || to === run.at || to > run.at !== (train.direction === 1)) {
			// It goes nowhere from here, so you're still on the platform.
			Object.assign(run.fight!, { over: null });
			run.fight!.player.y = run.fight!.top + 12;
			run.phase = 'fight';
			return false;
		}
		run.train = { trip: train.trip, to: train.to, load: train.load, voice: settled(train.trip, Object.keys(this.content.voices))!, cars: [...train.cars] };
		run.direction = train.direction;
		this.#ride(seconds);
		return true;
	}
	#ride(seconds: number): void {
		const { run, content } = this, alert = run.alert && content.shifts.alerts[run.alert.kind], stretch = Math.min(run.at, this.#next);
		const length = rideLength(seconds) * (alert?.ride ?? 1);
		run.phase = 'fight';
		enter(content, run, this.carRoom(), stretch, { length, left: length, nextWave: 1.2, load: content.shifts.loads[run.train!.load]!.growth, jolt: length * between(run, 0.35, 0.6) });
	}
	/** The live feed answered just after the doors closed: the ride gets its real length. Ignored once it's under way. */
	retime(seconds: number): void {
		const { fight } = this.run, alert = this.run.alert && this.content.shifts.alerts[this.run.alert.kind];
		if (fight?.kind !== 'car' || fight.time > 4 || fight.jolt === null || !(seconds > 0)) return;
		const length = rideLength(seconds) * (alert?.ride ?? 1);
		fight.jolt *= length / fight.length;
		fight.left += length - fight.length;
		fight.length = length;
	}
	#walk(): void {
		const { run, content } = this, up = run.direction === 1;
		run.train = null;
		run.phase = 'fight';
		const s = enter(content, run, this.#room('tunnel'), Math.min(run.at, this.#next)), { fight } = s, w = fight.width, options = mix(s);
		Object.assign(fight.player, { x: up ? 20 : w - 20, y: 120 });
		const count = Math.round((11 + run.stops * 2) * content.shifts.kinds[run.kind]!.growth);
		for (let i = 0; i < count; i++) {
			const along = 130 + i / count * (w - 260) + random(run) * 40, kind = pick(run, options);
			if (kind) spawn(s, kind, up ? along : w - along, between(run, fight.top + 10, fight.bottom - 6), { asleep: true });
		}
	}

	#arrive(): void {
		const { run, content } = this;
		run.at = this.#next;
		run.stops++;
		if (run.lit.includes(this.here)) run.health = Math.min(run.full, run.health + 1);
		// A fuller train has more on it, so it pays more, once.
		const first = run.stops === 1, count = (first && run.train ? content.shifts.loads[run.train.load]!.powers : 1) + (first && run.alert ? 1 : 0);
		run.more = count;
		this.#offer('stop', first ? run.train?.voice ?? null : null);
	}
	/** Three powers to pick from. The voice on a train's radio offers its own first. */
	#offer(from: 'stop' | 'wait', voice: string | null): void {
		const { run } = this, { powers } = this.content, open = Object.keys(powers).filter((id) => {
			const p = powers[id]!;
			return !p.hidden && (run.powers[id] ?? 0) < p.max && (p.needs ?? []).every((n) => run.powers[n]) && !(p.riding && !run.train && from === 'stop');
		});
		const shuffled = open.map((id) => [id, random(run)] as const).sort((a, b) => a[1] - b[1]).map(([id]) => id);
		const together = shuffled.filter((id) => powers[id]!.needs), plain = shuffled.filter((id) => !powers[id]!.needs);
		run.offers = [...together.slice(0, 1), ...plain.filter((id) => powers[id]!.voice === voice), ...plain.filter((id) => powers[id]!.voice !== voice)].slice(0, 3);
		run.from = from;
		run.phase = 'choose';
		if (!run.offers.length) this.#chosen();
	}
	choose(power: string): void {
		const { run } = this;
		if (run.phase !== 'choose' || !run.offers.includes(power)) return;
		run.powers[power] = (run.powers[power] ?? 0) + 1;
		run.log.choices.push({ stop: run.stops, from: run.from!, offered: [...run.offers], took: power });
		const health = this.content.powers[power]!.gives.health ?? 0;
		run.full += health;
		run.health = clamp(run.health + health, 0, run.full);
		this.#chosen();
	}
	#chosen(): void {
		const { run } = this;
		run.offers = [];
		if (run.from === 'wait') run.phase = 'fight';
		else if (--run.more > 0) this.#offer('stop', run.stops === 1 ? run.train?.voice ?? null : null);
		else run.phase = 'fork';
	}

	/** Stay on, or keep walking, which needs no time. */
	ride(seconds = 0): void {
		if (this.run.phase !== 'fork' || !this.next) return;
		if (this.run.train) this.#ride(seconds); else this.#walk();
	}
	/** Get off and clear the station. If it's already lit, that's the end of the shift. */
	getOff(): void {
		const { run, content } = this;
		if (run.phase !== 'fork') return;
		if (run.lit.includes(this.here)) { run.phase = 'over'; return; }
		const far = Math.abs(run.at - run.home), s = enter(content, run, this.#room('station', this.here), run.at), { nests } = content.rooms[s.fight.room]!;
		run.phase = 'fight';
		const { fight } = s;
		Object.assign(fight.player, { x: 40, y: (fight.top + fight.bottom) / 2 });
		if (!nests) throw new Error(`${s.fight.room} has no nests to clear`);
		const count = 2 + (far > 2 ? 1 : 0) + (far > 5 ? 1 : 0), health = content.enemies[nests.enemy]!.health + far * nests.perStation + run.stops * nests.perStop;
		fight.nests = count;
		for (let i = 0; i < count; i++) spawn(s, nests.enemy, fight.width * (0.36 + (i + 0.5) / count * 0.59), i % 2 ? fight.bottom - 22 : fight.top + 26, { nest: true, health, full: health, timer: 1.5 + i });
	}
}
