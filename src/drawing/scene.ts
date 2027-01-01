import type { Art } from '../art/check.ts';
import { note, type Notes, type Palette } from '../art/grids.ts';
import { carOf, type Lamp } from '../art/places.ts';
import { type Hour, passing } from '../art/views.ts';
import { Wardrobe } from '../art/wear.ts';
import { stationLamps } from '../rules/lamps.ts';
import type { Build, FightContent, Room, Use } from '../rules/content.ts';
import { atGap } from '../rules/cars.ts';
import { beaten, tucked, turned } from '../rules/beyond.ts';
import { hung } from '../rules/cabinet.ts';
import { bossIn, isBoss } from '../rules/boss.ts';
import { pieces, plans, stands, upNow } from '../rules/builds.ts';
import { atPlatform, dashes, safe, STEP } from '../rules/fight.ts';
import { flight } from '../rules/fling.ts';
import { roomFor, unlockable } from '../rules/home.ts';
import { clamp, frozen, gift, SETTLES } from '../rules/hits.ts';
import { head, heavy, lands, STOP, stopsAt, worthIt } from '../rules/heft.ts';
import { pressure, spraying } from '../rules/hose.ts';
import { RATTLE, unseen } from '../rules/surroundings.ts';
import type { Fight, Growth, Over, Run, Shot, ThingHere } from '../rules/state.ts';
import { stuck } from '../rules/parts/doors.ts';
import { ahead, trackOf } from '../rules/track.ts';
import { Aboard } from './aboard.ts';
import { Looming } from './boss.ts';
import { Blaze } from './fire.ts';
import { arrows, bogged, climbs, fill, filledAt, flood, openings, signs, sunk, wading } from './beyond.ts';
import { borrowed, dress, hourOf, skyOver } from './dress.ts';
import { Effects, GETS } from './effects.ts';
import { DIM, lamps } from './flicker.ts';
import { Follower, resting } from './follower.ts';
import { type Dying, gone, Growing } from './growing.ts';
import { fallsShort, Hose, jetOf } from './hose.ts';
import { NOSE, spurts, type Washer } from './washer.ts';
import { Mirrors } from './mirrors.ts';
import { Monsters } from './monsters.ts';
import { block, line, oval, ring, stamp } from './paint.ts';
import { keeper, Parts } from './parts.ts';
import { type Memory, flashes, frameOf, pose, type Pose, remember, selling, STEPS, STRIDE, watch } from './pose.ts';
import { type Dress, outside, type Painted, paintRoom, Passing, type Scraps, UNDER, type Where } from './rooms.ts';
import { Shut } from './shut.ts';
import { type Meeting, Ride } from './ride.ts';
import { Roosting } from './roosting.ts';
import { Runaway } from './runaway.ts';
import { Screens } from './screens.ts';
import { blank, glow, type Sprite, Sprites } from './sprites.ts';
import { CLIMB, climbing, leftward, shines } from './stairs.ts';
import { Tanks } from './tanks.ts';
import { HEAD, Street } from './street.ts';
import { type TrainId, Trains } from './trains.ts';
import { camera, type Clear, fit, ROOM, tilt, type View } from './view.ts';
import { waking } from './waking.ts';

/** How much higher she is for each row she goes up the picture, on steps that go straight up it. */
const CLIMBS = 0.65;

/** A train at the platform: how far along it is, in game pixels from where it stops, whether its doors are open, and how far, from 0 to 1. */
export interface TrainHere { x: number; open: boolean; doors: number; who: TrainId }
export interface Station { name: string; color: string; /** The line's three on the map. */ colors?: readonly string[]; /** How many stations' pages she's read. */ read?: number; /** What's riding in her car. */ rider?: string; /** What the sky is like now: one of the hours in a windows.json. */ sky?: string }
/** What the rules don't know, and the picture needs. */
export interface Extras { /** Whether there's something here she hasn't read, or below here she hasn't found. It catches the light, or the way down to it does. */ unread?: boolean; /** Whether she can pay for something at whatever's here that sells things. */ enough?: boolean; /** The tool she's just picked up, by the thing it looks like. She holds it up. */ holds?: string | null; /** How far she's got, from 0 to 1, if she's on her way up to the street. */ climbs?: number | null; train: TrainHere | null; /** The next one due, to get it painted before it's seen. */ soon?: TrainId | null; /** The same at the bottom edge, where there's a track there too. */ below?: Pick<Extras, 'train' | 'soon'>; /** Whether the sign's up over a platform, with nothing in on the track below. */ sign?: boolean; /** Which ends of the platform are ways out, because nothing's due that way. */ exits: { down: boolean; up: boolean }; /** Where she goes up to the street, if there's a bus from here. */ stairs?: Use | null; /** Behind a menu nothing moves, so the picture mustn't be caught mid-shake. */ still?: boolean; /** What a station is called, by its id. */ name: (station: string) => string; /** The real trains she meets on a quiet ride. Only ones that are really out there. */ meets?: readonly Meeting[]; stick: { x: number; y: number; pushX: number; pushY: number } | null }

/** The row for the arrow out of an end that has stairs in it. */
const BY_STAIRS = 152;
const PERSON = 'track-walker';
/** How far out the ring round her feet is that says how far something heavy's wound up. It's wider than a mark of where something's about to land on her, so both can be seen. */
const AROUND = { across: 19, deep: 10, dots: 16 };
/** How high growth goes that's been sent up over everything. */
const FLIES = 46;
/** How far down her boots go in a soft floor. */
const BOOTS = 5;
/** How much further back something that's been flattened is drawn, so whatever's on top of it covers it. */
const FLAT = 40;
/** Shots leave the tip of the tool and sink to the height of the growth, over this many pixels. */
const FLIGHT = { to: 5, over: 26 };
/** Seconds it takes a place in the dark to turn into the same place with its lights on. */
const FADES = 0.8;
/** Seconds the picture takes to go to the top for the sign, or back down to see a train in below. */
const GLIDES = 0.6;
const ease = (k: number) => k * k * (3 - 2 * k);
/** How much is shown past the right end of a room when the way up to the street is out there. */
const PAST = 100;
/** How much there is to see past the ends of a room that's only part of one. At the left it's only a sliver, because a new player starts by that end, and any more would put the far nest under the buttons. */
const EDGE = 26, SLIVER = 4;
/** How much there has to be on the screen behind her before it leans toward the farthest nest, and how much room that nest takes, to be clear of the buttons. */
const BEHIND = 44, NEST = 18;
/** How long spit lasts in the rules, and how fast it sinks to the height it's really at. */
const SPIT = { left: 4, sinks: 5 };
const GLOW = 0.26;
/** How far the glow goes round spit, and round her once she's charged. */
/** The ring at her feet while whatever hurt her is about to be sorry. */
/** The mark over her head, the way it's drawn in comics. */
const CROSS = [[0, 2, 3, 1], [2, 0, 1, 3], [5, 2, 3, 1], [5, 0, 1, 3], [0, 5, 3, 1], [2, 5, 1, 3], [5, 5, 3, 1], [5, 5, 1, 3]] as const;
const SORE = { on: '#ff5a4d', off: '#b3322c' };
const LAMP = { spit: 11, charged: 26 };
/** The color a kind of growth glows, and how far. */
const shine = (notes: Notes, palette: Palette): [string, number] => [palette[String(notes.glow?.[0] ?? 'P')]!, note(notes, 'glow', 14, 1)];
/** How much of the way she walks what's outside moves by, next to what it does behind a train. */
const AMBLE = 0.3;
/** How far to her right the boards are, when she's in place to put something up. */
const BOARDS = 20;
/** How hard the room shakes on the last beat before a boss is up. The ones before are softer. */
const JUMPS = 5;

/** Draws one shift. Call `step` after every step of the rules and `draw` for every frame on screen. */
export class Scene {
	view: View = fit(852, 393);
	readonly #g: CanvasRenderingContext2D;
	readonly #wardrobe: Wardrobe;
	/** Where each shot set out, and how far from there it was drawn. */
	readonly #from = new WeakMap<Shot, { x: number; y: number; offX: number; offY: number }>();
	readonly #waters = new Map<string, HTMLCanvasElement>();
	#pool = (([canvas, g]) => ({ canvas, g }))(blank(1, 1));
	#shade = blank(1, 1);
	#clear = { left: 0, right: 0, top: 0, buttons: 0, stack: { wide: 0, high: 0 } };
	#fight: Fight | null = null;
	#room: Painted | null = null;
	/** What goes by the windows, and how much of the usual dark there is inside. */
	#passing: Passing | null = null; #dim = 1;
	/** What a bus is out on. */
	#street: Street | null = null;
	#trains: Trains | null = null;
	/** The ones along the bottom. */
	#lower: Trains | null = null;
	/** A quiet ride is seen from the seats. */
	/** Which beat it is, while a boss gets up. */
	#beat = 0;
	#ride: Ride | null = null; #meets: readonly Meeting[] = [];
	#effects: Effects;
	#growing: Growing;
	#monsters: Monsters;
	#screens: Screens; #parts: Parts;
	#who: Memory = remember();
	/** Finds the drawings for a room, if its place has any. */
	dress: (where: Where, run: Run) => Dress | null = (where, run) => dress(this.art, where, run);
	#dressed: Dress | null = null;
	/** The big one in here, if there is one. */
	#boss: Looming | Aboard | Mirrors | Runaway | Roosting | null = null; #fire: Blaze | null = null;
	#where: Where | null = null;
	/** What closes off the rest of the room, in a fight that's only on part of one, and the room it's part of. */
	#shut: Shut | null = null; #whole: Room | null = null;
	/** What comes in after her, and its spot in here, where it isn't until it's got there. */
	#follows: Follower | null = null; #rests: ReturnType<typeof resting> = null;
	#hose: Hose; #tanks: Tanks;
	#speed = 0; #gone = 0; #lit = 0; #camera = 0; #top = 0;
	/** Whether the picture's to stay at the top for the sign, and how far it's got, from 0 to 1. It's there already in a place she's just come to. */
	#sign = false; #stays: number | null = null;
	#unread = false; #enough = false;
	/** The same place as it was in the dark, and how much of it still shows. */
	#was: HTMLCanvasElement | null = null; #fades = 0;
	/** How far up to the street she's got, if she's on her way. */
	#climbs: number | null = null;
	/** What the sky's like now, for the light that comes down from the street. */
	#sky = 'night';
	/** And what it was when the room was painted. */
	#hour: string | undefined;
	/** What tools look like, by the thing each one is. They lie in a case. */
	readonly #tools: ReadonlySet<string>;
	/** The one she's holding up. */
	#holds: string | null = null;
	/** How long ago she bought something, in seconds. */
	#sold: number | null = null;

	constructor(readonly canvas: HTMLCanvasElement, readonly art: Art, readonly content: FightContent, /** Less movement, for people who ask their phone for that. */ readonly calm = false, /** Another scene's drawings, to share. */ readonly sprites = new Sprites(art)) {
		this.#g = canvas.getContext('2d', { alpha: false })!;
		this.#tools = new Set(Object.values(content.tools).flatMap((t) => t.thing ?? []));
		this.#wardrobe = new Wardrobe(art);
		this.#effects = new Effects(art);
		this.#growing = new Growing(content, (t) => this.#tall(t));
		this.#monsters = this.#habits();
		this.#screens = new Screens(this.#g, art, this.sprites, content, calm);
		this.#hose = new Hose(this.#g, art.palette, calm);
		this.#tanks = new Tanks(this.#g, art.palette, calm);
		this.#parts = this.#does();
	}
	#once = keeper();
	#does(): Parts { return new Parts({ g: this.#g, art: this.art, sprites: this.sprites, calm: this.calm, once: this.#once, hour: () => this.#sky, behind: ({ run, fight }, at, image) => this.#behind(run, fight, at, { image, x: -image.width / 2, y: -image.height }, image.width / 2) }); }
	#habits(): Monsters { return new Monsters(this.#g, this.sprites, this.#wardrobe, this.content, this.art.palette, this.calm, (e) => this.#worn(e)); }

	/** The size of the screen in its own pixels, and what's over the edges of it. */
	resize(width: number, height: number, clear: Clear = { left: 0, right: 0, top: 0, buttons: 0 }): View {
		const v = this.view = fit(width, height), up = (n: number) => Math.ceil(n / v.scale);
		Object.assign(this.canvas, { width: v.columns, height: v.rows });
		this.#g.imageSmoothingEnabled = false;
		this.#shade = blank(v.columns, v.rows);
		this.#clear = { left: up(clear.left), right: up(clear.right), top: up(clear.top), buttons: up(clear.buttons), stack: { wide: up(clear.stack?.wide ?? 0), high: up(clear.stack?.high ?? 0) } };
		return v;
	}

