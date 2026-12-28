// The bot goes out to light a station and rides home again. This says how often it does each.
//   npm run bots             every weapon, on an ordinary day
//   npm run bots -- 200 owl  200 shifts each, after the last train
//   npm run bots -- 60 day busy everything   with everything bought. It can also be half, or ids from content/upgrades, such as coffee,thermos
import { createServer } from 'vite';
const [shifts = '60', kind = 'day', load = 'busy', bought = 'nothing'] = process.argv.slice(2);
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { tally, HOME, LAST } = await vite.ssrLoadModule('/src/bots/balance.ts'), { fightContent } = await vite.ssrLoadModule('/src/content/index.ts');
// Every other station each way, and both ends.
const targets = Array.from({ length: LAST + 1 }, (_, i) => i).filter((i) => Math.abs(i - HOME) % 2 === 1 || (i !== HOME && (i === 0 || i === LAST)));
const start = Date.now(), rows = [];
for (const weapon of Object.keys(fightContent.weapons)) for (const to of targets) rows.push(tally(weapon, to, Number(shifts), { kind, load, bought }));
console.table(rows);
console.log(`${rows.length * shifts} shifts in ${((Date.now() - start) / 1000).toFixed(1)} s`);
await vite.close();
