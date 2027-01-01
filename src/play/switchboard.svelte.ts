import { boardFor } from '../content/switchboard.ts';
import { STEP } from '../rules/fight.ts';
import type { Clack, Pick as Extra } from '../rules/switchboard.ts';
import { type Found, pocket } from '../rules/finds.ts';
import { ahead, trackOf } from '../rules/track.ts';
import type { BoardRow } from '../trains/types.ts';
import type { Sound } from './sound.ts';
import { soonest, Switches, type Wait } from './switches.ts';
import { Part } from './part.ts';

/** The first train of the morning is tonight's too once it's within this, in milliseconds. */
const HOUR = 60 * 6e4;
/** The switchboard says her train's coming this long before it's put away, and with less than this to go it isn't worth taking out, in seconds. */
const WARN = 20, LEAST = 13;
/** How long it's up for once the round's over, to say how that went, and how long the platform's back before her train pulls in, in seconds. */
const ENDS = 1.6, SEES = 0.8;
/** A train that's all at once this much nearer than it was, and this near to opening its doors, is one to go and meet. Both in seconds. */
const SOONER = 8, NEAR = 9;
/** Back within this long, in milliseconds, it's still the same wait. */
const WAITS = 30 * 6e4;
/** At the switchboard there's something left out for every so many trains seen in clean in a row, and no more than this for one wait. */
const PAYS = 3, AT_MOST = 2;
/** What each thing that happens there sounds like. Any that go in a row have their own. */
const CLACKS: Partial<Record<Clack['type'], Sound>> = { cut: 'cut', waits: 'shut', turned: 'block', boarded: 'hurt', shaken: 'die', dart: 'arc', marked: 'overhead', kept: 'win', missed: 'down', picked: 'tool' };
/** What's written down as it happens there, because she'd miss it. */
const KEEPS: ReadonlySet<Clack['type']> = new Set(['kept', 'missed', 'off', 'picked']);
/** What a train she's cleared is worth, in words and as a mark for the sign. */
export interface Prize { says: string; mark: string; growth: boolean }
/** Somewhere trains from here end up. Where the line forks there can be two of them the same way, and `by` is the station. */
export interface Going { way: 0 | 1; by: string }
/** One way she could be going, for when she's asked: where the trains that way end up, and when the next one's in. */
export interface Bound extends Going { to: string; when: string }
/** One of the next few trains here, at the switchboard. It has the same number on the line as on the sign. `left` is how many seconds until its doors open. */
export interface Awaited { n: number; service: string; to: string; when: string; left: number; mine: boolean; direction: 0 | 1; /** Whether it's going toward home, as on the sign. */ homeward: boolean; aboard: number; prize: Prize | null; /** What it'd be with nothing left on it. */ worth: Prize | null }
/** The switchboard: taking it out and putting it away, which train she's waiting for, and what she gets for it. The round itself is in the rules. */
export class Switchboard extends Part {
	/** The switchboard as the rules have it, for the screen that draws it. */
	switches: Switches | null = null;
	awaited = $state<Awaited[]>([]);
	/** At the switchboard: how many trains she's seen in clean in a row and the most ever, and what she can pick from between two of them. */
	clean = $state({ now: 0, best: 0 }); choices = $state<Extra[]>([]);
	/** Her own train's in, and that's how it went: where it goes, whether it was clean, and what she's got for it. */
	result = $state<{ to: string; clean: boolean; says: string } | null>(null);
	/** How far she is toward the next thing that turns up for so many clean in a row, or null once there's been as much of that as there is in one wait. The last one's `won` until the next round. */
	marks = $state<{ on: number; of: number; won: boolean } | null>(null);
	/** Which ways there are to go, while the switchboard's asking. */
	asking = $state<Bound[]>([]);
	/** Whether there's a switchboard to take out: on a platform with the lights on and no train at it. */
	switchable = $state(false);
	/** Works out whether there is, from the trains that are in and the ones to come. It's no use for one that's nearly here. */
	offer(here: readonly BoardRow[], rows: BoardRow[], now: number): void {
		// It's no use for a train that's nearly in, if that's hers. Any could be until she's said which way she's going.
		const ways = this.#waysOut(rows), hers = this.#hers(ways), nexts = (hers ? [hers] : ways).map((w) => w.rows[0]!);
		this.switchable = this.game.waiting && this.game.safe && !here.length && (this.game.closed || nexts.some((r) => r.at - now > (LEAST + this.#early(r)) * 1e3));
	}
	/** She's in another room. */
	clear(): void { this.switches = null; this.switchable = false; }
	/** Takes out the switchboard. It isn't a menu: the trains go on coming, and the platform carries on behind it. */
	takeOut(): void {
		if (this.game.screen !== 'play' || !this.switchable) return;
		if (!this.switches) this.#newBoard();
		// How the last one ended has been said.
		this.switches!.news();
		this.#owes();
		this.#await();
		this.game.controls.letGo();
		this.game.owed = 0;
		this.game.screen = 'switchboard';
		this.game.downloads.stuckAt = null;
		this.game.settle();
	}
	/** A board for this platform, or the one she had. */
	#newBoard(was?: Wait): void {
		this.clean = { now: 0, best: 0, ...this.game.save.rows?.[this.game.line.id] };
		this.switches = new Switches(this.game.line, this.game.at, Math.floor(Math.random() * 2 ** 31), boardFor(this.game.world.switchboards, this.game.world.lines.get(this.game.line.id)!.switchboard), this.clean.now, was?.board);
		this.switches.numbers = { ...was?.numbers };
		this.switches.way = was?.way ?? null;
		this.switches.by = was?.by ?? null;
		this.#picked = false;
		this.#paid = was?.paid ?? 0;
		this.#owes();
	}
	/** She's back on the platform she was waiting on, having been under it, or closed the game. What she'd won and picked there is still hers. Anywhere else, or much later, it's another wait. */
	sameWait(): void {
		const wait = $state.snapshot(this.game.save.wait) as Wait | undefined, { picks } = this.game.world.switchboards, known = (ids: string[]) => ids.filter((id) => picks[id]);
		if (!wait) return;
		if (wait.at === this.game.shift!.here && (wait.line ?? this.game.world.home.line) === this.game.line.id && this.game.waiting && Math.abs(Date.now() - wait.when) < WAITS) this.#newBoard({ ...wait, board: { ...wait.board, picks: known(wait.board.picks), offers: known(wait.board.offers) } });
		else { delete this.game.save.wait; this.game.keep(); }
	}
	/** Puts it away because she says so. What she's done to a train stays done, but the round's over, the same as if growth had got aboard. Or she's `left` the page, and it's as if that round never began. It's never held the trains, so there's no menu to come back to. */
	putDown(left = false): void {
		if (this.game.screen !== 'switchboard') return;
		const all = this.switches?.putAway(left ? 'left' : 'closed') ?? [];
		this.#clacks(all);
		if (all.some((h) => h.type === 'missed')) this.game.say('Not clean', 1.6);
		this.#toPlatform();
	}
	/** A train's in, or all but, before the round was over. She goes at once, and how it went is said over the platform. */
	#called(): void {
		const row = this.awaited.find((a) => a.mine), all = this.switches!.putAway('called');
		this.#clacks(all);
		if (row) this.#tells(row, all.some((h) => h.type === 'kept'));
		if (!this.game.trains.sides.some((s) => s.trains.open)) this.game.say(`${row?.to ?? this.awaited[0]?.to} train is arriving`, 3);
		this.#toPlatform();
	}
	/** Her train's about to pull in. That's the end of the round, and there's a moment to see how it went before she's back to watch it. */
	#seesIn(): void {
		const all = this.switches!.putAway('in'), how = all.find((h) => h.type === 'kept' || h.type === 'missed');
		this.#clacks(all);
		this.#picked = true;
		this.#await(true);
		const row = this.awaited.find((a) => a.mine);
		this.game.alerts.seeing = row?.service ?? null;
		// It was another one she was seeing in.
		if (!how || !row) { if (row) this.#tells(row); return this.#toPlatform(); }
		this.result = { to: row.to, clean: how.type === 'kept', says: this.#earned(row) };
		this.game.owed = 0;
		this.#endsIn = ENDS;
	}
	#endsIn = 0;
	/** How it went, over the platform, when there's been no moment to see it on the board. */
	#tells(row: Awaited, clean = false): void { const said = [clean && 'Clean.', this.#earned(row), this.game.news].filter(Boolean).join(' '); if (said !== this.game.news) { this.game.news = said; this.game.newsLeft = 4; } }
	/** What she's got for a train, by name, because there can be another in at the same time. */
	#earned({ to, prize }: Awaited): string { return prize ? `${to} train: ${prize.says}.` : ''; }
	#toPlatform(): void {
		// A train that's in may have more or less on it than when it started coming, and the sign says what she gets for it now.
		for (const s of this.game.trains.sides) if (s.cars.length && s.trains.row) s.cars = this.game.trains.two(s.trains.row);
		this.game.trains.lists();
		this.choices = []; this.result = null; this.game.screen = 'play'; this.game.owed = this.game.alerts.rest = 0; this.game.controls.letGo(); this.game.trains.rowsAt = -Infinity;
	}
	/** Says which train she's waiting for, and so which way she's going. It's put away in time for that one. */
	awaits(service: string): void {
		const s = this.switches;
		if (!s) return;
		s.mine = service;
		this.#picked = true;
		this.#await(false, true);
		this.#keepWait();
	}
	/** Says which way she's going, when it asks. */
	goes({ way, by }: Going): void {
		if (!this.game.settled || !this.asking.some((a) => a.way === way && a.by === by)) return;
		this.game.sounds.play('choose');
		Object.assign(this.switches!, { way, by });
		this.#await();
		this.#keepWait();
	}
	/** Whether she's said which train, and not only which way. */
	#picked = false;
	/** Everywhere trains still go from here tonight, from left to right on the board, and which trains get her there or some of the way. The first of the morning doesn't count until it's within the hour, unless there's nothing else. */
	#waysOut(rows: readonly BoardRow[], now = this.game.trains.platformNow): (Going & { rows: BoardRow[] })[] {
		const { stations } = this.game, ends = new Map<string, Going>(), past = ({ way, by }: Going) => this.#past(way, by);
		const all = rows.map((row) => { const way = row.direction, by = stations[this.game.trains.ends(row)]!, name = `${way} ${by}`, going = ends.get(name) ?? { way, by }; ends.set(name, going); return { row, going }; });
		// One that stops short of another is on the way there.
		const far = [...ends.values()].filter((e) => ![...ends.values()].some((o) => o.way === e.way && o !== e && past(o).includes(e.by))).sort((a, b) => a.way - b.way || stations.indexOf(a.by) - stations.indexOf(b.by));
		const ways = far.map((f) => { const some = new Set([...ends.values()].filter((e) => e.way === f.way && (e === f || past(f).includes(e.by)))); return { ...f, rows: all.filter((o) => some.has(o.going)).map((o) => o.row) }; }), tonight = ways.filter(({ rows: [r] }) => !r!.first || r!.at - now < HOUR);
		return tonight.length ? tonight : ways;
	}
	/** Which of those is hers, if there's no doubt. Before she's said, that's the only one there is. Once she has, it's none of them when nothing more goes there. */
	#hers<W extends Going>(ways: W[]): W | undefined {
		const all = ways.filter((w) => this.#fits(w));
		return all.find((w) => w.by === this.switches?.by) ?? (all.length < 2 ? all[0] : undefined);
	}
	/** Whether trains that end there are any use to her, going by what she's said. Ones that stop short get her some of the way, and trains can stop short of where they went when she said. */
	#fits({ way, by }: Going): boolean {
		const { way: said = null, by: to = null } = this.switches ?? {}, past = (a: string, b: string) => this.#past(way, a).includes(b);
		return said === null || (way === said && (to === null || by === to || past(to, by) || past(by, to)));
	}
	/** The stations from here to there. */
	#past(way: 0 | 1, to: string): string[] { const { run } = this.game.shift!; return ahead(trackOf(run), run.at.station, way, to); }
	/** What she'd get in a car this full on a train, for what she's done to it so far. */
	prize(row: BoardRow, load: string, cleared = this.switches?.cleared(row)): Prize | null {
		if (cleared === undefined) return null;
		const { less, find } = this.game.shift!.prize({ direction: row.direction, to: this.game.stations[row.to]!, service: row.service, load }, cleared);
		if (less) return { says: `${Math.round(less * 100)}% less growth`, mark: `-${Math.round(less * 100)}%`, growth: true };
		return find ? { says: `1 more ${this.game.content.finds[find]!.one}`, mark: `+1 ${this.game.content.finds[find]!.one}`, growth: false } : null;
	}
	/** How long before a train's doors open the board's put away for it, in seconds. */
	#early(r: BoardRow): number { return this.game.trains.sideOf(r.direction).trains.takes(r) + SEES + ENDS; }
	awaitedAt = -Infinity;
	/** The next few trains here, in the order they'll pull in, and where they all are. One's still to come until its doors open, and `opened` is for the moment they have. `tapped` is for when she's just said which is hers. */
	#await(opened = false, tapped = false): void {
		const s = this.switches!, now = this.game.trains.platformNow, due = this.game.trains.due(now);
		this.awaitedAt = now;
		// One that's coming in, or held outside, has its own time, whatever the feed says now.
		const here = this.game.trains.sides.flatMap(({ trains }) => [...(trains.coming || (opened && trains.open) ? [trains.row!] : []), ...trains.waiting].map((r) => ({ row: due.find((d) => d.service === r.service) ?? r, left: trains.until(r, now), when: this.game.trains.when(r, now) })));
		const all = [...here, ...due.filter((r) => !this.game.trains.came(r)).map((r) => ({ row: r, left: (r.at - now) / 1e3, when: this.game.trains.when(r, now) }))].sort((a, b) => a.left - b.left), rows = all.map((a) => a.row), of = (r: BoardRow) => all.find((a) => a.row === r)!;
		const { job } = s.state, ways = this.game.closed ? [] : this.#waysOut(rows), going = (r: BoardRow): Going => ({ way: r.direction, by: this.game.stations[this.game.trains.ends(r)]! }), one = (service: string | null | undefined) => rows.find((r) => r.service === service);
		// A train she's tapped says where she's going, unless it stops before the line forks and she hadn't said.
		const told = tapped ? one(s.mine) : undefined;
		if (told && !(s.way === told.direction && s.by !== null && (going(told).by === s.by || this.#past(s.way, s.by).includes(going(told).by)))) { const all = ways.filter((w) => w.rows.includes(told)); s.way = told.direction; s.by = all.length > 1 ? null : (all[0] ?? going(told)).by; }
		// With trains only one way there's nothing to ask. Otherwise nothing starts until she's said, and nothing that has is stopped to ask her.
		if (ways.length === 1 && s.way === null) { s.way = ways[0]!.way; s.by = ways[0]!.by; }
		const mine = (service?: string | null) => { const r = one(service); return r && this.#fits(going(r)) ? r : undefined; }, picked = this.#picked ? mine(s.mine) : undefined, way = this.#hers(ways), asks = !way && !picked && ways.length > 1 && !job;
		this.asking = asks ? ways.map(({ way, by, rows: [next] }) => ({ way, by, to: this.game.name(by), when: of(next!).when })) : [];
		// The one she's tapped, for as long as it's still to come and still goes there, and then the next one that does. The one she's been asked to see in is hers, though another may turn out to be a moment sooner. With no more that go there it's none of them. She's asked again once the round's over, if there's more than one other way to go, and otherwise the board's hers until she puts it away.
		const hers = !ways.length || asks ? undefined : picked ?? mine(job?.last ? job.trains[0]!.train : null) ?? way?.rows[0];
		if (hers?.service !== s.mine) this.#picked = false;
		s.mine = hers?.service ?? null;
		const next = soonest(this.game.line, this.game.at, rows, s.mine).sort((a, b) => of(a).left - of(b).left);
		// Once the last one's gone there's nothing to wait for, only what's still on its way in.
		s.see(this.game.railway.timetable, now, this.game.live, this.game.closed ? [] : rows, this.game.live ? (trip) => this.game.railway.front(trip) : undefined, this.game.alerts.closed);
		s.left = hers ? of(hers).left - this.#early(hers) : Infinity;
		this.awaited = this.game.closed ? [] : next.map((r, i) => ({ n: i + 1, service: r.service, to: this.game.line.stations[this.game.trains.ends(r)]!.name, when: of(r).when, left: of(r).left, mine: r.service === s.mine, direction: r.direction, homeward: this.game.trains.homeward(r.direction, this.game.stations[r.to]), aboard: s.state.trains[r.service]?.now ?? s.lamps.find((l) => l.id === r.service)?.load ?? 0, prize: this.prize(r, r.load), worth: this.prize(r, r.load, 1) }));
	}
	switching(): void {
		// The platform's still there. Its trains come in, open their doors and go, whoever's looking.
		this.game.trains.platform();
		const s = this.switches;
		if (!s) return this.#toPlatform();
		if (this.result) { if ((this.#endsIn -= STEP) <= 0) this.#toPlatform(); return; }
		// Her train always comes first. Once it's about to pull in that's the end of it, and with no time to finish she goes at once.
		const { left } = s, open = this.game.trains.sides.flatMap(({ trains }) => (trains.open ? trains.row! : []));
		if (open.some((r) => r.service === s.mine)) return this.#seesIn();
		if (Math.abs(this.game.trains.platformNow - this.awaitedAt) >= 500) this.#await();
		// Buses have taken over here, both ways.
		if (!this.game.closed && !this.awaited.length && this.game.alerts.buses.length) return this.putDown(true);
		const doors = this.awaited.find((a) => a.mine)?.left ?? Infinity;
		if (left - s.left > SOONER && doors < NEAR) return this.#called();
		if (s.left <= 0) return this.#seesIn();
		if (this.game.newsLeft > 0 && (this.game.newsLeft -= STEP) <= 0) this.game.news = '';
		if (this.asking.length) return;
		this.#clacks(s.step(STEP));
		const { offers, picks, taking } = s.state, all = taking === null ? offers : [...picks, taking];
		if (all.length !== this.choices.length) this.choices = all.map((id) => s.board.picks[id]!);
	}
	/** How many things she's been paid with on this wait. */
	#paid = 0;
	#owes(won = false): void { this.marks = won ? { on: PAYS, of: PAYS, won } : this.#paid < AT_MOST ? { on: this.clean.now % PAYS, of: PAYS, won } : null; }
	#keepWait(): void { const { way, by, kept, numbers } = this.switches!; this.game.save.wait = { at: this.game.shift!.here, line: this.game.line.id, ...(way !== null && { way }), ...(by !== null && { by }), when: Date.now(), paid: this.#paid, board: kept, numbers: { ...numbers } }; this.game.keep(); }
	#clacks(all: Clack[]): void {
		for (const h of all) {
			if (h.type === 'gone') this.game.sounds.link(h.n); else { const sound = CLACKS[h.type]; if (sound) this.game.sounds.play(sound); }
			if (h.type === 'kept' || h.type === 'missed') {
				const now = this.switches!.state.row, paid = h.type === 'kept' && this.#paid < AT_MOST && Math.floor(now / PAYS) > Math.floor(this.clean.now / PAYS);
				this.clean = { now, best: Math.max(this.clean.best, now) };
				this.game.save.rows = { ...this.game.save.rows, [this.game.line.id]: { ...this.clean } };
				if (paid) { this.#paid++; this.#gets(this.game.shift!.turnsUp()); }
				this.#owes(paid);
			}
			if (h.type === 'marked') this.#owes();
			// Kept as it happens. A phone can drop the page any time it's out of sight.
			if (KEEPS.has(h.type)) this.#keepWait();
		}
	}
	/** Something's turned up on the platform. At home it's put away with the rest, and out on a trip it's in her pocket. */
	#gets(found: Found): void {
		const { run } = this.game.shift!;
		if (this.game.atHome) { this.game.save.purse = pocket(this.game.content, $state.snapshot(this.game.save.purse), [found]); this.game.shift!.getReady({ ready: this.game.house.ready }); this.game.news = `${this.game.finding([found])}.`; } else { run.found.push(found); this.game.save.camp = this.game.shift!.camp(); this.game.news = this.game.justFound(); }
		this.game.newsLeft = 4;
	}
	/** Takes one of the two, between trains. */
	take(which: number): void { if (this.game.settled) this.switches?.choose(which); }
	/** Something's come off her train, on the board. */
	fell(): void { this.game.sounds.play('die'); }
	/** Whether her train's near enough to say so. */
	get warned(): boolean { const mine = this.awaited.find((a) => a.mine); return !!mine && this.switches!.left < WARN; }
}
