// How often two bots light a station, by how far out it is: one who forgets half the buttons, and a practiced one who picks the best powers.
// "lit" is with every station before it lit already. Beside each share is how many seconds the trip out took. The plan's table comes from here.
//   npm run far                                     60 tries of each
//   npm run far -- 30 '{"shifts":{"far":{"health":0.2}}}'   30 tries, with some numbers changed
//   npm run far -- 30 '{}' third-rail-coil 1,5               30 tries, one weapon, one stop out and five
//   npm run far -- 30 '{}' third-rail-coil 1,5 everything    the same with everything bought, or half, or ids from content/upgrades
//   npm run far -- 30 '{}' third-rail-coil 1,5 nothing Orange   the same on another line, toward the end that's last in its file: Oak Grove
//   npm run far -- 30 '{}' third-rail-coil -5,-1,1 nothing Orange   less than nothing goes the other way: five stops toward Forest Hills, one, and one toward Oak Grove
// src/bots/favorites.json is the order the practiced bot likes powers in, best first. It came from giving a bot each one at the start.
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createServer } from 'vite';

const boot = async () => { const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }); return { vite, load: (path) => vite.ssrLoadModule(path) }; };

if (isMainThread) {
	const [tries = '60', patch = '{}', only, stops = '1,3,5,7,9', bought = 'nothing', along] = process.argv.slice(2), aheads = stops.split(',').map(Number), { vite, load } = await boot();
	const weapons = (only || undefined)?.split(',') ?? Object.keys((await load('/src/content/index.ts')).fightContent.weapons);
	await vite.close();
	const jobs = weapons.flatMap((weapon) => [0.5, 1].flatMap((skill) => [false, true].flatMap((lit) => aheads.map((ahead) => ({ weapon, skill, lit, ahead }))))), left = jobs.toSorted((a, b) => Math.abs(b.ahead) - Math.abs(a.ahead)), out = new Map();
	await Promise.all(Array.from({ length: Math.min(Math.ceil(cpus().length / 2), jobs.length) }, () => new Promise((done, fail) => {
		const worker = new Worker(new URL(import.meta.url), { workerData: { tries: Number(tries), patch: JSON.parse(patch), bought, along } });
		worker.on('error', fail);
		worker.on('message', (found) => { if (found.job) out.set(JSON.stringify(found.job), found.says); const job = left.shift(); if (job) worker.postMessage(job); else void worker.terminate().then(done); });
	})));
	console.table(Object.fromEntries(weapons.flatMap((weapon) => [0.5, 1].flatMap((skill) => [false, true].map((lit) => [`${weapon}, ${skill < 1 ? 'middling' : 'practiced'}${lit ? ', lit' : ''}`, Object.fromEntries(aheads.map((ahead) => [ahead > 0 ? `+${ahead}` : `${ahead}`, out.get(JSON.stringify({ weapon, skill, lit, ahead }))]))])))));
} else {
	const { load } = await boot(), { fightContent, lines, home, rails } = await load('/src/content/index.ts'), { owned } = await load('/src/play/trial.ts'), { Bot, play } = await load('/src/bots/bot.ts'), { Shift } = await load('/src/rules/shift.ts');
	const merge = (into, from) => { for (const [key, v] of Object.entries(from)) if (v && typeof v === 'object' && !Array.isArray(v) && into[key]) merge(into[key], v); else into[key] = v; return into; };
	const content = merge(structuredClone(fightContent), workerData.patch), folder = lines.get(workerData.along ?? home.line), { line } = folder, ids = line.stations.map((s) => s.id), HOME = ids.indexOf(home.station), favorites = JSON.parse(readFileSync(new URL('../src/bots/favorites.json', import.meta.url), 'utf8'));
	parentPort.on('message', (job) => {
		const { weapon, skill, lit, ahead } = job, { tries } = workerData, target = HOME + ahead, liking = (id) => { const at = (favorites[weapon] ?? []).indexOf(id); return at < 0 ? 99 : at; };
		let won = 0, seconds = 0;
		for (let seed = 0; seed < tries; seed++) {
			const shift = Shift.start(content, { seed: 1000 * target + seed, weapon, kind: 'day', lines: { [line.id]: rails(folder) }, line: line.id, home: ids[HOME], lit: lit ? ids.filter((_, i) => i !== target && (i - HOME) * Math.sign(ahead) >= 0 && (target - i) * Math.sign(ahead) >= 0) : [ids[HOME]], owns: owned(content, workerData.bought, weapon) });
			const went = play(shift, target, new Bot(seed, skill), 120, 'busy', false, false, skill < 1 ? undefined : (offers) => offers.toSorted((a, b) => liking(a) - liking(b))[0]);
			won += went.won; seconds += went.seconds;
		}
		parentPort.postMessage({ job, says: `${Math.round(won / tries * 100)}% ${Math.round(seconds / tries)}s` });
	});
	parentPort.postMessage({});
}
