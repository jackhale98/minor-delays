import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import worker, * as server from '../server/index.ts';
import { DAY, LONGEST, MOST, read } from '../server/reports.ts';
import { Bot, play } from '../src/bots/bot.ts';
import { Reports } from '../src/play/reports.ts';
import { report, type Report } from '../src/rules/report.ts';
import { HOME } from '../src/bots/balance.ts';
import { COIL, RIVET, start } from './rules.ts';

/** A bot's trip, or the next one along that finishes. */
const trip = (seed: number, weapon = RIVET): Report => { const s = start(weapon, { seed }); play(s, HOME + 2, new Bot(seed), 120, 'busy', false, true); return s.run.phase === 'over' ? report(s.run, 'abc123') : trip(seed + 100, weapon); };
const ID = '0123456789abcdef0123456789abcdef', send = (r: unknown, id: unknown = ID) => JSON.stringify({ id, report: r });

describe('what the server takes', () => {
	const real = trip(1);
	test('every report the game makes', () => {
		for (let seed = 0; seed < 8; seed++) { const r = trip(seed, seed % 2 ? COIL : RIVET); expect(read(send(r))).toEqual({ id: ID, report: r }); }
	});
	test('nothing with words in it, or anything the game doesn\'t send', () => {
		for (const bad of [{ ...real, name: 'x' }, { ...real, weapon: 'a sentence, with spaces' }, { ...real, weapon: '<script>' }, { ...real, hurtBy: { 'two words': 1 } }, { ...real, version: 2 }, { ...real, balance: undefined }, [real], null, 'report']) expect(read(send(bad))).toBeNull();
		for (const id of [null, 7, 'short', ID.toUpperCase()]) expect(read(send(real, id))).toBeNull();
		expect(read(JSON.stringify({ id: ID, report: real, more: 1 }))).toBeNull();
		expect(read('{')).toBeNull();
		expect(read(send({ ...real, cleared: Array(LONGEST).fill('a') }))).toBeNull();
	});
});

