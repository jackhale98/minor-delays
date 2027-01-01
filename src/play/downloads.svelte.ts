import { passagesOf, unlockable } from '../rules/home.ts';
import type { Fight, Input } from '../rules/state.ts';
import { canKeep } from './save.ts';
import { Version, WHILE_GONE } from './version.ts';
import { Part, testing } from './part.ts';

/** How near the way to another line she is when it's clear that's where she's going, in game pixels. */
const HEADING = 170;
/** How long she waits with nothing on screen before she's told why, in milliseconds. */
const PATIENT = 4000;
/** How long "Try again" stays down once she's pressed it, in milliseconds: at least this, and at most, however long it takes to hear anything. */
const PRESSED = { least: 700, most: 3000 };
/** How long it has to have been quiet before it gets what she might want later, in seconds. */
const QUIET = 3;
/** What she's told when a line's drawings haven't come. The page itself says the same when it's the game that hasn't. */
export const LATE = 'We are experiencing minor delays.';
/** What's still to come from the site while she's playing: other lines' drawings, and a newer game. */
export class Downloads extends Part {
	readonly #version = new Version();
	/** She's pressed Reload, and the new version is on its way. */
	reloading = $state(false);
	/** Whose drawings there have to be before she can start: the line she's on, and the one she'd be on if she went back home. The ?test page goes anywhere, so that's all of them. */
	get needs(): string[] { const { camp } = this.game.save; return testing() ? this.game.deliveries.all : [...new Set([camp?.at?.line ?? this.game.roomLine(), this.game.roomLine()])]; }
	/** The lines on the far side of a way through: a room at home's own, or every one a passage goes to. */
	#linesOf(room: string): string[] { const { rooms } = this.game.content, { line, leads } = rooms[room]!; return line ? [line] : Object.values(leads ?? {}).flatMap((l) => rooms[l.room]!.line ?? []); }
	/** Whether all of those can be drawn. */
	#there(room: string): boolean { return this.#linesOf(room).every((id) => this.game.deliveries.has(id)); }
	/** Every room at home, and every passage between them. */
	readonly #ways = Object.keys(this.game.content.rooms).filter((id) => this.#linesOf(id).length);
	/** How many seconds in a row there's been nothing going on. */
	#quiet = 0;
	/**
	 * Sends for other lines' drawings, so they're here by the time she is. The line that's open on the map, and one she's by the way to, come
	 * straight away. Any others she can ride come one at a time once it's quiet, after the music.
	 */
	sendFor(): void {
		const { fight } = this.game.shift?.run ?? {}, { content } = this.game, { up } = this.game.map;
		if (!fight || this.game.screen === 'late') return;
		if (!this.game.resting && fight.kind !== 'passage') { this.#quiet = 0; return; }
		const { run } = this.game.shift!, { player: p, room } = fight, can = unlockable({ content, run, fight }), ways = passagesOf(content, room).filter((id) => content.rooms[id]!.open || run.opened.includes(id) || can.includes(id));
		const by = ways.filter((id) => Object.values(content.rooms[id]!.leads!).some((l) => l.room === room && Math.hypot(l.x - p.x, l.y - p.y) < HEADING));
		this.game.deliveries.want([...(this.game.screen === 'map' && up && this.game.hers.includes(up) ? [up] : []), ...by.flatMap((id) => this.#linesOf(id))]);
		if (++this.#quiet > QUIET) this.game.deliveries.quietly([...this.game.hers, ...ways.flatMap((id) => this.#linesOf(id))]);
	}
	/** What she's waiting to go on with, for which lines, and since when. */
	#next: { lines: readonly string[]; then: () => void; since: number } | null = null;
	/** Whether she's been told why, and if so, whether it's only slow. And what she can do besides wait, if there's anything. */
	late = $state<'' | 'slow' | 'failed'>(''); back = $state.raw<(() => void) | null>(null);
	/** Goes on once these lines can be drawn, which nearly always they can be. Until then that's all there is on screen, and it goes on asking. */
	once(lines: readonly string[], then: () => void, back: (() => void) | null = null): void {
		if (lines.every((id) => this.game.deliveries.has(id))) return then();
		this.#next = { lines, then, since: Date.now() };
		this.late = '';
		this.asking = false;
		this.back = back && (() => { this.#next = null; back(); this.game.settle(); });
		this.game.deliveries.want(lines, true);
		this.game.deliveries.hurry(lines);
		this.game.controls.letGo();
		this.game.screen = 'late';
		this.game.settle();
	}
	waitsFor(): void {
		const { lines, then, since } = this.#next!;
		if (lines.every((id) => this.game.deliveries.has(id))) { this.#next = null; return then(); }
		this.late = this.game.deliveries.failed(lines) ? 'failed' : Date.now() - since > PATIENT ? 'slow' : '';
		const pressed = Date.now() - this.#pressed;
		if (this.asking && (pressed >= PRESSED.most || (pressed >= PRESSED.least && !this.game.deliveries.asks(lines)))) this.asking = false;
	}
	/** Whether she's just pressed "Try again", and when. */
	asking = $state(false); #pressed = 0;
	/** She's asked it to try again. If the file's gone, that's a look for a newer game as well. */
	tryAgain(): void {
		if (this.game.screen !== 'late' || this.asking) return;
		this.asking = true;
		this.#pressed = Date.now();
		if (this.game.deliveries.gone) void this.outdated(0);
		this.game.deliveries.again();
	}
	/** The way through that hasn't taken her because what's there can't be drawn yet, and how she was pushing at it. She's still there until she goes anywhere else, or does anything else. */
	stuckAt: { to: string; fight: Fight; x: number; y: number } | null = null;
	/** At the way to a room that isn't here yet, she stops as she would at a closed gate. If she's still there when it comes, it takes her then. */
	atWay(input: Input): void {
		const shift = this.game.shift!, fight = shift.run.fight!, { x, y } = input, unseen = input.unseen = this.#ways.filter((id) => !this.#there(id)), to = unseen.length || this.stuckAt ? shift.walksTo(input) : null;
		if (to && unseen.includes(to)) {
			const lines = this.#linesOf(to);
			this.game.deliveries.want(lines);
			if (this.stuckAt?.to !== to) this.game.deliveries.hurry(lines);
			this.stuckAt = { to, fight, x, y };
			Object.assign(input, { x: 0, y: 0, dash: false });
			return this.#notYet();
		}
		const at = this.stuckAt;
		if (!at) return;
		if (at.fight !== fight || (to !== at.to && (Math.hypot(x, y) > 0.2 || input.dash || input.special || input.bait))) this.stuckAt = null;
		else if (unseen.includes(at.to)) { if (!this.game.message || this.game.message === LATE) this.game.say(LATE, 1.5); } else if (shift.walksTo({ ...input, x: at.x, y: at.y }) === at.to) Object.assign(input, { x: at.x, y: at.y }); else this.stuckAt = null;
	}
	/** She's told it isn't here yet. If she'd need a newer game for it, that's what she's asked about. */
	#notYet(): void {
		if (this.game.deliveries.gone && this.#version.another && !this.game.begun && this.#safeToReload) this.game.stop('version'); else this.game.say(LATE, 1.5);
	}
	/** A line's drawings aren't up there under the name this game knows, so there may be a newer one. With nothing on screen to lose it goes straight to that, and otherwise she's asked as usual. */
	async outdated(least = WHILE_GONE): Promise<void> {
		await this.#version.look(Date.now(), least);
		if (this.game.screen !== 'late') return this.offerNew();
		if (this.reloading || !this.#version.another || (this.game.shift && !this.#safeToReload)) return;
		this.reloading = true;
		const version = await this.#version.fetch(this.needs);
		if (version && this.game.screen === 'late') return this.#version.reload(version);
		this.reloading = false;
	}
	/** Whether everything will still be there after. */
	get #safeToReload(): boolean { return this.game.kept && canKeep(this.game.store); }
	/** The page is in front again, after something else was. */
	returned(): void { this.#version.returned(); this.game.deliveries.again(); this.lookForNew(); }
	/** The phone has a signal again. */
	retry(): void { this.game.deliveries.again(); }
	lookForNew(): void { void this.#version.look(Date.now()).then(() => this.offerNew()); }
	/** Asks to reload for a new version, once there's nothing to lose by it: at home, with nothing started, no menu up and everything saved. */
	offerNew(): void {
		if (!this.#version.newer || this.game.screen !== 'play' || this.game.trains.skipped || this.game.moved) return;
		this.game.lookRound();
		if (this.game.begun) return;
		if (this.#safeToReload) this.game.stop('version');
	}
	#presses = 0;
	async reload(): Promise<void> {
		if (this.reloading) return;
		const press = ++this.#presses;
		this.reloading = true;
		const version = await this.#version.fetch(this.needs);
		// She can back out while it's coming, and be on a train by the time it's here. Or she's pressed it again since, and that one's still going.
		if (!this.reloading || press !== this.#presses) return;
		if (version) return this.#version.reload(version);
		this.later();
		this.game.say('No connection', 2.5);
	}
	later(): void { this.reloading = false; this.#version.later(); this.game.resume(); }
}
