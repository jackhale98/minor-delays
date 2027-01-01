import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fightContent } from '../../src/content/index.ts';
import { pieces } from '../../src/rules/builds.ts';
import { money } from '../../src/play/words.ts';
import type { Game } from '../../src/play/game.svelte.ts';
import type { Save } from '../../src/play/save.ts';
import alerts from '../recorded/alerts-blue.json' with { type: 'json' };
import outages from '../recorded/alerts-blue-new-and-old.json' with { type: 'json' };
import { along, at, EVENING, finish, goTo, heal, heard, HOME, LINE, live, open, page, PAGE, peek, pretend, reads, ride, stations, takeBack, until, wait } from './pretend.ts';

describe('real alerts', () => {
	type Raw = (typeof outages.data)[number];
	/** A real morning: two new outages at the far end, one beside two old ones at home, and an old one at a station that's dark. And a delay from the day before. */
	const delay = { ...alerts.data.find((a) => a.attributes.effect === 'DELAY')! } as unknown as Raw, all = [...(outages.data as Raw[]), delay], one = (id: string) => all.find((a) => a.id === id)!;
	const FAR = 'place-wondl', LIFT = '1053243', OTHER = '1053215', OLD = '1001820', WHOLE = delay.id, ids = stations.map((s) => s.id), end = ids.indexOf(FAR), way = end > at ? -1 : 0;
	/** What the MBTA has posted. */
	let posted: Raw[];
	beforeEach(() => { posted = all; pretend.feed = (url) => (url.includes('/alerts') ? { data: posted } : live()(url)); saved(); });
	/** Lit from home as far as the elevators that are out. */
	const lit = ids.slice(Math.min(at, end), Math.max(at, end) + 1), saved = (more: object = {}) => pretend.kept.set('minor-delays.save', JSON.stringify({ version: 2, lit, quiet: true, ...more }));
	const save = (): Save => JSON.parse(pretend.kept.get('minor-delays.save')!);
	/** Another alert like one of the recorded ones. */
	const like = (id: string, { id: other, stop, ...more }: { id: string; stop?: string; header?: string; lifecycle?: string }): Raw => { const a = one(id); return { id: other, attributes: { ...a.attributes, ...more, ...(stop && { informed_entity: [{ route: LINE, stop }] }) } } as Raw; };
	/** On the platform at a lit station, as if she'd ridden there. */
	const there = async (station = FAR) => { const game = await open(EVENING); game.test.visit(station, []); game.save.lit = [...lit]; await wait(5); heard(game); await wait(0.5); return game; };
	const win = async (game: Game) => { const fight = peek(game).fight!; for (const e of fight.growth) Object.assign(e, { health: 0.01, x: fight.player.x + 40, y: fight.player.y }); await until(() => { heal(game); return peek(game).fight!.kind === 'stop'; }, 30); };
	/** Goes for it, and wins. */
	const clear = async (game: Game) => {
		const { back, player } = peek(game).fight!;
		Object.assign(player, { x: back!.x + 30, y: back!.y + 8 });
		await wait(0.2);
		expect(game.near).toBe('Clear it');
		game.use();
		await wait(0.3);
		expect([peek(game).fight!.kind, game.title]).toEqual(['station', 'Nest']);
		await win(game);
	};
	const booth = (game: Game) => reads('NoticeBooth', game);
	/** Walks up and down. */
	const pace = async (game: Game, times = 50) => { for (let i = 0; i < times; i++) { const key = i % 2 ? 'KeyA' : 'KeyD'; game.controls.key(key, true); await wait(1.5); game.controls.key(key, false); } };
	/** Opens the game and waits a while. Says whether there was a notice. */
	const opens = async () => { const game = await open(EVENING); await wait(20); const was = game.screen; heard(game); return { game, was }; };

	test('she hears what\'s new once she\'s standing still on a lit platform', async () => {
		posted = [];
		const game = await open(EVENING);
		posted = all;
		await pace(game);
		expect([game.screen, game.alerts.posted.length]).toEqual(['play', 3]);
		await until(() => game.screen === 'notice', 5);
		// The station and the line, and one visit does for the other one there.
		const said = await booth(game);
		expect(said).toContain('Elevator 711 (Ocean Avenue to pedestrian plaza) is unavailable due to nesting.');
		expect(said).not.toContain('703');
		expect(said).toContain('Delays of about 10 minutes due to a growth between Airport and Aquarium.');
		expect(said).toContain('1 more on the map.');
		expect(said).toMatch(/\$\d+\.\d\d/);
		// The game's held while she listens.
		const before = peek(game).fight!.time;
		await wait(5);
		expect(peek(game).fight!.time).toBe(before);
		heard(game);
		await wait(20);
		expect(game.screen).toBe('play');
	});
	test('there\'s somebody reading it out only once the booth\'s up at home, and until then it\'s the loudspeaker', async () => {
		const needs = pieces(fightContent).map((b) => b.id), seen = async (built: string[], where?: string) => {
			saved({ built });
			const game = await open(EVENING);
			if (where) game.test.visit(where, []);
			await until(() => game.screen === 'notice', 10);
			const html = await page('NoticeBooth', game);
			expect(/class="speaker/.test(html)).toBe(!/class="window/.test(html));
			heard(game);
			game.hush();
			return html.includes('class="window');
		};
		expect(needs).toContain('booth');
		expect(await seen([])).toBe(false);
		expect(await seen(needs.filter((id) => id !== 'booth'))).toBe(false);
		expect(await seen(['booth'])).toBe(true);
		// She hears the same voice out on the line.
		expect(await seen([], FAR)).toBe(false);
		expect(await seen(['booth'], FAR)).toBe(true);
	});
	test('on her first night nobody says a thing in the dark, or until she\'s had a look round with the lights on', async () => {
		saved({ lit: [], built: [] });
		const game = await open(EVENING);
		for (let i = 0; i < 10; i++) { heal(game); await wait(1); expect(game.screen).toBe('play'); }
		await takeBack(game);
		await wait(30);
		expect([game.screen, game.alerts.posted.map((p) => [p.station, p.pays])]).toEqual(['play', [[null, null]]]);
		// Away from the switch, and not off the end into the tunnel.
		game.controls.key('KeyA', true);
		await wait(1);
		game.controls.key('KeyA', false);
		await until(() => game.screen === 'notice', 60);
		expect(game.alerts.fresh).toMatchObject({ rows: [{ station: null }], more: 0, kept: false });
	});
	test('one that comes while she\'s hammering waits until it\'s up and she\'s seen it', async () => {
		const piece = pieces(fightContent).find((b) => b.id === 'booth')!;
		posted = [];
		saved({ built: [], owns: [], purse: { cents: piece.price!.cents!, tickets: {} } });
		const game = await open(EVENING);
		posted = all;
		await pace(game);
		expect([game.screen, game.alerts.posted.length]).toEqual(['play', 3]);
		Object.assign(peek(game).fight!.player, { x: piece.x, y: piece.y, still: 0 });
		await wait(0.2);
		expect(game.near).toBe('Build');
		game.use();
		for (let up = 0; up < 0.75;) { expect(game.screen).toBe('play'); await wait(0.05); if (!peek(game).fight!.raising) up += 0.05; }
		expect(peek(game).built).toEqual([piece.id]);
		// It's the booth that's just gone up, so whoever moves in is the one to say it.
		await until(() => game.screen === 'notice', 60);
		expect(game.alerts.fresh.kept).toBe(true);
	});
	test('one that comes while the switchboard\'s out waits until it\'s put away and her train\'s been', async () => {
		vi.stubGlobal('location', { ...location, search: '?test' });
		pretend.kept.set('minor-delays.save.try', pretend.kept.get('minor-delays.save')!);
		posted = [];
		const game = await open(EVENING);
		await until(() => game.switchboard.switchable, 300);
		game.switchboard.takeOut(); game.switchboard.awaits(game.switchboard.awaited[0]!.service);
		posted = all;
		let heardIt = false;
		await until(() => { if (game.alerts.posted.length) heardIt = true; return game.screen !== 'switchboard'; }, 600);
		expect([heardIt, game.screen]).toEqual([true, 'play']);
		// Her train's nearly in. It isn't held up, or talked over.
		await until(() => { expect(game.screen).toBe('play'); return game.message.endsWith(' train'); }, 15);
		await until(() => game.screen === 'notice', 60);
		heard(game);
	});
	test.each([['top', false], ['bottom', true]])('one that comes with a train in along the %s waits until it\'s gone', async (_, right) => {
		posted = [];
		const game = await open(EVENING), here = () => game.trains.board.filter((r) => r.here);
		posted = all;
		await pace(game);
		// She only stands still once there's one in, at that edge and not the other.
		for (let i = 0; i < 4000 && !(here().length === 1 && here()[0]!.right === right && here()[0]!.when === 'Boarding'); i++) { const key = i % 2 ? 'KeyA' : 'KeyD'; game.controls.key(key, true); await wait(0.25); game.controls.key(key, false); }
		expect([game.alerts.posted.length, here().map((r) => r.right)]).toEqual([3, [right]]);
		for (let i = 0; i < 400 && here()[0]?.when === 'Boarding'; i++) { expect(game.screen).toBe('play'); await wait(0.25); }
		// It's still on its way out.
		await wait(1.5);
		expect(game.screen).toBe('play');
		await until(() => game.screen === 'notice', 60);
	});
	test('before the map room\'s up, the sheet\'s on the paper map', async () => {
		saved({ built: [] });
		const game = await open(EVENING);
		await until(() => game.screen === 'notice', 10);
		heard(game);
		await goTo(game, 'map');
		expect(game.near).toBe('Map');
		game.use();
		expect([game.screen, game.alerts.posted.length]).toEqual(['map', 3]);
	});
	test('opening the game three times with the same alerts up is one notice', async () => {
		const first = await open(EVENING);
		await until(() => first.screen === 'notice', 5);
		// Even if she shuts the game before she's closed it.
		for (let i = 0; i < 2; i++) { const { game, was } = await opens(); expect([was, game.alerts.posted.length]).toEqual(['play', 3]); }
	});
	test('only what\'s new since she last opened it is read out', async () => {
		saved({ alerts: { told: [LIFT, OTHER, WHOLE], fixed: [] } });
		posted = [...all, like(LIFT, { id: '2000000', stop: 'place-aport' })];
		const { game, was } = await opens();
		expect(was).toBe('notice');
		expect(game.alerts.fresh).toMatchObject({ rows: [{ station: 'Airport' }], more: 0 });
		expect(game.alerts.posted).toHaveLength(4);
	});
	test('an old outage does nothing, anywhere', async () => {
		posted = all.filter((a) => a.attributes.lifecycle === 'ONGOING');
		expect(posted.length).toBeGreaterThan(2);
		posted.push(like(OLD, { id: 'old', stop: FAR }), like(OLD, { id: 'dark', stop: 'place-aqucl' }));
		saved({ lit: [HOME, FAR] });
		const { game, was } = await opens();
		expect([was, game.alerts.posted, game.alerts.list, game.alerts.warning]).toEqual(['play', [], [], '']);
		expect([FAR, 'place-aqucl', 'place-bomnl'].map((id) => game.alerts.card(id))).toEqual([null, null, null]);
		expect(peek(game).alerts).toEqual([]);
		game.test.visit(FAR, []);
		await wait(5);
		expect(peek(game).fight!.back).toBeNull();
	});
	test('one that\'s new when she sets off is still there after it\'s old, and isn\'t when the game\'s next opened', async () => {
		const { game } = await opens();
		await ride(game, 0, stations.at(way)!.name);
		posted = posted.map((a) => ({ ...a, attributes: { ...a.attributes, lifecycle: 'ONGOING' } }) as Raw);
		await finish(game);
		const { station } = peek(game).at;
		expect([station !== FAR, game.lit.includes(station)]).toEqual([true, true]);
		game.getOff();
		pretend.asked = [];
		await wait(130);
		if (game.screen === 'choose') game.choose(game.offers[0]!);
		expect(pretend.asked).toContain('alerts');
		expect(game.alerts.list.map((a) => a.id)).toEqual([WHOLE, LIFT, OTHER]);
		expect((await open(EVENING)).alerts.list.map((a) => a.id)).toEqual([WHOLE]);
	});
	test('only stations that are lit, and never home', async () => {
		const about = (game: Game) => game.alerts.posted.map((p) => p.station);
		expect(about(await open(EVENING))).toEqual(['Wonderland', 'Wonderland', null]);
		saved({ lit: [HOME] });
		const alone = await open(EVENING);
		expect(about(alone)).toEqual([null]);
		expect(alone.alerts.list.flatMap((a) => a.stations)).not.toContain(at);
		posted = all.filter((a) => a.id !== WHOLE);
		const { game, was } = await opens();
		expect([was, game.alerts.posted]).toEqual(['play', []]);
	});
	test('with nothing posted, the game just opens', async () => {
		posted = [];
		const { game, was } = await opens();
		expect([was, game.alerts.posted, game.alerts.list, game.alerts.warning]).toEqual(['play', [], [], '']);
		game.test.visit(FAR, []);
		await wait(3);
		expect(peek(game).fight!.back).toBeNull();
	});
	test('clearing it out pays once for all of it, keeps the station, and never says the elevator\'s mended', async () => {
		const game = await there(), { pays } = game.alerts.posted[0]!;
		expect(game.alerts.posted.map((p) => [p.station, p.pays])).toEqual([['Wonderland', pays], ['Wonderland', null], [null, null]]);
		expect(peek(game).fight!.back).toMatchObject({ thing: 'elevator' });
		expect(game.alerts.warning).toBe('Wonderland. Elevator 711 is unavailable due to nesting.');
		await clear(game);
		const { found } = peek(game);
		expect(found.map((x) => money(x.worth))).toEqual([pays]);
		expect(game.message).toBe('The lights are steady');
		expect(peek(game)).toMatchObject({ cleared: [], log: { fixed: [FAR] }, fight: { back: null } });
		expect(save()).toMatchObject({ lit, alerts: { fixed: [`${LIFT} ${FAR}`, `${OTHER} ${FAR}`] }, camp: { found } });
		expect(game.alerts.posted.map((p) => p.id)).toEqual([WHOLE]);
		await wait(70);
		expect(peek(game).fight!.back).toBeNull();
		// Closed and opened again, it's still sorted out, and she still has the pay.
		const again = await open(EVENING);
		await wait(3);
		expect(peek(again)).toMatchObject({ found, fight: { back: null } });
	});
	test('one that comes back with the same id stays sorted out, and a new one doesn\'t', async () => {
		const game = await there();
		await clear(game);
		posted = all.filter((a) => a.id !== LIFT && a.id !== OTHER);
		await wait(130);
		posted = all;
		await wait(130);
		expect(game.alerts.list.map((a) => a.id)).toEqual([WHOLE]);
		expect(peek(game).fight!.back).toBeNull();
		posted = [...all, like(LIFT, { id: '2000000' })];
		await wait(130);
		expect(peek(game).fight!.back).toMatchObject({ thing: 'elevator' });
		await until(() => game.screen === 'notice', 5);
		expect(game.alerts.fresh.rows).toMatchObject([{ id: `2000000 ${FAR}`, pays: expect.stringMatching(/^\$/) }]);
	});
	test('if it\'s taken down after she sets off, it\'s still there when she arrives, and pays', async () => {
		const { game } = await opens();
		await ride(game, 0, stations.at(way)!.name);
		posted = [];
		await finish(game);
		game.getOff();
		pretend.asked = [];
		await wait(130);
		if (game.screen === 'choose') game.choose(game.offers[0]!);
		expect(pretend.asked).toContain('alerts');
		expect(game.alerts.list.map((a) => a.id)).toEqual([LIFT, OTHER]);
		pretend.feed = null;
		await ride(game, 0, stations.at(way)!.name);
		for (let i = 0; i < 14; i++) { await finish(game); if (along(game) === end) break; game.onward(); await wait(0.5); }
		expect([along(game), game.hereAlert]).toEqual([end, 'Elevator 711 is unavailable due to nesting.']);
		// It's the last stop, so she has to get off. She doesn't have to fight.
		const buttons = await reads('Between', game);
		expect(buttons).toContain('Last stop. ');
		expect(buttons).not.toContain('fight');
		game.getOff();
		await wait(1);
		expect(peek(game).fight).toMatchObject({ kind: 'stop', back: { thing: 'elevator' } });
		const before = peek(game).found.length;
		await clear(game);
		expect(peek(game).found.length).toBe(before + 1);
		expect(save().alerts.fixed.toSorted()).toEqual([`${OTHER} ${FAR}`, `${LIFT} ${FAR}`]);
	});
	test('if it turns out to be about somebody while she\'s on her way, it\'s gone, and there was never anything to clear', async () => {
		const { game } = await opens();
		await ride(game, 0, stations.at(way)!.name);
		posted = [like(LIFT, { id: LIFT, header: 'Wonderland Elevator 711 (Ocean Avenue to pedestrian plaza) is unavailable due to a medical emergency.' }), { ...like(OTHER, { id: OTHER }), attributes: { ...like(OTHER, { id: OTHER }).attributes, cause: 'POLICE_ACTIVITY' } } as Raw];
		await finish(game);
		game.getOff();
		await wait(130);
		if (game.screen === 'choose') game.choose(game.offers[0]!);
		expect([game.alerts.list, game.alerts.posted, game.alerts.card(FAR)]).toEqual([[], [], null]);
	});
	test('one taken down before she sets off is gone', async () => {
		const { game } = await opens();
		posted = [];
		await wait(130);
		expect([game.alerts.list, game.alerts.posted]).toEqual([[], []]);
	});
	test('nothing about a person ever gets as far as her', async () => {
		posted = [like(LIFT, { id: 'p', header: 'Wonderland Elevator 703 is unavailable due to a medical emergency.' }), like(WHOLE, { id: 'q', header: 'Blue Line: Delays of about 10 minutes due to police activity at Airport.' })];
		const { game, was } = await opens();
		expect([was, game.alerts.posted, game.alerts.list, game.alerts.warning]).toEqual(['play', [], [], '']);
		game.test.visit(FAR, []);
		await wait(3);
		expect(peek(game).fight!.back).toBeNull();
	});
	test('it asks the MBTA no more than it did', async () => {
		const urls: string[] = [], was = pretend.feed!;
		pretend.feed = (url) => { urls.push(url); return was(url); };
		const count = async (what: Raw[]) => { posted = what; saved(); const game = await open(EVENING); pretend.asked = []; for (let i = 0; i < 15; i++) { await wait(10); heard(game); } return pretend.asked.toSorted(); };
		expect(await count(all)).toEqual(await count([]));
		// How old it is comes in the same answer.
		for (const url of urls.filter((u) => u.includes('/alerts'))) expect(new URL(url).searchParams.get('fields[alert]')!.split(',')).toContain('lifecycle');
	}, 15e3);
	test('the map has what\'s wrong there and what it pays, until it\'s sorted out', async () => {
		posted = [...all, like(LIFT, { id: 'dark', stop: 'place-bomnl' })];
		const game = await there();
		expect(game.alerts.card(FAR)).toEqual({ text: 'Elevator 711 is unavailable due to nesting. And 1 more.', pays: game.alerts.posted[0]!.pays });
		expect(game.alerts.posted.map((p) => p.at)).toEqual([FAR, FAR, null]);
		// On the sheet, one that's at a station is a button to go and see it there. The whole line isn't anywhere.
		const [{ render }, { default: view }] = await Promise.all([import('svelte/server'), import('../../src/play/NoticeSheet.svelte')]), rows = render(view, { props: { art: game.art, dot: 2, line: { ...game.line, colors: ['#000', '#000'] }, posted: game.alerts.posted, recorded: '', find: () => {}, close: () => {} } }).body.match(/<li[\s\S]*?<\/li>/g)!;
		expect(rows.map((r) => r.includes('<button'))).toEqual([true, true, false]);
		// A dark station's is what it'll do to her, as it always was.
		expect(game.alerts.card('place-bomnl')).toEqual({ text: `${fightContent.shifts.alerts.live!.name}. ${fightContent.shifts.alerts.live!.text}`, pays: null });
		expect(game.alerts.card(HOME)).toBeNull();
		await clear(game);
		expect(game.alerts.card(FAR)).toBeNull();
	});
	test('the buttons behind ?test play a recording, and say so, on the save that\'s only for testing', async () => {
		const real = pretend.kept.get('minor-delays.save');
		vi.stubGlobal('location', { href: `${PAGE}?test`, pathname: new URL(PAGE).pathname, search: '?test' });
		pretend.feed = null;
		const game = await open(EVENING);
		if (!game.lit.includes(HOME)) await takeBack(game);
		pretend.asked = [];
		await game.test.replay();
		await until(() => game.screen === 'notice', 5);
		expect(game.alerts.fresh.rows.map((r) => r.station)).toEqual(['Wonderland', 'Wonderland']);
		expect(await booth(game)).toContain('Recorded Dec 29');
		heard(game);
		await game.test.replay(true);
		await wait(3);
		expect([peek(game).at.station, peek(game).fight!.back?.thing]).toEqual([FAR, 'elevator']);
		expect(pretend.asked.filter((a) => a === 'alerts').length).toBeLessThanOrEqual(1);
		expect(pretend.kept.get('minor-delays.save')).toBe(real);
		game.test.pretend(null);
		await wait(2);
		expect([game.alerts.list, game.alerts.recorded]).toEqual([[], '']);
	});
});
