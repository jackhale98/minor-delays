import crawler from '../../content/enemies/crawler.json' with { type: 'json' };
import eater from '../../content/enemies/lamp-eater.json' with { type: 'json' };
import mother from '../../content/enemies/nest.json' with { type: 'json' };
import home from '../../content/home.json' with { type: 'json' };
import file from '../../content/lines/blue/line.json' with { type: 'json' };
import where from '../../content/lines/blue/places.json' with { type: 'json' };
import shifts from '../../content/shifts.json' with { type: 'json' };
import pole from '../../content/things/pole.json' with { type: 'json' };
import gun from '../../content/weapons/rivet-gun.json' with { type: 'json' };
import type { Line } from '../content/types.ts';
import { block } from '../drawing/paint.ts';
import { Scene } from '../drawing/scene.ts';
import { camera } from '../drawing/view.ts';
import type { FightContent, Place } from '../rules/content.ts';
import { enter } from '../rules/fight.ts';
import { spawn } from '../rules/growth.ts';
import { Shift } from '../rules/shift.ts';
import { art, layout } from 'virtual:front';
import { rail } from './rail.ts';
import type { Sign } from './sign.ts';

// Scrolling walks her down a train, with the game's own rules and drawings. It gets only the content it needs, because this is the first thing anyone loads.

/** The line's places. Growth has no twists here, because the page hasn't got the drawings for them. */
const places = (where as unknown as Place[]).map(({ twists: _, ...place }): Place => place);
const line = file as Line, stations = line.stations.map((s) => s.id), { palette } = art;
/** The train, in game pixels: how long it is and each car in it, the posts between them, the end of the first where the name hangs, and the rail over the windows with its lips. */
const WIDE = layout.width, CARS = 3, CAR = WIDE / CARS, POST = 8, NAME = 152, LIP = 4, HIGH = 52, RACK = HIGH + LIP * 2;
/** Where the three ads hang. They're farther apart than a phone is wide, and there isn't one on the first screen. */
const WHERE = { tall: [256, 668, 1182], wide: [460, 746, 1206] };
/** Where she starts, which is where she is in the still picture. */
const FROM = { tall: 52, wide: 145 };
/** The top of the car that's behind the rail, how far down she walks, and how far she goes for each pixel of scrolling. */
const DROP = 6, PATH = 112, PACE = 0.9, TO = WIDE - 96;
const ROOM = 'front', content = {
	weapons: { 'rivet-gun': gun }, powers: {}, upgrades: {}, enemies: { crawler, 'lamp-eater': eater, nest: mother }, things: { pole }, twists: {}, fleets: {}, finds: {}, keeps: {}, tools: {}, barriers: {}, beyond: {}, voices: {}, shifts,
	rooms: { [ROOM]: { kind: 'car', width: WIDE, top: 66, bottom: 159, things: [118, 330, 566, 778, 1014, 1148].map((x) => ({ thing: 'pole', x, y: 104 })) } }
} as unknown as FightContent;

/** Puts her in the car, with the last of the growth at the far end of it. */
export function aboard() {
	const { run } = Shift.start({ ...content, rooms: { ...content.rooms, platform: { ...content.rooms[ROOM]!, kind: 'platform' } } }, { seed: 3, weapon: 'rivet-gun', kind: 'day', lines: { [line.id]: { stations, minutes: line.minutes, places } }, line: line.id, home: home.station, lit: [] });
	const sim = enter(content, run, ROOM, run.at.station, { length: 1e6, left: 1e6, nextWave: 1e6, dark: 0.3 });
	return { run, shift: new Shift(content, run), sim, nest: spawn(sim, 'nest', WIDE - 46, 104, { nest: true, health: 36, full: 36, face: -1, timer: 4 }) };
}

/** Draws the train, dark or lit. */
export function shows(canvas: HTMLCanvasElement, bright: boolean, like?: Scene): Scene {
	const scene = new Scene(canvas, art, content, false, like?.sprites);
	scene.dress = () => ({ sheet: art.places['blue-car']!, shades: art.shades, layout, bright });
	return scene;
}

/** Lets the page get on with anything else it has to do, such as scrolling. */
const breathe = () => new Promise<void>((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); done(); }; port2.postMessage(0); });
/** How long it can spend on drawings nobody's seen yet: at a time before it sets off, and in each frame after. In milliseconds. */
const SPELL = { before: 6, after: 1.5 };
/** How many of them it makes first. That's about what the first few seconds take. */
const FIRST = 60;

