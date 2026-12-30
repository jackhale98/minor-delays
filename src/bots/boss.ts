import { fightContent, home, lines, rails } from '../content/index.ts';
import type { FightContent } from '../rules/content.ts';
import { safe } from '../rules/fight.ts';
import { pick } from '../rules/random.ts';
import { Shift } from '../rules/shift.ts';
import { owned } from '../play/trial.ts';
import { Bot } from './bot.ts';

/** The rooms at home that something big is holding, and the line each is on. */
export const HELD: Record<string, string> = { 'home-orange-overrun': 'Orange' };
export interface Bout { won: boolean; seconds: number; health: number; full: number; /** How many of its stages it had got through, and how much of it was left. */ stage: number; left: number; hurtBy: Record<string, number>; /** When each stage began. */ stages: number[] }

/** At its door, with no powers, the way she'd walk in from home. */
export function meet(room: string, seed: number, weapon: string, bought: string, content: FightContent = fightContent): Shift {
	const all = Object.fromEntries([...lines].map(([id, folder]) => [id, { ...rails(folder), places: folder.places }]));
	return Shift.start(content, { seed, weapon, kind: 'day', lines: all, line: HELD[room]!, home: home.station, lit: [home.station], won: [], lights: true, owns: owned(content, bought, weapon) });
}
/** One fight, until the room's hers or she's down. */
export function bout(room: string, seed: number, weapon: string, bought: string, bot: { input(shift: Shift): ReturnType<Bot['input']> } = new Bot(seed + 7), most = 900): Bout {
	const shift = meet(room, seed, weapon, bought), { run } = shift, stages: number[] = [], luck = { seed: seed + 99 };
	let steps = 0, left = 1, stage = 0, seconds = 0;
	for (; steps < 60 * most && run.phase !== 'over' && !safe(run.fight!); steps++) {
		if (run.phase === 'choose') { shift.choose(pick(luck, run.offers.map((id): [string, number] => [id, 1]))!); continue; }
		const { boss, growth } = run.fight!, it = growth.find((e) => e.id === boss?.id);
		if (it) { left = it.health / it.full; stage = boss!.stage; stages[stage] ??= steps / 60; seconds = steps / 60; }
		else if (boss?.gone !== undefined) left = 0;
		shift.step(bot.input(shift));
	}
	return { won: run.phase !== 'over' && safe(run.fight!), seconds: seconds - (stages[0] ?? 0), health: run.health, full: run.full, stage, left, hurtBy: run.log.hurtBy, stages: stages.map((t) => t - stages[0]!) };
}
