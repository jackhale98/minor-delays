import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { carOf, openOf, plainOf } from '../src/art/places.ts';
import { pack } from '../src/art/pack.ts';
import type { Room } from '../src/rules/content.ts';

// Most of the game's size is the drawings of its places and of what's in them, and every line brings its own. So the game starts with the
// drawings any line could need, and each line has a file with the rest of what its rooms, cars and stations call for. She gets a line's
// file before she goes there (src/play/deliveries.ts). What goes where is worked out here from the files themselves, so a new line is still
// only a folder of files. A drawing two lines share is in both of their files: neither has to wait for the other, and no line makes the
// game any slower to open.

/** Which files in art/ come with the game, which with each line, by its id, and which are for rooms that aren't anywhere yet. Only the ?test page can show those. */
export interface Split { first: string[]; lines: Record<string, string[]>; spare: string[] }
/** Files by their paths, such as art/things/bench.txt. */
export type Files = Record<string, string>;
/** What the last of those is called when the game asks for it. A line's own are by its id. */
export const SPARE = 'spare';

/** Everything it goes by. The code's in there for the drawings it asks for by name. */
export function read(root: string): Files {
	const all = ['art', 'content', 'src/drawing', 'src/map', 'src/play'].flatMap((part) => readdirSync(join(root, part), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(txt|json|ts|svelte)$/.test(f.name)).map((f) => join(f.parentPath, f.name).slice(join(root, '/').length).replaceAll('\\', '/')));
	return Object.fromEntries(all.filter((path) => !/^art\/(front\/|logo\.txt)|\/timetable\.json$/.test(path)).sort().map((path) => [path, readFileSync(join(root, path), 'utf8')]));
}

/** Every word in a file, the names things go by included. */
const wordsIn = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(wordsIn) : v && typeof v === 'object' ? Object.entries(v).flatMap(([name, of]) => [name, ...wordsIn(of)]) : []);