/** Gets everything ready behind the still picture and then sets off. `sign` is what's on the sign now, so the car can brake when the real train does. */
export async function ride(sign: () => Sign | null): Promise<void> {
	const $ = <E extends HTMLElement>(q: string) => document.querySelector<E>(q)!;
	const root = document.documentElement, stage = $('.stage'), over = $<HTMLCanvasElement>('.over'), canvas = $<HTMLCanvasElement>('.inside'), header = $('header'), push = $('.push'), fine = $('.fine'), hint = $('.hint'), ads = [...$('.ads').children] as HTMLImageElement[];
	/**
	 * What scrolls. On anything held in the hand it's the body, inside a page that never moves, so the browser's bars stay where they
	 * are: when they slid away and back the screen changed height, and the train jumped. Everywhere else it's the page, so the keys
	 * work. The stylesheet asks the same question.
	 */
	const box = matchMedia('(pointer:coarse)').matches ? document.body : root;
	const upright = matchMedia('(orientation:portrait)'), widths = ads.map((ad) => Number(ad.getAttribute('width')));
	const { run, shift, sim, nest } = aboard(), { fight } = sim, me = fight.player, here = { name: '', color: line.color };
	// The car with its lights on is ready from the start too, or the page would stop for it as she turned back.
	const dark = shows(canvas, false), bright = shows(canvas, true, dark);
	let scene = dark, lit = false;
	for (const each of [dark, bright]) { await breathe(); each.ready(run, here); }

	let px = 2, columns = 195, rows = 180, from = FROM.tall, at = WHERE.tall, clear = { right: 0, low: 200 }, beside = false, seen = '';
	/** What the stylesheet made of this screen. The size of a game pixel is its choice, so nothing moves when this starts. */
	const now = () => [innerWidth, stage.offsetHeight, $('.rail').getBoundingClientRect().height, devicePixelRatio].join();
	function size(): void {
		root.style.setProperty('--one', `${1 / devicePixelRatio}px`);
		seen = now();
		const tall = stage.offsetHeight, way = upright.matches ? 'tall' : 'wide';
		px = Math.round($('.rail').getBoundingClientRect().height / RACK * devicePixelRatio) / devicePixelRatio;
		at = WHERE[way];
		from = FROM[way];
		columns = Math.ceil(innerWidth / px);
		rows = Math.ceil((tall - canvas.offsetTop) / px) + 1;
		scene.resize(columns, rows);
		scene.view = { scale: 1, columns, rows, drop: -DROP };
		for (const [c, w, h] of [[canvas, columns, rows], [over, columns, RACK]] as const) { Object.assign(c, { width: w, height: h }); Object.assign(c.style, { width: `${w * px}px`, height: `${h * px}px` }); }
		// Whatever she's fighting stays out from behind the button.
		const button = push.getBoundingClientRect(), floor = canvas.getBoundingClientRect();
		clear = { right: (button.right - floor.left) / px + 10, low: (button.top - floor.top) / px + DROP - 6 };
		beside = getComputedStyle(fine).position !== 'static';
		root.style.setProperty('--travel', `${Math.round((TO - from) * px * PACE)}px`);
	}
	size();
	/** Where this much scrolling gets her. It's the same all the way: if the train ever slows down on its own, it feels as if the page has stuck. */
	const reach = (scroll: number) => Math.min(TO, from + Math.max(0, scroll) / px / PACE);
	/** Turning a phone hangs the ads somewhere else, so she's put back in the same place between them. The browser may have scrolled already, so it goes by where she is. A phone's bars sliding away isn't a new size. */
	addEventListener('resize', () => {
		if (now() === seen) return;
		const marks = () => [from, ...at, TO], old = marks(), { x } = me, i = Math.max(1, old.findIndex((m) => x <= m)), part = (x - old[i - 1]!) / (old[i]! - old[i - 1]!);
		size();
		const to = marks()[i - 1]! + part * (marks()[i]! - marks()[i - 1]!);
		box.scrollTo(0, (to - from) * px * PACE);
		behind = 0;
		me.x = reach(box.scrollTop);
	});
	/** How far the page had gone before the train was ready. She catches up over the next second or so. */
	let behind = 0;
	const scrolled = () => box.scrollTop - behind;
	const along = () => (reach(scrolled()) - from) / (TO - from), left = () => camera(me.x, WIDE, columns);

	/** When each ad's lamp came on, or null if it's dark. */
	const since: (number | null)[] = ads.map(() => null);
	/** She gets to an ad, and its lamp starts. She leaves, and it goes out. */
	function lamps(t: number): void {
		for (const i of ads.keys()) {
			const far = Math.abs(me.x - at[i]! - widths[i]! / 2), on = lit || far < (since[i] === null ? 96 : 150);
			if (on !== (since[i] !== null)) since[i] = on ? t : null;
		}
	}

	let still = 9, turn = 0, quiet = 0.5;
	/** There's always something coming, more of it the further along she is, mostly from the side it's all coming from. */
	function visitors(): void {
		const n = fight.growth.length - 1 + fight.coming.length, most = along() > 0.93 ? 0 : 4 + Math.round(along() * 2);
		if (lit || (quiet -= 1 / 60) > 0 || n >= most) return;
		quiet = 0.5 - along() * 0.15;
		// Now and then one comes from behind.
		const x = me.x + (turn % 4 === 3 && me.x > 120 ? -1 : 1) * (Math.min(columns * 0.4, 96) + (turn % 3) * 9), y = [84, 124, 102, 132, 92][turn % 5]!;
		if (x < WIDE - 70) fight.coming.push({ kind: turn++ % 5 === 3 ? 'lamp-eater' : 'crawler', x, y, left: 0.6 });
	}
	/** That was the last of it: the lights come back on. */
	function light(): void {
		lit = true;
		for (const e of fight.growth) fight.happened.push({ type: 'die', id: e.id, kind: e.kind, x: e.x, y: e.y });
		fight.happened.push({ type: 'lit', x: me.x, y: me.y });
		Object.assign(fight, { growth: [], spits: [], coming: [] });
		scene.step(run, here);
		scene = bright;
		size();
	}

	const g = over.getContext('2d')!;
	let rails: ReturnType<typeof rail> | null = null, hung = '';
	/** How bright an ad is. Its lamp starts the way old tubes do. */
	const glow = (on: number | null) => (on === null ? 0.08 : on < 0.06 ? 0.9 : on < 0.27 ? 0.1 : on < 0.33 ? 1 : on < 0.43 ? 0.35 : 1);
	/** Everything in the rail: the steel, the ads, the frames nobody's bought, the map, and whoever's behind it. It's all one picture, so nothing in it can fall behind the rest. */
	function rack(t: number): void {
		const cam = left(), put = (color: string, x: number, y: number, w: number, h: number) => block(g, palette[color]!, x - cam, y, w, h), key = `${lit},${upright.matches}`, train = sign()?.at ?? null;
		if (hung !== key) { hung = key; rails = rail(palette, { cars: CARS, car: CAR, post: POST, lip: LIP, high: HIGH, lit, taken: [...at.map((x, i) => [x, widths[i]!] as [number, number]), ...(upright.matches ? [] : [[0, NAME - 6] as [number, number]])] }); }
		g.clearRect(0, 0, columns, RACK);
		g.drawImage(rails!.image, -cam, 0);
		// The light on the map is this train.
		if (train !== null && t % 1.2 < 0.8) for (const x of rails!.maps) put('a', x + Math.round(train * rails!.pitch) - 1, LIP + 25, 4, 4);
		// Something's looking out of a frame or two, until she's underneath.
		if (!lit) for (const x of rails!.eyes) { const off = me.x - x; if (Math.abs(off) > 30 && (t + x) % 3.7 > 0.16) for (const e of [x - 10, x + 5]) { put('h', e, LIP + 22, 5, 5); put('k', e + 1 + Math.sign(off), LIP + 24, 2, 2); } }
		// The ads, each as bright as its lamp.
		for (const [i, ad] of ads.entries()) {
			const x = at[i]! - cam, w = widths[i]!;
			if (x > columns || x + w < 0) continue;
			g.drawImage(ad, x, LIP, w, HIGH);
			g.globalAlpha = 1 - glow(since[i] === null ? null : t - since[i]!);
			block(g, '#000', x, LIP, w, HIGH);
			g.globalAlpha = 1;
		}
		// The lamp over each ad.
		for (const [i, w] of widths.entries()) { const on = since[i] != null && (lit || t - since[i]! > 0.42 || t % 0.2 < 0.1); put('k', at[i]! + 20, 0, w - 40, 4); put(on ? 'w' : 'A', at[i]! + 22, 1, w - 44, 2); }
		// Two of them live in the storage unit. In the dark that's all there is to see, and the light makes them screw their eyes up.
		const door = at[0]! + 99, up = since[0] == null ? null : t - since[0];
		for (const [x, y, every] of [[7, 34, 4.1], [16, 38, 5.3]] as const) {
			const shut = (up !== null && up < 1.5) || t % every < 0.16;
			if (up === null && !shut) for (const e of [0, 4]) put('h', door + x + e, LIP + 6 + y, 2, 2);
			if (up !== null && shut) put('k', door + x, LIP + 6 + y, 6, 2);
		}
	}
	let gone = 0, speed = 130;
	/** The track running past under the floor, on a screen tall enough to see it. */
	function under(dt: number): void {
		const y = 163 - DROP, c = canvas.getContext('2d')!;
		speed += ((fight.stopping ? 0 : 130) - speed) * dt * (fight.stopping ? 2 : 0.9);
		gone += speed * dt * (run.direction ? 1 : -1) * 1.5;
		if (rows < y + 4) return;
		block(c, '#081d24', 0, y, columns, rows - y);
		for (let i = -1; i < columns / 14 + 1; i++) block(c, '#241f1b', i * 14 - ((gone % 14) + 14) % 14, y + 16, 8, 5);
		block(c, palette.k!, 0, y + 15, columns, 1);
		block(c, palette.G!, 0, y + 12, columns, 1);
		block(c, palette.q!, 0, y + 13, columns, 2);
	}
	function rules(go: number): void {
		run.health = run.full;
		Object.assign(me, { safe: 1, thrown: 0 });
		fight.left = 1e6;
		nest.timer = 99;
		visitors();
		const { x } = me;
		shift.step({ x: go, y: 0 });
		Object.assign(me, { x, y: PATH, vx: 0, vy: 0 });
		// Nothing gets behind the button.
		for (const e of fight.growth) if (e !== nest && e.y > clear.low && e.x - left() < clear.right) e.y = Math.max(clear.low, e.y - 1.5);
		scene.step(run, here);
	}
	// It's well under way before anyone sees it.
	Object.assign(me, { x: reach(0), y: PATH, face: 1 });
	for (const [kind, x, y] of [['crawler', 62, 92], ['crawler', 78, 126], ['lamp-eater', 74, 84], ['crawler', 98, 108]] as const) spawn(sim, kind, me.x + x, y, { face: -1 });
	for (let i = 0; i < 50; i++) { rules(0); if (i % 5 === 4) await breathe(); }
	let rest: Generator<void> | null = scene.everyone(run);
	/** Makes a few more drawings, for this long or this many. */
	const draws = (ms: number, most = Infinity): number => { let n = 0; for (const from = performance.now(); rest && n < most && performance.now() - from < ms; n++) if (rest.next().done) rest = null; return n; };
	for (let n = 0; rest && n < FIRST; n += draws(SPELL.before, FIRST - n)) await breathe();
	behind = box.scrollTop;

	let walked = false, wide = 0;
	function hints(t: number): void {
		walked ||= box.scrollTop > 30;
		hint.hidden = walked || t < 5;
		if (hint.hidden) return;
		wide ||= hint.offsetWidth;
		const x = (me.x - left()) * px - wide / 2, y = canvas.offsetTop + (PATH + 9 - DROP) * px;
		hint.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - wide - 8, x)))}px,${Math.round(y)}px)`;
	}
	/** What's out of the windows is where the real train is, and when it's standing, so is this. */
	function outside(): void {
		const s = sign(), at = s?.at ?? null;
		fight.open = at !== null && [Math.floor(at), Math.ceil(at)].every((i) => places.some((p) => p.open && stations.indexOf(p.from) <= i && i <= stations.indexOf(p.to)));
		if (s?.standing && !fight.stopping) fight.braking = 0.2;
		fight.stopping = !!s?.standing;
		run.direction = s?.direction ?? 1;
	}
	/** How far she's gone since the rules last moved on. */
	let gait = 0, aside = '';
	function tick(steps: number, dt: number): void {
		if (behind && Math.abs(behind *= Math.exp(-dt * 5)) < 1) behind = 0;
		const was = me.x, moved = reach(scrolled()) - was;
		// A fast screen has frames with nothing new in them.
		if (!steps && !moved && dt) return;
		gait += moved;
		outside();
		for (let i = 0; i < steps; i++) {
			still = Math.abs(gait) > 0.4 ? 0 : still + 1 / 60;
			// Scrolling is walking. Stop, and she does what stopping does in the game.
			rules(still < 0.12 ? Math.sign(gait) || me.dx : 0);
			me.x = was + moved * (i + 1) / steps;
			if (!lit && nest.health <= 0) light();
		}
		// The train goes where the scrolling does in every frame, whether or not the rules had time to move on.
		if (steps) gait = 0; else me.x = was + moved;
		fight.dark = lit ? 0 : 0.2 + along() * 0.26;
		// Nothing can hurt her here, so there's nothing to say about her health.
		const { full } = run;
		run.full = 0;
		scene.draw(run, here, { train: null, exits: { down: false, up: false }, name: () => '', stick: null });
		run.full = full;
		under(dt);
		lamps(fight.time);
		rack(fight.time);
		hints(fight.time);
		// On a wide screen the name hangs in the car, so it goes by with everything else. On a short one the small print's beside it.
		const way = upright.matches ? '' : `translate3d(${-left() * px}px,0,0)`;
		if (way !== aside) { aside = header.style.transform = way; fine.style.transform = beside ? way : ''; }
	}

	/** A sideways swipe carries on after the finger's gone, as a page does. In pixels a second. */
	let flung = 0;
	function coast(dt: number): void {
		if (finger || !flung) return;
		box.scrollBy(0, flung * dt);
		flung *= Math.exp(-dt * 2.6);
		if (Math.abs(flung) < 20) flung = 0;
	}

	let last = performance.now(), over60 = 0;
	const go = (t: number) => {
		const dt = Math.min(0.05, Math.max(0, t - last) / 1000), steps = Math.floor(over60 += dt * 60);
		last = t;
		over60 -= steps;
		coast(dt);
		tick(steps, dt);
		// One at a time while the page is moving, and as many as there's time for when it isn't.
		draws(SPELL.after, still ? Infinity : 1);
		requestAnimationFrame(go);
	};
	tick(0, 0);
	root.classList.add('moving');
	last = performance.now();
	requestAnimationFrame(go);

	// The car goes sideways, so a sideways swipe and the arrow keys walk her too. The stylesheet leaves sideways swipes to this, so the
	// browser never has to wait for it before it scrolls.
	let finger: { x: number; y: number; at: number; ours: boolean } | null = null;
	addEventListener('touchstart', (e) => { const t = e.touches[0]!; finger = { x: t.clientX, y: t.clientY, at: e.timeStamp, ours: false }; flung = 0; }, { passive: true });
	addEventListener('touchmove', (e) => {
		const t = e.touches[0]!;
		if (!finger || e.touches.length > 1) return;
		const x = finger.x - t.clientX, y = finger.y - t.clientY;
		if (!finger.ours && Math.abs(x) < Math.abs(y) + 6) return;
		box.scrollBy(0, x * PACE);
		const speed = x * PACE / Math.max(1, e.timeStamp - finger.at) * 1000;
		flung = finger.ours ? flung * 0.4 + speed * 0.6 : speed;
		finger = { x: t.clientX, y: t.clientY, at: e.timeStamp, ours: true };
	}, { passive: true });
	// A finger that had stopped before it let go doesn't throw anything.
	addEventListener('touchend', (e) => { if (!finger?.ours || e.timeStamp - finger.at > 60) flung = 0; finger = null; }, { passive: true });
	// The browser's taken it for a scroll of its own.
	addEventListener('touchcancel', () => { finger = null; flung = 0; }, { passive: true });
	addEventListener('keydown', (e) => { const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (way && !e.metaKey && !e.altKey && !e.ctrlKey) { e.preventDefault(); box.scrollBy({ top: way * 60 }); } });
	// The link's back at the start of the train, so that's where Tab goes.
	fine.addEventListener('focusin', () => { if (beside) box.scrollTo(0, 0); });
}