describe('the server', () => {
	let db: DatabaseSync;
	// D1 is SQLite, so this is the real table and the real question.
	interface Ask { sql: string; values: string[]; bind(...values: string[]): Ask; all(): Promise<{ results: unknown[] }> }
	const ask = (sql: string, values: string[] = []): Ask => ({ sql, values, bind: (...v) => ask(sql, v), all: async () => ({ results: db.prepare(sql).all(...values) }) }), SITE = (balance = 'abc123', made = 'c0ffee') => ({ fetch: async () => Response.json({ balance, made }) }), REPORTS = { prepare: (sql: string) => ask(sql), batch: async (all: unknown[]) => { for (const { sql, values } of all as Ask[]) db.prepare(sql).run(...values); } }, kept = () => db.prepare('SELECT id, day, balance, report FROM reports').all().map((row) => ({ ...row })), AT = 'https://delays.standclear.org/api/reports';
	const post = (body: string, env: object = { REPORTS, SITE: SITE() }, headers: Record<string, string> = { origin: 'https://delays.standclear.org' }, at = AT, method = 'POST') => worker.fetch(new Request(at, { method, headers, body: method === 'POST' ? body : null }), env).then((r) => r.status);
	const versions = () => db.prepare('SELECT * FROM versions').all().map((row) => ({ ...row }));
	beforeEach(() => { db = new DatabaseSync(':memory:'); db.exec(readFileSync('server/reports.sql', 'utf8')); });
	test('exports nothing Cloudflare can\'t run', () => expect(Object.keys(server)).toEqual(['default']));
	const today = new Date().toISOString().slice(0, 10);
	test('keeps the id, the day, the numbers it was played with and the report, once', async () => {
		const r = trip(3);
		expect([await post(send(r)), await post(send(r))]).toEqual([204, 204]);
		expect(kept()).toEqual([{ id: ID, day: today, balance: 'abc123', report: JSON.stringify(r) }]);
	});
	test('gives new numbers the next version, and old ones the one they had', async () => {
		const from = (balance: string, c: string, now = balance) => post(send({ ...trip(3), balance }, c.repeat(32)), { REPORTS, SITE: SITE(now, `made-${now}`) });
		for (const [balance, c, now] of [['one', 'a'], ['one', 'b'], ['two', 'c'], ['one', 'd', 'two'], ['one', 'e'], ['three', 'f']] as const) expect(await from(balance, c, now)).toBe(204);
		expect(versions()).toEqual([['one', 1], ['two', 2], ['three', 3]].map(([balance, version]) => ({ version, balance, since: today, made: `made-${balance}` })));
		expect(kept().map((row) => row['balance'])).toEqual(['one', 'one', 'two', 'one', 'one', 'three']);
	});
	test('keeps nothing played with numbers the site never had, and still works when it can\'t tell what it has now', async () => {
		await post(send({ ...trip(3), balance: 'made-up' }));
		expect(kept()).toEqual([]);
		for (const SITE of [undefined, { fetch: async () => new Response(null, { status: 404 }) }, { fetch: async () => { throw new Error('gone'); } }]) expect(await post(send(trip(3)), { REPORTS, SITE })).toBe(204);
		expect(kept()).toHaveLength(1);
		expect(versions()).toHaveLength(1);
	});
	test('stops for the day before the database fills up', async () => {
		db.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${DAY - 1}) INSERT INTO reports (id, day, balance, report) SELECT 'x' || i, '${today}', 'b', '{}' FROM n`);
		const r = trip(3);
		await post(send(r)); await post(send(r, ID.replaceAll('0', '1')));
		expect(kept()).toHaveLength(DAY);
	});
	test('drops the oldest once it has as many as it keeps', async () => {
		db.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${MOST}) INSERT INTO reports (id, day, balance, report) SELECT 'x' || i, '2026-01-01', 'b', '{}' FROM n`);
		for (const c of 'abc') await post(send(trip(3), c.repeat(32)));
		expect(db.prepare('SELECT count(*) AS all_, min(n) AS first, max(n) AS last FROM reports').get()).toEqual({ all_: MOST, first: 4, last: MOST + 3 });
	});
	test('counts up each day once it\'s over, and keeps the counts when the trips have gone', async () => {
		const trips = Array.from({ length: 12 }, (_, i) => ({ ...trip(i, i % 2 ? COIL : RIVET), lit: i % 3 })), put = db.prepare('INSERT INTO reports (id, day, balance, report) VALUES (?, ?, ?, ?)');
		const eased = trips[0]!.rooms.find((r) => r.lost > 0) ?? trips[0]!.rooms[0]!;
		eased.less = 0.25;
		trips.forEach((r, i) => put.run(`y${i}`, '2026-01-01', 'old', JSON.stringify(r)));
		put.run('t', today, 'new', JSON.stringify(trips[0]));
		db.exec("INSERT INTO versions (balance, since, made) VALUES ('old', '2026-01-01', 'a'), ('older', '2025-01-01', 'b')");
		put.run('z', '2026-01-01', 'older', JSON.stringify(trips[0]));
		await worker.scheduled(null, { REPORTS, SITE: SITE('new') });
		const count = (what: string) => db.prepare('SELECT which, trips, home, amount FROM summaries WHERE version = 1 AND what = ? ORDER BY which').all(what).map((row) => ({ ...row })), home = (some: Report[]) => some.filter((r) => r.end === 'home').length, sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
		expect(db.prepare('SELECT DISTINCT day, version FROM summaries ORDER BY version').all().map((row) => ({ ...row }))).toEqual([{ day: '2026-01-01', version: 1 }, { day: '2026-01-01', version: 2 }]);
		expect(db.prepare("SELECT trips FROM summaries WHERE version = 2 AND what = 'weapon'").get()).toEqual({ trips: 1 });
		expect(count('weapon')).toEqual([RIVET, COIL].map((id) => { const mine = trips.filter((r) => r.weapon === id); return { which: id, trips: mine.length, home: home(mine), amount: sum(mine.map((r) => r.stops)) }; }));
		expect(count('weapon by lit')).toHaveLength(6);
		for (const [what, all] of [['took', trips.flatMap((r) => r.choices.map((c) => c.took))], ['offered', trips.flatMap((r) => r.choices.flatMap((c) => c.offered))]] as const) {
			expect(sum(count(what).map((c) => c['trips'] as number))).toBe(all.length);
			for (const { which, trips: n } of count(what)) expect(n).toBe(all.filter((id) => id === which).length);
		}
		expect(sum(count('hurt').map((c) => c['amount'] as number))).toBeCloseTo(sum(trips.flatMap((r) => Object.values(r.hurtBy))), 0);
		expect(count('room').find((c) => c['which'] === `${eased.room}/switched`)).toMatchObject({ trips: 1, amount: Math.round(eased.lost * 10) / 10 });
		expect(count('room').find((c) => c['which'] === eased.room)?.['trips'] ?? 0).toBe(trips.flatMap((r) => r.rooms).filter((r) => r.room === eased.room).length - 1);
		const before = db.prepare('SELECT * FROM summaries').all();
		db.exec("DELETE FROM reports WHERE day = '2026-01-01'");
		await worker.scheduled(null, { REPORTS, SITE: SITE('new') });
		expect(db.prepare('SELECT * FROM summaries').all()).toEqual(before);
	});
	test('keeps nothing from a branch\'s link, another site or anywhere else', async () => {
		const body = send(trip(3));
		expect(await post(body, {})).toBe(204);
		expect(await post(body, { REPORTS }, { origin: 'https://example.com' })).toBe(403);
		expect(await post(body, { REPORTS }, {})).toBe(403);
		expect(await post(body, undefined, undefined, AT, 'GET')).toBe(405);
		expect(await post(body, undefined, undefined, `${AT}/all`)).toBe(404);
		expect(await post('nonsense')).toBe(400);
		expect(await post(body, { REPORTS, EACH: { limit: async () => ({ success: false }) } })).toBe(429);
		expect(kept()).toEqual([]);
	});
});

