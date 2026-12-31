import type { Art } from '../art/check.ts';
import type { FightContent } from '../rules/content.ts';
import type { Fight, Run } from '../rules/state.ts';

interface Spot { x: number; y: number }
/** How long after her it comes in, how fast it goes, how close behind her it stays and how far ahead she has to get before it hurries. */
const PACE = { after: 0.7, walk: 58, run: 118, near: 26, far: 52, stride: 5 };

/**
 * What goes where she goes at home. It's only drawn: the rules know which way she came in and where it settles, and nothing bumps into
 * it on the way. In a passage it keeps behind her. In a room, or a passage with a spot for it, it comes in after her and goes to its spot, and `there` is when the
 * drawing of it in its spot takes over.
 */
export class Follower {
	x: number; y: number; left: boolean; there = false;
	#wait: number; #walked = 0; #going = false;
	private constructor(readonly thing: string, private to: Spot | null, from: Spot, waits: boolean, left: boolean) { this.x = from.x; this.y = from.y; this.left = left; this.#wait = waits ? PACE.after : 0; }

	/** Whatever's coming with her into this room, if anything is. Without a way she came in by, it's been waiting here, looking at the door. */
	static of(art: Art, content: FightContent, run: Run): Follower | null {
		const fight = run.fight!, { player: p, came } = fight, thing = Object.entries(content.keeps).find(([id, k]) => k.follows && run.has.includes(id))?.[1].follows;
		if (!thing) return null;
		const rests = !!content.rooms[fight.room]!.roams;
		if (fight.kind === 'passage' && !rests) return new Follower(thing, null, came ?? { x: p.x + p.face * PACE.near, y: p.y + 4 }, !!came, came ? p.face < 0 : p.face > 0);
		const to = (fight.kind === 'home' || rests) && came ? resting(art, content, fight) : null;
		return to && new Follower(thing, to, came!, true, to.x < came!.x);
	}

	step(dt: number, her: Spot): void {
		this.#going = false;
		if (this.there || (this.#wait -= dt) > 0) return;
		const to = this.to ?? her, dx = to.x - this.x, dy = to.y - this.y, off = Math.hypot(dx, dy), stop = this.to ? 0 : PACE.near;
		if (this.to ? off < 1 : off <= stop + 1) { this.there = !!this.to; return; }
		const go = Math.min(off - stop, (!this.to && off > PACE.far ? PACE.run : PACE.walk) * dt);
		// It's only drawn from the side, so it goes at a slant and then along, and never straight up or down for long.
		const down = Math.sign(dy) * Math.min(Math.abs(dy), go * (Math.abs(dx) > Math.abs(dy) ? 0.6 : 0.8)), along = Math.sign(dx) * Math.min(Math.abs(dx), Math.sqrt(go * go - down * down));
		this.x += along; this.y += down;
		if (Math.abs(dx) > 2) this.left = dx < 0;
		this.#walked += go; this.#going = true;
	}
	/** Whether it stays behind her, and has no spot in here to go to. */
	get stays(): boolean { return !this.to; }
	/** Whether it's come in yet. */
	get here(): boolean { return this.#wait <= 0 && !this.there; }
	get frame(): string { return this.#going ? `walk${1 + Math.floor(this.#walked / PACE.stride) % 4}` : 'whole'; }
}

/** Where it settles in this room, and what it looks like there. Its spot has a thing to it, or it's lying on something that's drawn with the room. */
export function resting(art: Art, content: FightContent, { room, roam }: Pick<Fight, 'room' | 'roam'>): (Spot & { kind: string }) | null {
	const spot = roam === null ? undefined : content.rooms[room]!.roams?.[roam];
	if (!spot) return null;
	if (spot.thing) return { kind: spot.thing, x: spot.x!, y: spot.y! };
	const stands = content.rooms[room]!.theme ? undefined : art.home.camp.stands.find((s) => s.roam === roam);
	return stands ? { kind: stands.draw, x: stands.x, y: stands.y } : null;
}
