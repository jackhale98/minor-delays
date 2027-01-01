// Plays the switchboard for four players, waiting ten minutes at different hours: one who herds growth together, one just as quick who only
// cuts what's nearest, a middling one and a careless one. This says when it's dull or hopeless, and whether playing well pays. It can't say
// whether it's fun.
//   npm run switchboard             12 boards of each
//   npm run switchboard -- 4 5 list   4 boards of each, five minutes long, one by one
//   npm run switchboard -- 12 10 '' rush   only at one hour
// Any of these can go with it:
//   line=Orange        on another line
//   both=1             both trains whenever there's a choice, or both=0 for never
//   holding=snowplow   with that picked from the start, or a few with + between them, to see what it's worth against holding=none
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const args = process.argv.slice(2), named = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => a.split('='))), [boards = '12', minutes = '10', list = '', only = ''] = args.filter((a) => !a.includes('='));
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { sit, PLAYERS } = await vite.ssrLoadModule('/src/bots/switchboard.ts'), { lines } = await vite.ssrLoadModule('/src/content/index.ts'), { readTrips } = await vite.ssrLoadModule('/src/trains/mbta.ts');
const late = JSON.parse(readFileSync('tests/recorded/predictions-blue-late.json', 'utf8')), live = readTrips(lines.get('Blue').line, late), { line = 'Blue', both, holding } = named, stops = lines.get(line).line.stations.length;
const trial = { line, ...(both && { both: both === '1' }), ...(holding && { holding: holding === 'none' ? [] : holding.split('+') }) };
const HOURS = { rush: '2026-12-29T17:20:00-05:00', midday: '2026-12-29T12:40:00-05:00', 'late evening': '2026-12-29T22:30:00-05:00', 'Sunday night': '2027-01-03T21:40:00-05:00', ...(line === 'Blue' && { recorded: late.recorded }) };
const mean = (all, of) => all.reduce((sum, x) => sum + of(x), 0) / all.length, most = (all, of) => Math.max(...all.map(of)), rows = {}, table = {}, pace = {}, went = {}, rounds = {};
for (const [hour, at] of Object.entries(HOURS).filter(([hour]) => hour.includes(only))) for (const [name, player] of Object.entries(PLAYERS)) {
	const all = Array.from({ length: Number(boards) }, (_, i) => sit(Date.parse(at) + i * 47e3, player, i + 1, { minutes: Number(minutes), here: Math.round(stops * [0.17, 0.42, 0.67][i % 3]), ...trial, live: hour === 'recorded' ? live : null })).filter(Boolean);
	if (!all.length) { console.log(hour, name, 'no train that late'); continue; }
	if (list) for (const s of all) console.log(hour, name, JSON.stringify({ ...s, idle: +s.idle.toFixed(1), empty: +s.empty.toFixed(1), each: +s.each.toFixed(1) }));
	const jobs = all.flatMap((s) => s.jobs), clean = Math.round(100 * mean(all, (s) => s.kept) / mean(all, (s) => s.kept + s.missed));
	(table[hour] ??= {})[name] = clean;
	rows[`${hour}, ${name}`] = { jobs: mean(all, (s) => s.kept + s.missed).toFixed(1), 'seen in clean': `${clean}%`, 'in a row': `${mean(all, (s) => s.row).toFixed(1)}, best ${most(all, (s) => s.row)}`, hers: `${Math.round(100 * mean(all, (s) => +s.hers))}%`, 'nothing to do': `${mean(all, (s) => s.idle).toFixed(1)}s, worst ${most(all, (s) => s.idle).toFixed(0)}s`, 'no cut left': `${mean(all, (s) => s.empty).toFixed(1)}s`, 'a cut': mean(all, (s) => s.each).toFixed(1), 'longest run': `${mean(all, (s) => s.chain).toFixed(1)}`, 'turned back': Math.round(mean(all, (s) => s.turned)), 'coming to her': `${Math.round(100 * mean(all, (s) => s.wanted / Math.max(1, s.jobs.length)))}%`, 'a job': `${Math.round(mean(jobs, (n) => n))}s, ${Math.min(...jobs)} to ${Math.max(...jobs)}, ${Math.round(100 * mean(jobs, (n) => +(n >= 45 && n <= 100)))}% 45 to 100` };
	went[`${hour}, ${name}`] = Array.from({ length: most(all, (s) => s.went.length) }, (_, n) => { const got = all.filter((s) => n in s.went); return `${Math.round(100 * mean(got, (s) => +s.went[n]))}`; }).join(' ');
	for (const s of all) (rounds[name] ??= []).push(...s.rounds);
	if (name !== 'careless') pace[`${hour}, ${name}`] = Array.from({ length: Number(minutes) }, (_, m) => Math.round(mean(all, (s) => s.acts[m] ?? 0))).join(' ');
}
console.log('Trains seen in clean, in percent:');
console.table(table);
console.table(rows);
const share = (all, of) => (all.length ? `${Math.round(100 * mean(all, of))}%` : '-'), told = (all) => ({ rounds: all.length, clean: share(all, (r) => +r.kept), seconds: all.length ? Math.round(mean(all, (r) => r.lasted)) : '-', 'switches used': all.length ? mean(all, (r) => r.used).toFixed(1) : '-', 'gone for a cut': all.length ? (mean(all, (r) => r.gone) / mean(all, (r) => r.cuts)).toFixed(2) : '-', 'lost, four aboard for over 10 s': share(all.filter((r) => !r.kept), (r) => +(r.four > 10)) });
console.log('One round at a time:');
console.table(Object.fromEntries(Object.entries(rounds).flatMap(([name, all]) => [[`${name}, one train`, told(all.filter((r) => r.trains === 1 && !r.last))], [`${name}, both`, told(all.filter((r) => r.trains > 1))], [`${name}, hers`, told(all.filter((r) => r.last))]])));
console.log('Choices in each minute:');
console.table(pace);
console.log('How many see each job in clean, in percent:');
console.table(went);
await vite.close();
