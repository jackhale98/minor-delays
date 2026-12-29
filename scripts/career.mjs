// Plays somebody's whole time on the line, trip after trip from the night State's lit, spending as she goes. This says how long the line takes
// to light, when each thing is bought, and how long she waits between them.
//   npm run career                    20 people
//   npm run career -- 6 list          6 of them, trip by trip
//   npm run career -- 20 '' chooses   20 who pick their trains by what's on them
//   npm run career -- 20 '' '' '' home      20 who build before they get stronger. stronger is the other way round, and both is whatever's cheapest
//   npm run career -- 20 '' '' '{"upgrades":{"coffee":{"price":{"tickets":3}}}}'   with some numbers changed
import { cpus } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createServer } from 'vite';

const boot = async () => { const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }); return { vite, load: (path) => vite.ssrLoadModule(path) }; };
const merge = (into, from) => { for (const [key, v] of Object.entries(from)) if (v && typeof v === 'object' && !Array.isArray(v) && into[key]) merge(into[key], v); else into[key] = v; return into; };

if (isMainThread) {
	const [people = '20', list = '', chooses = '', patch = '', spends = 'both'] = process.argv.slice(2), { vite, load } = await boot();
	const content = merge(structuredClone((await load('/src/content/index.ts')).fightContent), JSON.parse(patch || '{}')), { shelf } = await load('/src/rules/shop.ts'), { pieces } = await load('/src/rules/builds.ts');
	await vite.close();
	const left = Array.from({ length: Number(people) }, (_, i) => i + 1), all = [];
	await Promise.all(Array.from({ length: Math.min(Math.ceil(cpus().length / 2), left.length) }, () => new Promise((done, fail) => {
		const worker = new Worker(new URL(import.meta.url), { workerData: { patch: JSON.parse(patch || '{}'), chooses: !!chooses, spends } });
		worker.on('error', fail);
		worker.on('message', (found) => { if (found.career) all[found.seed - 1] = found.career; const seed = left.shift(); if (seed) worker.postMessage(seed); else void worker.terminate().then(done); });
	})));
	const middle = (some) => some.toSorted((a, b) => a - b)[Math.floor(some.length / 2)];
	const spread = (some) => { const got = some.filter((n) => n !== null).toSorted((a, b) => a - b); return got.length ? `${middle(got)} (${got[0]} to ${got.at(-1)}, ${(got.reduce((sum, n) => sum + n, 0) / got.length).toFixed(1)} on average)${got.length < some.length ? `, and ${some.length - got.length} never did` : ''}` : 'never'; };
	const money = (cents) => `$${(cents / 100).toFixed(2)}`, trips = all.flatMap((c) => c.trips), mean = (some, of) => some.reduce((sum, t) => sum + of(t), 0) / some.length;
	const ends = (t) => (t.lit ? (t.home ? 'lit' : 'lit, then went down') : t.home ? 'there and back' : 'went down');
	if (list) for (const [i, c] of all.entries()) {
		console.log(`\n${i + 1}`);
		for (const [n, t] of c.trips.entries()) console.log(`  ${n + 1}. ${t.to}: ${ends(t)}. ${money(t.cents)}, zones ${t.tickets.join(' ') || 'none'}${t.bought.length ? `. Bought ${t.bought.join(', ')}` : ''}${t.built.length ? `. Built ${t.built.join(', ')}` : ''}`);
	}
	console.table(Object.fromEntries([...shelf(content, []), ...pieces(content)].map(({ id, price }) => {
		const got = all.map((c) => c.trips.findIndex((t) => t.bought.includes(id) || t.built.includes(id)) + 1).filter((n) => n);
		return [id, { price: !price ? 'free' : price.cents ? money(price.cents) : `${price.tickets} from zone ${price.zone}`, 'middle trip': got.length ? middle(got) : '', bought: `${got.length} of ${all.length}` }];
	})));
	const costs = new Set(pieces(content).filter((b) => b.price).map((b) => b.id)), waits = all.flatMap((c) => c.trips.flatMap((t, n) => (t.bought.length || t.built.some((id) => costs.has(id)) ? [n + 1] : [])).map((n, i, some) => n - (some[i - 1] ?? 0)));
	console.log(`Trips to light the line: ${spread(all.map((c) => c.lit))}`);
	console.log(`Trips to buy everything: ${spread(all.map((c) => c.all))}`);
	console.log(`Trips until there's nothing left to spend fare cards on: ${spread(all.map((c) => c.cards))}`);
	console.log(`Trips until there's nothing left to spend tickets on: ${spread(all.map((c) => c.tickets))}`);
	console.log(`Bought by the time it's lit: ${spread(all.map((c) => c.trips.slice(0, c.lit ?? c.trips.length).flatMap((t) => t.bought).length))} of ${shelf(content, []).length}`);
	console.log(`Trips between buying: ${mean(waits, (n) => n).toFixed(1)}, and ${Math.max(...waits)} at the most`);
	// How many trips in a row she got home from without being able to pay for anything, while there was still something to want.
	const dry = all.flatMap((c) => { const some = []; let n = 0; for (const t of c.trips.slice(0, c.all ?? c.trips.length)) if (t.could) { if (n) some.push(n); n = 0; } else n++; return n ? [...some, n] : some; });
	console.log(`Trips home with nothing she could pay for: ${Math.round(100 * dry.reduce((sum, n) => sum + n, 0) / all.reduce((sum, c) => sum + (c.all ?? c.trips.length), 0))}%, ${mean(dry, (n) => n).toFixed(1)} in a row, and ${Math.max(...dry)} at the most`);
	console.log(`A trip brings home ${money(mean(trips, (t) => t.cents))} and ${mean(trips, (t) => t.tickets.length).toFixed(1)} tickets, and ${Math.round(100 * mean(trips, (t) => +t.home))}% get home`);
} else {
	const { load } = await boot(), { fightContent } = await load('/src/content/index.ts'), { career } = await load('/src/bots/career.ts'), content = merge(structuredClone(fightContent), workerData.patch);
	parentPort.on('message', (seed) => parentPort.postMessage({ seed, career: career(seed, { content, chooses: workerData.chooses, spends: workerData.spends }) }));
	parentPort.postMessage({});
}
