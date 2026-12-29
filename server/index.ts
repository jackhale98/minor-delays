import { LONGEST, read } from './reports.ts';

// The only part of the site that isn't a file. It puts trip reports in the database, and nothing here reads them back.

/** What Cloudflare hands it. See wrangler.jsonc. A branch's own link has none of these, so its trips aren't kept. */
interface Env {
	REPORTS?: { prepare(sql: string): Ask; batch(all: Ask[]): Promise<unknown> };
	EACH?: Limit; ALL?: Limit;
}
interface Ask { bind(...values: string[]): Ask }
interface Limit { limit(by: { key: string }): Promise<{ success: boolean }> }
/** The most it takes in a day, and the most it ever keeps. That's about 200 MB, and 800 if every one was as long as it can be. */
export const DAY = 2000, MOST = 100000;
const say = (status: number): Response => new Response(null, { status });

export default {
	async fetch(request: Request, { REPORTS, EACH, ALL }: Env): Promise<Response> {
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
		const day = new Date().toISOString().slice(0, 10);
		await REPORTS.batch([
			REPORTS.prepare(`INSERT OR IGNORE INTO reports (id, day, balance, report) SELECT ?, ?, ?, ? WHERE (SELECT count(*) FROM reports WHERE day = ?) < ${DAY}`).bind(sent.id, day, sent.report.balance, JSON.stringify(sent.report), day),
			// The oldest make room.
			REPORTS.prepare(`DELETE FROM reports WHERE n <= (SELECT max(n) FROM reports) - ${MOST}`)
		]);
		return say(204);
	}
};
