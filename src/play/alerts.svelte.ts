import { lives } from '../art/places.ts';
import type { Line } from '../content/types.ts';
import { beyondAt } from '../rules/beyond.ts';
import { STEP } from '../rules/fight.ts';
import { fixing } from '../rules/finds.ts';
import type { Trouble } from '../rules/state.ts';
import { bused } from '../rules/track.ts';
import { endsOf, stopsApart, stretchesOf } from '../trains/ways.ts';
import { about, type Posted, short, told } from './notice.ts';
import { list, money } from './words.ts';
import { type LiveAlert, underway } from '../trains/alerts.ts';
import { Part } from './part.ts';

/** How long she stands still with nothing going on before anybody tells her anything, in seconds. */
const STILL = 0.8;
/** What the MBTA has posted, as it's told to her: trouble at the stations, buses in place of trains, and what she's been told or has sorted out. */
export class Alerts extends Part {
	/** Where there are buses in place of trains from here, for the sign and for upstairs: each way there's one, by which end of the line, and the station it goes to. */
	buses = $state<{ way: 0 | 1; by: string; to: string; homeward: boolean }[]>([]);
	/** What the sign says about them. */
	shuttle = $state('');
	/** The trouble on her line, the worst first: along all of it, then the nearest. None of it reaches home, and what she's sorted out isn't there for her any more. */
	list = $state.raw<LiveAlert[]>([]);
	/** The same, as it's told to her: at the stations that are lit, the nearest first, and then along the whole line. And how much of it's new, when somebody's telling her. */
	posted = $state.raw<Posted[]>([]); /** All of that for each line that's open on the map, hers first. */ troubles = $state.raw<{ line: Line; alerts: LiveAlert[]; posted: Posted[] }[]>([]); fresh = $state.raw<{ rows: Posted[]; more: number; /** Whether there's somebody in the booth at home to read it out. */ kept: boolean }>({ rows: [], more: 0, kept: false });
	/** Trouble at this station, or on the whole line, for the sign. */
	warning = $state('');
	/** What the MBTA has posted for a line now. For testing, it's what it once had. */
	#posts(line: string): LiveAlert[] { const railway = this.game.railwayOf(line); return this.replay ? (this.replay.line === line ? this.replay.said : []) : !this.game.moved && (railway.live(Date.now()) || this.game.mapped) ? railway.alerts : []; }
	/** The same, without the shuttles. Those are buses, and not the lights out. */
	#said(line: string): LiveAlert[] { return this.#posts(line).filter((a) => !a.shuttle); }
	/** The shuttles running on a line this minute. They start and stop when the MBTA says, and when its trains do. Away from home the last answer stands, however old it is, or they'd be gone in the middle of a trip whenever the MBTA doesn't answer. */
	#shuttles(id = this.game.line.id): LiveAlert[] {
		const railway = this.game.railwayOf(id), now = this.game.now, real = Date.now(), said = this.replay ? (this.replay.line === id ? this.replay.said : []) : !this.game.moved && (!this.game.atHome || railway.heard(real)) ? railway.alerts : [], buses = said.filter((a) => underway(a, now));
		// The platform knows what hour it is on its own line. On any other it's what it is where she'd set out from.
		return !buses.length || (id === this.game.line.id ? this.game.kind : railway.kind(railway.board(this.#place(railway.line), now, this.game.moved ? null : railway.live(real)), now)) === 'owl' ? [] : buses;
	}
	stretches(id?: string): string[][] { return this.#shuttles(id).map((a) => a.shuttle!.stations); }
	/** Whether it's buses between each of these stations on a line and the next. */
	shut(stations: readonly { id: string }[], id?: string): boolean[] { const buses = this.stretches(id); return stations.slice(1).map((s, i) => bused(buses, stations[i]!.id, s.id)); }
	/** The same for every stretch of her line, a branch at a time if it forks. */
	get closed(): boolean[] { const buses = this.stretches(), { stations } = this.game.line; return stretchesOf(this.game.line).map(([a, b]) => bused(buses, stations[a]!.id, stations[b]!.id)); }
	/** Tells the rules where the buses are, and the sign. They're asked again every second, because an alert can come, go or change at any time. The stairs stay where they are while she's on them. */
	reroute(): void {
		if (this.game.climb) return;
		const shift = this.game.shift!;
		shift.replace(this.stretches());
		const buses = this.game.waiting || (this.game.offHome && !this.game.between) ? shift.buses.map(({ way, by, to }) => ({ way, by, to: this.game.name(to), homeward: this.game.trains.homeward(way, by) })) : [];
		if (JSON.stringify(buses) === JSON.stringify(this.buses)) return;
		this.buses = buses;
		// The trains on the sign are out of date.
		this.game.trains.rowsAt = -Infinity;
		const { here, run } = shift;
		this.shuttle = !buses.length ? '' : this.#replaces(run.buses.find((b) => !b.length || b.includes(here)) ?? []);
	}
	/** What's said about one, on the sign and over the speakers. */
	#replaces(stretch: readonly string[], line = this.game.line): string {
		const ends = endsOf(line, stretch).map((some) => `${some.length === 2 ? 'both ' : ''}${list(some.map((id) => this.game.name(id)))}`);
		return `Shuttle buses replace trains and some riders ${ends.length ? `between ${ends.join(' and ')}` : `on the ${line.name}`}.`;
	}
	/** For testing: what was posted once, in place of what is now. */
	replay: { line: string; said: LiveAlert[] } | null = null;
	/** The day they were recorded, if they aren't really up now. */
	recorded = $state('');
	/** What she's sorted out is kept by the alert and the station. */
	#mark(alert: LiveAlert, id: string): string { return `${alert.id} ${id}`; }
	/** The trouble at stations when she last set off, or went for it. */
	promises: LiveAlert[] = [];
	/** Catches up on the trouble there is. Alerts are only ever the ones posted now, but whatever was at a station when she set off for it is still there, so she never goes for nothing. If it's turned into something about a person, it was never there. */
	hear(): void {
		const said = this.#said(this.game.line.id), still = this.game.atHome ? [] : this.promises.filter((a) => !said.some((b) => b.id === a.id) && !this.game.railway.unfit.includes(a.id));
		this.list = this.#remains([...said, ...still]);
		this.game.shift!.getReady({ alerts: this.forRules });
		this.reroute();
		const rows = this.#rowsOf();
		if (JSON.stringify(rows) !== JSON.stringify(this.posted)) this.posted = rows;
		// The map has all of hers on it, the one she's on first.
		const others = (this.game.screen === 'map' ? this.game.charted : []).filter((id) => id !== this.game.line.id).map((id) => { const { line } = this.game.world.lines.get(id)!, alerts = this.#remains(this.#said(id), line); return { line, alerts, posted: this.#rowsOf(alerts, line) }; }), all = [{ line: this.game.line, alerts: this.list, posted: this.posted }, ...others];
		if (JSON.stringify(all.map((t) => [t.alerts, t.posted])) !== JSON.stringify(this.troubles.map((t) => [t.alerts, t.posted]))) this.troubles = all;
	}
	/** Where she is on a line, or where she'd set out from. */
	#place({ stations }: Line): number { const at = stations.findIndex((s) => s.id === this.game.shift?.here); return at < 0 ? stations.findIndex((s) => s.id === this.game.home) : at; }
	/** What's still wrong on a line, out of what's been posted for it: along all of it, and then the nearest first. */
	#remains(posted: readonly LiveAlert[], line = this.game.line): LiveAlert[] {
		const { homes } = this.game.shift!.run, { fixed } = this.game.save.alerts, at = this.#place(line), id = (i: number) => line.stations[i]!.id, far = (a: LiveAlert) => (a.stations.length ? Math.min(...a.stations.map((i) => stopsApart(line, i, at))) : -1);
		return posted.map((a) => ({ ...a, stations: a.stations.filter((i) => !homes.includes(id(i)) && !fixed.includes(this.#mark(a, id(i)))), all: !a.stations.length })).filter((a) => a.all || a.stations.length).sort((a, b) => far(a) - far(b));
	}
	/** What a station pays, or null if it's dark. Being paid for lighting it is another matter. */
	#pays(id: string): number | null { return this.game.save.lit.includes(id) ? fixing(this.game.content, this.game.shift!.run.out[id]!).worth : null; }
	#rowsOf(alerts: readonly LiveAlert[] = this.list, line = this.game.line, heard: readonly string[] = []): Posted[] {
		const from = this.#place(line), id = (i: number) => line.stations[i]!.id, near = (i: number) => stopsApart(line, i, from), paid = new Set<number>(), one = (a: LiveAlert, at: number | null): Posted => {
			const first = at !== null && !paid.has(at);
			if (first) paid.add(at);
			return { id: at === null ? a.id : this.#mark(a, id(at)), text: told(a), station: at === null ? null : line.stations[at]!.name, at: at === null ? null : id(at), sign: about(a).sign, pays: first ? money(this.#pays(id(at))!) : null };
		};
		const lit = alerts.flatMap((a) => { const [at] = a.stations.filter((i) => this.game.save.lit.includes(id(i))).sort((a, b) => near(a) - near(b)); return at === undefined ? [] : [{ a, at }]; }).sort((a, b) => near(a.at) - near(b.at));
		return [...lit.map(({ a, at }) => one(a, at)), ...alerts.filter((a) => !a.stations.length).map((a) => one(a, null)), ...this.#shuttles(line.id).filter((a) => !heard.includes(a.id)).map((a) => ({ ...one(a, null), text: this.#replaces(a.shuttle!.stations, line), sign: 'whole' }))];
	}
	/** She's in another room. */
	clear(): void { this.rest = 0; this.buses = []; this.shuttle = ''; }
	/** How long she's stood somewhere lit with nothing going on, in seconds. */
	rest = 0;
	/** The train she's just seen in at the switchboard. */
	seeing: string | null = null;
	/** Anything she hasn't been told about, once she's standing still on a platform with the lights on, no train in, no hammer in her hand, and none she's just seen in at the switchboard still to come. */
	tellHer(): void {
		const { run } = this.game.shift!, fight = run.fight!, { told } = this.game.save.alerts;
		if (!fight.player.still) this.rest = 0;
		else if (!this.game.resting || fight.over || fight.raising || this.game.trains.sides.some(({ trains, rows }) => trains.row || rows.some((r) => r.service === this.seeing && !trains.came(r))) || this.game.message) this.rest = Math.min(this.rest, 0);
		else this.rest += STEP;
		if (this.rest < STILL) return;
		if (this.posted.every((p) => told.includes(p.id.split(' ')[0]!))) return;
		// One for each station and the line first. Any others at the same station are for the same visit.
		const again = (p: Posted) => p.station !== null && !p.pays, rows = this.#rowsOf(this.list.filter((a) => !told.includes(a.id)), this.game.line, told).sort((a, b) => +again(a) - +again(b));
		this.fresh = { rows: rows.slice(0, 2), more: Math.max(0, rows.length - 2), kept: lives(this.game.art.home.camp, 'booth-keeper', { lit: run.lit.filter((id) => id !== run.home).length, built: run.built }) };
		told.push(...new Set(rows.map((p) => p.id.split(' ')[0]!)));
		this.game.keep();
		this.game.stop('notice');
	}
	/** The trouble at a station, on the first of some lines that has any there. */
	#about(id: string, on: readonly { line: Line; alerts: readonly LiveAlert[] }[] = [{ line: this.game.line, alerts: this.list }]): LiveAlert[] { return on.map(({ line, alerts }) => { const at = line.stations.findIndex((s) => s.id === id); return alerts.filter((a) => a.stations.includes(at)); }).find((here) => here.length) ?? []; }
	/** What's wrong at a station, in a few words: what's been posted where the lights are on, and what it'll do to her where they aren't. */
	troubleAt(id: string, does = (name: string) => `${name}.`, here = this.#about(id)): string {
		return !here.length ? '' : this.game.save.lit.includes(id) ? short(told(here[0]!), this.game.name(id)) : does(this.game.content.shifts.alerts[here[0]!.kind]!.name);
	}
	/** The card for a station on the map: what's wrong there, and what it's worth to her. */
	card(id: string): { text: string; pays: string | null } | null {
		const here = this.#about(id, this.troubles), pays = here.length ? this.#pays(id) : null, says = this.troubleAt(id, undefined, here);
		if (!here.length) return null;
		if (pays === null) return { text: `${says} ${this.game.content.shifts.alerts[here[0]!.kind]!.text}`, pays };
		return { text: `${says}${here.length > 1 ? ` And ${here.length - 1} more.` : ''}`, pays: money(pays) };
	}
	/** The trouble, in words, before she gets to it: a stop away, or down the stairs here, or on the whole line. Anything farther off is on the map. */
	get #near(): string {
		const { here, run } = this.game.shift!, near = [...this.game.nextTo(0), here, ...this.game.nextTo(1)].flatMap((id) => { const words = id !== here || run.fight!.back || beyondAt(this.game.content, here) ? this.troubleAt(id) : ''; return words ? [{ name: this.game.name(id), words }] : []; });
		const [whole] = this.list, says = [...new Set(near.map((n) => n.words))].map((words) => `${list(near.filter((n) => n.words === words).map((n) => n.name))}. ${words}`);
		return says.length ? says.join(' ') : whole && !whole.stations.length ? `${this.game.line.name}. ${this.game.content.shifts.alerts[whole.kind]!.name}.` : '';
	}
	warn(): void { this.warning = this.#near; }
	/** The trouble, as the rules want it. */
	get forRules(): Trouble[] { return this.list.map((a) => { const { thing } = about(a); return { kind: a.kind, stations: a.stations.map((i) => this.game.stations[i]!), ...(thing && { thing }) }; }); }
	/** Whatever was posted at a station is sorted out for good, unless it's something else next time. */
	fixed(id: string): void {
		const { fixed } = this.game.save.alerts;
		fixed.push(...this.#about(id).map((a) => this.#mark(a, id)).filter((m) => !fixed.includes(m)));
		this.hear();
	}
}