describe('sending them', () => {
	const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
	const waiting = (): number => (JSON.parse(kept.get('minor-delays.reports') ?? '[]') as unknown[]).length, answers = (...with_: (number | 'no signal')[]) => { const got: string[] = []; vi.stubGlobal('fetch', async (_: string, { body }: { body: string }) => { const a = with_.length > 1 ? with_.shift()! : with_[0]!; if (a === 'no signal') throw new TypeError('no signal'); got.push((JSON.parse(body) as { id: string }).id); return new Response(null, { status: a }); }); return got; };
	const settled = () => new Promise((r) => setTimeout(r, 5));
	afterEach(() => { vi.unstubAllGlobals(); kept.clear(); });
	const r = trip(2);

	test('waits for a signal, then sends each one once', async () => {
		answers('no signal');
		const reports = new Reports(store);
		reports.add(r); await settled(); reports.add(r); await settled();
		expect(waiting()).toBe(2);
		const got = answers(204);
		await new Reports(store).send();
		expect(new Set(got).size).toBe(2);
		expect(waiting()).toBe(0);
	});
	test('holds on when the server\'s busy, and lets go of one it won\'t take', async () => {
		answers(429);
		const reports = new Reports(store);
		reports.add(r); await settled();
		expect(waiting()).toBe(1);
		answers(503); await reports.send();
		expect(waiting()).toBe(1);
		answers(400); await reports.send();
		expect(waiting()).toBe(0);
	});
	test('keeps no more than 20, and none once it\'s off', async () => {
		answers('no signal');
		const reports = new Reports(store);
		for (let i = 0; i < 25; i++) reports.add(r);
		await settled();
		expect(waiting()).toBe(20);
		reports.forget();
		expect(waiting()).toBe(0);
	});
	test('a damaged list is no trouble', async () => {
		kept.set('minor-delays.reports', '{"a":');
		const got = answers(204);
		new Reports(store).add(r); await settled();
		expect(got).toHaveLength(1);
	});
});
