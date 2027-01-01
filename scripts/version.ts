import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** What the game is made of, and what builds it. The timetables are new every Monday, the front page is a page of its own, and the bots never leave this repository. */
const PARTS = ['art', 'content', 'play', 'public', 'src'], BUILT_BY = ['package-lock.json', 'scripts/by-line.ts', 'vite.config.ts'], NOT = /(^|\/)timetable\.json$|^src\/(bots|front)\/|^art\/front\//;

/** A name for the game as it is now. The same files always give the same one, so a rebuild that changes nothing isn't a new version. */
export function version(root: string): string {
	const all = PARTS.flatMap((part) => readdirSync(join(root, part), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(join(root, '/').length).replaceAll('\\', '/')));
	const sum = createHash('sha256');
	for (const file of [...all.filter((f) => !NOT.test(f)), ...BUILT_BY].sort()) sum.update(`${file}\0`).update(createHash('sha256').update(readFileSync(join(root, file))).digest());
	return sum.digest('hex').slice(0, 10);
}