	/** What's outside at this hour, and what's in here in the light of it. */
	#daylight(run: Run, here: Station): void {
		const fight = run.fight!, where = this.#where!, { theme } = this.content.rooms[fight.room]!;
		const over = fight.kind === 'beyond' ? skyOver(this.art, theme!, fight.room) : undefined, hour = over ? over.hours[here.sky ?? 'night'] ?? null : fight.kind === 'beyond' ? null : hourOf(this.art, run.at.line, fight.open, here.sky), car = fight.kind === 'car', id = over ? theme! : carOf(run.at.line), view = over ?? this.art.views[id];
		const outside = view && (car || hour) ? new Passing(this.art.palette, this.art.shades, { ...this.art.places[id]!, ...borrowed(this.art, passing(view)) }, view, hour, (car || fight.kind === 'tunnel' ? ahead(trackOf(run), run.at.station, run.direction)[0] : run.at.station) ?? '') : null;
		this.#passing = car || over ? outside : null;
		if (!car) where.behind = outside;
		this.#paint(this.#sunny(this.dress(where, run), car ? hour : null), this.art.things.scraps?.frames);
		this.#dim = hour?.dark ?? 1;
		this.#hour = here.sky;
	}
	/** Only part of a room is painted as the whole of it, so nothing moves when the rest of it opens. */
	#paint(dress: Dress | null, scraps?: Scraps): void {
		const { part = 0 } = this.content.rooms[this.#fight!.room]!, at = (all: Lamp[]) => all.map((l) => ({ ...l, x: l.x - part })), made = paintRoom(this.#where!, this.art.palette, this.#dressed = dress, scraps);
		this.#room = part ? { ...made, from: made.from - part, lamps: at(made.lamps), then: made.then && at(made.then) } : made;
	}
	#enter(run: Run, here: Station): void {
		const fight = run.fight!, room = this.content.rooms[fight.room]!, { part } = room, whole = this.#whole = part === undefined ? null : Object.values(this.content.rooms).find((r) => r.before === fight.room)!;
		this.#shut = whole && new Shut(part!, whole.width - part! - fight.width, fight.width, fight, fight.player.x, room.things.flatMap(({ thing, x, y, box }) => (thing && box && !whole.things.some((t) => t.thing === thing) ? [{ thing, x, y }] : [])));
		const where: Where = { kind: fight.kind === 'station' && room.kind === 'stop' ? 'stop' : fight.kind, width: whole?.width ?? fight.width, top: fight.top, bottom: fight.bottom, open: fight.open, name: here.name, color: here.color, colors: here.colors, doors: room.doors ?? [], read: here.read, rider: here.rider, ...(room.theme && { theme: room.theme, then: Object.keys(this.content.rooms).find((id) => this.content.rooms[id]!.before === fight.room) }), ...(fight.kind === 'beyond' && { ways: openings(this.content, run), turned: turned({ content: this.content, run }), end: room.fits === 'end', lights: fight.lights }), boss: bossIn(this.content, run.beyond?.place, fight.room) };
		this.#leave(fight);
		this.#stays = this.#was ? 0 : null;
		this.#fight = fight;
		this.#where = where;
		this.sprites.line = here.colors;
		this.#follows = Follower.of(this.art, this.content, run);
		this.#rests = this.#follows && !this.#follows.stays ? resting(this.art, this.content, fight) : null;
		this.#ride = fight.calm && Ride.drawn(this.art, run.at.line) ? new Ride(this.art, this.content, run, here.color, this.calm, here.sky, here.rider, here.colors) : null;
		this.#meets = [];
		if (this.#ride) return;
		this.#daylight(run, here);
		this.#street = fight.kind === 'bus' ? new Street(this.art, here.sky, this.calm, here.name) : null;
		if (atPlatform(fight) && (this.#trains?.line !== run.at.line || this.#trains.width !== fight.width)) [this.#trains, this.#lower] = [0, 1].map(() => new Trains(this.art, this.content, run.at.line, here.color, fight.width, where.doors)) as [Trains, Trains];
		this.#trains?.clear();
		this.#lower?.clear();
		this.#effects = new Effects(this.art, !this.#room!.above);
		this.#growing = new Growing(this.content, (t) => this.#tall(t));
		this.#monsters = this.#habits();
		this.#screens = new Screens(this.#g, this.art, this.sprites, this.content, this.calm);
		this.#hose = new Hose(this.#g, this.art.palette, this.calm);
		this.#tanks = new Tanks(this.#g, this.art.palette, this.calm);
		this.#parts = this.#does();
		this.#who = Object.assign(remember(), { x: fight.player.x, y: fight.player.y });
		this.#speed = this.#gone = 0;
		const its = this.content.enemies[where.boss?.kind ?? '']?.behavior, powered = its?.do === 'boss' && !where.boss!.still ? its.powered : undefined;
		// Wherever she can get off, she's on the back of a train.
		this.#boss = room.uses?.some((u) => u.does === 'alight') ? new Runaway(this.#g, this.art, this.content, room.theme!, fight, this.calm) : fight.boss?.within ? new Aboard(this.#g, this.art, this.content, fight.boss, { theme: room.theme!, line: run.at.line, color: here.color, width: fight.width }, this.calm) : powered && this.#dressed?.boss ? new Mirrors(this.#g, this.art.palette, this.#dressed, powered, this.calm, fight) : fight.boss?.roost && this.#dressed?.boss ? new Roosting(this.#g, this.art.palette, this.#dressed, fight, this.calm) : fight.boss && this.#dressed?.boss ? new Looming(this.#g, this.art.palette, this.#dressed, this.calm) : null;
		this.#fire = this.#boss instanceof Looming ? new Blaze(this.#g, this.art, this.content, this.#dressed!, this.calm) : null;
		// Once the end of a place is clear, its lights stay on.
		this.#lit = fight.lights === 'on' || (where.end && beaten(this.content, run)) ? 1 : 0;
	}

	/** Paints the room before anybody's looking. */
	ready(run: Run, here: Station): void { if (run.fight !== this.#fight) this.#enter(run, here); }
	/** Makes every drawing of whoever could be in here, one each time it's asked, so none has to be made in the middle of things. */
	*everyone(run: Run): Generator<void> {
		const { palette } = this.art, growth = Object.keys(this.content.enemies).map((kind) => this.#worn({ kind }));
		const feeds = [...new Set(run.fight?.things.map((t) => t.kind))].filter((kind) => this.content.things[kind]?.feeds);
		yield* this.sprites.all(PERSON, run.weapon, growth, feeds);
		glow(palette.p!, LAMP.spit);
		glow(palette.a!, LAMP.charged);
		for (const { sheet: { notes } } of growth) glow(...shine(notes, palette));
	}
	/** Something's been bought. It comes out once she's back from the menu. */
	sell(): void { this.#sold = 0; }
	#sunny(dress: Dress | null, hour: Hour | null): Dress | null { return dress && hour?.sun ? { ...dress, sun: hour.sun } : dress; }
	/** Growth in what this stretch of the line gives it to wear. A nest that's back at a lit station is in whatever's broken there. */
	#worn(e: { kind: string; twist?: string; pried?: true }) { const into = this.content.enemies[e.kind]!.rooted && this.#fight?.back?.thing; return into ? this.#wardrobe.into(into, this.art.things[into]!) : this.#wardrobe.of(e.kind, e.pried ? undefined : this.#fight?.wears[e.kind], e.twist); }
	/** After each step of the rules. */
	step(run: Run, here: Station): void {
		const { fight } = run;
		if (!fight) return;
		if (fight !== this.#fight) this.#enter(run, here);
		if (this.#ride) return this.#ride.step(run, STEP, this.#meets);
		const p = fight.player, { x, y } = this.#who;
		watch(this.#who, fight, STEP);
		this.#follows?.step(STEP, p);
		const s = { content: this.content, run, fight }, tip = () => this.#tip(run, fight);
		for (const h of fight.happened) {
			// Lightning that starts where she stands comes from what she's holding, unless she's dashing past. Chain goes off before she takes her step.
			const hers = h.type === 'arc' && p.dashing <= 0 && ((h.x === p.x && h.y === p.y) || (h.x === x && h.y === y));
			if (h.type === 'open' || h.type === 'turned') this.#paint(this.dress(Object.assign(this.#where!, { ways: openings(this.content, run), turned: turned({ content: this.content, run }) }), run));
			if (h.type === 'open' && this.#boss instanceof Mirrors) this.#boss.dress = this.#dressed!;
			if (h.type === 'built') {
				const { chalk, x, y } = pieces(this.content).find((b) => b.id === h.build)!;
				this.#paint(this.dress(this.#where!, run));
				this.#effects.dust(chalk?.x ?? x, chalk?.y ?? y - 6, chalk ? this.art.things[chalk.thing]!.frames.whole!.rows[0]!.length : 40);
			}
			const shook = this.#effects.shake;
			this.#effects.happen(this.#growing.happen(h, fight), hers ? this.#tip(run, fight) : null);
			// They come off the big wheel three or four a second, and the whole yard would never keep still.
			if (h.type === 'land' && this.#boss instanceof Mirrors) this.#effects.shake = shook;
			this.#monsters.happen(h);
			this.#screens.happen(h);
			this.#parts.happen({ fight }, h);
			this.#street?.happen(h, fight);
			this.#hose.happen(h, s, tip);
			this.#tanks.happen(h);
		}
		if (this.#sold !== null) this.#sold += STEP;
		if (this.#fades > 0) this.#fades -= STEP / FADES;
		if (this.#stays !== null) this.#stays = this.calm ? +this.#sign : clamp(this.#stays + (this.#sign ? STEP : -STEP) / GLIDES, 0, 1);
		this.#effects.step(STEP, p.x);
		const waits = this.#growing.dying.filter((d) => d.into && d.age < 0);
		this.#growing.step(fight, STEP);
		for (const d of waits) if (d.age >= 0) this.#effects.draws(d.kind, d.x, d.y, d.into!);
		// The whole room jumps on each beat as a boss gets up.
		const up = waking(fight.boss), beat = up ? Math.floor(up.beats) : 0;
		if (up && beat !== this.#beat) this.#effects.shake = Math.max(this.#effects.shake, JUMPS * up.push);
		this.#beat = beat;
		this.#monsters.step(fight, STEP, this.#street ? 0 : run.direction ? -1 : 1);
		this.#street?.step(fight, STEP);
		this.#screens.step(STEP);
		this.#hose.step(s, STEP, tip, () => this.sprites.grip(PERSON, this.#pose(run, fight)));
		this.#tanks.step(STEP);
		this.#boss?.step(fight, STEP);
		this.#fire?.step(fight, STEP);
		for (const c of this.#shut?.step(STEP, fight.over === 'lit' && !this.#boss?.dying) ?? []) this.#effects.clears(c.x, c.y);
		this.#growing.dying = this.#growing.dying.filter((d) => d.age < gone(this.#worn(d).sheet.notes));
		const braking = fight.stopping || fight.lurch > 0;
		// Held up, it slows evenly and then it's still. Otherwise it only ever gets nearer to stopping.
		if (fight.kind === 'car' && stuck(fight)) this.#speed = Math.max(0, this.#speed - 150 * STEP);
		else this.#speed += ((braking ? 0 : 130) - this.#speed) * STEP * (braking ? 5 : 0.9);
		this.#gone += this.#speed * STEP * (run.direction ? 1 : -1);
		if ((fight.over === 'lit' || fight.over === 'steady' || fight.over === 'cleared') && !this.#boss?.dying) this.#lit = Math.min(1, this.#lit + STEP * 0.8);
	}

	draw(run: Run, here: Station, extras: Extras): void {
		this.#unread = !!extras.unread;
		this.#enough = !!extras.enough;
		this.#holds = extras.holds ?? null;
		this.#climbs = extras.climbs ?? null;
		this.#sign = !!extras.sign;
		this.#sky = here.sky ?? 'night';
		const { fight } = run, g = this.#g, { view } = this, { columns, rows, drop } = view;
		if (!fight) return;
		if (fight !== this.#fight) this.#enter(run, here);
		if (this.#street) this.#street.name = here.name;
		// The sun's gone down or come up while she's been standing here. In a fight it waits, and a ride is over before anybody would notice.
		if (here.sky !== this.#hour && safe(fight) && !this.#ride && !this.#street && !this.#boss && (this.#passing ?? this.#where!.behind)?.hour) { this.#snap(); this.#daylight(run, here); }
		if (this.#ride) { this.#meets = extras.meets ?? []; this.#ride.draw(g, view, run, extras.name, this.#meets); this.#health(run); return; }
		// She's just read one, and it goes on the shelf.
		if (here.read !== this.#where!.read) this.#dressed = this.dress(Object.assign(this.#where!, { read: here.read }), run);
		const s = { content: this.content, run, fight }, p = fight.player, room = this.#room!, shake = this.calm || extras.still ? 0 : this.#effects.shake, now = fight.time;
		const rumble = fight.kind === 'car' && this.#speed > 40 && !this.calm ? Math.round(Math.sin(now * 23) * 0.5) : 0;
		this.#camera = this.#street ? this.#street.camera(p.x, fight.width, room, columns, this.#clear) : camera(p.x, fight.width + (this.#dressed?.layout.shows ?? 0), columns, Math.max(this.#clear.left, this.#dressed?.layout.before ?? 0), this.#clear.right, Math.max(this.#clear.buttons, fight.things.some((t) => t.x > fight.width) ? PAST : 0));
		if (this.#shut) this.#camera = this.#opens(p.x, fight, columns);
		if (this.#boss instanceof Runaway) this.#camera = this.#boss.leans(this.#camera, p.x, columns, this.#clear.left);
		const cx = this.#camera + Math.round((Math.random() - 0.5) * shake), tall = room.tall ?? room.image.height, lean = this.#street?.lean ?? 0, high = this.#parts.reads(s) ?? Infinity, cy = Math.min(this.#boss instanceof Aboard ? this.#boss.lowest : Infinity, tall > ROOM ? Math.min(tilt(p.y, fight.bottom, rows, tall, ease(this.#stays ??= +this.#sign)), high) : -(this.#street ? Math.max(drop, HEAD) : drop)) + Math.round((Math.random() - 0.5) * shake) + rumble - lean;
		this.#top = cy;
		g.setTransform(1, 0, 0, 1, 0, 0);
		block(g, '#04161b', 0, 0, columns, rows);
		const beside = this.#parts.beside(s), out = () => { if (this.#passing) this.#passing.draw(g, columns, this.#gone, { beside }); else outside(g, columns, fight.open, this.#gone, this.#speed); };
		if (fight.kind === 'car') { g.setTransform(1, 0, 0, 1, 0, -cy); out(); }
		else if (this.#passing) { g.setTransform(1, 0, 0, 1, 0, -cy); this.#passing.draw(g, columns, cx * AMBLE + (this.#boss instanceof Runaway ? this.#boss.gone(fight) : 0), { wall: fight.top, open: !room.above, time: this.calm ? 0 : now }); }
		g.setTransform(1, 0, 0, 1, -cx, -cy);
		// The bus leans and the street doesn't.
		const street = () => { g.setTransform(1, 0, 0, 1, -cx, -cy - lean); this.#street!.draw(g, fight, cx, cy + lean, columns, rows, (kind, x, y, age) => this.#outThere(fight, kind, x, y, age)); g.setTransform(1, 0, 0, 1, -cx, -cy); };
		if (this.#street) street();
		else { if (room.above) block(g, room.above, 0, -60, fight.width, 60); block(g, room.below, 0, tall, fight.width, 60); }
		// A tall screen shows more than the room, so its top and bottom rows carry on.
		const edges = (image: HTMLCanvasElement) => { if (room.above) g.drawImage(image, 0, 0, image.width, 1, room.from, -60, image.width, 60); g.drawImage(image, 0, image.height - 1, image.width, 1, room.from, image.height, image.width, 60); };
		if (this.#dressed && !this.#street) edges(room.image);
		if (this.#boss) Object.assign(this.#boss, { at: p, screen: { x: cx, y: cy, width: columns, height: rows } });
		if (this.#boss instanceof Runaway) this.#boss.under(fight);
		this.#parts.draw('past', s);
		// What's past the holes in it shows through both, so the dark one has to go in the end.
		if (this.#lit < 1 || !fight.lights || !room.lit) g.drawImage(room.image, room.from, 0);
		this.#street?.over(g, fight);
		if (this.#lit > 0 && room.lit) { g.globalAlpha = this.#lit; g.drawImage(room.lit, room.from, 0); if (this.#dressed) edges(room.lit); g.globalAlpha = 1; }
		this.#monsters.doors(fight, room, (x, y, wide, high) => {
			g.save();
			g.beginPath();
			g.rect(x, y, wide, high);
			g.clip();
			if (this.#street) street(); else { g.setTransform(1, 0, 0, 1, 0, -cy); out(); }
			g.restore();
		});
		this.#screens.walls(fight, (e) => this.#growing.place(e), this.#dressed?.layout.looks, this.#parts.shows(s));
		this.#parts.draw('wall', s);
		if (this.#boss) { if (this.#fire) { this.#fire.screen = this.#boss.screen; this.#fire.draw(fight); } this.#boss.draw(fight, this.#lit, this.#effects.flash.has(fight.boss?.id ?? -1)); }
		if (atPlatform(fight)) this.#platform(fight, extras, cx);
		for (const { id, chalk } of this.#plans(run, fight)) if (chalk) this.#put(this.sprites.still('things', chalk.thing, 'whole', false, run.ready.includes(id) ? 'plain' : 'dim'), chalk.x, chalk.y);
		this.#parts.draw('laid', s);
		this.#fills(fight, 'floor');
		this.#water(fight, cx, cy);
		this.#wayIn(fight);
		if (fight.kind === 'beyond') arrows(g, signs(this.content, run), this.art.palette[this.#blink(1.5) ? 'y' : 'Y']!, this.#dressed);
		this.#floor(run, fight);
		this.#parts.draw('floor', s);
		this.#standing(run, fight);
		this.#fills(fight, 'air');
		this.#air(run, fight);
		this.#padlock(fight);
		this.#dark(run, fight, extras, cx, cy);
		this.#shut?.dark(g, fight.width, cx, columns, [cy, rows]);
		if (this.#boss && !(this.#boss instanceof Looming)) this.#boss.glowing(fight);
		this.#glowing(fight);
		this.#parts.draw('glow', s);
		climbs(g, fight, this.art.palette);
		this.#screens.glow();
		if (extras.stairs) this.#wayUp(fight, extras.stairs, cx);
		this.#monsters.cords(fight, (e) => this.#growing.place(e));
		if (this.#holds) this.#found(run, fight, this.#holds, cx, cy);
		g.setTransform(1, 0, 0, 1, 0, 0);
		if (this.#was && this.#fades > 0) { g.globalAlpha = this.#fades; g.drawImage(this.#was, 0, 0); g.globalAlpha = 1; } else this.#was = null;
		if (!this.#holds && ((fight.kind !== 'home' && fight.kind !== 'passage') || run.health < run.full)) this.#health(run);
		if (extras.stick) this.#stick(extras.stick);
		if (this.#climbs !== null) { g.globalAlpha = clamp((this.#climbs - 1) / CLIMB.dark * CLIMB.lasts + 1, 0, 1); block(g, '#04161b', 0, 0, columns, rows); g.globalAlpha = 1; }
	}

	/** The padlock, on a nest or a train's doors. A room's own doors have theirs drawn with them, and so do the ones between cars. It rattles when it's about to come off. */
	#padlock(fight: Fight): void {
		const { key } = fight, tool = key && key.on !== 'way' && key.on !== 'end' ? Object.values(this.content.tools).find((t) => t.gives.locks)?.thing : undefined;
		if (!key || !tool) return;
		const nest = key.on === 'cabinet' ? fight.growth.find((e) => e.id === key.id) : undefined, at = key.on === 'cabinet' ? nest && this.#growing.place(nest) : { x: (key as { x: number }).x, y: fight.top - 8 }, frame = this.art.things[tool]!.frames.lock;
		if (at && frame) stamp(this.#g, this.art.palette, frame, at.x + (key.on === 'cabinet' && key.left < 2 && !this.calm && Math.floor(fight.time * 12) % 2 ? 1 : 0), at.y - 4);
	}
	/** Growth that's out on the street. The ones that are only waiting are the smallest there are around here. */
	#outThere(fight: Fight, kind: string, x: number, y: number, age: number): void {
		const waits = Object.entries(this.content.enemies).find(([, e]) => e.behavior.do === 'chase' && !e.rooted && !e.hidden)?.[0], who = kind || waits;
		if (!who) return;
		const worn = this.#worn({ kind: who }), pose = kind && age < 0.4 && worn.sheet.frames.hurt ? 'hurt' : `move${1 + Math.floor(age * 3) % 2}`;
		this.#put(this.sprites.growth(worn, worn.sheet.frames[pose] ? pose : 'move1', x > fight.width / 2), x, y);
	}
	/** When the lights come on it's the same place, and she hasn't moved. So the last picture of it fades into the first of the new one. */
	#leave(next: Fight): void {
		this.#was = null;
		// Up on the street it's out of the dark at the top of the stairs.
		if (!(this.#fight?.over === 'lit' && safe(next)) && !(this.#climbs !== null && next.kind === 'bus')) return;
		this.#snap();
	}
	#snap(): void {
		const { width, height } = this.canvas, [image, g] = blank(width, height);
		g.drawImage(this.canvas, 0, 0);
		this.#was = image;
		this.#fades = 1;
	}

	/** Whether she's on the platform of a dark station whose nests are somewhere else. */
	#quiet(fight: Fight): boolean { return fight.kind === 'station' && !this.content.rooms[fight.room]!.nests && this.#where!.kind !== 'stop'; }
	/** The only way on from there. */
	#onward(fight: Fight): Use | undefined { return this.#quiet(fight) ? this.content.rooms[fight.room]!.uses?.find((u) => u.does === 'down') : undefined; }
	/** An arrow on the floor by it, once nothing's in the way. A way in with walls round it has its arrow by the left-hand end, which is the open one. */
	#wayIn(fight: Fight): void {
		const at = this.#onward(fight), up = this.calm ? 0 : Math.round(Math.sin(fight.time * 4) * 1.5);
		if (!at || fight.growth.length) return;
		const box = fight.things.find((t) => t.box && t.x === at.x && t.y === at.y)?.box, color = this.art.palette[this.#blink(1.5) ? 'y' : 'Y']!;
		for (const [i, w] of [10, 6, 2].entries()) {
			if (box) block(this.#g, color, box[0] - 14 + up + i * 2, at.y - 9 - w / 2, 2, w);
			else block(this.#g, color, at.x - w / 2, at.y + 14 + up - i * 2 + 4, w, 2);
		}
	}
	/** What covers one end of the room. Whatever's in the air is in front of anybody in it. */
	#fills(fight: Fight, where: 'floor' | 'air'): void {
		for (const t of fight.things) {
			if (!t.fills || t.lean !== undefined) continue;
			const { water, fills } = this.art.things[t.kind]!.notes, air = fills?.[0] === 'air';
			if (air !== (where === 'air')) continue;
			if (water) flood(this.#g, t, fight.width, fight.top, fight.time, this.art.palette, this.#wet(t), this.calm, !!this.content.things[t.kind]!.live && !t.still);
			else fill(this.#g, t, fight.width, fight.top, this.sprites.still('things', t.kind, 'whole').image, air, fight.time, this.calm);
		}
	}
	/** The water somebody's in, if they are: its letters, and how far up them it comes when that isn't to the waist. */
	#deep(fight: Fight, at: { x: number; y: number; nest?: boolean }): { letters: string[]; up?: number } | null { const t = filledAt(fight, at); return t && this.art.things[t.kind]!.notes.water ? { letters: this.#wet(t) } : this.#parts.wades({ content: this.content, fight }, at); }
	/** The letters for water, and the light on it. */
	#wet(t: ThingHere): string[] { return this.art.things[t.kind]!.notes.water!.map(String); }
	/** The tip of the tool, in the room. Standing, firing brings it up, whatever frame she was in a moment ago. Walking, it stays where it is. */
	#tip(run: Run, fight: Fight): { x: number; y: number } | null {
		const p = fight.player, short = this.#short(run, fight), how = pose(this.#who, fight, short), at = this.sprites.tip(PERSON, run.weapon, p.still > 0 ? { ...how, frames: ['fire1', ...how.frames], left: short === null ? p.face < 0 : how.left } : how);
		return at && { x: p.x + at.x, y: p.y + at.y };
	}
	/** Which way her water's falling short of the boss, if it is. */
	#short(run: Run, fight: Fight): number | null { return fallsShort({ content: this.content, run, fight }); }
	#put(s: Sprite, x: number, y: number): void { this.#g.drawImage(s.image, Math.round(x) + s.x, Math.round(y) + s.y); }
	#shadow(x: number, y: number, width: number): void { const g = this.#g; g.globalAlpha = 0.4; oval(g, '#04161b', x, y, width / 2, 1.5); g.globalAlpha = 1; }
	#blink(times: number, now = this.#fight!.time): boolean { return !this.calm && Math.floor(now * times) % 2 === 1; }

	/** On a quiet ride, whether the last lit station has gone by, so there's nowhere left to ask for. */
	get late(): boolean { return this.#ride?.late ?? false; }
	/** How far a train reaches ahead of the car she'd board and behind it, in game pixels. */
	reach(who: TrainId): { ahead: number; behind: number } { return this.#trains?.reach(who) ?? { ahead: 0, behind: 0 }; }
	/** What a car looks like from outside, for a button, and how many game pixels across that is. */
	portrait(who: TrainId, car: number): { src: string; columns: number } | null { const image = this.#trains?.portrait(who, car); return image ? { src: image.toDataURL(), columns: image.width } : null; }
	#platform(fight: Fight, { train, soon, below, exits }: Extras, cx: number): void {
		const g = this.#g, doors = this.content.rooms[fight.room]!.doors ?? [], arrow = this.art.palette[this.#blink(3) ? 'y' : 'Y']!, coming = train?.who ?? soon;
		if (coming) this.#trains!.prepare(coming);
		if (train) {
			this.#trains!.draw(g, train.who, Math.round(train.x), train.doors, cx, cx + this.view.columns);
			if (train.open) for (const d of doors.slice(0, atGap(train.who.trip, train.who.loads.length, train.who.station).length)) for (const [i, w] of [10, 6, 2].entries()) block(g, arrow, d - w / 2, fight.top + 6 - i * 2, w, 2);
		}
		if (below && this.#lower) {
			const { train, soon } = below, coming = train?.who ?? soon;
			if (coming) this.#lower.prepare(coming);
			if (train) {
				g.save();
				g.translate(0, fight.bottom + UNDER);
				this.#lower.draw(g, train.who, Math.round(train.x), train.doors, cx, cx + this.view.columns, true);
				g.restore();
				if (train.open) for (const d of doors.slice(0, atGap(train.who.trip, train.who.loads.length, train.who.station).length)) for (const [i, w] of [10, 6, 2].entries()) block(g, arrow, d - w / 2, fight.bottom - 8 + i * 2, w, 2);
			}
		}
		for (const [open, x, way] of [[exits.down, 12, -1], [exits.up, fight.width - 12, 1]] as const) if (open) for (const [i, h] of [10, 6, 2].entries()) block(g, arrow, x + way * i * 2, this.#outAt(fight, way) - h / 2, 2, h);
	}

	/** How far down the end of a platform the way out of it is. Where something takes up the right-hand end, it's lower, in front of that. */
	#outAt({ room, things, width, top, bottom }: Fight, way: number): number { return this.content.rooms[room]!.sides?.[way < 0 ? 'left' : 'right'] ?? (way > 0 && things.some((t) => t.box && t.box[2] >= width) ? BY_STAIRS : (top + bottom) / 2); }
	/** An arrow to the stairs up to the street. While they're out of sight it's at that edge of the screen, over whatever's there and between the buttons, and once she's at them she doesn't need it. */
	#wayUp({ player, top, bottom }: Fight, { x, y, reach, way }: Use, cx: number): void {
		if (Math.hypot(player.x - x, player.y - y) < reach) return;
		const g = this.#g, { left, right } = this.#clear, at = clamp(x, cx + left + 10, cx + this.view.columns - right - 10), there = at === x, to = Math.sign(there ? way!.x - x : x - at), up = there ? y : (top + bottom * 3) / 4;
		if (!there) block(g, '#04161b', at + 1 + to * 2 - 7, up - 9, 14, 18);
		for (const [i, h] of [10, 6, 2].entries()) block(g, this.art.palette[this.#blink(3) ? 'y' : 'Y']!, at + to * i * 2, up - h / 2, 2, h);
	}
	/** A puddle's outline, or only the water in it, for the size nearest to what the room asked for. Which outline, and which way round, comes from where it is. */
	#puddle(t: ThingHere, only: 'all' | 'water' | 'live'): HTMLCanvasElement | null {
		const { frames, notes } = this.art.things[t.kind]!, [size] = Object.keys(frames).map((name) => Number.parseInt(name)).filter((n) => n > 0).sort((a, b) => Math.abs(a - t.size) - Math.abs(b - t.size)), at = Math.round(t.x), flip = at % 4 > 1;
		if (!size) return null;
		const shape = `${size}${at % 2 ? 'a' : 'b'}`, { image } = this.sprites.still('things', t.kind, shape, flip), name = `${t.kind}/${shape}/${flip}`, made = this.#waters.get(name);
		if (only === 'live') return this.#bolts(t, size, shape, flip);
		if (only === 'all' || made) return made && only === 'water' ? made : image;
		const [c, g] = blank(image.width, image.height), { rows } = frames[shape]!;
		rows.forEach((row, y) => [...row].forEach((letter, x) => { if (notes.water!.includes(letter)) block(g, this.art.palette[letter]!, flip ? row.length - 1 - x : x, y, 1, 1); }));
		this.#waters.set(name, c);
		return c;
	}
	/** What the current looks like in one puddle just now. It stops at the water's edge, and puddles side by side never look the same. */
	#bolts(t: ThingHere, size: number, shape: string, flip: boolean): HTMLCanvasElement {
		const nth = this.#fight!.things.indexOf(t), turned = Math.round(t.x) % 3 > 1, way = (nth + (this.calm ? 0 : Math.floor(this.#fight!.time * 9 + nth * 0.4))) % 4, name = `${t.kind}/${shape}/${flip}/${way}/${turned}`, made = this.#waters.get(name);
		if (made) return made;
		const water = this.sprites.still('things', t.kind, shape, flip).image, bolt = this.sprites.still('things', t.kind, `live${size}${'abcd'[way]}`, turned).image, [c, g] = blank(water.width, water.height);
		g.drawImage(bolt, Math.round((water.width - bolt.width) / 2), Math.round((water.height - bolt.height) / 2));
		g.globalCompositeOperation = 'destination-in';
		g.drawImage(water, 0, 0);
		this.#waters.set(name, c);
		return c;
	}
	/** Water on the floor. Puddles that touch are one puddle: every bank goes down first, then the water over all of them, and only then is it see-through. */
	#water(fight: Fight, cx: number, cy: number): void {
		const wet = fight.things.filter((t) => this.art.things[t.kind]!.notes.water && this.#puddle(t, 'all')), g = this.#g, { columns, rows } = this.view;
		const lay = (to: CanvasRenderingContext2D, only: 'all' | 'water' | 'live') => { for (const t of wet) if (only !== 'live' || t.live !== null) { const image = this.#puddle(t, only)!; to.globalAlpha = t.left === null ? 1 : Math.min(1, t.left); to.drawImage(image, Math.round(t.x - image.width / 2), Math.round(t.y - image.height / 2)); } };
		if (wet.length) {
			const [canvas, pool] = this.#pool.canvas.width === columns && this.#pool.canvas.height === rows ? [this.#pool.canvas, this.#pool.g] : blank(columns, rows);
			this.#pool = { canvas, g: pool };
			pool.setTransform(1, 0, 0, 1, 0, 0);
			pool.clearRect(0, 0, columns, rows);
			pool.setTransform(1, 0, 0, 1, -cx, -cy);
			lay(pool, 'all');
			lay(pool, 'water');
			g.globalAlpha = 0.8;
			g.drawImage(canvas, cx, cy);
			g.globalAlpha = 1;
			if (this.#room!.over) g.drawImage(this.#room!.over, 0, 0);
			lay(g, 'live');
			g.globalAlpha = 1;
		}
	}
	/** Everything flat: live floor, trails, and warnings of what's about to come up. */
	#floor(run: Run, fight: Fight): void {
		const g = this.#g, { palette } = this.art, p = fight.player;
		for (const t of fight.things) {
			const wet = this.art.things[t.kind]!.notes.water;
			if (!wet || t.fills || this.#puddle(t, 'all')) continue;
			const live = t.live !== null, left = t.left === null ? 1 : Math.min(1, t.left), down = t.size / 1.7;
			g.globalAlpha = 0.8 * left;
			oval(g, live ? '#d8f6ff' : palette[wet[0]!]!, t.x, t.y, t.size, down);
			g.globalAlpha = left;
			for (const [x, y, w] of [[-0.4, -0.4, 0.5], [0.15, 0.3, 0.35]] as const) block(g, palette[wet[1]!]!, t.x + t.size * x, t.y + down * y, t.size * w, 1);
			g.globalAlpha = 1;
		}
		if (this.#warned(fight)) for (const [, draw] of this.#rolling(run, fight)) draw();
		for (const s of fight.sparks) {
			const on = s.left < 1.5;
			if (on) { g.globalAlpha = 0.4; oval(g, palette.y!, s.x, s.y, 18, 11); g.globalAlpha = 1; }
			ring(g, on ? '#ffffff' : palette.a!, s.x, s.y, 18, 11);
			if (on && !this.calm) for (let i = 0; i < 3; i++) block(g, '#ffffff', s.x + (Math.random() - 0.5) * 30, s.y + (Math.random() - 0.5) * 16, 2, 1);
		}
		this.#boss?.marks(fight);
		// A plate in the floor lifts where something is about to climb out.
		this.#monsters.floor(fight);
		for (const m of fight.coming) if (!this.#monsters.comes(fight, m)) this.#put(this.sprites.still('things', 'coming', (m.left > 0.55 ? 'one' : m.left > 0.25 ? 'two' : 'three') + (this.#blink(12) ? 'b' : '')), m.x + (m.left > 0.55 && this.#blink(20) ? 1 : 0), m.y);
		// One that's about to go off again is still there, and dimmer.
		for (const { trail } of p.again) for (const at of trail) block(g, '#2f6f9f', at.x - 1, at.y - 1, 3, 2);
		for (const at of p.trail) block(g, !this.calm && Math.random() < 0.3 ? '#ffffff' : p.charge >= 1 ? palette.y! : '#59b8ff', at.x - 1, at.y - 1, 3, 2);
		this.#tanks.floor(fight.things, fight.time);
		this.#heavy(run, fight);
		// It's red while she's angry, and fills again as she stands if that's worth something.
		const stood = p.still > 0 && gift({ run, content: this.content }, 'settle') ? Math.min(1, p.still / SETTLES) : 0, has = pressure(p), water = !!jetOf({ content: this.content, run }), weighs = !!heavy({ content: this.content, run });
		// How far something heavy's wound up is how big it'll be when she stops, so it has to be plain on any floor.
		if (weighs && !fight.over && !safe(fight)) for (let i = 0, n = AROUND.dots; i < n; i++) {
			const a = -Math.PI / 2 + i / n * Math.PI * 2;
			if (i < Math.round((stood || has) * n)) block(g, palette.k!, Math.round(p.x + Math.cos(a) * AROUND.across) - 2, Math.round(p.y + Math.sin(a) * AROUND.deep) - 1, 5, 4);
		}
		if (!fight.over && !safe(fight)) for (let i = 0, n = weighs ? AROUND.dots : 16; i < n; i++) {
			const a = -Math.PI / 2 + i / n * Math.PI * 2, on = i < Math.round((stood || has) * n), sore = p.sore > 0 && (p.sore > 1 || this.#blink(8)), { across, deep } = weighs ? AROUND : { across: 12, deep: 6 };
			g.globalAlpha = on || sore ? 1 : 0.35;
			block(g, sore ? (on ? SORE.on : SORE.off) : on ? weighs && has >= 1 ? '#ffffff' : palette[stood ? 'w' : has >= 1 ? 'l' : water ? 'T' : 'y']! : '#04161b', Math.round(p.x + Math.cos(a) * across) - (weighs ? 1 : 0), Math.round(p.y + Math.sin(a) * deep), weighs ? 3 : 2, weighs ? 2 : 1);
			g.globalAlpha = 1;
		}
		// Something going round it says the next release is a hard one.
		if (p.primed && !fight.over) for (let i = 0; i < 4; i++) for (const back of [0, 1, 2]) {
			const a = (this.calm ? 0 : fight.time * 5) + i * Math.PI / 2 - back * 0.22;
			block(g, back === 0 ? '#ffffff' : palette.T!, Math.round(p.x + Math.cos(a) * 18) - 1, Math.round(p.y + Math.sin(a) * 9), back === 2 ? 1 : 2, back === 2 ? 1 : 2);
		}
	}

	/**
	 * Where something heavy would come down. If she stopped, that's an oval as wide as it'd reach, so it grows as she winds up, and it's filled in once there's something it'd land on. If she dashed, it's
	 * four thin corners, and only when there's something there to land on.
	 */
	#heavy(run: Run, fight: Fight): void {
		const s = { content: this.content, run, fight }, part = heavy(s), p = fight.player, up = !!p.heft?.stop && p.heft.falls > 0, g = this.#g, { palette } = this.art;
		if (!part || fight.over || safe(fight) || p.thrown > 0 || (p.heft && !up)) return;
		if (up || (p.wound && p.charge >= STOP.least)) {
			const { x, y, reach, to } = stopsAt(s, part, p.charge, up ? p.heft!.falls : STOP.waits + STOP.raises), deep = reach * 0.55, color = p.charge >= 1 ? '#ffffff' : palette.y!, n = Math.round(reach * 3);
			g.globalAlpha = to ? 0.34 : 0.12;
			oval(g, color, x, y, reach, deep);
			g.globalAlpha = 1;
			// A dark edge all the way round, or it'd be lost on sand.
			for (const [c, edge] of [[palette.k!, 1], [color, 0]] as const) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; block(g, c, Math.round(x + Math.cos(a) * reach) - 1 - edge, Math.round(y + Math.sin(a) * deep) - edge, 2 + 2 * edge, 1 + 2 * edge); }
		}
		if (up || dashes(s) < 1 || !worthIt(s, part)) return;
		const { x, y } = lands(s, part), wide = head(s, part) + 4, deep = Math.round(wide * 0.6);
		g.globalAlpha = 0.6;
		for (const [color, edge] of [[palette.k!, 1], [palette.s!, 0]] as const) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
			block(g, color, Math.round(x + sx * wide) - (sx > 0 ? 3 : 0) - edge, Math.round(y + sy * deep) - edge, 4 + 2 * edge, 1 + 2 * edge);
			block(g, color, Math.round(x + sx * wide) - edge, Math.round(y + sy * deep) - (sy > 0 ? 1 : 0) - edge, 1 + 2 * edge, 2 + 2 * edge);
		}
		g.globalAlpha = 1;
	}

	/** What's there for show, as if it were in the rules. A chalk mark goes once what it's for is there. */
	#stands(run: Run): ThingHere[] {
		const { part = 0, width } = this.content.rooms[run.fight!.room]!, show = (kind: string, x: number, y: number): ThingHere => ({ id: 0, kind, x: x - part, y, size: this.content.things[kind]?.size ?? 8, health: null, left: null, live: null, spent: 0 });
		const rest = this.#shut?.open ? this.#whole!.things.filter((t) => t.thing && (t.x < part || t.x > part + width) && (!t.has || run.has.includes(t.has)) && stands(t, upNow(run))) : [];
		return [...(this.#dressed?.layout.stands ?? []).filter(({ until = [] }) => ![until].flat().some((id) => run.has.includes(id))).map(({ draw, x, y }) => show(draw, x, y)), ...rest.map((t) => show(t.thing!, t.x, t.y))];
	}
	/** Where the picture is in a room that's only part of one. It takes in more and more as the rest opens, until it's where it will be in the whole of it. */
	#opens(x: number, { width }: Fight, columns: number): number {
		const { part = 0, nests } = this.content.rooms[this.#fight!.room]!, { left, right, buttons } = this.#clear, far = Math.max(-Infinity, ...(nests?.at ?? []).map((n) => n.x)), whole = this.#whole!, { shows = 0, before = 0 } = (this.#dressed?.then ?? this.#dressed)?.layout ?? {};
		const shut = Math.max(camera(x, width + EDGE, columns, Math.max(left, SLIVER), right, buttons), Math.min(x - left - BEHIND, far + NEST - columns + right + buttons)), open = camera(x + part, whole.width + shows, columns, Math.max(left, before), right, Math.max(buttons, whole.things.some((t) => t.x > whole.width) ? PAST : 0)) - part;
		return Math.round(shut + (open - shut) * this.#shut!.open);
	}
	/** She holds up what she's found, and everything else goes dark. */
	#found(run: Run, fight: Fight, tool: string, cx: number, cy: number): void {
		const g = this.#g, p = fight.player, how = this.#pose(run, fight), at = this.sprites.holds(PERSON, how), { notes, frames } = this.art.things[tool]!, tall = frames.whole!.rows.length, x = p.x + at.x, y = p.y + at.y;
		g.globalAlpha = 0.62;
		block(g, '#04161b', cx, cy, this.view.columns, this.view.rows);
		g.globalCompositeOperation = 'lighter';
		for (const r of [26, 46]) g.drawImage(glow(this.art.palette.a!, r), Math.round(x) - r, Math.round(y - tall / 2) - r);
		g.globalCompositeOperation = 'source-over';
		g.globalAlpha = 1;
		this.#put(this.sprites.still('things', tool, 'whole', how.left), x, y + 1 - note(notes, 'foot', 0));
		this.#you(run, fight);
	}
	/** Which side a pair of doors is off, or null if she can see any more of them than a sliver. The buttons are all lower down, unless `y` says how far down the room the doors are. */
	hides(x: number, y = -Infinity): 'left' | 'right' | null {
		const { left, right, stack } = this.#clear, { columns, rows, drop } = this.view, at = x - this.#camera, half = 20, sliver = 6;
		return at + half < left + sliver ? 'left' : at - half > columns - right - sliver || (at > columns - right - stack.wide && y + drop > rows - stack.high) ? 'right' : null;
	}
	/** How far across the screen she is, from 0 to 1. */
	get across(): number { return this.#fight ? (this.#fight.player.x - this.#camera) / this.view.columns : 0.5; }
	/** How much of the screen there is below her feet, in rows of the art. */
	get below(): number { return this.#fight ? this.view.rows - (this.#fight.player.y - this.#top) : Infinity; }

	/** What she's marked out at home, with the lights on or off. */
	#plans(run: Run, fight: Fight): Build[] { return run.homes.includes(run.at.station) && (fight.kind === 'home' || fight.kind === 'platform') ? plans(this.content.rooms[roomFor(this.content, run.at.line)], run) : []; }
	/** Everything that stands up, from the back of the room to the front. */
	#standing(run: Run, fight: Fight): void {
		const p = fight.player, up = this.#upon(fight), all: [number, () => void][] = this.#climbs === null ? [[fight.steps ? fight.bottom : up ? up.y + 0.2 : p.y, () => this.#you(run, fight)]] : [];
		const cat = this.#follows, spot = cat && !cat.there ? this.#rests : null, off = (t: ThingHere) => !!spot && t.kind === spot.kind && t.x === spot.x && t.y === spot.y;
		if (cat?.here) all.push([cat.y, () => { this.#shadow(cat.x, cat.y, 16); this.#put(this.sprites.still('things', cat.thing, cat.frame, cat.left), cat.x, cat.y); }]);
		for (const t of fight.things) if (!t.fills && !off(t) && !this.#shut?.clumps.some((c) => c.thing === t.kind) && !this.#screens.hung(t) && !this.art.things[t.kind]!.notes.water && !this.art.things[t.kind]!.notes.laid) all.push([t.y, () => (this.content.things[t.kind]!.hides ? this.#cover(fight, t) : this.#thing(run, fight, t))]);
		// What she needs to build with is by whatever she could build now, and never by anything else.
		for (const { id, x, y } of this.#plans(run, fight)) if (run.ready.includes(id)) all.push([y - 1, () => { this.#shadow(x + BOARDS, y, 26); this.#put(this.sprites.still('things', 'to-build', 'whole'), x + BOARDS, y); }]);
		for (const t of this.#stands(run)) if (!off(t)) all.push([t.y, () => (this.content.things[t.kind]?.hides ? this.#cover(fight, t) : this.#thing(run, fight, t))]);
		const shuts = this.#dressed?.layout.shuts;
		if (shuts) for (const { x, y, way, thing } of this.#shut?.left ?? []) all.push([y, () => this.#put(this.sprites.still('things', thing ?? shuts, way), x, y)]);
		for (const e of fight.growth) if (!isBoss(this.content, e.kind) && !this.content.enemies[e.kind]!.overhead && !unseen({ content: this.content, fight }, e) && !this.#parts.away({ content: this.content, fight }, e)) { const at = this.#growing.place(e); all.push([this.#parts.flat({ content: this.content, fight }, e) < 1 ? at.depth - FLAT : at.depth, () => this.#growth(fight, e, at.x, at.y)]); if (e.nest && this.#parts.shut({ content: this.content, fight }, e)) all.push([at.depth + 0.5, () => { const s = this.sprites.growth(this.#worn(e), 'move1'); this.#behind(run, fight, at, s, s.image.width / 2, true); }]); }
		if (this.#boss) all.push(...this.#boss.arms(fight));
		if (!this.#warned(fight)) all.push(...this.#rolling(run, fight));
		all.push(...this.#parts.stands({ content: this.content, run, fight }));
		// It's in there, and it stays there until she goes for it.
		const { back } = fight, kind = this.content.rooms[fight.room]!.nests?.enemy;
		if (back && kind && fight.kind === 'stop') all.push([back.y, () => { this.#shadow(back.x, back.y, this.content.enemies[kind]!.size * 2.6); this.#put(this.sprites.growth(this.#worn({ kind }), `move${this.#blink(0.8) ? 2 : 1}`), back.x, back.y + 2); }]);
		// What's left of a rooted one still stands. The rest is on the floor, under everything alive.
		for (const d of this.#growing.dying) if (d.onto || this.content.enemies[d.kind]!.rooted) all.push([d.onto ?? d.y, () => this.#remains(d)]); else this.#remains(d);
		for (const h of fight.hearts) if (h.left > 2 || !this.#blink(8, h.left)) all.push([h.y, () => { this.#shadow(h.x, h.y, 6); this.#put(this.sprites.still('tools', 'cell', 'whole'), h.x, h.y - 2 + (this.calm ? 0 : Math.sin(fight.time * 5) * 1.5)); }]);
		const { bait } = fight;
		// A part that puts something else down for growth to go for draws it itself.
		if (bait && !bait.copy) all.push([bait.y, () => { this.#shadow(bait.x, bait.y, 8); this.#put(this.sprites.still('tools', 'cell', Math.floor(bait.left * (6 + (3.4 - bait.left) * 4)) % 2 ? 'lit' : 'whole'), bait.x, bait.y - (bait.by === undefined ? 0 : 15)); }]);
		for (const [, draw] of all.sort((a, b) => a[0] - b[0])) draw();
	}
	/** Whether there's anything flat on the floor that says to get out of the way, near enough to the pressure washer for that to cover it up. A part's are anywhere. */
	#warned(fight: Fight): boolean {
		const at = this.#hose.washer?.at, near = (x: number, y: number, reach = 0) => Math.abs(x - at!.x) < reach + 16 && Math.abs(y - at!.y) < reach + 18;
		return !!at && (!!fight.boss?.marks.length || this.#parts.marks({ fight }) || fight.sparks.some((s) => near(s.x, s.y, 18)) || fight.coming.some((m) => near(m.x, m.y, 8)) || fight.things.some((t) => t.shorts !== undefined && near(t.x, t.y, t.size)) || fight.growth.some((e) => { const b = this.content.enemies[e.kind]!.behavior; return e.stage === 1 && (b.do === 'mend' || (b.do === 'hang' && near(e.ax, e.ay, b.reach))); }));
	}
	/** The pressure washer and the hose to it, and how far down the room they are. It's behind any growth it's in the way of, and anything she could pick up. */
	#rolling(run: Run, fight: Fight): [number, () => void][] {
		const { washer } = this.#hose;
		if (!washer?.at || this.#climbs !== null || this.#holds) return [];
		const { bait } = fight, deep = washer.depth([...fight.growth.map((e) => this.#growing.place(e)), ...[...fight.hearts, ...(bait ? [bait] : [])].map(({ x, y }) => ({ x, y, depth: y }))]);
		return [[Math.min(deep, fight.player.y) - 0.1, () => this.#hose.draw({ content: this.content, run, fight }, this.sprites.grip(PERSON, this.#pose(run, fight)))], [deep, () => this.#washer(fight, washer)]];
	}
	/** The washer itself, with the water jumping out of it when there's as much as it'll hold. */
	#washer(fight: Fight, washer: Washer): void {
		const { x, y } = washer.at!, { way, left, up } = washer, has = pressure(fight.player), full = has >= 0.995, on = spraying(fight) || this.#hose.short, shudders = !this.calm && (full || on) && Math.floor(fight.time * (on ? 26 : 16)) % 2 === 0, s = this.sprites.washer(way, has, washer.turn, shudders, left), deep = this.#deep(fight, { x, y }), it = () => this.#put(s, x, y - up);
		if (deep) return wading(this.#g, x, y, deep.up ?? 6, 22, deep.letters, this.art.palette, fight.time, this.calm, it);
		this.#shadow(x, y - 1, way === 'side' ? 21 : 16);
		it();
		if (!full) return;
		const { rows, notes } = this.art.tools.washer!.frames[way]!, leaks = notes.leaks!.map(Number);
		for (let i = 0; i < leaks.length; i += 2) { const col = leaks[i]! - rows[0]!.length / 2; spurts(this.#g, this.art.palette, Math.round(x + (left ? -col : col)), y - up - rows.length + leaks[i + 1]!, fight.time, this.calm); }
	}
	#pose(run: Run, fight: Fight): Pose {
		const how = pose(this.#who, fight, this.#short(run, fight));
		if (this.#holds) return { ...how, frames: ['found', 'stand1'], left: fight.player.face < 0, flash: false };
		// With nothing else to do she looks at what's on the wall.
		return how.frames[0]!.startsWith('stand') && this.#parts.reads({ content: this.content, run, fight }) !== null ? { ...how, frames: ['reads', ...how.frames] } : how;
	}
	/** What she's on her way over, if it stands up off the floor. Right up against it she's still on the floor. */
	#upon(fight: Fight): ThingHere | undefined { const { x, y } = fight.player; return fight.things.find((t) => t.box && this.content.things[t.kind]!.over && !this.art.things[t.kind]!.notes.laid && x > t.box[0] && x < t.box[2] && y > t.box[1] && y < t.box[3]); }
	#you(run: Run, fight: Fight, edge = false): void {
		// A weapon she's just found is up over her head, so it isn't in her other hand too.
		const p = fight.player, how = this.#pose(run, fight), hurt = this.#holds ? 9 : this.#who.hurt, has = this.#holds === run.weapon ? '' : run.weapon;
		if (edge) return this.#put(this.sprites.person(PERSON, run.weapon, how, 'edge'), p.x, p.y);
		if (hurt > 0.3 && p.safe > 0 && hurt < 1.1 && !fight.over && this.#blink(16)) return;
		// Going up steps, she comes up out of it.
		const wet = this.#deep(fight, p), up = (wet?.up ?? 7) - (fight.steps ? Math.max(0, fight.steps.path[1]![1] - p.y) * CLIMBS : 0), deep = up > 0 ? wet : null, over = this.#upon(fight), her = () => this.#put(this.sprites.person(PERSON, has, how, hurt < 0.07 && !this.calm ? 'white' : 'plain'), p.x, over ? Math.min(p.y, over.y - this.#tall(over) + 6) : p.y);
		if (over) return her();
		if (deep) return wading(this.#g, p.x, p.y, up, 14, deep.letters, this.art.palette, fight.time, this.calm, her);
		const down = this.#parts.sunk({ content: this.content, fight }, p) * BOOTS;
		if (down >= 1) return bogged(this.#g, p.x, p.y, down, 12, this.art.palette, her);
		this.#shadow(p.x, p.y - 1, 14);
		her();
	}
	/** A thing drawn more than one way has a "ways" note that lists them, and where it stands decides which it is. One that rolls has a "turns" note: how many drawings there are to once round, and how far it goes for each. */
	#way(drawing: string, t: ThingHere): string { const { ways, turns } = this.art.things[drawing]!.notes, [many, each] = (turns ?? []).map(Number); if (many) return `turn${1 + Math.floor(t.x / each!) % many}`; return ways ? String(ways[(Math.round(t.x) * 7 + Math.round(t.y) * 3) % ways.length]) : 'whole'; }
	/** How high something is, up to the first row that's wide enough to stand on. A "top" note says where that is when it's covered in plants. */
	#tall(t: ThingHere): number {
		if (this.#tools.has(t.kind)) return note(this.art.tools.case!.notes, 'top', 0);
		const { notes, frames } = this.art.things[t.kind]!, { rows } = frames[this.#way(t.kind, t)] ?? Object.values(frames)[0]!, first = rows.findIndex((r) => r.replaceAll('.', '').length > r.length * 0.4);
		return note(notes, 'top', rows.length - first - note(notes, 'foot', 0));
	}
	/** One lamp for each station on the line, in its order, lit for each one that is. A tag hangs under it while there's still something to find there. When she's thrown the switch at home, its own is out. */
	#board(run: Run, [left, top, wide]: number[], x: number, y: number): void {
		const { sheet } = this.art.home, { stations } = trackOf(run), all = stations.length, few = all <= 13, pitch = few ? 5 : 3, across = all > 22 ? Math.ceil(all / 2) : all;
		const from = x + left! + Math.floor((wide! - across * pitch + (few ? 1 : 0)) / 2), down = y + top!;
		if (!few) block(this.#g, '#04161b', from - 1, all > 22 ? down - 1 : down, across * pitch + 1, all > 22 ? 7 : 4);
		const draw = (name: string, i: number, under = 0) => sheet[`booth-lamp-${name}${few ? '' : '-small'}`]!.rows.forEach((row, j) => [...row].forEach((c, k) => { if (c !== '.') block(this.#g, this.art.palette[c]!, from + (i % across) * pitch + k, down + (few ? 0 : all > 22 ? Math.floor(i / across) * 3 : 1) + under + j, 1, 1); }));
		for (const [i, { lit, tool, keep }] of stationLamps(this.content, run, stations, this.#fight!.kind === 'home').entries()) {
			draw(lit ? 'on' : 'off', i);
			if (tool || keep) draw(tool && keep ? 'tag-both' : tool ? 'tag-tool' : 'tag', i, few ? 4 : 2);
		}
	}
	/** Whether a lamp reaches something that's fixed in place. */
	#under(lamps: Lamp[], t: { x: number; y: number }): boolean { return lamps.some((l) => Math.abs(l.x - t.x) < l.reach && (t.y < this.#fight!.top + 36 || Math.hypot(l.x - t.x, l.y - t.y) <= l.reach)); }
	/** Whether the lamp on a tool's case is on. It stays on for anybody who's asked for less movement. */
	get #lamp(): boolean { return this.calm || flashes(this.#fight!.time); }
	/** Whether that's a tool she has to spot for herself, with the lamp on its case off. */
	#hid(t: ThingHere): boolean { return this.#tools.has(t.kind) && !!tucked(this.content.rooms[this.#fight!.room]!); }
	/** What light a thing gives off just now: how far it reaches, how high up it is, and its color if it has one. */
	#light(t: ThingHere) { return this.#tools.has(t.kind) ? (this.#lamp && !this.#hid(t) ? this.art.tools.case!.notes.light : undefined) : this.art.things[t.kind]!.notes.light; }
	#thing(run: Run, fight: Fight, t: ThingHere): void {
		if (this.#tools.has(t.kind)) {
			// With its own lamp on it's as bright as it gets in any room. Without, it's as dark as the wall behind it.
			const hid = this.#hid(t), dim = hid && !!this.#dressed && !this.#dressed.bright && !this.#dressed.layout.light?.bright && !this.#under(this.#room!.lamps, t), s = this.sprites.cased(t.kind, !hid && this.#lamp, dim ? 'dim' : 'plain');
			this.#shadow(t.x, t.y + 1, s.image.width + 2);
			this.#put(s, t.x, t.y);
			if (dim && this.#lit > 0 && (!this.#room!.then || this.#under(this.#room!.then, t))) { this.#g.globalAlpha = this.#lit; this.#put(this.sprites.cased(t.kind, false), t.x, t.y); this.#g.globalAlpha = 1; }
			return this.#behind(run, fight, t, s, note(this.art.tools.case!.notes, 'hides', 0));
		}
		const g = this.#g, { health, stairs } = this.content.things[t.kind] ?? {}, drawing = this.#dressed?.layout.looks?.[t.kind] ?? (this.#where!.open ? this.art.things[t.kind]!.notes.open?.[0]?.toString() : undefined) ?? t.kind, how = frameOf(t.health, health, (this.art.things[drawing]!.notes.fits ? unlockable({ content: this.content, run, fight }).length > 0 : this.#unread) && !this.calm && !!this.art.things[drawing]!.frames.glint, fight.time), { arms } = this.art.things[drawing]!.notes, holds = arms && hung(this.content, run), hers = !!holds && this.content.weapons[holds]!.from === run.at.station, worn = arms ? (hers ? 'whole' : 'bare') : selling(this.art.things[drawing]!.frames, this.#sold, this.#enough) ?? (how !== 'whole' ? how : (this.#quiet(fight) || (fight.kind === 'station' && stairs)) && this.art.things[drawing]!.frames.grown ? 'grown' : this.#way(drawing, t)), still = (id: string, look?: 'dim') => this.sprites.still('things', id, worn, false, look, this.#sky), s = still(drawing);
		// Growth is never in the dark, and what stands in the water has it round its foot.
		if (this.content.things[t.kind]?.grows) { const deep = this.#deep(fight, t), it = () => this.#put(s, t.x, t.y); return deep ? wading(g, t.x, t.y, deep.up ?? 5, s.image.width - 6, deep.letters, this.art.palette, fight.time, this.calm, it) : it(); }
		if (!this.art.things[drawing]!.notes.rise && !this.art.things[drawing]!.notes.climbs) this.#shadow(t.x, t.y + note(this.art.things[drawing]!.notes, 'shadow', 1), t.size * 2 + 4);
		// Anything fixed is as dark as the wall behind it, until a lamp reaches it or the station comes back on.
		const bright = !this.#dressed || this.#dressed.bright || !!this.#dressed.layout.light?.bright || !!this.art.things[drawing]!.notes.bright || this.#under(this.#room!.lamps, t);
		// Some things aren't the same afterwards: the switch is up, and nothing is holding the gate.
		const then = this.#lit > 0 ? this.#dressed?.layout.lit?.[t.kind] : undefined, after = then ? still(then) : s;
		const shook = !this.calm && t.rattles !== undefined && t.rattles > RATTLE.every - RATTLE.lasts ? (Math.floor(fight.time * 22) % 2 ? 1 : -1) : 0;
		const wades = this.art.things[drawing]!.notes.wades?.map(Number), deep = wades && this.#deep(fight, t), it = () => {
			if (!then || this.#lit < 1) this.#put(bright ? s : still(drawing, 'dim'), t.x + shook, t.y);
			if (this.#lit > 0 && (then || (!bright && (!this.#room!.then || this.#under(this.#room!.then, t))))) { const { globalAlpha } = g; g.globalAlpha *= this.#lit; this.#put(after, t.x + shook, t.y); g.globalAlpha = globalAlpha; }
		};
		if (deep) wading(g, t.x, t.y, wades![0]!, wades![1]!, deep.letters, this.art.palette, fight.time, this.calm, it); else it();
		if (this.art.things[drawing]!.notes.climbs) this.#upstairs(run, fight, t, drawing);
		const { lamps } = this.art.things[drawing]!.notes;
		if (lamps) this.#board(run, lamps.map(Number), Math.round(t.x) + s.x, Math.round(t.y) + s.y);
		// What she's hung up in a cabinet in place of what was in it.
		if (arms && holds && !hers) { const [x, up] = arms.map(Number); stamp(g, this.art.palette, this.art.weapons[holds]!.frames.dropped!, t.x + x!, t.y - up!); }
		this.#behind(run, fight, t, s, note(this.art.things[drawing]!.notes, 'hides', 0));
	}
	/** Something high enough to hide in. It moves when somebody goes through it, and now and then when something's asleep in it. */
	#cover(fight: Fight, t: ThingHere): void {
		const { frames, notes } = this.art.things[t.kind]!, near = (e: { x: number; y: number }) => Math.abs(e.x - t.x) < t.size && Math.abs(e.y - t.y) < t.size * 0.7, p = fight.player, sits = fight.growth.some((e) => e.asleep && near(e));
		const brushed = (near(p) && p.still <= 0) || fight.growth.some((e) => !e.asleep && near(e)), beat = (fight.time + t.x * 0.37) % 2.6, stirs = !this.calm && (brushed || (sits && beat < 0.45)), all = Object.keys(frames), name = this.#way(t.kind, t), bent = stirs ? `${name}-${Math.floor(fight.time * 9 + t.x) % 2 ? 'left' : 'right'}` : name;
		const bright = !this.#dressed || this.#dressed.bright || this.#under(this.#room!.lamps, t);
		const s = this.sprites.still('things', t.kind, all.includes(bent) ? bent : name, note(notes, 'turns', 0) > 0 && Math.round(t.x) % 2 > 0, bright ? 'plain' : 'dim'), deep = filledAt(fight, t), it = () => this.#put(s, t.x, t.y);
		if (deep) wading(this.#g, t.x, t.y, 7, s.image.width - 8, this.#wet(deep), this.art.palette, fight.time, this.calm, it); else it();
	}
	/** The light down the stairs, and her on her way up them, with the rail on this side in front of her. */
	#upstairs(run: Run, fight: Fight, t: ThingHere, drawing: string): void {
		const { notes } = this.art.things[drawing]!, p = fight.player;
		if (notes.street) shines(this.#g, this.art.palette, t, notes, this.#sky, this.#camera, this.view.columns);
		// There can be stairs at both ends, and she's only on the ones she's by.
		const far = (o: ThingHere) => Math.hypot(o.x - p.x, o.y - p.y), climbs = (o: ThingHere) => !!this.art.things[this.#dressed?.layout.looks?.[o.kind] ?? o.kind]!.notes.climbs;
		if (this.#climbs === null || fight.things.some((o) => o !== t && climbs(o) && far(o) < far(t))) return;
		const { x, y, walked } = climbing(t, notes, p, this.#climbs), left = leftward(notes);
		this.#hauls(t, notes, fight, { x, y, walked }, left);
		this.#put(this.sprites.person(PERSON, run.weapon, { ...this.#pose(run, fight), frames: [`walk${1 + Math.floor(walked / STRIDE) % STEPS}`, 'walk1'], left, flash: false }, 'plain'), x, y);
		this.#put(this.sprites.still('things', drawing, 'rail'), t.x, t.y);
	}
	/** The pressure washer comes up the stairs after her, bumping on every step. */
	#hauls(t: ThingHere, notes: Notes, { player: p }: Fight, { x, y, walked }: { x: number; y: number; walked: number }, left: boolean): void {
		const from = this.#hose.washer?.at, long = 34, part = Math.min(1, walked / long);
		if (!from) return;
		const at = walked > long ? climbing(t, notes, p, this.#climbs! * (walked - long) / walked) : { x: from.x + (p.x - from.x) * part, y: from.y + (p.y - from.y) * part }, bump = !this.calm && Math.floor(walked / 5) % 2 ? 1 : 0, has = pressure(p), way = left ? -1 : 1;
		this.#hose.taut({ x: x - 8 * way, y: y - 8 }, { x: at.x + NOSE.side * way, y: at.y - 5 - bump }, has);
		this.#put(this.sprites.washer('side', has, (1 + Math.floor(walked / 4) % 2) as 1 | 2, false, left), at.x, at.y - bump);
	}
	/** Whoever is behind something shows through it as an outline. With `only`, that's just her. */
	#behind(run: Run, fight: Fight, t: { x: number; y: number }, s: Pick<Sprite, 'image' | 'x' | 'y'>, hides: number, only = false): void {
		const g = this.#g, behind = (e: { x: number; y: number }) => e.y < t.y && t.y - e.y < s.image.height && Math.abs(e.x - t.x) < hides + 9;
		const growth = only ? [] : fight.growth.filter((e) => !isBoss(this.content, e.kind) && e.rides === undefined && !unseen({ content: this.content, fight }, e));
		if (!hides || ![fight.player, ...growth].some(behind)) return;
		g.save();
		g.beginPath();
		g.rect(Math.round(t.x) - hides, Math.round(t.y) + s.y, hides * 2, s.image.height);
		g.clip();
		for (const e of growth) if (behind(e)) { const at = this.#growing.place(e); if (at.depth < t.y) this.#growth(fight, e, at.x, at.y, true); }
		if (behind(fight.player) && !this.#upon(fight)) this.#you(run, fight, true);
		g.restore();
	}
	/** Whether it's somewhere she can't see it at all, because of what the room does. Under water she still can, a bit. */
	#away(fight: Fight, e: Growth): boolean { return typeof this.#parts.looks({ content: this.content, fight }, e) === 'object'; }
	#growth(fight: Fight, e: Growth, x: number, y: number, edge = false): void {
		if (this.#monsters.hangs(e)) { if (!edge) this.#monsters.hang(fight, e); return; }
		const g = this.#g, { palette } = this.art, worn = this.#worn(e), { sheet } = worn, { behavior, rooted, size } = this.content.enemies[e.kind]!, poised = e.stage === 1 && !e.asleep;
		// A rush shows where it's going, and turns white when it can't be changed any more.
		if (behavior.do === 'lunge' && poised && !edge) { const set = e.timer < 0.3; for (let i = 8; i < 120; i += set ? 5 : 8) block(g, set ? '#ffffff' : palette.P!, e.x + e.ax * i, e.y - 3 + e.ay * i, 2, 2); }
		const how = this.#parts.looks({ content: this.content, fight }, e), held = typeof how === 'object' ? how : null, look = typeof how === 'object' ? how?.look : how;
		const name = held && sheet.frames[held.as] ? held.as : this.#growing.frame(e, sheet, this.#parts.shut({ content: this.content, fight }, e)), s = this.sprites.growth(worn, name, this.#growing.left(e), edge ? 'edge' : this.#effects.flash.has(e.id) ? 'struck' : look ?? 'plain'), usual = this.sprites.growth(worn, 'move1').image;
		// Stopped dead, all at once, and pale with it.
		const froze = !e.asleep && e.stun > 0 && frozen(fight);
		const jitter = this.calm || e.asleep || froze || held ? 0 : e.stun > 0 ? Math.random() * 2 - 1 : poised ? Math.random() - 0.5 : this.#parts.shakes({ fight }, e), hop = this.calm || froze || held || !/move|loot/.test(name) ? 0 : Math.abs(Math.sin(e.phase * 9)) * note(sheet.notes, 'hop', 0), down = this.#parts.sunk({ content: this.content, fight }, e) * usual.height, top = y - Math.max(usual.height, s.image.height) + down;
		if (edge) return this.#put(s, x, y - hop + (rooted ? 2 : 0));
		if (e.under && held) return;
		if (e.under && !down) return sunk(g, x, y, s.image.height, palette.l!, fight.time, this.calm, () => this.#put(s, x, y + 2));
		if (e.flung?.over) return this.#flying(e.flung.over, x, y, s);
		const deep = this.#deep(fight, { x, y, nest: !!e.nest }), it = () => {
			if (e.asleep) g.globalAlpha *= 0.6;
			this.#put(s, x + jitter, y - hop + (rooted ? 2 : 0));
			if (froze) { g.globalAlpha *= 0.6; this.#put(this.sprites.growth(worn, name, this.#growing.left(e), 'struck'), x, y - hop + (rooted ? 2 : 0)); g.globalAlpha /= 0.6; }
			// One that's had its fill still has some of the light in it.
			if (e.fed) this.#put(this.sprites.growth(worn, name, this.#growing.left(e), 'lit'), x + jitter, y - hop);
			if (this.#monsters.fed(fight, e)) this.#put(this.sprites.growth(worn, name, this.#growing.left(e), 'fed'), x + jitter, y - hop);
			if (!e.asleep) return;
			// Its shell is dull, so the soft part of it has to say what it is.
			g.globalAlpha /= 0.6;
			this.#put(this.sprites.growth(worn, name, this.#growing.left(e), 'soft'), x, y);
		};
		if (down) bogged(g, x, y, down, s.image.width - 4, palette, it);
		else if (deep) wading(g, x, y, deep.up ?? (rooted ? 6 : Math.round(s.image.height * (e.asleep ? 0.25 : 0.4)) + 3), s.image.width - 4, deep.letters, palette, fight.time, this.calm, it);
		else { this.#shadow(x, y, rooted ? size * 2.6 : usual.width - 3); const left = this.#parts.flat({ content: this.content, fight }, e); if (left < 1) { g.save(); g.translate(Math.round(x), Math.round(y) + 2); g.scale(1 + (1 - left) * 0.25, left); g.translate(-Math.round(x), -Math.round(y) - 2); it(); g.restore(); } else this.#rocking(e, x, y, it); }
		g.globalAlpha = 1;
		this.#hose.soaked(e, x, y, size, s.image.height, fight.time);
		if (e.asleep) { const z = (fight.time + e.phase) % 2; if (z < 1.3) block(g, '#cfe0d8', x + 4 + z * 2, y - s.image.height - 2 - z * 5, 2, 1); }
		else if (!this.#parts.bare({ content: this.content, fight }, e) && (e.nest || (e.health < e.full && e.full > 6))) {
			const w = e.nest ? 32 : 16, { player } = fight;
			// It'd go right across her when she's just behind it.
			if (e.nest && player.y < y && player.y > top - 6 && player.y - 30 < top && Math.abs(player.x - x) < w / 2 + 7) g.globalAlpha = 0.3;
			block(g, '#04161b', x - w / 2 - 1, top - 6, w + 2, 4);
			block(g, palette.P!, x - w / 2, top - 5, Math.ceil(w * clamp(e.health / e.full, 0, 1)), 2);
			this.#lost(e, x - w / 2, top - 5, w);
			this.#gained(e, x - w / 2, top - 5, w);
			g.globalAlpha = 1;
		}
	}
	/** Growth going over everything, with a trail behind it and its shadow on the floor below. */
	#flying(over: Over, x: number, y: number, s: Sprite): void {
		const g = this.#g;
		this.#shadow(x, y, 12);
		for (const [back, bright] of [[0.09, 0.22], [0.045, 0.45], [0, 1]] as const) {
			if (back && this.calm) continue;
			const at = flight(over, over.on - back);
			g.globalAlpha = bright;
			this.#put(s, at.x, at.y - at.high * FLIES);
		}
		g.globalAlpha = 1;
	}
	/** What that cost it, in white on its bar until it's still again. */
	#lost(e: Growth, x: number, y: number, wide: number): void {
		const rocks = this.#effects.rocks.get(e.id), has = clamp(e.health / e.full, 0, 1);
		if (rocks) block(this.#g, '#ffffff', x + Math.ceil(wide * has), y, Math.round(wide * Math.min(1 - has, rocks.took) * Math.min(1, rocks.left * 3)), 2);
	}
	/** What it's just got back, in yellow, filling up from where it was, on a bar that's twice as tall until it has. */
	#gained(e: Growth, x: number, y: number, wide: number): void {
		const g = this.#g, { palette } = this.art, gets = this.#effects.gets.get(e.id);
		if (!gets) return;
		const part = clamp((GETS - gets.left) / 0.5, 0, 1), has = Math.ceil(wide * clamp(e.health / e.full, 0, 1)), got = Math.max(2, Math.round(wide * gets.got)), was = Math.max(0, has - got), to = was + Math.round((has - was) * part);
		block(g, palette.y!, x - 2, y - 3, wide + 4, 7);
		block(g, palette.k!, x - 1, y - 2, wide + 2, 5);
		block(g, palette.P!, x, y - 1, was, 3);
		block(g, part < 1 || this.calm || Math.floor(gets.left * 12) % 2 ? palette.y! : '#ffffff', x + was, y - 1, to - was, 3);
	}
	/** Draws a nest tipping one way and the other if something's just come down on it, about where it's rooted. */
	#rocking(e: Growth, x: number, y: number, it: () => void): void {
		const rocks = this.#effects.rocks.get(e.id), g = this.#g;
		if (!rocks || this.calm) return it();
		g.save();
		g.translate(Math.round(x), Math.round(y));
		g.transform(1, 0, Math.sin(rocks.left * 26) * rocks.left * 0.75, 1 - rocks.left * 0.18, 0, 0);
		g.translate(-Math.round(x), -Math.round(y));
		it();
		g.restore();
	}
	/** Growth that has just died, fading at the end. */
	#remains(d: Dying): void {
		const worn = this.#worn(d), { sheet } = worn, name = this.#growing.last(d);
		if (!sheet.frames[name]) return;
		this.#g.globalAlpha = clamp((gone(sheet.notes) - d.age) / 0.15, 0, 1);
		this.#put(this.sprites.growth(worn, name, d.left), d.x, d.y + (this.content.enemies[d.kind]!.rooted ? 2 : 0));
		this.#g.globalAlpha = 1;
	}

	/** A shot seen for the first time. One of a ring of them is fired all round, so it doesn't come from the tip. */
	#set(run: Run, fight: Fight, s: Shot): { x: number; y: number; offX: number; offY: number } {
		const back = 0.85 - s.left, x = s.x - s.vx * back, y = s.y - s.vy * back, tip = s.around ? null : this.#tip(run, fight), at = { x, y, offX: tip ? tip.x - x : 0, offY: tip ? tip.y + FLIGHT.to - y : 0 };
		this.#from.set(s, at);
		return at;
	}
	/** How high to draw spit. In the rules it's always near the floor. On screen it leaves from as high up as the art says, and sinks. */
	#rise(o: Fight['spits'][number]): number { return o.y - note(this.art.enemies[o.by]?.notes ?? {}, 'mouth', 0) * Math.exp((o.left - SPIT.left) * SPIT.sinks); }
	/** Shots, spit, wires and sparks. */
	#air(run: Run, fight: Fight): void {
		const g = this.#g, { palette } = this.art;
		for (const w of fight.wires) {
			g.fillStyle = '#10181c';
			line(w.x, w.y - 8, w.tipX, w.tipY, (x, y) => g.fillRect(x - 1, y, 2, 1));
			if (w.age > 0.4) { ring(g, this.#blink(20) ? '#ffffff' : '#59b8ff', w.tipX, w.tipY, 3, 2); if (!this.calm) for (let i = 0; i < 3; i++) block(g, '#d8f6ff', w.tipX + (Math.random() - 0.5) * 12, w.tipY - Math.random() * 8, 1, 1); }
		}
		for (const s of fight.shots) {
			const at = this.#from.get(s) ?? this.#set(run, fight, s), gone = Math.hypot(s.x - at.x, s.y - at.y), off = Math.exp(-gone / FLIGHT.over), tail = 0.026 * Math.min(1, gone / 7);
			const x = s.x + at.offX * off, y = s.y - FLIGHT.to + at.offY * off;
			g.fillStyle = s.heavy ? '#ffffff' : '#ffe9ad';
			line(x, y, x - s.vx * tail, y - s.vy * tail, (x, y) => g.fillRect(x, y, 1, s.heavy ? 2 : 1));
		}
		for (const o of fight.spits) {
			const y = this.#rise(o);
			this.#shadow(o.x, o.y + 3, 5);
			block(g, palette.p!, o.x - 3, y - 4, 6, 4);
			block(g, palette.p!, o.x - 2, y - 5, 4, 6);
			block(g, palette.h!, o.x - 1, y - 3, 2, 2);
		}
		this.#tanks.air();
		this.#hose.air({ content: this.content, run, fight });
		this.#effects.draw(g);
		// She's angry, over whatever's standing round her.
		const { player: p } = fight;
		if (p.sore > 0 && !fight.over && (p.sore > 1 || this.#blink(8))) for (const [x, y, w, h] of CROSS) block(g, SORE.on, Math.round(p.x) + 4 + x, Math.round(p.y) - 33 + y, w, h);
	}

	/** The dark, with holes in it wherever there's light. Hers is wider the more charged the lantern is. */
	#dark(run: Run, fight: Fight, { train: upper, below, exits }: Extras, cx: number, cy: number): void {
		// A boss getting up makes it dark in the middle of the day as well.
		const gloom = this.#boss?.gloom ?? 0, { back } = fight, usual = fight.dark * (1 - this.#lit) * this.#dim * (1 - (this.#fire?.glow ?? 0) * 0.7), dark = back ? DIM * (1 - this.#lit) : usual + (0.97 - usual) * gloom, [red, green, blue] = [1, 3, 5].map((i) => parseInt((this.#room!.night ?? '#031118').slice(i, i + 2), 16));
		if (dark < 0.02) return;
		const [canvas, g] = this.#shade, { width, height } = canvas, p = fight.player;
		g.globalCompositeOperation = 'source-over';
		g.clearRect(0, 0, width, height);
		g.fillStyle = `rgba(${red},${green},${blue},${dark})`;
		g.fillRect(0, 0, width, height);
		g.globalCompositeOperation = 'destination-out';
		const light = glow('#000000', 64), hole = (x: number, y: number, r: number) => g.drawImage(light, Math.round(x - cx - r), Math.round(y - cy - r), r * 2, r * 2);
		// Each lamp lights everything under it, from one wall across both tracks to the other.
		if (back) for (const { x, on } of lamps(fight.width, back.x, fight.time, this.calm)) { g.globalAlpha = on; for (let y = 16; y < this.#room!.image.height; y += 44) hole(x, y, 62); g.globalAlpha = 1; }
		hole(p.x, p.y - 8, 66 + Math.round(pressure(p) * 22));
		hole(p.x + p.dx * 34, p.y - 6 + p.dy * 26, 56);
		for (const e of fight.growth) if (!e.asleep && !isBoss(this.content, e.kind) && !this.content.enemies[e.kind]!.overhead && !(e.under && this.#away(fight, e)) && this.#parts.looks({ content: this.content, fight }, e) !== 'back') hole(e.x, e.y - 6, note(this.#worn(e).sheet.notes, 'see', 13));
		for (const [x, y, r] of [...this.#monsters.lights(fight), ...this.#screens.lights(fight), ...this.#hose.lights(), ...this.#tanks.lights(fight.things), ...this.#parts.lights({ content: this.content, run, fight }), ...(this.#boss?.lights(fight) ?? [])]) hole(x, y, r);
		for (const o of [...fight.spits, ...fight.shots]) hole(o.x, o.y, 14);
		for (const m of fight.coming) hole(m.x, m.y - 3, 24);
		for (const h of fight.hearts) hole(h.x, h.y, 16);
		for (const w of fight.wires) hole(w.tipX, w.tipY, 34);
		for (const s of fight.sparks) hole(s.x, s.y, 26);
		for (const t of fight.things) {
			if (t.live !== null && t.lean === undefined) { if (t.fills) for (let x = t.fills[0] + 20; x < t.fills[1]; x += 44) { hole(x, fight.top + 26, 44); hole(x, fight.bottom - 20, 44); } else hole(t.x, t.y, t.size + 10); }
			const light = this.#light(t);
			if (this.#tools.has(t.kind) && !this.#hid(t)) { const { notes } = this.art.tools.case!; hole(t.x, t.y - note(notes, 'see', 0, 1), note(notes, 'see', 0)); }
			if (light) hole(t.x, t.y - Number(light[1]), Number(light[0]));
		}
		for (const { x, y, way, clear } of openings(this.content, run)) if (clear || way === 'back') hole(way === 'left' ? 14 : way === 'right' ? x - 14 : x, way === 'back' ? y - 14 : way === 'front' ? y - 6 : y, 42);
		if (fight.bait && !fight.bait.copy) hole(fight.bait.x, fight.bait.y, 40);
		// The arrow by the only way on, so it's there to see in a power cut.
		const on = this.#onward(fight);
		if (on) hole(on.x, on.y + 14, 18);
		if (gloom < 0.5) for (const l of this.#room!.lamps) hole(l.x, l.y, Math.round(l.reach * 1.9));
		for (const [trains, train, down] of [[this.#trains, upper, 0], [this.#lower, below?.train, fight.bottom + UNDER], ...(this.#boss instanceof Aboard ? [[this.#boss.trains, this.#boss.train, 0]] as const : [])] as const) if (trains && train) {
			const x = Math.round(train.x), { panes, lamp } = trains.lights(train.who, x, train.doors, cx, cx + width);
			if (train.doors > 0) for (const d of (this.content.rooms[fight.room]!.doors ?? []).slice(0, train.who.loads.length)) hole(train.x + d, down ? fight.bottom - 2 : 52, Math.round(50 * train.doors));
			// The track ahead of it, so you see one coming before it's here.
			if (lamp !== null) { const way = train.who.direction ? 1 : -1; hole(lamp, down + 40, 26); hole(lamp + way * 34, down + 44, 44); }
			// Whatever stands in front of a window keeps its own shade.
			const posts = down ? [] : [...fight.things, ...this.#stands(run)].map((t) => ({ x: t.x, s: this.sprites.still('things', this.#dressed?.layout.looks?.[t.kind] ?? t.kind, 'whole'), y: t.y })).filter(({ y, s }) => !!s && y + s.y < 40 && y + s.y + s.image.height > 40).map(({ x, s }) => [Math.round(x + s.x), s.image.width] as const);
			for (const [px, py, w, h] of panes) for (let from = px; from < px + w;) {
				const post = posts.find(([left, wide]) => left < px + w && left + wide > from), to = post && post[0] > from ? post[0] : post ? from : px + w;
				if (to > from) g.fillRect(from - cx, down + py - cy, to - from, h);
				from = post ? post[0] + post[1] : to;
			}
		}
		for (const [open, x, way] of [[exits.down, 14, -1], [exits.up, fight.width - 14, 1]] as const) if (open) hole(x, this.#outAt(fight, way), 40);
		for (const [x, y, r] of this.#effects.lights()) hole(x, y, r);
		this.#g.setTransform(1, 0, 0, 1, 0, 0);
		this.#g.drawImage(canvas, 0, 0);
		this.#g.setTransform(1, 0, 0, 1, -cx, -cy);
		// Somebody's looking at her.
		if (gloom && fight.boss && this.#boss instanceof Looming) this.#boss.eyes(fight.boss, 0, fight.time);
	}
	#glowing(fight: Fight): void {
		const g = this.#g, { palette } = this.art, p = fight.player, lamp = (color: string, x: number, y: number, r: number) => g.drawImage(glow(color, r), Math.round(x - r), Math.round(y - r));
		g.globalCompositeOperation = 'lighter';
		g.globalAlpha = GLOW;
		for (const e of fight.growth) if (!e.asleep && !isBoss(this.content, e.kind) && !this.content.enemies[e.kind]!.overhead && !(e.under && this.#away(fight, e)) && !this.#growing.spent(e)) { const { notes } = this.#worn(e).sheet, at = this.#growing.place(e), [color, r] = shine(notes, palette); lamp(color, at.x, at.y - note(notes, 'glow', 5, 2) + (this.#monsters.hangs(e) ? 0 : note(notes, 'high', 0)), r); }
		for (const o of fight.spits) lamp(palette.p!, o.x, this.#rise(o) - 2, LAMP.spit);
		// A lit tank or a lamp over the plants, for as long as it lasts.
		for (const t of fight.things) { const light = this.#light(t); if (light?.[2]) lamp(palette[String(light[2])]!, t.x, t.y - Number(light[1]), Number(light[0])); }
		if (pressure(p) >= 1 && !fight.over) lamp(palette.a!, p.x + p.face * 9, p.y - 26, LAMP.charged);
		if (fight.bait && !fight.bait.copy) lamp(palette.y!, fight.bait.x, fight.bait.y, 34);
		g.globalAlpha = 1;
		g.globalCompositeOperation = 'source-over';
	}

	/** Health, as cells in the corner. */
	#health(run: Run): void {
		const g = this.#g, { palette } = this.art, low = run.health === 1;
		// A dark plate behind them, so they don't get lost against the ceiling lights.
		if (run.full) block(g, '#04161b', this.#clear.left + 4, this.#clear.top + 4, run.full * 9 + 5, 18);
		for (let i = 0; i < run.full; i++) {
			const x = this.#clear.left + 8 + i * 9, y = this.#clear.top + 7, on = i < run.health;
			block(g, '#04161b', x - 1, y, 8, 12);
			block(g, palette.G!, x + 1, y, 4, 2);
			block(g, on ? palette[low && this.#blink(4) ? 'w' : low ? 'o' : 'y']! : '#17414c', x, y + 2, 6, 9);
			if (on) block(g, palette.w!, x + 1, y + 3, 1, 6);
		}
	}
	#stick({ x, y, pushX, pushY }: NonNullable<Extras['stick']>): void {
		const g = this.#g;
		g.globalAlpha = 0.5;
		ring(g, '#dcebe2', x, y, 19, 19);
		oval(g, '#dcebe2', x + pushX * 15, y + pushY * 15, 7, 7);
		g.globalAlpha = 1;
	}
}
