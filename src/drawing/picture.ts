import type { Art } from '../art/check.ts';
import { Wardrobe } from '../art/wear.ts';
import type { FightContent, Room } from '../rules/content.ts';
import type { Fight } from '../rules/state.ts';
import type { Big } from './bosses.ts';
import { Effects } from './effects.ts';
import { Growing } from './growing.ts';
import { Hose } from './hose.ts';
import { Monsters } from './monsters.ts';
import { oval } from './paint.ts';
import type { Parts, Stance } from './parts.ts';
import { type Memory, remember } from './pose.ts';
import type { Dress, Painted, Where } from './rooms.ts';
import { Screens } from './screens.ts';
import type { Shut } from './shut.ts';
import type { Sprite, Sprites } from './sprites.ts';
import { Tanks } from './tanks.ts';
import { tall } from './things.ts';
import type { Trains } from './trains.ts';
import { fit, type View } from './view.ts';

/** What everything on screen is drawn with, and what it goes by. The scene keeps it up to date, and every piece of the picture reads it. */
export class Picture {
	readonly g: CanvasRenderingContext2D;
	readonly wardrobe: Wardrobe;
	/** What tools look like, by the thing each one is. They lie in a case. */
	readonly tools: ReadonlySet<string>;
	view: View = fit(852, 393);
	clear = { left: 0, right: 0, top: 0, buttons: 0, stack: { wide: 0, high: 0 } };

	// The room she's in.
	fight: Fight | null = null;
	where: Where | null = null;
	room: Painted | null = null;
	dressed: Dress | null = null;
	/** What closes off the rest of the room, in a fight that's only on part of one, and the room it's part of. */
	shut: Shut | null = null; whole: Room | null = null;
	trains: Trains | null = null;
	/** The ones along the bottom. */
	lower: Trains | null = null;
	/** The big one in here, if there is one. */
	boss: Big | null = null;
	effects: Effects; growing: Growing; monsters: Monsters; screens: Screens; hose: Hose; tanks: Tanks; parts!: Parts;
	who: Memory = remember();

	// How things are just now.
	/** How much of the usual dark there is inside, and how far the lights have come up. */
	dim = 1; lit = 0;
	/** Where the left of the screen is in the room. */
	camera = 0;
	unread = false; enough = false;
	/** How far up to the street she's got, if she's on her way. */
	climbs: number | null = null;
	/** What the sky's like now, for the light that comes down from the street. */
	sky = 'night';
	/** The tool she's holding up. */
	holds: string | null = null;
	/** How long ago she bought something, in seconds. */
	sold: number | null = null;

	constructor(canvas: HTMLCanvasElement, readonly art: Art, readonly content: FightContent, readonly calm: boolean, readonly sprites: Sprites) {
		this.g = canvas.getContext('2d', { alpha: false })!;
		this.tools = new Set(Object.values(content.tools).flatMap((t) => t.thing ?? []));
		this.wardrobe = new Wardrobe(art);
		this.effects = new Effects(art);
		this.growing = this.#grows();
		this.monsters = this.#habits();
		this.screens = new Screens(this.g, art, sprites, content, calm);
		this.hose = new Hose(this.g, art.palette, calm);
		this.tanks = new Tanks(this.g, art.palette, calm);
	}
	/** Forgets whatever was in the last room. */
	clean(): void {
		this.effects = new Effects(this.art, !this.room!.above);
		this.growing = this.#grows();
		this.monsters = this.#habits();
		this.screens = new Screens(this.g, this.art, this.sprites, this.content, this.calm);
		this.hose = new Hose(this.g, this.art.palette, this.calm);
		this.tanks = new Tanks(this.g, this.art.palette, this.calm);
	}
	#grows(): Growing { return new Growing(this.content, (t) => tall(this, t)); }
	#habits(): Monsters { return new Monsters(this.g, this.sprites, this.wardrobe, this.content, this.art.palette, this.calm, (e) => this.worn(e)); }

	put(s: Sprite, x: number, y: number): void { this.g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); }
	shadow(x: number, y: number, width: number): void { const g = this.g; g.globalAlpha = 0.4; oval(g, '#04161b', x, y, width / 2, 1.5); g.globalAlpha = 1; }
	blink(times: number, now = this.fight!.time): boolean { return !this.calm && Math.floor(now * times) % 2 === 1; }
	/** What a nest's drawn as because of the room, and from which side. */
	stance({ kind, x = 0, y = 0 }: { kind: string; x?: number; y?: number }): Stance | null { return this.content.enemies[kind]!.rooted && this.fight ? this.parts.stance({ content: this.content, fight: this.fight }, { x, y }) : null; }
	/** Growth in what this stretch of the line gives it to wear. A nest that's back at a lit station is in whatever's broken there. */
	worn(e: { kind: string; twist?: string; pried?: true; x?: number; y?: number }) { const stance = this.stance(e); if (stance) return { id: `in/${stance.thing}`, sheet: this.art.things[stance.thing]! }; const into = this.content.enemies[e.kind]!.rooted && this.fight?.back?.thing; return into ? this.wardrobe.into(into, this.art.things[into]!) : this.wardrobe.of(e.kind, e.pried ? undefined : this.fight?.wears[e.kind], e.twist); }
}
