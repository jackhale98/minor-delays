import type { Try, Visit } from '../content/types.ts';
import { bossOf } from '../rules/boss.ts';
import { pieces } from '../rules/builds.ts';
import { gatesOf, leadsOn, roomFor } from '../rules/home.ts';
import { Shift } from '../rules/shift.ts';
import { stand } from '../rules/track.ts';
import { list } from './words.ts';
import { liveAlert, type RawAlert } from '../trains/alerts.ts';
import type { ShiftKind } from '../trains/shift.ts';
import { load, type Save } from './save.ts';
import { boughtBy, kindsIn, type Picks, intoDark, owned, powersBy, shellsFor, toEnd, toTool, Trial, twistsIn } from './trial.ts';
import { addressOf, fits, HOME, type Look, Looking, roomsIn, roomsWhere, SPARE, stationsFor, USUAL, WAY, whereIs } from './look.ts';
import { Part } from './part.ts';

/** For testing: shuttle alerts that were recorded once, by the line they're for. */
const SHUTTLES = Object.fromEntries(Object.entries(import.meta.glob<{ default: { recorded: string; data: RawAlert[] } }>('../../tests/recorded/alerts-*-shuttles.json')).map(([path, open]) => [/alerts-(.+)-shuttles/.exec(path)![1]!, open]));
/** What can be done with ?test in the address: going anywhere, at any hour, with anything. The game does all of it itself, and this only asks. */
export class TestPage extends Part {
	/** A real morning of alerts, recorded once, with the line lit from home as far as the nearest station they're about. She hears about them again. `there` puts her on that platform, with the powers she'd have from the ride. */
	async replay(there = false): Promise<void> {
		const { default: { data, recorded } } = await import('../../tests/recorded/alerts-blue-new-and-old.json'), all = this.game.stations, house = all.indexOf(this.game.home), far = (i: number) => this.game.shift!.run.out[all[i]!]!;
		const said = (data as RawAlert[]).flatMap((a) => liveAlert(this.game.line, a) ?? []), about = said.flatMap((a) => a.stations).filter((i) => i !== house).sort((a, b) => far(a) - far(b)), at = about[0] ?? house;
		this.game.moved = 0;
		this.game.alerts.replay = { line: this.game.line.id, said };
		this.game.alerts.recorded = new Date(`${recorded}T12:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
		this.game.alerts.list = [];
		if (there) this.visit(all[at]!, []);
		this.game.save.lit = all.slice(Math.min(house, at), Math.max(house, at) + 1);
		this.game.save.alerts = { told: [], fixed: [] };
		if (there) { this.game.save.camp!.powers = this.#ridden(all[at]!); this.game.keep(); this.game.wake(); } else { this.game.begin(); this.game.keep(); }
		this.game.second();
	}
	/** As many powers as the ride from home to there gives her. */
	#ridden(to: string): Record<string, number> { const all = this.game.stations; return Object.fromEntries(Object.keys(this.game.content.powers).slice(0, Math.floor(Math.abs(all.indexOf(to) - all.indexOf(this.game.home)) / this.game.content.shifts.passing)).map((id) => [id, 1])); }
	/** Shuttle alerts, recorded once, each time the next one: a stretch with home in it, one that hasn't, the whole line, and one that hasn't started. `there` puts her on a platform out along the line where the trains stop and the buses start, with a power for each stop on the way, and `past` has the lights on at every one of its stops but the last. It's as if they'd been posted today, at an hour when there are trains. */
	async shuttles(there = false, past = false, id = this.game.line.id): Promise<void> {
		const { default: { data, recorded } } = await SHUTTLES[id.toLowerCase()]!(), railway = this.game.railwayOf(id), { line } = railway, now = Date.now(), all = data.flatMap((a) => liveAlert(line, a) ?? []), one = all[there ? 1 : this.#posted++ % all.length]!, { stations } = one.shuttle!, start = line.stations.findIndex((s) => s.id === stations[0]);
		let moved = 0;
		while (moved < 24 && railway.kind(railway.board(start, now + moved * 36e5, null), now + moved * 36e5) === 'owl') moved++;
		const later = now + moved * 36e5 - Date.parse(`${recorded}T17:00Z`);
		this.game.alerts.replay = { line: id, said: [{ ...one, shuttle: { stations, when: one.shuttle!.when.map(({ from, to }) => ({ from: from + later, to: to && to + later })) } }] };
		this.game.alerts.recorded = new Date(`${recorded}T12:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
		this.game.alerts.list = [];
		this.game.moved = moved * 36e5;
		this.game.save.alerts = { told: there ? [one.id] : [], fixed: [] };
		if (there) { this.visit(stations[0]!, [], false, this.game.moved); this.game.save.alerts.told = [one.id]; this.game.save.camp!.powers = this.#ridden(stations[0]!); if (past) this.game.save.lit.push(...stations.slice(1, -1)); this.game.keep(); this.game.wake(); } else { delete this.game.save.wait; const { won, opened } = this.#through(id); Object.assign(this.game.save, { won: [...new Set([...this.game.save.won, ...won])], opened: [...new Set([...this.game.save.opened, ...opened])] }); this.game.begin(id); this.game.keep(); }
		this.game.second();
	}
	#posted = 0;
	/** The lines there are any for, home's own first. */
	readonly shuttled = [...this.game.world.lines.values()].filter(({ line: { id } }) => SHUTTLES[id.toLowerCase()]).map(({ line: { id, name } }) => ({ id, name: id === this.game.world.home.line ? '' : `, ${name}` })).sort((a, b) => a.name.length - b.name.length);
	/** What she'd have by the time she was out on a line. That's the room at home where its trains stop, and the way to it. */
	#through(line: string): Pick<Save, 'won' | 'opened'> { const room = roomFor(this.game.content, line); return room === this.game.firstRoom ? { won: [], opened: [] } : { won: [room], opened: gatesOf(this.game.content, room) }; }
	/** Home at another hour, by the timetable. Null goes back to now. */
	pretend(kind: ShiftKind | null): void {
		this.game.moved = 0;
		this.game.alerts.replay = null;
		this.game.alerts.recorded = '';
		delete this.game.save.wait;
		this.game.begin();
		if (kind) { const start = Date.now(); for (let h = 0; h < 24 * 4; h += 0.25) { this.game.moved = h * 36e5 + 1; const rows = this.game.railway.board(this.game.at, start + this.game.moved, null); if (this.game.railway.kind(rows, start + this.game.moved) === kind) break; } }
		this.game.begin();
		// It's the same map, with whatever was up close still there.
		const { up, picked } = this.game.map;
		this.game.unfold();
		Object.assign(this.game.map, { up, picked });
		this.game.stop('map');
		this.game.second();
	}

	/** The stations with a fight of their own, on the platform or in a place off it, the line home's on first. One that isn't in the game yet says so. */
	readonly places = [...new Map([this.game.line, ...[...this.game.world.lines.values()].map((l) => l.line)].flatMap(({ stations }) => stations.map((s) => [s.id, s.name] as const)))].filter(([id]) => id in this.game.content.beyond || Object.values(this.game.content.rooms).some((r) => r.kind === 'station' && r.at === id)).map(([id, name]) => ({ id, name: `${name}${this.game.world.content.beyond[id]?.hidden ? ' (rough)' : ''}`, place: this.game.content.beyond[id]?.name, boss: !!bossOf(this.game.content, id) }));
	/** Every tool there's a way to get. */
	readonly gifts = Object.keys(this.game.content.tools).filter((id) => this.game.content.tools[id]!.from && !this.game.content.tools[id]!.hidden);
	/** On a station's platform with the lights on, with these tools and nothing opened yet. With `end`, at the end of the place off it. `moved` keeps a pretend hour. With `dark`, she's just off the train and hasn't lit it yet. */
	visit(station: string, tools: string[], end = false, moved = 0, dark = false): void {
		this.game.moved = moved;
		const { weapon, seen, quiet, built, purse } = this.game.save, line = [this.game.line.id, ...this.game.world.lines.keys()].find((id) => this.game.world.lines.get(id)!.line.stations.some((s) => s.id === station))!, all = this.game.world.lines.get(line)!.line.stations.map((s) => s.id), at = all.indexOf(this.game.home), stops = Math.abs(all.indexOf(station) - at);
		// What she's bought here doesn't come into it, except for a weapon.
		const owns = [...(this.game.save.owns ?? []).filter((id) => this.game.content.weapons[id]), ...owned(this.game.content, boughtBy(stops / Math.max(at, all.length - 1 - at)), weapon)];
		const camp = Shift.start(this.game.content, { ...this.game.today(line, station), owns, seed: Math.floor(Math.random() * 2 ** 31), weapon, line, home: this.game.home }).run;
		this.game.save = { ...load({ getItem: () => null }), weapon, seen, quiet, built, owns, purse, lit: [this.game.home, station], tools, tool: tools[0] ?? null, ...this.#through(line) };
		this.game.save.camp = { version: camp.version, seed: camp.seed, ids: 1, weapon, powers: this.#some(powersBy(stops)), health: camp.full, full: camp.full, stops: 1, killed: 0, paid: 0, found: [], carrying: [], skips: camp.skips, log: camp.log, cleared: [], at: stand(camp.lines, line, station), home: this.game.home, been: [this.game.home, station] };
		this.game.wake();
		if (end) { toEnd(this.game.shift!); this.game.entered(); }
		if (dark) { intoDark(this.game.shift!); Object.assign(this.game.save, { lit: [this.game.home], camp: null }); this.game.entered(); }
		this.game.keep();
		this.game.second();
	}

	/** This many powers, by chance. None of them is more health, and none's for a ride unless she's going on one. */
	#some(many: number, riding = false): Record<string, number> {
		const some = Object.entries(this.game.content.powers).filter(([, p]) => !p.hidden && !p.needs && !p.gives.health && (riding || !p.riding)), powers: Record<string, number> = {};
		for (let left = many; left > 0; left--) { const [id, { max }] = some[Math.floor(Math.random() * some.length)]!; powers[id] = Math.min(max, (powers[id] ?? 0) + 1); }
		return powers;
	}
	/** Any weapon there is, wherever she goes next. */
	readonly arsenal = Object.entries(this.game.content.weapons).filter(([, w]) => !w.hidden).map(([id, { name }]) => ({ id, name }));
	give(weapon: string): void { this.game.save.owns = [...new Set([...this.game.house.owns, weapon])]; this.game.house.pick(weapon); }
	/** Straight onto a train somewhere that only goes one stop, with a power for each stop on the way there, and no more health than she starts with. */
	readonly tries = this.game.world.tries ?? [];
	hop({ line, from, way, load = 'busy', tool }: Try): void {
		const { weapon } = this.game.save, { numbers } = this.game.content.fleets[line]!, [first, last] = numbers.at(-1)!.map(Number) as [number, number], car = first + Math.floor(Math.random() * ((last - first) / 2 - 3)) * 2, seed = Math.floor(Math.random() * 2 ** 31);
		this.game.moved = 0;
		const shift = Shift.start(this.game.content, { ...this.game.today(line, from), seed, weapon, line: this.game.world.home.line, home: this.game.home, lit: [this.game.home], alerts: [], lights: false, ...(tool && { tools: [tool], tool }) }), { run } = shift;
		run.at = stand(run.lines, line, from, way);
		run.phase = 'boarding';
		this.game.newShift(shift);
		const all = this.game.stations, to = all[all.indexOf(from) + (way ? 1 : -1)]!, trip = `try-${seed}`;
		run.powers = this.#some(Math.abs(all.indexOf(from) - all.indexOf(this.game.home)), true);
		shift.board({ trip, service: trip, direction: way, to, load, loads: Array<string>(6).fill(load), cars: Array.from({ length: 6 }, (_, i) => `${car + i}`) }, this.game.trains.hops(way, this.game.now, to));
		this.game.go();
	}
	/** One of the places to try, with the tools from the stations on the way there. */
	readonly visits = (this.game.world.visits ?? []).filter(({ at }) => this.game.stations.includes(at));
	drop({ at, as }: Visit): void {
		const all = this.game.stations, far = (id: string) => Math.abs(all.indexOf(id) - all.indexOf(this.game.home)), tools = this.gifts.filter((id) => as === 'lit' || far(this.game.content.tools[id]!.from!) < far(at));
		// Whatever's in the cabinet there is still in it.
		if (as === 'swap') { this.game.save.owns = this.game.house.owns.filter((id) => this.game.content.weapons[id]?.from !== at); this.game.save.weapon = this.game.house.weapons.find(([id]) => id === this.game.save.weapon && this.game.house.hers(id))?.[0] ?? this.game.house.weapons.find(([id]) => this.game.house.hers(id))![0]; }
		this.visit(at, tools, as === 'boss', 0, as === 'dark');
		if (as === 'tool' || as === 'swap') { toTool(this.game.shift!, this.#ridden(at), as); this.game.entered(); this.game.camp(); }
	}
	/** Home, with a passage from it open and what's through it still to be won. */
	readonly passages = gatesOf(this.game.content, this.game.firstRoom).map((id) => ({ id, name: `${list(leadsOn(this.game.content, id, this.game.firstRoom).map((room) => this.game.world.lines.get(this.game.content.rooms[room]!.line!)!.line.name))}, from the gate` }));
	goThrough(passage: string): void {
		const rooms = leadsOn(this.game.content, passage, this.game.firstRoom);
		this.game.save.won = this.game.save.won.filter((id) => !rooms.includes(id));
		this.game.begin(this.game.world.home.line);
		this.game.house.unlock(passage);
		this.game.second();
	}
	/** Home on her first night, back from her first trip, a few pieces in, or with all there is. */
	settle(so: 'first' | 'trip' | 'some' | 'all'): void {
		const { weapon, seen, quiet } = this.game.save, all = so === 'all', house = this.game.stations.indexOf(this.game.home), many = { first: 1, trip: 2, some: 4, all: Infinity }[so];
		const lit = this.game.stations.toSorted((a, b) => Math.abs(this.game.stations.indexOf(a) - house) - Math.abs(this.game.stations.indexOf(b) - house)).slice(0, many), { keeps } = this.game.content;
		this.game.moved = 0;
		this.game.save = {
			...load({ getItem: () => null }), weapon, seen, quiet, owns: [], lit, read: lit.slice(1), built: pieces(this.game.content).map((b) => b.id).slice(0, { first: 0, trip: 0, some: 3, all: Infinity }[so]),
			has: so === 'trip' ? [] : Object.keys(keeps).filter((id) => all || lit.includes(keeps[id]!.at ?? '')), tools: all ? this.gifts : [], purse: so === 'first' ? { cents: 0, tickets: {} } : { cents: so === 'trip' ? 215 : 700, tickets: { '1A': 1 } }
		};
		this.game.keep();
		this.game.quit();
	}

	/** A car with whatever growth somebody wants a look at, and what's in it now. */
	trial: Trial | Looking | null = null; trying = $state<Picks | null>(null);
	readonly kinds = kindsIn(this.game.content);
	shellsFor(kind: string) { return shellsFor(this.game.art, [...this.game.world.lines.values()], kind); }
	twistsFor(kind: string) { return twistsIn(this.game.content, this.game.art, kind); }
	tryOut(change: Partial<Picks> = {}): void {
		const picks = { ...(this.trying ?? { kind: this.kinds[0]!.id, wears: 0, twist: null, count: 1, crowd: false }), ...change };
		this.trying = picks;
		this.trial = new Trial(this.game.content, { ...this.game.today(), seed: Math.floor(Math.random() * 2 ** 31), weapon: this.game.save.weapon, line: this.game.world.home.line, home: this.game.home }, picks, this.shellsFor(picks.kind)[picks.wears]);
		this.game.newShift(this.trial.shift);
		this.game.title = this.kinds.find((k) => k.id === picks.kind)!.name;
		// Choosing isn't something to wait out.
		if (this.game.screen === 'trial') return this.game.draw();
		this.game.stop('trial');
	}
	/** The room she's looking at, and what there is to look at. */
	looking = $state<Look | null>(null);
	readonly rooms = roomsIn(this.game.content, this.game.world.lines, this.game.home);
	/** Where to go to start looking. It's another page, so the save on this one is safe. */
	readonly anyRoom = addressOf({ room: this.rooms.find((k) => k.kind === 'Car')!.rooms[0]!.id, at: '', hour: '', weapon: '', growth: '', power: USUAL });
	/** Everywhere there's something to look at: each line's stations, then the rest. */
	readonly spots = [...[...this.game.world.lines.values()].map(({ line }) => ({ name: line.name, all: line.stations.filter(({ id }) => id !== this.game.home && this.roomsOf(id).length).map(({ id, name }) => ({ id, name })) })), { name: 'Elsewhere', all: [{ id: HOME, name: 'Home' }, { id: WAY, name: 'Cars and tunnels' }, { id: SPARE, name: 'Not at a station yet' }].filter(({ id }) => this.roomsOf(id).length) }];
	roomsOf(where: string) { return roomsWhere(this.game.content, this.game.world.lines, this.game.home, where); }
	/** Where she's looking. */
	get spot(): string { return whereIs(this.game.content, this.looking!); }
	/** Goes somewhere else, and looks at the first thing there. At a station that's its fight. */
	goLook(where: string): void { const [first] = this.roomsOf(where); if (first) this.lookAt({ room: first.id, at: where }); }
	stationsOf(room: string) { return stationsFor(this.game.content, this.game.world.lines, this.game.home, room); }
	lookAt(change: Partial<Look>): void {
		const look = this.looking = fits(this.game.content, this.game.world.lines, this.game.home, { room: this.rooms[0]!.rooms[0]!.id, at: '', hour: '', weapon: '', growth: '', ...this.looking, ...change }), { alerts: _, ...today } = this.game.today();
		this.trial = new Looking(this.game.content, { ...today, seed: 3, weapon: this.game.save.weapon, tools: this.gifts }, { line: this.game.world.home.line, station: this.game.home }, look);
		this.game.newShift(this.trial.shift);
		history.replaceState(null, '', addressOf(look));
		if (this.game.screen === 'rooms') this.game.draw(); else this.game.screen = 'play';
	}
	/** The switchboard at whatever hour it is now, at home or on a lit platform out on the line. */
	switchAt(station: string): void {
		delete this.game.save.wait;
		if (station === this.game.home) { this.game.begin(); if (!this.game.moved) this.game.second(); } else this.visit(station, [], false, this.game.moved);
		this.game.trains.platform();
		this.game.switchboard.takeOut();
	}
	/** For testing: where the switchboard's worth trying. Home, and a busy station on every other line there is to ride. */
	readonly switching = [...this.game.world.lines.values()].filter((l) => l.switchboard).map(({ line }) => ({ name: line.name, at: line.id === this.game.world.home.line ? this.game.home : line.stations[Math.floor(line.stations.length / 2)]!.id }));
	/** For testing: the switchboard with a train this many minutes off, by the timetable, at the next time of day there is one. The next one the other way is before that as often as after it. */
	switchFor(station: string, minutes: number): void {
		const { line } = [...this.game.world.lines.values()].find((l) => l.line.stations.some((s) => s.id === station))!, railway = this.game.railwayOf(line.id), at = line.stations.findIndex((s) => s.id === station), start = Date.now();
		const sorts = ([0, 1] as const).flatMap((one) => ([[one, 1, minutes - 0.9], [one, minutes + 0.9, minutes * 2]] as const)), any = Math.floor(Math.random() * 4);
		// Any hour but a late one, with nothing in the station or about to be. Each look has the trains for a good while after it.
		search: for (const [one, from, to] of [...sorts.slice(any), ...sorts.slice(0, any)]) for (let on = 0; on < 24 * 60; on += 15) {
			const all = railway.board(at, start + on * 6e4 - 6e4, null), found = all.find((r) => {
				const now = r.at - minutes * 6e4, next = all.filter((o) => o.at > now - 6e4), other = next.find((o) => o.direction !== one), off = other ? (other.at - now) / 6e4 : 0;
				return now > start + on * 6e4 && next.find((o) => o.direction === one) === r && off > from && off < to && next[0]!.at > now + 45e3 && ['day', 'rush'].includes(railway.kind(next, now));
			});
			if (found) { this.game.moved = found.at - minutes * 6e4 - start; break search; }
		}
		this.switchAt(station);
	}
}
