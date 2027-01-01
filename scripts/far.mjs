// How often two bots light a station, by how far out it is: one who forgets half the buttons, and a practiced one who picks the best powers.
// "lit" is with every station before it lit already. Beside each share is how many seconds the trip out took. The plan's table comes from here.
//   npm run far                                     60 tries of each
//   npm run far -- 30 '{"shifts":{"far":{"health":0.2}}}'   30 tries, with some numbers changed
//   npm run far -- 30 '{}' third-rail-coil 1,5               30 tries, one weapon, one stop out and five
//   npm run far -- 30 '{}' third-rail-coil 1,5 everything    the same with everything bought, or half, or ids from content/upgrades
//   npm run far -- 30 '{}' third-rail-coil 1,5 nothing Orange   the same on another line, toward the end that's last in its file: Oak Grove
//   npm run far -- 30 '{}' third-rail-coil -5,-1,1 nothing Orange   less than nothing goes the other way: five stops toward Forest Hills, one, and one toward Oak Grove
//   npm run far -- 30 '{}' third-rail-coil place-alfcl,place-brntn everything Red   stations by name, which is easier on a line that forks. She sets off from her platform on it, or where she'd change for it, and that's lit
//   npm run far -- 30 '{}' third-rail-coil 7,9 everything Blue camp   and from a camp at the last stop before it: with every station on the way lit, she lights that one, camps, and goes on with what she has left. It's out of those who got that far
// src/bots/favorites.json is the order the practiced bot likes powers in, best first. It came from giving a bot each one at the start.
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createServer } from 'vite';

const boot = async () => { const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }); return { vite, load: (path) => vite.ssrLoadModule(path) }; };

if (isMainThread) {
	const [tries = '60', patch = '{}', only, stops = '1,3,5,7,9', bought = 'nothing', along, camp] = process.argv.slice(2), aheads = stops.split(',').map((to) => (Number.isNaN(Number(to)) ? to : Number(to))), { vite, load } = await boot();
	const weapons = (only || undefined)?.split(',') ?? Object.keys((await load('/src/content/index.ts')).fightContent.weapons);
	await vite.close();
	const hows = camp ? [false, true, 'camp'] : [false, true], jobs = weapons.flatMap((weapon) => [0.5, 1].flatMap((skill) => hows.flatMap((lit) => aheads.map((ahead) => ({ weapon, skill, lit, ahead }))))), left = jobs.toSorted((a, b) => (Math.abs(b.ahead) - Math.abs(a.ahead)) || 0), out = new Map();
	await Promise.all(Array.from({ length: Math.min(Math.ceil(cpus().length / 2), jobs.length) }, () => new Promise((done, fail) => {
		const worker = new Worker(new URL(import.meta.url), { workerData: { tries: Number(tries), patch: JSON.parse(patch), bought, along } });
		worker.on('error', fail);
		worker.on('message', (found) => { if (found.job) out.set(JSON.stringify(found.job), found.says); const job = left.shift(); if (job) worker.postMessage(job); else void worker.terminate().then(done); });
	})));
	console.table(Object.fromEntries(weapons.flatMap((weapon) => [0.5, 1].flatMap((skill) => hows.map((lit) => [`${weapon}, ${skill < 1 ? 'middling' : 'practiced'}${lit === 'camp' ? ', camped' : lit ? ', lit' : ''}`, Object.fromEntries(aheads.map((ahead) => [typeof ahead === 'number' && ahead > 0 ? `+${ahead}` : `${ahead}`, out.get(JSON.stringify({ weapon, skill, lit, ahead }))]))])))));
} else {
	const { load } = await boot(), { fightContent, lines, home, rails } = await load('/src/content/index.ts'), { owned, setOut, wonFor } = await load('/src/play/trial.ts'), { Bot, play } = await load('/src/bots/bot.ts'), { Shift } = await load('/src/rules/shift.ts'), { between, joins, lay } = await load('/src/rules/track.ts');
	const merge = (into, from) => { for (const [key, v] of Object.entries(from)) if (v && typeof v === 'object' && !Array.isArray(v) && into[key]) merge(into[key], v); else into[key] = v; return into; };
	const content = merge(structuredClone(fightContent), workerData.patch), folder = lines.get(workerData.along ?? home.line), { line } = folder, ids = line.stations.map((s) => s.id), direct = ids.includes(home.station), won = direct ? undefined : wonFor(content, home.line, line.id), favorites = JSON.parse(readFileSync(new URL('../src/bots/favorites.json', import.meta.url), 'utf8'));
	const railways = direct ? { [line.id]: rails(folder) } : Object.fromEntries([...lines].map(([id, one]) => [id, rails(one)]));
	/** On the platform she starts from, ready to go that far. */
	const setOff = (ahead, seed, weapon, lit) => {
		const begin = (target, lit) => Shift.start(content, { seed: 1000 * target + seed, weapon, kind: 'day', lines: railways, line: direct ? line.id : home.line, home: home.station, won, lit: [home.station, ...lit], owns: owned(content, workerData.bought, weapon) });
		const from = direct ? home.station : joins(begin(0, []).run, line.id), target = typeof ahead === 'string' ? ids.indexOf(ahead) : ids.indexOf(from) + ahead;
		if (!ids[target]) throw new Error(`${line.name} has no ${ahead}`);
		const { way, stops } = between(lay(railways[line.id]), from, ids[target]), shift = begin(target, [...(direct ? [] : [from]), ...(lit ? stops.slice(0, lit === 'camp' ? -2 : -1) : [])]), before = ids.indexOf(stops.at(-2));
		if (!direct) setOut(shift, line.id, way);
		return { shift, target, before };
	};
	parentPort.on('message', (job) => {
		const { weapon, skill, lit, ahead } = job, { tries } = workerData, liking = (id) => { const at = (favorites[weapon] ?? []).indexOf(id); return at < 0 ? 99 : at; };
		let won = 0, seconds = 0, set = 0;
		for (let seed = 0; seed < tries; seed++) {
			const { shift, target, before } = setOff(ahead, seed, weapon, lit), go = (shift, target) => play(shift, target, new Bot(seed, skill), 120, 'busy', false, false, skill < 1 ? undefined : (offers) => offers.toSorted((a, b) => liking(a) - liking(b))[0]);
			if (lit === 'camp' && !go(shift, before).won) continue;
			const went = go(lit === 'camp' ? Shift.wake(content, shift.camp(), { kind: 'day', lines: railways, lit: [...shift.run.lit], won: [...shift.run.won], owns: owned(content, workerData.bought, weapon) }) : shift, target);
			set++; won += went.won; seconds += went.seconds;
		}
		parentPort.postMessage({ job, says: `${Math.round(won / (set || 1) * 100)}% ${Math.round(seconds / (set || 1))}s${set < tries ? ` of ${set}` : ''}` });
	});
	parentPort.postMessage({});
}
