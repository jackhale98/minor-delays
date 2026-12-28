// The bot plays shifts and says how often it wins.
//   npm run bots             every weapon, on an ordinary day
//   npm run bots -- 200 owl  200 shifts each, after the last train
import { createServer } from 'vite';
const [shifts = '60', kind = 'day', load = 'busy'] = process.argv.slice(2);
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { tally, HOME } = await vite.ssrLoadModule('/src/bots/balance.ts'), { fightContent } = await vite.ssrLoadModule('/src/content/index.ts');
const start = Date.now(), rows = [];
for (const weapon of Object.keys(fightContent.weapons)) for (const to of [HOME - 1, HOME + 1, HOME - 4, HOME + 4, HOME + 7]) rows.push(tally(weapon, to, Number(shifts), { kind, load }));
console.table(rows);
console.log(`${rows.length * shifts} shifts in ${((Date.now() - start) / 1000).toFixed(1)} s`);
await vite.close();
