// Every fight in the game on its own, from full health, played by a middling bot and a practiced one. It says what's changed since last time.
//   npm run fights                          all of them with every weapon, against what's in src/bots/fights/
//   npm run fights -- save                  the same, and then that's what the next one's measured against
//   npm run fights -- save fights=place-aport       only that one, and it only changes that station's file
//   npm run fights -- powers                what each power does by itself, at a few of them
//   npm run fights -- powers grudge,express     only these
//   npm run fights -- fights=ride-Orange/car-pinball,place-aport/switch-room     a ride all in one kind of car, and a room that's past the first one
//   npm run fights -- tries=20 fights=place-aport,ride-blue weapons=rivet-gun bought=everything 'patch={"enemies":{"nest":{"health":40}}}'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createServer } from 'vite';

const boot = async () => { const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }); return { vite, load: (path) => vite.ssrLoadModule(path) }; };
const merge = (into, from) => { for (const [key, v] of Object.entries(from)) if (v && typeof v === 'object' && !Array.isArray(v) && into[key]) merge(into[key], v); else into[key] = v; return into; };
/** Where powers are tried: a ride, a fight with room to move, one with water, one with a boss and one far out. */
const FEW = ['ride-Blue', 'place-gover', 'place-aqucl', 'place-wimnl', 'home-orange-overrun', 'place-wondl'];
const FOLDER = new URL('../src/bots/fights/', import.meta.url), fileFor = (name) => new URL(`${name}.json`, FOLDER);

