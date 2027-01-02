import type { Art } from '../art/check.ts';
import { carOf, type Lamp } from '../art/places.ts';
import { type Hour, passing } from '../art/views.ts';
import { beaten, turned } from '../rules/beyond.ts';
import { bossIn, isBoss } from '../rules/boss.ts';
import { pieces, plans } from '../rules/builds.ts';
import type { Build, FightContent, Use } from '../rules/content.ts';
import { atPlatform, safe, STEP } from '../rules/fight.ts';
import { clamp } from '../rules/hits.ts';
import { roomFor } from '../rules/home.ts';
import { stuck } from '../rules/parts/doors.ts';
import type { Fight, Run, Shot, ThingHere } from '../rules/state.ts';
import { unseen } from '../rules/surroundings.ts';
import { ahead, trackOf } from '../rules/track.ts';
import { arrows, climbs, openings, signs } from './beyond.ts';
import { bossFor } from './bosses.ts';
import { Dark, LAMP, shine } from './dark.ts';
import { borrowed, dress, hourOf, skyOver } from './dress.ts';
import { Follower, resting } from './follower.ts';
import { gone } from './growing.ts';
import { Growths, rise } from './growths.ts';
import { Her, PERSON } from './her.ts';
import { block, line, oval, ring } from './paint.ts';
import { keeper, Parts } from './parts.ts';
import { Picture } from './picture.ts';
import { remember, watch } from './pose.ts';
import { type Meeting, Ride } from './ride.ts';
import { type Dress, outside, paintRoom, Passing, type Scraps, type Where } from './rooms.ts';
import { Shut } from './shut.ts';
import { blank, glow, type Sprite, Sprites } from './sprites.ts';
import { CLIMB } from './stairs.ts';
import { HEAD, Street } from './street.ts';
import { Things } from './things.ts';
import { type TrainId, Trains } from './trains.ts';
import { camera, type Clear, fit, middle, ROOM, tilt, type View } from './view.ts';
import { waking } from './waking.ts';
import { Water } from './water.ts';
import { padlock, platform, wayIn, wayUp } from './ways.ts';

/** A train at the platform: how far along it is, in game pixels from where it stops, whether its doors are open, and how far, from 0 to 1. */
export interface TrainHere { x: number; open: boolean; doors: number; who: TrainId }
export interface Station { name: string; color: string; /** The line's three on the map. */ colors?: readonly string[]; /** How many stations' pages she's read. */ read?: number; /** What's riding in her car. */ rider?: string; /** What the sky is like now: one of the hours in a windows.json. */ sky?: string }
/** What the rules don't know, and the picture needs. */
export interface Extras { /** Whether there's something here she hasn't read, or below here she hasn't found. It catches the light, or the way down to it does. */ unread?: boolean; /** Whether she can pay for something at whatever's here that sells things. */ enough?: boolean; /** The tool she's just picked up, by the thing it looks like. She holds it up. */ holds?: string | null; /** How far she's got, from 0 to 1, if she's on her way up to the street. */ climbs?: number | null; train: TrainHere | null; /** The next one due, to get it painted before it's seen. */ soon?: TrainId | null; /** The same at the bottom edge, where there's a track there too. */ below?: Pick<Extras, 'train' | 'soon'>; /** Whether the sign's up over a platform, with nothing in on the track below. */ sign?: boolean; /** Which ends of the platform are ways out, because nothing's due that way. */ exits: { down: boolean; up: boolean }; /** Where she goes up to the street, if there's a bus from here. */ stairs?: Use | null; /** Behind a menu nothing moves, so the picture mustn't be caught mid-shake. */ still?: boolean; /** What a station is called, by its id. */ name: (station: string) => string; /** The real trains she meets on a quiet ride. Only ones that are really out there. */ meets?: readonly Meeting[]; stick: { x: number; y: number; pushX: number; pushY: number } | null }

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
/** How much of the way she walks what's outside moves by, next to what it does behind a train. */
const AMBLE = 0.3;
/** How far to her right the boards are, when she's in place to put something up. */
const BOARDS = 20;
/** How hard the room shakes on the last beat before a boss is up. The ones before are softer. */
const JUMPS = 5;

/** Draws one shift. Call `step` after every step of the rules and `draw` for every frame on screen. What each thing looks like is in the file for that. This says where the picture is and what goes on top of what. */
export class Scene {
	readonly #pic: Picture;
	readonly #water: Water; readonly #growth: Growths; readonly #her: Her; readonly #things: Things; readonly #dark: Dark;
	/** Where each shot set out, and how far from there it was drawn. */
	readonly #from = new WeakMap<Shot, { x: number; y: number; offX: number; offY: number }>();
	/** What goes by the windows. */
	#passing: Passing | null = null;
	/** What a bus is out on. */
	#street: Street | null = null;
	/** Which beat it is, while a boss gets up. */
	#beat = 0;
	/** A quiet ride is seen from the seats. */
	#ride: Ride | null = null; #meets: readonly Meeting[] = [];
	/** Finds the drawings for a room, if its place has any. */
	dress: (where: Where, run: Run) => Dress | null = (where, run) => dress(this.art, where, run);
	/** What comes in after her, and its spot in here, where it isn't until it's got there. */
	#follows: Follower | null = null; #rests: ReturnType<typeof resting> = null;
	#speed = 0; #gone = 0; #top = 0;
	/** Whether the picture's to stay at the top for the sign, and how far it's got, from 0 to 1. It's there already in a place she's just come to. */
	#sign = false; #stays: number | null = null;
	/** Whether there's a train on the track along the top. */
	#train = false;
	/** The same place as it was in the dark, and how much of it still shows. */
	#was: HTMLCanvasElement | null = null; #fades = 0;
	/** What the sky was like when the room was painted. */
	#hour: string | undefined;
	#once = keeper();

