// Writes down how a few hundred shifts by the bots go, boiled down to a few letters for every five seconds, so two versions of the game can
// be compared. It covers every car, station and room, and what's drawn as well as what happens. If nothing's meant to have changed,
// nothing should differ. Recordings go in recordings/, which isn't kept.
//   npm run record -- before                       write one down
//   npm run record -- after before                 write another, and say what differs
//   npm run record -- before root=/some/checkout   the game in another folder
//   npm run record -- after before only=orange     only the shifts with that in their names
//   npm run record -- after before without=sound   leave out one kind of thing that happens, if only one of them has it
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createServer } from 'vite';

const words = isMainThread ? process.argv.slice(2) : workerData, options = Object.fromEntries(words.filter((w) => w.includes('=')).map((w) => w.split('='))), [name, against] = words.filter((w) => !w.includes('='));
const root = resolve(options.root ?? '.'), WORKERS = 2, EACH = 5 * 60;

if (isMainThread) {
	if (!name) throw new Error('Say what to call it: npm run record -- before');
	const file = (n) => `recordings/${n}.json`, start = Date.now(), out = {};
	if (against && !existsSync(file(against))) throw new Error(`There's no ${file(against)} to compare it with`);
	await new Promise((done, fail) => {
		let left = null, busy = WORKERS;
		for (let i = 0; i < WORKERS; i++) {
			const worker = new Worker(new URL(import.meta.url), { workerData: words });
			worker.on('error', fail);
			worker.on('message', ({ jobs, job, says }) => {
				left ??= jobs;
				if (job) out[job] = says;
				if (left.length) worker.postMessage(left.shift()); else void worker.terminate().then(() => { if (!--busy) done(); });
			});
		}
	});
	const all = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1))), sum = (of) => Object.values(all).reduce((n, s) => n + of(s), 0);
	mkdirSync('recordings', { recursive: true });
	writeFileSync(file(name), `${JSON.stringify(all, null, '\t')}\n`);
	console.log(`${Object.keys(all).length} shifts, ${Math.round(sum((s) => s.seconds) / 60)} minutes of play, ${new Set(Object.values(all).flatMap((s) => s.rooms)).size} rooms, in ${((Date.now() - start) / 1000).toFixed(0)} s`);
	if (against) {
		const was = JSON.parse(readFileSync(file(against), 'utf8')), first = (a, b) => { const x = a.split(' '), y = b.split(' '), at = x.findIndex((v, i) => v !== y[i]); return a === b ? null : `${(at < 0 ? x.length : at) * EACH / 60} s`; };
		const both = Object.keys(all).filter((k) => was[k]), found = both.flatMap((k) => { const plays = first(was[k].plays, all[k].plays), looks = first(was[k].looks, all[k].looks); return plays || looks ? [`  ${k}: ${[plays && `plays differently from ${plays}`, looks && `looks different from ${looks}`].filter(Boolean).join(', ')}`] : []; });
		const only = (a, b) => Object.keys(a).filter((k) => !b[k] && (!options.only || k.includes(options.only)));
		console.log(found.length ? `${found.length} of ${both.length} differ from ${against}:\n${found.slice(0, 40).join('\n')}` : `All ${both.length} are the same as ${against}.`);
		for (const [what, gone] of [['new', only(all, was)], ['missing', only(was, all)]]) if (gone.length) console.log(`${gone.length} ${what}: ${gone.slice(0, 12).join(', ')}`);
		if (found.length) process.exitCode = 1;
	}
} else {
	/** A number for everything it's been given so far. */
	const mixer = () => { const n = new Float64Array(1), bits = new Uint32Array(n.buffer); let h = 2166136261; const one = (x) => { h = Math.imul(h ^ x, 16777619); h ^= h >>> 15; }; return { get now() { return h >>> 0; }, add(v) { if (typeof v === 'number') { n[0] = v; one(bits[0]); one(bits[1]); } else if (typeof v === 'string') for (let i = 0; i < v.length; i++) one(v.charCodeAt(i)); else one(v === undefined ? 1 : v === null ? 2 : v ? 3 : 4); } }; };
	/** A canvas nobody looks at. It's known by everything that's been drawn on it, pictures that were drawn elsewhere included. */
	const canvas = () => {
		const seen = mixer(), set = {}, made = {}, image = { width: 0, height: 0, seen, getContext: () => pen, toDataURL: () => 'data:,' };
		const special = {
			drawImage: (from, ...at) => { seen.add(from?.seen?.now); for (const n of at) seen.add(n); }, putImageData: ({ data }) => { for (let i = 0; i < data.length; i += 4) seen.add(data[i] | data[i + 1] << 8 | data[i + 2] << 16 | data[i + 3] << 24); },
			measureText: (text) => ({ width: text.length * 6 }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
			createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }), createPattern: () => ({ setTransform() {} })
		};
		const pen = new Proxy({}, { get: (_, key) => (key in set ? set[key] : key === 'canvas' ? image : special[key] ?? (made[key] ??= (...all) => { seen.add(key); for (const v of all) seen.add(typeof v === 'object' ? undefined : v); })), set: (_, key, v) => { set[key] = v; seen.add(key); seen.add(typeof v === 'object' ? undefined : v); return true; } });
		return image;
	};
	globalThis.document = { createElement: canvas };
	const vite = await createServer({ root, configFile: `${root}/vite.config.ts`, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }), load = (path) => vite.ssrLoadModule(path);
	const { fightContent: content, lines, home, rails } = await load('/src/content/index.ts'), { drawn } = await load('/src/content/map.ts'), { Bot, play } = await load('/src/bots/bot.ts'), { explore } = await load('/src/bots/explorer.ts'), { Shift } = await load('/src/rules/shift.ts'), { stand } = await load('/src/rules/track.ts'), { STEP } = await load('/src/rules/fight.ts'), { Scene } = await load('/src/drawing/scene.ts'), { art } = await load('/src/art/index.ts'), { Looking, roomsIn, stationsFor } = await load('/src/play/look.ts'), { getOffAt, rough = (c) => c } = await load('/src/play/trial.ts');
	const weapons = Object.keys(content.weapons), kinds = Object.keys(content.shifts.kinds), loads = Object.keys(content.shifts.loads), own = lines.get(home.line).line.stations.map((s) => s.id), HOME = own.indexOf(home.station), every = Object.fromEntries([...lines].map(([id, folder]) => [id, rails(folder)]));
	/** A station's own number, so one that's new doesn't change how any of the others goes. */
	const luckOf = (id) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
	const pick = (all, n) => all[n % all.length], from = (seed) => ({ seed, weapon: pick(weapons, seed), kind: 'day', lines: every, line: home.line, home: home.station, lit: [home.station] });

	/** Every shift there is to write down: what it's called, and how to play it. `watch` is given each one before it starts. */
	const jobs = new Map(), job = (name, plays) => { if (!options.only || name.includes(options.only)) jobs.set(name, plays); };
	// Out from home to light a station and back again, in each kind of shift.
	for (const weapon of weapons) for (const kind of kinds) for (const [i, to] of own.entries()) if (i !== HOME) job(`trip ${weapon} ${kind} ${to}`, (watch) => play(watch(Shift.start(content, { ...from(1000 * i + kinds.indexOf(kind)), weapon, kind })), i, new Bot(i + 7, i % 2 ? 0.5 : 1), 90, pick(loads, i), kind === 'owl', true));
	// Three stops along every other line, from everywhere on it. Nobody can go to one of those yet, so she's put on its platform as if she lived there.
	for (const [id, { line: { stations } }] of lines) if (id !== home.line) for (const way of [1, 0]) for (const [i, { id: at }] of stations.entries()) {
		const to = Math.max(0, Math.min(stations.length - 1, i + (way ? 3 : -3)));
		if (to !== i) job(`${id.toLowerCase()} ${at} ${way ? 'out' : 'in'}`, (watch) => {
			const shift = Shift.start(content, { ...from(i * 2 + way), kind: pick(kinds.filter((k) => k !== 'owl'), i) }), { run } = shift;
			Object.assign(run, { at: stand(run.lines, id, at, way), phase: 'boarding', home: at, homes: [at], lit: [at], been: [at] });
			play(watch(shift), to, new Bot(i + 50 * way), 110, pick(loads, i + way), false, false);
		});
	}
	// Half a minute in every room, at every station it could be at. A car's the same all along a stretch, so it's in each one once.
	for (const { id: room } of roomsIn(content, lines, home.station).flatMap((k) => k.rooms)) {
		const { kind } = content.rooms[room], all = stationsFor(content, lines, home.station, room).map((s) => s.id), stretch = (at) => [...lines.values()].flatMap((l) => l.places.map((p, i) => [`${l.line.id}${i}`, l.line.stations.map((s) => s.id).slice(...[p.from, p.to].map((s) => l.line.stations.findIndex((o) => o.id === s)))])).find(([, ids]) => ids.includes(at))?.[0];
		const some = kind === 'car' ? all.filter((at, i) => all.findIndex((o) => stretch(o) === stretch(at)) === i) : all;
		for (const [i, at] of (some.length ? some : ['']).entries()) job(`room ${room}${at && ` ${at}`}`, (watch) => still(watch, { room, at, hour: pick(['', 'dusk', 'night'], i), weapon: '', growth: '' }, i));
	}
	// Each kind of growth, in a car of each line, where there's always one more of it.
	for (const growth of Object.keys(content.enemies)) for (const [n, { line: { stations } }] of [...lines.values()].entries()) job(`growth ${growth} ${stations[1].id}`, (watch) => still(watch, { room: pick(Object.keys(content.rooms).filter((r) => content.rooms[r].kind === 'car'), n * 3), at: stations[1].id, hour: '', weapon: '', growth }, n));
	// Everywhere there is to go down to.
	for (const at of Object.keys(content.beyond).filter((id) => !content.beyond[id].lights)) for (let seed = 0; seed < 6; seed++) job(`beyond ${at} ${seed}`, (watch) => {
		const line = Object.keys(every).find((id) => every[id].stations.includes(at)), shift = Shift.start(content, { ...from(seed * 7 + luckOf(at)), lit: [home.station, at], tools: seed % 2 ? Object.keys(content.tools) : [] }), { run } = shift;
		Object.assign(run, { at: stand(run.lines, line, at), phase: 'fork' });
		shift.getOff();
		hardy(run);
		explore(watch(shift), new Bot(seed + 3), { trains: 60, thorough: seed % 3 === 0, most: 240 });
	});
	// Every station whose nests are in a room off it, off a train there and in by the only way on, the ones that aren't in the game yet too. In half of them she can't last, and in the rest she's still there once the lights are on.
	const whole = rough(content);
	// A line that doesn't stop at home is ridden from where she'd change for it.
	const changes = (line) => { const ids = every[line].stations; return ids.includes(home.station) ? home.station : ids.find((at) => Object.values(every).some(({ stations: all }) => all.includes(home.station) && all.includes(at))); };
	for (const at of Object.keys(content.beyond).filter((id) => content.beyond[id].lights)) for (const weapon of weapons) for (let seed = 0; seed < 6; seed++) job(`fight ${at} ${weapon} ${seed}`, (watch) => {
		const line = Object.keys(every).find((id) => every[id].stations.includes(at)), shift = Shift.start(whole, { ...from(seed * 13 + luckOf(at)), weapon, line, home: changes(line) }), { run } = shift, bot = new Bot(seed + 3, seed % 3 ? 1 : 0.5);
		getOffAt(shift, at);
		const { x, y } = content.rooms[run.fight.room].uses.find((u) => u.does === 'down');
		Object.assign(run.fight.player, { x, y: y + 16 });
		// There's no going on from a dark platform with anything still on it.
		Object.assign(run.fight, { growth: [], coming: [] });
		watch(shift).goDown();
		if (run.fight.kind !== 'beyond') throw new Error(`She never got into the room at ${at}`);
		if (seed % 2) hardy(run);
		for (let i = 0; i < 150 / STEP && run.phase !== 'over'; i++) if (run.phase === 'choose') shift.choose(run.offers[0]); else shift.step(bot.input(shift));
	});
	/** Hard enough to kill that she's around for all of it. */
	function hardy(run) { run.health = run.full = 60; }
	function still(watch, look, n) { const looking = new Looking(content, from(n + 11), { line: home.line, station: home.station }, look), shift = watch(looking.shift), bot = new Bot(n + 5); hardy(shift.run); for (let i = 0; i < 30 / STEP && shift.run.phase !== 'over'; i++) { if (shift.run.phase === 'choose') shift.choose(shift.run.offers[0]); else if (shift.run.fight) { shift.step(bot.input(shift)); looking.step(); } else break; } }

	/** Each line's three on the map, for whatever's painted in them. */
	const colors = Object.fromEntries(Object.values(drawn).map((l) => [l.id, l.colors]));
	let random = 1;
	Math.random = () => (random = (random * 16807) % 2147483647) / 2147483647;
	const sprites = {};
	function played(name) {
		random = 7919;
		const plays = mixer(), looks = mixer(), marks = { plays: [], looks: [] }, rooms = new Set();
		let steps = 0;
		jobs.get(name)((shift) => {
			const calm = name.length % 4 === 0, scene = new Scene(canvas(), art, shift.content, calm, sprites.all), here = { name: 'Here', color: '#123456', get colors() { return colors[shift.run.at.line]; }, read: 1, sky: 'day' }, step = shift.step.bind(shift), { add } = plays;
			sprites.all ??= scene.sprites;
			scene.resize(852, 393);
			shift.step = (input) => {
				const before = shift.run.fight;
				step(input);
				const { run } = shift, { fight: f } = run;
				add(run.phase); add(run.health); add(run.killed);
				if (f) {
					const { player: p } = f;
					rooms.add(f.room);
					for (const v of [f.time, f.left, f.nextWave, f.braking, f.lurch, f.over, p.x, p.y, p.vx, p.vy, p.still, p.charge, p.dashing, p.thrown]) add(v);
					for (const e of f.growth) { add(e.kind); for (const v of [e.x, e.y, e.vx, e.vy, e.health, e.stun, e.stage, e.asleep]) add(v); }
					for (const m of f.coming) { add(m.kind); add(m.x); add(m.y); add(m.left); }
					for (const t of f.things) { add(t.kind); for (const v of [t.x, t.y, t.live, t.spent, t.by, t.fed]) add(v); }
					for (const list of [f.spits, f.sparks, f.hearts, f.wires]) for (const o of list) { add(o.x); add(o.y); }
					// What the train says and what any one thing that happens is called are for the player to notice, so they count too.
					for (const h of f.happened) if (h.type !== options.without) for (const key in h) { const v = h[key]; if (typeof v !== 'object') add(v); }
					scene.step(run, here);
					if (steps % 20 === 0 || f !== before) { scene.draw(run, here, { train: null, exits: { down: false, up: false }, name: (id) => id }); looks.add(scene.canvas.seen.now); }
				}
				if (++steps % EACH === 0) for (const [k, m] of [['plays', plays], ['looks', looks]]) marks[k].push(m.now.toString(36).slice(-4));
			};
			return shift;
		});
		return { seconds: Math.round(steps * STEP), rooms: [...rooms], plays: [...marks.plays, plays.now.toString(36)].join(' '), looks: [...marks.looks, looks.now.toString(36)].join(' ') };
	}
	parentPort.on('message', (job) => parentPort.postMessage({ job, says: played(job) }));
	parentPort.postMessage({ jobs: [...jobs.keys()] });
}
