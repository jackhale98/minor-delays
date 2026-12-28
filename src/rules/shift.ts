import type { FightContent, Place } from './content.ts';
import { enter, rideLength, step } from './fight.ts';
import { mix, spawn } from './growth.ts';
import { clamp } from './hits.ts';
import { between, pick, random, settled } from './random.ts';
import type { Input, Run, Sim } from './state.ts';

/** A train as the rules need to know it. */
export interface Boarding { trip: string; direction: 0 | 1; load: string; /** The numbers of its cars, or an empty list if the feed doesn't say. */ cars: string[] }
export interface Start {
	seed: number;
	weapon: string;
	kind: string;
	alert?: Run['alert'];
	/** The line's stations in order, by id, the places along it, and which are lit. */
	stations: string[];
	places: Place[];
	home: number;
	lit: number[];
}

/**
 * One shift, from the home platform to a lit station or a trip home. It's worked out only from how it started and what the player
 * did, step by step, so the same start and the same inputs always give the same shift. `run` is plain data and can be saved whenever.
 */
export class Shift {
	constructor(readonly content: FightContent, readonly run: Run) {}

	static start(content: FightContent, from: Start): Shift {
		const at = (id: string) => from.stations.indexOf(id);
		const run: Run = {
			version: 1, seed: from.seed | 0, ids: 1, weapon: from.weapon, powers: {}, health: 5, full: 5, kind: from.kind, alert: from.alert ?? null,
			at: from.home, home: from.home, last: from.stations.length - 1, lit: [...from.lit],
			places: from.stations.map((_, i) => { const p = from.places.find((q) => at(q.from) <= i && i <= at(q.to)); if (!p) throw new Error(`No place covers ${from.stations[i]}`); return { open: p.open, madeOf: p.madeOf }; }),
			train: null, direction: 1, stops: 0, killed: 0, phase: 'fight', offers: [], more: 0, from: null, paid: 0, won: null, log: { hurtBy: {}, byPlace: 0, specials: 0, baits: 0, choices: [], rooms: [] }, fight: null
		};
		const shift = new Shift(content, run), room = shift.#room('platform');
		enter(content, run, room, run.at, { nextWave: 5 }).fight.player.y = 130;
		return shift;
	}

	get #sim(): Sim { if (!this.run.fight) throw new Error('No fight is going on'); return { content: this.content, run: this.run, fight: this.run.fight }; }
	get next(): number { return this.run.at + (this.run.direction ? 1 : -1); }
	get atEnd(): boolean { return this.next < 0 || this.next > this.run.last; }