	constructor(readonly canvas: HTMLCanvasElement, readonly art: Art, readonly content: FightContent, /** Less movement, for people who ask their phone for that. */ readonly calm = false, /** Another scene's drawings, to share. */ readonly sprites = new Sprites(art)) {
		const pic = this.#pic = new Picture(canvas, art, content, calm, sprites);
		this.#water = new Water(pic);
		this.#growth = new Growths(pic, this.#water);
		this.#her = new Her(pic, this.#water);
		this.#things = new Things(pic, this.#water, this.#her, (run, fight, t, s, hides, thin) => this.#behind(run, fight, t, s, hides, thin));
		this.#dark = new Dark(pic, this.#things, this.#growth);
		pic.parts = this.#does();
	}
	get view(): View { return this.#pic.view; }
	set view(v: View) { this.#pic.view = v; }
	#does(): Parts { return new Parts({ g: this.#pic.g, art: this.art, sprites: this.sprites, calm: this.calm, once: this.#once, hour: () => this.#pic.sky, top: () => this.#top, comes: () => this.#train, behind: ({ run, fight }, at, image, thin) => this.#behind(run, fight, at, { image, x: -image.width / 2, y: -image.height }, image.width / 2, thin) }); }

	/** The size of the screen in its own pixels, and what's over the edges of it. */
	resize(width: number, height: number, clear: Clear = { left: 0, right: 0, top: 0, buttons: 0 }): View {
		const v = this.#pic.view = fit(width, height), up = (n: number) => Math.ceil(n / v.scale);
		Object.assign(this.canvas, { width: v.columns, height: v.rows });
		this.#pic.g.imageSmoothingEnabled = false;
		this.#dark.resize(v);
		this.#pic.clear = { left: up(clear.left), right: up(clear.right), top: up(clear.top), buttons: up(clear.buttons), stack: { wide: up(clear.stack?.wide ?? 0), high: up(clear.stack?.high ?? 0) } };
		return v;
	}

	/** What's outside at this hour, and what's in here in the light of it. */
	#daylight(run: Run, here: Station): void {
		const pic = this.#pic;
		const fight = run.fight!, where = pic.where!, { theme } = this.content.rooms[fight.room]!;
		const over = fight.kind === 'beyond' ? skyOver(this.art, theme!, fight.room) : undefined, hour = over ? over.hours[here.sky ?? 'night'] ?? null : fight.kind === 'beyond' ? null : hourOf(this.art, run.at.line, fight.open, here.sky), car = fight.kind === 'car', id = over ? theme! : carOf(run.at.line), view = over ?? this.art.views[id];
		const outside = view && (car || hour) ? new Passing(this.art.palette, this.art.shades, { ...this.art.places[id]!, ...borrowed(this.art, passing(view)) }, view, hour, (car || fight.kind === 'tunnel' ? run.going[0] ?? ahead(trackOf(run), run.at.station, run.direction)[0] : run.at.station) ?? '') : null;
		this.#passing = car || over ? outside : null;
		if (!car) where.behind = outside;
		this.#paint(this.#sunny(this.dress(where, run), car ? hour : null), this.art.things.scraps?.frames);
		pic.dim = hour?.dark ?? 1;
		this.#hour = here.sky;
	}
	/** Only part of a room is painted as the whole of it, so nothing moves when the rest of it opens. */
	#paint(dress: Dress | null, scraps?: Scraps): void {
		const { part = 0 } = this.content.rooms[this.#pic.fight!.room]!, at = (all: Lamp[]) => all.map((l) => ({ ...l, x: l.x - part })), made = paintRoom(this.#pic.where!, this.art.palette, this.#pic.dressed = dress, scraps);
		this.#pic.room = part ? { ...made, from: made.from - part, lamps: at(made.lamps), then: made.then && at(made.then) } : made;
	}
	#enter(run: Run, here: Station): void {
		const pic = this.#pic;
		const fight = run.fight!, room = this.content.rooms[fight.room]!, { part } = room, whole = pic.whole = part === undefined ? null : Object.values(this.content.rooms).find((r) => r.before === fight.room)!;
		pic.shut = whole && new Shut(part!, whole.width - part! - fight.width, fight.width, fight, fight.player.x, room.things.flatMap(({ thing, x, y, box }) => (thing && box && !whole.things.some((t) => t.thing === thing) ? [{ thing, x, y }] : [])));
		const where: Where = { kind: fight.kind === 'station' && room.kind === 'stop' ? 'stop' : fight.kind, width: whole?.width ?? fight.width, top: fight.top, bottom: fight.bottom, open: fight.open, name: here.name, color: here.color, colors: here.colors, doors: room.doors ?? [], read: here.read, rider: here.rider, ...(room.theme && { theme: room.theme, then: Object.keys(this.content.rooms).find((id) => this.content.rooms[id]!.before === fight.room) }), ...(fight.kind === 'beyond' && { ways: openings(this.content, run), turned: turned({ content: this.content, run }), end: room.fits === 'end', lights: fight.lights }), boss: bossIn(this.content, run.beyond?.place, fight.room) };
		this.#leave(fight);
		this.#stays = this.#was ? 0 : null;
		pic.fight = fight;
		pic.where = where;
		this.sprites.line = here.colors;
		this.#follows = Follower.of(this.art, this.content, run);
		this.#rests = this.#follows && !this.#follows.stays ? resting(this.art, this.content, fight) : null;
		this.#ride = fight.calm && Ride.drawn(this.art, run.at.line) ? new Ride(this.art, this.content, run, here.color, this.calm, here.sky, here.rider, here.colors) : null;
		this.#meets = [];
		if (this.#ride) return;
		this.#daylight(run, here);
		this.#street = fight.kind === 'bus' ? new Street(this.art, here.sky, this.calm, here.name) : null;
		// They're made for where the doorways are. Somewhere in the dark has none, and trains made there are no good once its lights are on.
		if (atPlatform(fight) ? pic.trains?.line !== run.at.line || pic.trains.width !== fight.width || pic.trains.platform.length !== where.doors.length : pic.trains && pic.trains.line !== run.at.line) [pic.trains, pic.lower] = [0, 1].map(() => new Trains(this.art, this.content, run.at.line, here.color, fight.width, where.doors)) as [Trains, Trains];
		pic.trains?.clear();
		pic.lower?.clear();
		pic.clean();
		pic.parts = this.#does();
		pic.who = Object.assign(remember(), { x: fight.player.x, y: fight.player.y });
		this.#speed = this.#gone = 0;
		pic.boss = bossFor(pic, run, here.color);
		// Once the end of a place is clear, its lights stay on.
		pic.lit = fight.lights === 'on' || (where.end && beaten(this.content, run)) ? 1 : 0;
	}

	/** Paints the room before anybody's looking. */
	ready(run: Run, here: Station): void { if (run.fight !== this.#pic.fight) this.#enter(run, here); }
	/** Makes every drawing of whoever could be in here, one each time it's asked, so none has to be made in the middle of things. */
	*everyone(run: Run): Generator<void> {
		const { palette } = this.art, growth = Object.keys(this.content.enemies).map((kind) => this.#pic.worn({ kind }));
		const feeds = [...new Set(run.fight?.things.map((t) => t.kind))].filter((kind) => this.content.things[kind]?.feeds);
		yield* this.sprites.all(PERSON, run.weapon, growth, feeds);
		glow(palette.p!, LAMP.spit);
		glow(palette.a!, LAMP.charged);
		for (const { sheet: { notes } } of growth) glow(...shine(notes, palette));
	}
	/** Something's been bought. It comes out once she's back from the menu. */
	sell(): void { this.#pic.sold = 0; }
	#sunny(dress: Dress | null, hour: Hour | null): Dress | null { return dress && hour?.sun ? { ...dress, sun: hour.sun } : dress; }
	/** After each step of the rules. */
	step(run: Run, here: Station): void {
		const pic = this.#pic;
		const { fight } = run;
		if (!fight) return;
		if (fight !== pic.fight) this.#enter(run, here);
		if (this.#ride) return this.#ride.step(run, STEP, this.#meets);
		const p = fight.player, { x, y } = pic.who;
		watch(pic.who, fight, STEP);
		this.#follows?.step(STEP, p);
		const s = { content: this.content, run, fight }, tip = () => this.#her.tip(run, fight);
		for (const h of fight.happened) {
			// Lightning that starts where she stands comes from what she's holding, unless she's dashing past. Chain goes off before she takes her step.
			const hers = h.type === 'arc' && p.dashing <= 0 && ((h.x === p.x && h.y === p.y) || (h.x === x && h.y === y));
			if (h.type === 'open' || h.type === 'turned') this.#paint(this.dress(Object.assign(pic.where!, { ways: openings(this.content, run), turned: turned({ content: this.content, run }) }), run));
			if (h.type === 'open') pic.boss?.opens?.(pic.dressed!);
			if (h.type === 'built') {
				const { chalk, x, y } = pieces(this.content).find((b) => b.id === h.build)!;
				this.#paint(this.dress(pic.where!, run));
				pic.effects.dust(chalk?.x ?? x, chalk?.y ?? y - 6, chalk ? this.art.things[chalk.thing]!.frames.whole!.rows[0]!.length : 40);
			}
			const shook = pic.effects.shake;
			pic.effects.happen(pic.growing.happen(h, fight), hers ? this.#her.tip(run, fight) : null);
			// They come off the big wheel three or four a second, and the whole yard would never keep still.
			if (h.type === 'land' && pic.boss?.steady) pic.effects.shake = shook;
			pic.monsters.happen(h);
			pic.screens.happen(h);
			pic.parts.happen({ fight }, h);
			this.#street?.happen(h, fight);
			pic.hose.happen(h, s, tip);
			pic.tanks.happen(h);
		}
		if (pic.sold !== null) pic.sold += STEP;
		if (this.#fades > 0) this.#fades -= STEP / FADES;
		if (this.#stays !== null) this.#stays = this.calm ? +this.#sign : clamp(this.#stays + (this.#sign ? STEP : -STEP) / GLIDES, 0, 1);
		pic.effects.step(STEP, p.x);
		const waits = pic.growing.dying.filter((d) => d.into && d.age < 0);
		pic.growing.step(fight, STEP);
		for (const d of waits) if (d.age >= 0) pic.effects.draws(d.kind, d.x, d.y, d.into!);
		// The whole room jumps on each beat as a boss gets up.
		const up = waking(fight.boss), beat = up ? Math.floor(up.beats) : 0;
		if (up && beat !== this.#beat) pic.effects.shake = Math.max(pic.effects.shake, JUMPS * up.push);
		this.#beat = beat;
		pic.monsters.step(fight, STEP, this.#street ? 0 : run.direction ? -1 : 1);
		this.#street?.step(fight, STEP);
		pic.screens.step(STEP);
		pic.hose.step(s, STEP, tip, () => this.sprites.grip(PERSON, this.#her.pose(run, fight)));
		pic.tanks.step(STEP);
		pic.boss?.step(fight, STEP);
		for (const c of pic.shut?.step(STEP, fight.over === 'lit' && !pic.boss?.dying) ?? []) pic.effects.clears(c.x, c.y);
		pic.growing.dying = pic.growing.dying.filter((d) => d.age < gone(pic.worn(d).sheet.notes));
		const braking = fight.stopping || fight.lurch > 0;
		// Held up, it slows evenly and then it's still. Otherwise it only ever gets nearer to stopping.
		if (fight.kind === 'car' && stuck(fight)) this.#speed = Math.max(0, this.#speed - 150 * STEP);
		else this.#speed += ((braking ? 0 : 130) - this.#speed) * STEP * (braking ? 5 : 0.9);
		this.#gone += this.#speed * STEP * (run.direction ? 1 : -1);
		if ((fight.over === 'lit' || fight.over === 'steady' || fight.over === 'cleared') && !pic.boss?.dying) pic.lit = Math.min(1, pic.lit + STEP * 0.8);
	}

	draw(run: Run, here: Station, extras: Extras): void {
		const pic = this.#pic;
		pic.unread = !!extras.unread;
		pic.enough = !!extras.enough;
		pic.holds = extras.holds ?? null;
		pic.climbs = extras.climbs ?? null;
		this.#sign = !!extras.sign;
		this.#train = !!extras.train;
		pic.sky = here.sky ?? 'night';
		const { fight } = run, g = pic.g, { view } = this, { columns, rows, drop } = view;
		if (!fight) return;
		if (fight !== pic.fight) this.#enter(run, here);
		if (this.#street) this.#street.name = here.name;
		// The sun's gone down or come up while she's been standing here. In a fight it waits, and a ride is over before anybody would notice.
		if (here.sky !== this.#hour && safe(fight) && !this.#ride && !this.#street && !pic.boss && (this.#passing ?? pic.where!.behind)?.hour) { this.#snap(); this.#daylight(run, here); }
		if (this.#ride) { this.#meets = extras.meets ?? []; this.#ride.draw(g, view, run, extras.name, this.#meets); this.#health(run); return; }
		// She's just read one, and it goes on the shelf.
		if (here.read !== pic.where!.read) pic.dressed = this.dress(Object.assign(pic.where!, { read: here.read }), run);
		const s = { content: this.content, run, fight }, p = fight.player, room = pic.room!, shake = this.calm || extras.still ? 0 : pic.effects.shake, now = fight.time;
		const rumble = fight.kind === 'car' && this.#speed > 40 && !this.calm ? Math.round(Math.sin(now * 23) * 0.5) : 0;
		pic.camera = this.#street ? this.#street.camera(p.x, fight.width, room, columns, pic.clear) : camera(p.x, fight.width + (pic.dressed?.layout.shows ?? 0), columns, Math.max(pic.clear.left, pic.dressed?.layout.before ?? 0), pic.clear.right, Math.max(pic.clear.buttons, fight.things.some((t) => t.x > fight.width) ? PAST : 0));
		if (pic.dressed?.layout.still) pic.camera = middle(fight.width, columns, pic.clear.left, pic.clear.right, pic.clear.buttons);
		if (pic.shut) pic.camera = this.#opens(p.x, fight, columns);
		pic.camera = pic.boss?.leans?.(pic.camera, p.x, columns, pic.clear.left) ?? pic.camera;
		const cx = pic.camera + Math.round((Math.random() - 0.5) * shake), tall = room.tall ?? room.image.height, lean = this.#street?.lean ?? 0, high = pic.parts.reads(s) ?? Infinity, cy = Math.min(pic.boss?.lowest ?? Infinity, tall > ROOM ? Math.min(tilt(p.y, fight.bottom, rows, tall, ease(this.#stays ??= +this.#sign)), high) : -(this.#street ? Math.max(drop, HEAD) : drop)) + Math.round((Math.random() - 0.5) * shake) + rumble - lean;
		this.#top = cy;
		g.setTransform(1, 0, 0, 1, 0, 0);
		block(g, '#04161b', 0, 0, columns, rows);
		const beside = pic.parts.beside(s), out = () => { if (this.#passing) this.#passing.draw(g, columns, this.#gone, { beside }); else outside(g, columns, fight.open, this.#gone, this.#speed); };
		if (fight.kind === 'car') { g.setTransform(1, 0, 0, 1, 0, -cy); out(); }
		else if (this.#passing) { g.setTransform(1, 0, 0, 1, 0, -cy); this.#passing.draw(g, columns, cx * AMBLE + (pic.boss?.gone?.(fight) ?? 0), { wall: fight.top, open: !room.above, time: this.calm ? 0 : now }); }
		g.setTransform(1, 0, 0, 1, -cx, -cy);
		// The bus leans and the street doesn't.
		const street = () => { g.setTransform(1, 0, 0, 1, -cx, -cy - lean); this.#street!.draw(g, fight, cx, cy + lean, columns, rows, (kind, x, y, age) => this.#growth.outThere(fight, kind, x, y, age)); g.setTransform(1, 0, 0, 1, -cx, -cy); };
		if (this.#street) street();
		else { if (room.above) block(g, room.above, 0, -60, fight.width, 60); block(g, room.below, 0, tall, fight.width, 60); }
		// A tall screen shows more than the room, so its top and bottom rows carry on.
		const edges = (image: HTMLCanvasElement) => { if (room.above) g.drawImage(image, 0, 0, image.width, 1, room.from, -60, image.width, 60); g.drawImage(image, 0, image.height - 1, image.width, 1, room.from, image.height, image.width, 60); };
		if (pic.dressed && !this.#street) edges(room.image);
		if (pic.boss) Object.assign(pic.boss, { at: p, screen: { x: cx, y: cy, width: columns, height: rows } });
		pic.boss?.under?.(fight);
		pic.parts.draw('past', s);
		// What's past the holes in it shows through both, so the dark one has to go in the end.
		if (pic.lit < 1 || !fight.lights || !room.lit) g.drawImage(room.image, room.from, 0);
		this.#street?.over(g, fight);
		if (pic.lit > 0 && room.lit) { g.globalAlpha = pic.lit; g.drawImage(room.lit, room.from, 0); if (pic.dressed) edges(room.lit); g.globalAlpha = 1; }
		pic.monsters.doors(fight, room, (x, y, wide, high) => {
			g.save();
			g.beginPath();
			g.rect(x, y, wide, high);
			g.clip();
			if (this.#street) street(); else { g.setTransform(1, 0, 0, 1, 0, -cy); out(); }
			g.restore();
		});
		pic.screens.walls(fight, (e) => pic.growing.place(e), pic.dressed?.layout.looks, pic.parts.shows(s));
		pic.parts.draw('wall', s);
		pic.boss?.draw(fight, pic.lit, pic.effects.flash.has(fight.boss?.id ?? -1));
		if (atPlatform(fight)) platform(pic, fight, extras, cx);
		for (const { id, chalk } of this.#plans(run, fight)) if (chalk) pic.put(this.sprites.still('things', chalk.thing, 'whole', false, run.ready.includes(id) ? 'plain' : 'dim'), chalk.x, chalk.y);
		pic.parts.draw('laid', s);
		this.#water.fills(fight, 'floor');
		this.#water.lay(fight, cx, cy);
		wayIn(pic, fight);
		if (fight.kind === 'beyond') arrows(g, signs(this.content, run), this.art.palette[pic.blink(1.5) ? 'y' : 'Y']!, pic.dressed);
		this.#floor(run, fight);
		pic.parts.draw('floor', s);
		this.#standing(run, fight);
		this.#water.fills(fight, 'air');
		this.#air(run, fight);
		padlock(pic, fight);
		this.#dark.over(run, fight, extras, cx, cy);
		pic.shut?.dark(g, fight.width, cx, columns, [cy, rows]);
		pic.boss?.glowing?.(fight);
		this.#dark.glow(fight);
		pic.parts.draw('glow', s);
		climbs(g, fight, this.art.palette);
		pic.screens.glow();
		if (extras.stairs) wayUp(pic, fight, extras.stairs, cx);
		pic.monsters.cords(fight, (e) => pic.growing.place(e));
		if (pic.holds) this.#her.found(run, fight, pic.holds, cx, cy);
		g.setTransform(1, 0, 0, 1, 0, 0);
		if (this.#was && this.#fades > 0) { g.globalAlpha = this.#fades; g.drawImage(this.#was, 0, 0); g.globalAlpha = 1; } else this.#was = null;
		if (!pic.holds && ((fight.kind !== 'home' && fight.kind !== 'passage') || run.health < run.full)) this.#health(run);
		if (extras.stick) this.#stick(extras.stick);
		if (pic.climbs !== null) { g.globalAlpha = clamp((pic.climbs - 1) / CLIMB.dark * CLIMB.lasts + 1, 0, 1); block(g, '#04161b', 0, 0, columns, rows); g.globalAlpha = 1; }
	}
	/** When the lights come on it's the same place, and she hasn't moved. So the last picture of it fades into the first of the new one. */
	#leave(next: Fight): void {
		this.#was = null;
		// Up on the street it's out of the dark at the top of the stairs.
		if (!(this.#pic.fight?.over === 'lit' && safe(next)) && !(this.#pic.climbs !== null && next.kind === 'bus')) return;
		this.#snap();
	}
	#snap(): void {
		const { width, height } = this.canvas, [image, g] = blank(width, height);
		g.drawImage(this.canvas, 0, 0);
		this.#was = image;
		this.#fades = 1;
	}

	/** On a quiet ride, whether the last lit station has gone by, so there's nowhere left to ask for. */
	get late(): boolean { return this.#ride?.late ?? false; }
	/** How far a train reaches ahead of the car she'd board and behind it, in game pixels. */
	reach(who: TrainId): { ahead: number; behind: number } { return this.#pic.trains?.reach(who) ?? { ahead: 0, behind: 0 }; }
	/** What a car looks like from outside, for a button, and how many game pixels across that is. */
	portrait(who: TrainId, car: number): { src: string; columns: number } | null { const image = this.#pic.trains?.portrait(who, car); return image ? { src: image.toDataURL(), columns: image.width } : null; }
	/** Everything flat: live floor, trails, and warnings of what's about to come up. */
	#floor(run: Run, fight: Fight): void {
		const pic = this.#pic;
		const { g } = pic, { palette } = this.art, p = fight.player;
		this.#water.patches(fight);
		if (this.#her.warned(fight)) for (const [, draw] of this.#her.rolling(run, fight)) draw();
		for (const s of fight.sparks) {
			const on = s.left < 1.5;
			if (on) { g.globalAlpha = 0.4; oval(g, palette.y!, s.x, s.y, 18, 11); g.globalAlpha = 1; }
			ring(g, on ? '#ffffff' : palette.a!, s.x, s.y, 18, 11);
			if (on && !this.calm) for (let i = 0; i < 3; i++) block(g, '#ffffff', s.x + (Math.random() - 0.5) * 30, s.y + (Math.random() - 0.5) * 16, 2, 1);
		}
		pic.boss?.marks(fight);
		// A plate in the floor lifts where something is about to climb out.
		pic.monsters.floor(fight);
		for (const m of fight.coming) if (!pic.monsters.comes(fight, m)) pic.put(this.sprites.still('things', 'coming', (m.left > 0.55 ? 'one' : m.left > 0.25 ? 'two' : 'three') + (pic.blink(12) ? 'b' : '')), m.x + (m.left > 0.55 && pic.blink(20) ? 1 : 0), m.y);
		// One that's about to go off again is still there, and dimmer.
		for (const { trail } of p.again) for (const at of trail) block(g, '#2f6f9f', at.x - 1, at.y - 1, 3, 2);
		for (const at of p.trail) block(g, !this.calm && Math.random() < 0.3 ? '#ffffff' : p.charge >= 1 ? palette.y! : '#59b8ff', at.x - 1, at.y - 1, 3, 2);
		pic.tanks.floor(fight.things, fight.time);
		this.#her.rings(run, fight);
	}
	/** Where the picture is in a room that's only part of one. It takes in more and more as the rest opens, until it's where it will be in the whole of it. */
	#opens(x: number, { width }: Fight, columns: number): number {
		const { part = 0, nests } = this.content.rooms[this.#pic.fight!.room]!, { left, right, buttons } = this.#pic.clear, far = Math.max(-Infinity, ...(nests?.at ?? []).map((n) => n.x)), whole = this.#pic.whole!, { shows = 0, before = 0 } = (this.#pic.dressed?.then ?? this.#pic.dressed)?.layout ?? {};
		const shut = Math.max(camera(x, width + EDGE, columns, Math.max(left, SLIVER), right, buttons), Math.min(x - left - BEHIND, far + NEST - columns + right + buttons)), open = camera(x + part, whole.width + shows, columns, Math.max(left, before), right, Math.max(buttons, whole.things.some((t) => t.x > whole.width) ? PAST : 0)) - part;
		return Math.round(shut + (open - shut) * this.#pic.shut!.open);
	}
	/** Which side a pair of doors is off, or null if she can see any more of them than a sliver. The buttons are all lower down, unless `y` says how far down the room the doors are. */
	hides(x: number, y = -Infinity): 'left' | 'right' | null {
		const { left, right, stack } = this.#pic.clear, { columns, rows, drop } = this.view, at = x - this.#pic.camera, half = 20, sliver = 6;
		return at + half < left + sliver ? 'left' : at - half > columns - right - sliver || (at > columns - right - stack.wide && y + drop > rows - stack.high) ? 'right' : null;
	}
	/** How far across the screen she is, from 0 to 1. */
	get across(): number { return this.#pic.fight ? (this.#pic.fight.player.x - this.#pic.camera) / this.view.columns : 0.5; }
	/** How much of the screen there is below her feet, in rows of the art. */
	get below(): number { return this.#pic.fight ? this.view.rows - (this.#pic.fight.player.y - this.#top) : Infinity; }

	/** What she's marked out at home, with the lights on or off. */
	#plans(run: Run, fight: Fight): Build[] { return run.homes.includes(run.at.station) && (fight.kind === 'home' || fight.kind === 'platform') ? plans(this.content.rooms[roomFor(this.content, run.at.line)], run) : []; }
	/** Everything that stands up, from the back of the room to the front. */
	#standing(run: Run, fight: Fight): void {
		const pic = this.#pic;
		const p = fight.player, up = this.#her.upon(fight), all: [number, () => void][] = pic.climbs === null ? [[fight.steps ? fight.bottom : up ? up.y + 0.2 : p.y, () => this.#her.you(run, fight)]] : [];
		const cat = this.#follows, spot = cat && !cat.there ? this.#rests : null, off = (t: ThingHere) => !!spot && t.kind === spot.kind && t.x === spot.x && t.y === spot.y;
		if (cat?.here) all.push([cat.y, () => { pic.shadow(cat.x, cat.y, 16); pic.put(this.sprites.still('things', cat.thing, cat.frame, cat.left), cat.x, cat.y); }]);
		for (const t of fight.things) if (!t.fills && !off(t) && !pic.shut?.clumps.some((c) => c.thing === t.kind) && !pic.screens.hung(t) && !this.art.things[t.kind]!.notes.water && !this.art.things[t.kind]!.notes.laid) all.push([t.y, () => (this.content.things[t.kind]!.hides ? this.#things.cover(fight, t) : this.#things.draw(run, fight, t))]);
		// What she needs to build with is by whatever she could build now, and never by anything else.
		for (const { id, x, y } of this.#plans(run, fight)) if (run.ready.includes(id)) all.push([y - 1, () => { pic.shadow(x + BOARDS, y, 26); pic.put(this.sprites.still('things', 'to-build', 'whole'), x + BOARDS, y); }]);
		for (const t of this.#things.stands(run)) if (!off(t)) all.push([t.y, () => (this.content.things[t.kind]?.hides ? this.#things.cover(fight, t) : this.#things.draw(run, fight, t))]);
		const shuts = pic.dressed?.layout.shuts;
		if (shuts) for (const { x, y, way, thing } of pic.shut?.left ?? []) all.push([y, () => pic.put(this.sprites.still('things', thing ?? shuts, way), x, y)]);
		for (const e of fight.growth) if (!isBoss(this.content, e.kind) && !this.content.enemies[e.kind]!.overhead && !unseen({ content: this.content, fight }, e) && !pic.parts.away({ content: this.content, fight }, e)) { const at = pic.growing.place(e); all.push([pic.parts.flat({ content: this.content, fight }, e) < 1 ? at.depth - FLAT : at.depth, () => this.#growth.draw(fight, e, at.x, at.y)]); if (e.nest && pic.parts.shut({ content: this.content, fight }, e)) all.push([at.depth + 0.5, () => { const s = this.sprites.growth(pic.worn(e), 'move1'); this.#behind(run, fight, at, s, s.image.width / 2, 0, true); }]); }
		if (pic.boss) all.push(...pic.boss.arms(fight));
		if (!this.#her.warned(fight)) all.push(...this.#her.rolling(run, fight));
		all.push(...pic.parts.stands({ content: this.content, run, fight }));
		// It's in there, and it stays there until she goes for it.
		const { back } = fight, kind = this.content.rooms[fight.room]!.nests?.enemy;
		if (back && kind && fight.kind === 'stop') all.push([back.y, () => { pic.shadow(back.x, back.y, this.content.enemies[kind]!.size * 2.6); pic.put(this.sprites.growth(pic.worn({ kind }), `move${pic.blink(0.8) ? 2 : 1}`), back.x, back.y + 2); }]);
		// What's left of a rooted one still stands. The rest is on the floor, under everything alive.
		for (const d of pic.growing.dying) if (d.onto || this.content.enemies[d.kind]!.rooted) all.push([d.onto ?? d.y, () => this.#growth.remains(d)]); else this.#growth.remains(d);
		for (const h of fight.hearts) if (h.left > 2 || !pic.blink(8, h.left)) all.push([h.y, () => { pic.shadow(h.x, h.y, 6); pic.put(this.sprites.still('tools', 'cell', 'whole'), h.x, h.y - 2 + (this.calm ? 0 : Math.sin(fight.time * 5) * 1.5)); }]);
		const { bait } = fight;
		// A part that puts something else down for growth to go for draws it itself.
		if (bait && !bait.copy) all.push([bait.y, () => { pic.shadow(bait.x, bait.y, 8); pic.put(this.sprites.still('tools', 'cell', Math.floor(bait.left * (6 + (3.4 - bait.left) * 4)) % 2 ? 'lit' : 'whole'), bait.x, bait.y - (bait.by === undefined ? 0 : 15)); }]);
		for (const [, draw] of all.sort((a, b) => a[0] - b[0])) draw();
	}
	/** Whoever is behind something shows through it as an outline. Nobody can see a pale one on something pale, so that has a `thin` note: how much of them shows through it, with a dark outline. With `only`, that's just her. */
	#behind(run: Run, fight: Fight, t: { x: number; y: number }, s: Pick<Sprite, 'image' | 'x' | 'y'>, hides: number, thin = 0, only = false): void {
		const pic = this.#pic;
		const { g } = pic, behind = (e: { x: number; y: number }) => e.y < t.y && t.y - e.y < s.image.height && Math.abs(e.x - t.x) < hides + 9;
		const growth = only ? [] : fight.growth.filter((e) => !isBoss(this.content, e.kind) && e.rides === undefined && !unseen({ content: this.content, fight }, e));
		if (!hides || ![fight.player, ...growth].some(behind)) return;
		g.save();
		g.beginPath();
		g.rect(Math.round(t.x) - hides, Math.round(t.y) + s.y, hides * 2, s.image.height);
		g.clip();
		for (const [look, much] of thin ? [['plain', thin], ['ink', 1]] as const : [['edge', 1]] as const) {
			g.globalAlpha = much;
			for (const e of growth) if (behind(e)) { const at = pic.growing.place(e); if (at.depth < t.y) this.#growth.draw(fight, e, at.x, at.y, look); }
			if (behind(fight.player) && !this.#her.upon(fight)) this.#her.you(run, fight, look);
		}
		g.restore();
	}

	/** A shot seen for the first time. One of a ring of them is fired all round, so it doesn't come from the tip. */
	#set(run: Run, fight: Fight, s: Shot): { x: number; y: number; offX: number; offY: number } {
		const back = 0.85 - s.left, x = s.x - s.vx * back, y = s.y - s.vy * back, tip = s.around ? null : this.#her.tip(run, fight), at = { x, y, offX: tip ? tip.x - x : 0, offY: tip ? tip.y + FLIGHT.to - y : 0 };
		this.#from.set(s, at);
		return at;
	}
	/** Shots, spit, wires and sparks. */
	#air(run: Run, fight: Fight): void {
		const { g } = this.#pic, { palette } = this.art;
		for (const w of fight.wires) {
			g.fillStyle = '#10181c';
			line(w.x, w.y - 8, w.tipX, w.tipY, (x, y) => g.fillRect(x - 1, y, 2, 1));
			if (w.age > 0.4) { ring(g, this.#pic.blink(20) ? '#ffffff' : '#59b8ff', w.tipX, w.tipY, 3, 2); if (!this.calm) for (let i = 0; i < 3; i++) block(g, '#d8f6ff', w.tipX + (Math.random() - 0.5) * 12, w.tipY - Math.random() * 8, 1, 1); }
		}
		for (const s of fight.shots) {
			const at = this.#from.get(s) ?? this.#set(run, fight, s), gone = Math.hypot(s.x - at.x, s.y - at.y), off = Math.exp(-gone / FLIGHT.over), tail = 0.026 * Math.min(1, gone / 7);
			const x = s.x + at.offX * off, y = s.y - FLIGHT.to + at.offY * off;
			g.fillStyle = s.heavy ? '#ffffff' : '#ffe9ad';
			line(x, y, x - s.vx * tail, y - s.vy * tail, (x, y) => g.fillRect(x, y, 1, s.heavy ? 2 : 1));
		}
		for (const o of fight.spits) {
			const y = rise(this.#pic.art, o);
			this.#pic.shadow(o.x, o.y + 3, 5);
			block(g, palette.p!, o.x - 3, y - 4, 6, 4);
			block(g, palette.p!, o.x - 2, y - 5, 4, 6);
			block(g, palette.h!, o.x - 1, y - 3, 2, 2);
		}
		this.#pic.tanks.air();
		this.#pic.hose.air({ content: this.content, run, fight });
		this.#pic.effects.draw(g);
		this.#her.angry(fight);
	}

	/** Health, as cells in the corner. */
	#health(run: Run): void {
		const { g } = this.#pic, { palette } = this.art, low = run.health === 1;
		// A dark plate behind them, so they don't get lost against the ceiling lights.
		if (run.full) block(g, '#04161b', this.#pic.clear.left + 4, this.#pic.clear.top + 4, run.full * 9 + 5, 18);
		for (let i = 0; i < run.full; i++) {
			const x = this.#pic.clear.left + 8 + i * 9, y = this.#pic.clear.top + 7, on = i < run.health;
			block(g, '#04161b', x - 1, y, 8, 12);
			block(g, palette.G!, x + 1, y, 4, 2);
			block(g, on ? palette[low && this.#pic.blink(4) ? 'w' : low ? 'o' : 'y']! : '#17414c', x, y + 2, 6, 9);
			if (on) block(g, palette.w!, x + 1, y + 3, 1, 6);
		}
	}
	#stick({ x, y, pushX, pushY }: NonNullable<Extras['stick']>): void {
		const { g } = this.#pic;
		g.globalAlpha = 0.5;
		ring(g, '#dcebe2', x, y, 19, 19);
		oval(g, '#dcebe2', x + pushX * 15, y + pushY * 15, 7, 7);
		g.globalAlpha = 1;
	}
}