if (isMainThread) {
	const words = process.argv.slice(2), set = Object.fromEntries(words.filter((w) => w.includes('=')).map((w) => [w.slice(0, w.indexOf('=')), w.slice(w.indexOf('=') + 1)])), plain = words.filter((w) => !w.includes('='));
	const { vite, load } = await boot(), { bouts, savedIn, score, judge } = await load('/src/bots/fights.ts'), { fightContent } = await load('/src/content/index.ts'), content = merge(structuredClone(fightContent), JSON.parse(set.patch ?? '{}'));
	await vite.close();
	const only = (all, some) => (some ? all.filter((id) => some.split(',').includes(id)) : all), powering = plain[0] === 'powers', tries = Number(set.tries ?? 24), start = Date.now();
	const fights = bouts(content), here = set.fights || !powering ? only(fights.map((b) => b.id), set.fights) : FEW.filter((id) => fights.some((b) => b.id === id)), weapons = only(Object.keys(content.weapons), set.weapons), { bought } = set;
	// One that needs others goes out with them, and is measured against them.
	const powers = powering ? only(Object.keys(content.powers).filter((id) => !content.powers[id].hidden), plain[1]) : [], level = (ids) => Object.fromEntries(ids.map((id) => [id, 1])), without = (id) => level(content.powers[id].needs ?? []), kits = powering ? [...new Map([...powers.map(without), ...powers.map((id) => ({ ...without(id), [id]: 1 }))].map((kit) => [JSON.stringify(kit), kit])).values()] : [undefined];
	const jobs = here.flatMap((id) => weapons.flatMap((weapon) => (powering ? [1] : [0.5, 1]).flatMap((skill) => kits.map((power) => ({ id, weapon, skill, power, tries }))))), left = [...jobs], out = new Map(), key = (j) => [j.id, j.weapon, j.skill, JSON.stringify(j.power)].join();
	await Promise.all(Array.from({ length: Math.min(Number(set.at ?? Math.ceil(cpus().length / 2)), jobs.length) }, () => new Promise((done, fail) => {
		const worker = new Worker(new URL(import.meta.url), { workerData: { patch: JSON.parse(set.patch ?? '{}'), bought } });
		worker.on('error', fail);
		worker.on('message', (found) => { if (found.job) out.set(key(found.job), found.went); const job = left.shift(); if (job) worker.postMessage(job); else void worker.terminate().then(done); });
	})));
	const name = (id) => fights.find((b) => b.id === id).name, who = (skill) => (skill < 1 ? 'middling' : 'practiced'), say = ({ won, hurt, seconds }) => `${won}% ${hurt} ${seconds}s`, more = (n, to = 0) => `${n > 0 ? '+' : ''}${n.toFixed(to)}`;
	if (powering) {
		// Against the same fights without it: how many more out of 100 it wins, how many more cells they cost and how much longer they take.
		const rows = powers.map((power) => [content.powers[power].name, Object.fromEntries(weapons.map((weapon) => { const by = here.map((id) => ({ id, ...score(out.get(key({ id, weapon, skill: 1, power: { ...without(power), [power]: 1 } })), out.get(key({ id, weapon, skill: 1, power: without(power) }))) })), mean = (of) => by.reduce((sum, b) => sum + of(b), 0) / by.length, best = by.toSorted((a, b) => b.won - a.won || a.hurt - b.hurt)[0]; return [weapon, `${more(mean((b) => b.won))}% ${more(mean((b) => b.hurt), 1)} ${more(mean((b) => b.seconds))}s, best at ${name(best.id)}`]; }))]);
		console.table(Object.fromEntries(rows));
	} else {
		const files = readdirSync(FOLDER).map((f) => f.slice(0, -5)), was = Object.fromEntries(files.map((f) => [f, JSON.parse(readFileSync(fileFor(f), 'utf8'))])), now = {}, moved = new Set(), changed = [], odd = [];
		for (const f of new Set(here.map(savedIn))) now[f] = !set.patch && !bought && was[f]?.tries === tries ? { ...was[f].fights } : {};
		console.log('How often it wins, how many cells it costs, and how long it takes');
		console.table(Object.fromEntries(here.map((id) => [name(id), Object.fromEntries(weapons.flatMap((weapon) => [0.5, 1].map((skill) => {
			const went = out.get(key({ id, weapon, skill, power: undefined })), sum = judge(went), before = was[savedIn(id)]?.fights[id]?.[`${weapon}, ${who(skill)}`];
			if (!before || set.fights || was[savedIn(id)].tries !== tries) moved.add(savedIn(id));
			// A practiced one's meant to get through most of them without a scratch, and so is anybody on their first few rides.
			for (const says of sum.odd) if ((skill < 1 && fights.find((b) => b.id === id).kind !== 'ride') || says !== 'hardly gets touched') odd.push(`${name(id)}, ${weapon}, ${who(skill)}: ${says}`);
			if (before && !bought) { const [won, hurt, seconds] = before, off = 2 * 100 * Math.sqrt((won / 100 * (1 - won / 100) + sum.won / 100 * (1 - sum.won / 100)) / tries + 0.0004); if (Math.abs(sum.won - won) > off || Math.abs(sum.hurt - hurt) > Math.max(0.8, hurt * 0.3) || Math.abs(sum.seconds - seconds) > Math.max(8, seconds * 0.25)) { moved.add(savedIn(id)); changed.push(`${name(id)}, ${weapon}, ${who(skill)}: ${say({ won, hurt, seconds })} -> ${say(sum)}`); } }
			(now[savedIn(id)][id] ??= {})[`${weapon}, ${who(skill)}`] = [sum.won, sum.hurt, sum.seconds];
			return [`${weapon}, ${who(skill)}`, say(sum)];
		})))])));
		console.log(odd.length ? `Worth a look:\n  ${odd.join('\n  ')}` : 'Nothing stands out');
		console.log(changed.length ? `Changed since last time:\n  ${changed.join('\n  ')}` : 'Nothing has changed since last time');
		if (plain[0] === 'save') {
			// Only the ones it's about: what's new, what's changed, and any that were asked for by name. The rest may be off by a hair, and they're somebody else's.
			const gone = set.fights ? [] : files.filter((f) => !now[f]);
			for (const f of Object.keys(now)) if (Object.keys(was[f]?.fights ?? {}).some((id) => !fights.some((b) => b.id === id))) moved.add(f);
			for (const f of moved) writeFileSync(fileFor(f), `{\n\t"tries": ${tries},\n\t"fights": {\n${fights.flatMap(({ id }) => (now[f][id] ? [`\t\t${JSON.stringify(id)}: ${JSON.stringify(now[f][id])}`] : [])).join(',\n')}\n\t}\n}\n`);
			// The ones that aren't played any more.
			for (const f of gone) rmSync(fileFor(f));
			console.log([moved.size ? `Saved ${[...moved].join(', ')}` : 'Nothing to save', ...(gone.length ? [`Gone: ${gone.join(', ')}`] : [])].join('\n'));
		}
	}
	console.log(`${jobs.length * tries} fights in ${((Date.now() - start) / 1000).toFixed(0)} s`);
} else {
	const { load } = await boot(), { fightContent } = await load('/src/content/index.ts'), { bouts, fight, kitFor } = await load('/src/bots/fights.ts'), content = merge(structuredClone(fightContent), workerData.patch), all = bouts(content), { bought: only } = workerData;
	parentPort.on('message', (job) => {
		const b = all.find((b) => b.id === job.id), kit = kitFor(b, job.weapon, content), went = Array.from({ length: job.tries }, (_, i) => fight(b, 100 + i, { weapon: job.weapon, skill: job.skill, bought: only ?? kit.bought, powers: job.power === undefined ? kit.powers : job.power }, content));
		parentPort.postMessage({ job, went });
	});
	parentPort.postMessage({});
}
