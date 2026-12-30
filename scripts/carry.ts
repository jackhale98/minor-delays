import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

/** What a version of the game is made of: the script and the styles its page starts with, and everything it has in assets/. */
interface Release { version: string; script: string; styles: string; files: string[] }

/** How many versions before this one stay up. */
const KEEP = 3;
const NAME = /^[\w-][\w.-]*$/, isRelease = (r: Release) => [r.version, r.script, r.styles, ...r.files].every((name) => NAME.test(name));

/**
 * Keeps the last few versions' files up beside this one's. For about a minute after a release some of Cloudflare's servers have the old files
 * and some the new, and a page that's been open since yesterday can still want its music. `releases.json` says what each version has, and the
 * game's page knows which one came before it. `live` is the site as it is now. Without an answer from it, this version goes out by itself.
 */
export async function carry(site: string, live: string | null, get: typeof fetch = fetch): Promise<string[]> {
	const file = `${site}/play/index.html`, page = readFileSync(file, 'utf8'), find = (what: RegExp) => what.exec(page)?.[1] ?? '';
	const mine: Release = { version: find(/<meta name="version" content="(\w+)"/), script: find(/<script type="module"[^>]* src="\.\.\/assets\/([^"]+)"/), styles: find(/<link rel="stylesheet"[^>]* href="\.\.\/assets\/([^"]+)"/), files: readdirSync(`${site}/assets`).sort() };
	if (!isRelease(mine)) throw new Error('The game\'s page doesn\'t say what it\'s made of');
	const ask = async (path: string) => { const reply = await get(new URL(path, live!), { signal: AbortSignal.timeout(2e4) }); if (!reply.ok) throw new Error(`${path} answered ${reply.status}`); return reply; };
	const kept: Release[] = [];
	try {
		const before = live ? (await (await ask('releases.json')).json() as Release[]).filter((r) => isRelease(r) && r.version !== mine.version).slice(0, KEEP) : [];
		for (const release of before) {
			const all = await Promise.all(release.files.filter((name) => !existsSync(`${site}/assets/${name}`)).map(async (name) => [name, new Uint8Array(await (await ask(`assets/${name}`)).arrayBuffer())] as const));
			for (const [name, bytes] of all) writeFileSync(`${site}/assets/${name}`, bytes);
			kept.push(release);
		}
	} catch (e) { console.warn(`Couldn't keep every earlier version's files: ${(e as Error).message}`); }
	writeFileSync(`${site}/releases.json`, JSON.stringify([mine, ...kept]));
	const [last] = kept, nowhere = '<meta name="last" content="">';
	if (!page.includes(nowhere)) throw new Error('The page has nowhere to put the version before it');
	if (last) writeFileSync(file, page.replace(nowhere, `<meta name="last" content="${last.version} ${last.script} ${last.styles}">`));
	return kept.map((r) => r.version);
}
