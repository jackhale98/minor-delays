// Makes the place off a station again, from the recipe in its file. Only do it before anyone has played there: it moves the doors.
//   npm run beyond -- place-aqucl
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
const [id] = process.argv.slice(2), path = new URL(`../content/beyond/${id}.json`, import.meta.url), { in: _, rooms: __, ...file } = JSON.parse(readFileSync(path, 'utf8'));
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { lay } = await vite.ssrLoadModule('/src/rules/layout.ts'), { fightContent } = await vite.ssrLoadModule('/src/content/index.ts');
if (!file.recipe) throw new Error(`${id} was laid out by hand, so there's no recipe to make it from.`);
const made = lay(file.recipe, fightContent.rooms), row = (v) => JSON.stringify(v).replace(/[{:,]/g, '$& ').replace(/}/g, ' }');
writeFileSync(path, `{\n${Object.entries(file).map(([k, v]) => `  "${k}": ${row(v)},`).join('\n')}\n  "in": "${made.in}",\n  "rooms": {\n${Object.entries(made.rooms).map(([k, v]) => `    "${k}": ${row(v)}`).join(',\n')}\n  }\n}\n`);
console.log(`${id}: ${Object.keys(made.rooms).length} rooms`);
await vite.close();
