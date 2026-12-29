import { DAY, LONGEST, MOST, read } from './reports.ts';
import { SUMMARY, UNCOUNTED } from './summary.ts';

// The only part of the site that isn't a file. It puts trip reports in the database, and nothing here hands them out.
// Cloudflare won't start it if this file exports anything but what's at the bottom.

/** What Cloudflare hands it. See wrangler.jsonc. A branch's own link has none of these, so its trips aren't kept. */
interface Env {
	REPORTS?: { prepare(sql: string): Ask; batch(all: Ask[]): Promise<unknown> };
	EACH?: Limit; ALL?: Limit;
	/** The site's own files. */
	SITE?: { fetch(url: URL): Promise<Response> };
}
interface Ask { bind(...values: string[]): Ask; all(): Promise<{ results: unknown[] }> }
interface Limit { limit(by: { key: string }): Promise<{ success: boolean }> }
const today = (): string => new Date().toISOString().slice(0, 10);
/** Gives the numbers this game is played with a version, if they're new. They count up from 1, and going back to old numbers goes back to their version. */
async function version({ REPORTS, SITE }: Env): Promise<Ask[]> {
	const file = await SITE?.fetch(new URL('https://site/numbers.json')).catch(() => null);
	if (!file?.ok) return [];
	const { balance, made } = await file.json() as { balance: string; made: string };
	return [REPORTS!.prepare('INSERT OR IGNORE INTO versions (balance, since, made) VALUES (?, ?, ?)').bind(balance, today(), made)];
}
const say = (status: number): Response => new Response(null, { status });

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const { REPORTS, EACH, ALL } = env;
		const url = new URL(request.url);
		if (url.pathname !== '/api/reports') return say(404);
		if (request.method !== 'POST') return say(405);
		// Only the game's own page sends them.
		if (request.headers.get('origin') !== url.origin) return say(403);
		if (!REPORTS) return say(204);
		// The address is only counted, for a minute, and never kept.
		for (const [limit, key] of [[EACH, request.headers.get('cf-connecting-ip') ?? ''], [ALL, 'all']] as const) if (limit && !(await limit.limit({ key })).success) return say(429);
		if (Number(request.headers.get('content-length') ?? 0) > LONGEST) return say(413);
		const sent = read(await request.text());
		if (!sent) return say(400);
		// The day, and not the time.
		const day = today();
		await REPORTS.batch([
			...await version(env),
			// Numbers this site never had aren't from the game.
			REPORTS.prepare(`INSERT OR IGNORE INTO reports (id, day, balance, report) SELECT ?, ?, balance, ? FROM versions WHERE balance = ? AND (SELECT count(*) FROM reports WHERE day = ?) < ${DAY}`).bind(sent.id, day, JSON.stringify(sent.report), sent.report.balance, day),
			// The oldest make room.
			REPORTS.prepare(`DELETE FROM reports WHERE n <= (SELECT max(n) FROM reports) - ${MOST}`)
		]);
		return say(204);
	},
	/** Every night, from wrangler.jsonc. */
	async scheduled(_: unknown, env: Env): Promise<void> {
		const { REPORTS } = env;
		if (!REPORTS) return;
		// Even if nobody's played it yet.
		await REPORTS.batch(await version(env));
		for (const { day } of (await REPORTS.prepare(UNCOUNTED).bind(today()).all()).results as { day: string }[]) await REPORTS.batch(SUMMARY.map((sql) => REPORTS.prepare(sql).bind(day)));
	}
};