	/** Rooms of a kind. A name, such as a car's number, always gets the same one. */
	#room(kind: string, name = ''): string {
		const room = settled(name, Object.keys(this.content.rooms).filter((id) => this.content.rooms[id]!.kind === kind));
		if (!room) throw new Error(`No ${kind} in the content`);
		return room;
	}
	/** The layout of the car you'd be in for this stretch. */
	carRoom(stops = this.run.stops): string {
		const { train } = this.run, name = train?.cars.length ? train.cars[stops % train.cars.length]! : `${train?.trip}/${stops}`;
		return this.#room('car', name);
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
		else if (fight.over === 'walked-down' || fight.over === 'walked-up') { run.direction = fight.over === 'walked-up' ? 1 : 0; if (!this.atEnd) this.#walk(); else fight.over = null; }
		else { run.won = fight.over === 'lit'; if (run.won && !run.lit.includes(run.at)) run.lit.push(run.at); run.phase = 'over'; }
	}

	/** Through the doors. `seconds` is how long the real train takes to the next stop. */
	board(train: Boarding, seconds: number): void {
		const voices = Object.keys(this.content.voices);
		this.run.train = { trip: train.trip, load: train.load, voice: settled(train.trip, voices)!, cars: [...train.cars] };
		this.run.direction = train.direction;
		this.#ride(seconds);
	}
	#ride(seconds: number): void {
		const { run, content } = this, alert = run.alert && content.shifts.alerts[run.alert.kind], stretch = Math.min(run.at, this.next);
		const length = rideLength(seconds) * (alert?.ride ?? 1);
		run.phase = 'fight';
		enter(content, run, this.carRoom(), stretch, { length, left: length, nextWave: 1.2, load: content.shifts.loads[run.train!.load]!.growth, jolt: length * between(run, 0.35, 0.6) });
	}
	/** The live feed answered just after the doors closed: the ride gets its real length. Ignored once it's under way. */
	retime(seconds: number): void {
		const { fight } = this.run, alert = this.run.alert && this.content.shifts.alerts[this.run.alert.kind];
		if (fight?.kind !== 'car' || fight.time > 4 || fight.jolt === null) return;
		const length = rideLength(seconds) * (alert?.ride ?? 1);
		fight.jolt *= length / fight.length;
		fight.left += length - fight.length;
		fight.length = length;
	}
	#walk(): void {
		const { run, content } = this, up = run.direction === 1;
		run.train = null;
		run.phase = 'fight';
		const s = enter(content, run, this.#room('tunnel'), Math.min(run.at, this.next)), { fight } = s, w = fight.width, options = mix(s);
		Object.assign(fight.player, { x: up ? 20 : w - 20, y: 120 });
		const count = Math.round((11 + run.stops * 2) * content.shifts.kinds[run.kind]!.growth);
		for (let i = 0; i < count; i++) {
			const along = 130 + i / count * (w - 260) + random(run) * 40, kind = pick(run, options);
			if (kind) spawn(s, kind, up ? along : w - along, between(run, fight.top + 10, fight.bottom - 6), { asleep: true });
		}
	}

	#arrive(): void {
		const { run, content } = this;
		run.at = this.next;
		run.stops++;
		if (run.lit.includes(run.at)) run.health = Math.min(run.full, run.health + 1);
		// A fuller train has more on it, so it pays more, once.
		const first = run.stops === 1, count = (first && run.train ? content.shifts.loads[run.train.load]!.powers : 1) + (first && run.alert ? 1 : 0);
		run.more = count;
		this.#offer('stop', first ? run.train?.voice ?? null : null);
	}
	/** Three powers to pick from. The voice on a train's radio offers its own first. */
	#offer(from: 'stop' | 'wait', voice: string | null): void {
		const { run } = this, { powers } = this.content, open = Object.keys(powers).filter((id) => {
			const p = powers[id]!;
			return (run.powers[id] ?? 0) < p.max && (p.needs ?? []).every((n) => run.powers[n]) && !(p.riding && !run.train && from === 'stop');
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
		run.log.choices.push({ offered: [...run.offers], took: power });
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

	/** Stay on, or keep walking. */
	ride(seconds: number): void {
		if (this.run.phase !== 'fork' || this.atEnd) return;
		if (this.run.train) this.#ride(seconds); else this.#walk();
	}
	/** Get off and clear the station. If it's already lit, that's the end of the shift. */
	getOff(): void {
		const { run, content } = this;
		if (run.phase !== 'fork') return;
		if (run.lit.includes(run.at)) { run.phase = 'over'; return; }
		const far = Math.abs(run.at - run.home), s = enter(content, run, this.#room('station', String(run.at)), run.at), nest = content.rooms[s.fight.room]!.nests;
		run.phase = 'fight';
		Object.assign(s.fight.player, { x: 40, y: 120 });
		if (!nest) return;
		const count = 2 + (far > 2 ? 1 : 0) + (far > 5 ? 1 : 0), health = 42 + far * 5 + run.stops * 3;
		s.fight.nests = count;
		for (let i = 0; i < count; i++) spawn(s, nest, 200 + (i + 0.5) * (330 / count), i % 2 ? 152 : 92, { health, full: health, timer: 1.5 + i });
	}
}