export function split(files: Files): Split {
	const paths = Object.keys(files), json = <T,>(path: string) => JSON.parse(files[path]!) as T, under = (folder: string) => paths.filter((p) => p.startsWith(`${folder}/`));
	/** The files in a folder of content or of things, by their ids. */
	const byId = (folder: string): Record<string, string> => Object.fromEntries(under(folder).map((p) => [p.slice(folder.length + 1).replace(/\.\w+$/, ''), p]));
	const things = byId('art/things'), does = byId('content/things'), rooms = byId('content/rooms'), barriers = byId('content/barriers'), keeps = byId('content/keeps'), beyond = byId('content/beyond');
	const room = Object.fromEntries(Object.entries(rooms).map(([id, path]) => [id, json<Room>(path)])), { line: own } = json<{ line: string }>('content/home.json');
	// One that turns up anywhere is every line's. A boss is only ever in its own room.
	const bosses = Object.fromEntries(Object.entries(byId('content/enemies')).filter(([, path]) => json<{ behavior?: { do: string } }>(path).behavior?.do === 'boss'));
	/** Which of a place's files has each of its drawings. */
	const drawn = new Map<string, string>(under('art/places').filter((p) => p.endsWith('.txt')).flatMap((p) => [...files[p]!.matchAll(/^\[(.+)\]\s*$/gm)].map(([, name]) => [`${p.split('/')[2]}/${name}`, p] as const)));
	const places = new Set(under('art/places').map((p) => p.split('/')[2]!));

	/** The station where there's something for home, if it's at one. The cat isn't: it follows her. */
	const found = (keep: string) => json<{ at?: string }>(keep).at;

	/** What a file calls for. */
	function calls(path: string): string[] {
		const words = path.endsWith('.json') ? wordsIn(json(path)) : path.startsWith('art/things/') ? files[path]!.split('\n').flatMap((l) => (/^open\s/.test(l) ? l.trim().split(/\s+/) : [])) : [], its: Room | undefined = room[/^content\/rooms\/(.+)\.json$/.exec(path)?.[1] ?? ''];
		return [
			...words.flatMap((w) => [things[w], does[w], drawn.get(w), bosses[w]]),
			...(its ? [its.before && rooms[its.before], ...(its.theme ? under(`art/places/${its.theme}`) : [])] : []),
			...(/^content\/(beyond|barriers)\//.test(path) ? words.flatMap((w) => [barriers[w], path.startsWith('content/beyond/') ? rooms[w] : undefined]) : []),
			...(/^content\/lines\/[^/]+\/cars\.json$/.test(path) ? words.map((w) => rooms[w]) : [])
		].filter((p) => p !== undefined) as string[];
	}
	/** All that some files call for, and what that calls for in turn. */
	function all(from: readonly (string | undefined)[]): Set<string> {
		const got = new Set<string>(), still = [...from];
		for (let path; still.length;) if ((path = still.pop()) && files[path] !== undefined && !got.has(path)) { got.add(path); still.push(...calls(path)); }
		return got;
	}

	const lines = paths.flatMap((p) => /^(content\/lines\/[^/]+)\/line\.json$/.exec(p)?.[1] ?? []).map((folder) => {
		const { id, stations } = json<{ id: string; stations: { id: string }[] }>(`${folder}/line.json`), at = new Set(stations.map((s) => s.id)), folders = [carOf(id), plainOf(id), openOf(id), ...at].filter((f) => places.has(f));
		// A passage goes with whichever line it's the way to. One that's only off home goes with home's.
		const ours = Object.keys(room).filter((r) => { const { line, kind, at: station, leads } = room[r]!, to = Object.values(leads ?? {}).flatMap((l) => room[l.room]?.line ?? []), far = to.filter((l) => l !== own); return kind === 'passage' ? (far.length ? far : to).includes(id) : line ? line === id : station !== undefined && at.has(station); });
		// A place that isn't in the game yet is one only the test page goes to.
		const open = [...at].map((s) => beyond[s]).filter((p) => p && !json<{ hidden?: boolean }>(p).hidden);
		const calledFor = all([`${folder}/cars.json`, `${folder}/places.json`, ...folders.flatMap((f) => under(`art/places/${f}`)), ...ours.map((r) => rooms[r]), ...open, ...Object.values(keeps).filter((k) => at.has(found(k) ?? '')), ...(id === own ? ['art/home/kit.json'] : [])]);
		return [id, folders, calledFor] as const;
	});
	// What's left is for whichever line she's on: rooms nobody else has, what she can carry, fight or buy, the pages on the shelf at home, and what the code asks for by name.
	const taken = new Set(lines.flatMap(([, , files]) => [...files])), code = new Set(paths.filter((p) => p.startsWith('src/')).flatMap((p) => [...files[p]!.matchAll(/(['"`])([\w-]+)\1|\.things\.(\w+)/g)].map(([, , word, name]) => word ?? name!)));
	const pages = under('content/lines').filter((p) => p.endsWith('/places.json')).flatMap((p) => json<{ madeOf: Record<string, string>; but?: Record<string, Record<string, string>> }[]>(p).flatMap(({ madeOf, but = {} }) => [madeOf, ...Object.values(but)].flatMap((m) => m.page ?? [])));
	// A car no line has yet, or a room that isn't off anywhere, is still being made. Those go with the spare ones.
	const everywhere = Object.entries(rooms).filter(([id, path]) => !taken.has(path) && !['beyond', 'car', 'passage'].includes(room[id]!.kind)).map(([, path]) => path), general = paths.filter((p) => /^content\/(?!rooms|beyond|barriers|keeps|lines|map|sounds|things|tries\.)/.test(p) && !Object.values(bosses).includes(p));
	// A folder that no room, line or station goes by is for something they all have, such as the bus.
	const themes = new Set(Object.values(room).flatMap((r) => r.theme ?? [])), common = [...places].filter((p) => !themes.has(p) && !lines.some(([, folders]) => folders.includes(p)));
	const first = all([...everywhere, ...general, ...Object.values(keeps).filter((k) => !found(k)), ...[...Object.keys(byId('content/weapons')), ...pages, ...code].map((id) => things[id]), ...common.flatMap((p) => under(`art/places/${p}`))]);
	const later = (path: string) => /^art\/(places|things)\//.test(path) && !first.has(path), split = lines.map(([id, , files]) => [id, [...files].filter(later).sort()] as const), sent = new Set(split.flatMap(([, files]) => files));
	return { first: under('art').filter((p) => !later(p)), lines: Object.fromEntries(split), spare: under('art').filter((p) => later(p) && !sent.has(p)) };
}

const ID = 'virtual:drawings', DEV = '/@drawings/';
/** Gives the game the drawings it starts with, and the address of each line's. The tests, the bots and anything else that runs without a page have all of them from the start. */
export function byLine(): Plugin {
	let root = '', building = false, files: Files | undefined, sizes: Split | undefined;
	const now = () => { files ??= read(root); sizes ??= split(files); return { files, split: sizes }; }, sent = () => { const { files, split: { lines, spare } } = now(); return Object.entries({ ...lines, [SPARE]: spare }).map(([id, paths]) => [id, pack(Object.fromEntries(paths.map((p) => [p, files[p]!])))] as const); };
	const refs = new Map<string, string>(), named = new Map<string, string>(), glob = (paths: string[]) => `{ ...import.meta.glob(${JSON.stringify(paths.filter((p) => p.endsWith('.txt') || p.startsWith('!')))}, { eager: true, import: 'default', query: '?raw' }), ...import.meta.glob(${JSON.stringify(paths.filter((p) => p.endsWith('.json') || p.startsWith('!')))}, { eager: true, import: 'default', query: '?raw' }) }`;
	return {
		name: 'by-line',
		configResolved(config) { root = config.root; building = config.command === 'build'; },
		buildStart() { files = sizes = undefined; },
		resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
		load(id, how) {
			if (id !== `\0${ID}`) return;
			if (how?.ssr) return `export const later = {}, first = ${glob(['/art/**/*.txt', '/art/**/*.json', '!/art/front/**', '!/art/logo.txt'])};`;
			const where = sent().map(([line, text]) => {
				const name = line.toLowerCase().replace(/[^\w-]/g, '-');
				if (!building) return `${JSON.stringify(line)}: ${JSON.stringify(`${DEV}${encodeURIComponent(line)}?${createHash('sha256').update(text).digest('hex').slice(0, 8)}`)}`;
				const ref = this.emitFile({ type: 'asset', name: `${name}.txt`, source: text });
				refs.set(line, ref);
				return `${JSON.stringify(line)}: import.meta.ROLLUP_FILE_URL_${ref}`;
			});
			return `export const later = { ${where.join(', ')} }, first = ${glob(now().split.first.map((p) => `/${p}`))};`;
		},
		generateBundle() { for (const [line, ref] of refs) named.set(line, this.getFileName(ref).replace(/^.*\//, '')); },
		// The page asks for the line she's on before the game's even here, so it has to know what they're all called. Home's comes first.
		transformIndexHtml(page, { path }) {
			if (!building || path !== '/play/index.html') return;
			const nowhere = '<meta name="lines" content="">', { line: own } = JSON.parse(now().files['content/home.json']!) as { line: string }, all = [...named].filter(([line]) => line !== SPARE).sort(([a], [b]) => Number(b === own) - Number(a === own));
			if (!page.includes(nowhere) || !all.length) throw new Error('The page has nowhere to put the lines\' drawings');
			return page.replace(nowhere, nowhere.replace('""', `"${all.flat().join(' ')}"`));
		},
		configureServer(server) {
			const again = (path: string) => {
				if (!/^(art|content|src)\//.test(path.slice(root.length + 1).replaceAll('\\', '/'))) return;
				files = sizes = undefined;
				const module = server.environments.client.moduleGraph.getModuleById(`\0${ID}`);
				if (module) server.environments.client.moduleGraph.invalidateModule(module);
			};
			for (const e of ['add', 'unlink', 'change'] as const) server.watcher.on(e, again);
			server.middlewares.use((request, reply, next) => {
				const line = request.url?.startsWith(DEV) ? decodeURIComponent(request.url.slice(DEV.length).split('?')[0]!) : undefined, text = line === undefined ? undefined : sent().find(([id]) => id === line)?.[1];
				if (text === undefined) return next();
				reply.setHeader('Content-Type', 'text/plain').end(text);
			});
		}
	};
}
