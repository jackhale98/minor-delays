import { beaten, holdsOut, placeOf } from './beyond.ts';
import { body } from './boss.ts';
import type { FightContent } from './content.ts';
import { say } from './hits.ts';
import type { Doing as Pipes } from './parts/pipes.ts';
import type { Fight, Run, Sim } from './state.ts';

// Something she takes that starts a fight is hers once she's won that. She has the use of it till then. If she goes down first, or goes back up the stairs, it's where it was and she has
// what she came with. What she can only get to once a fight's over is hers as she takes it.

/** What she has the use of: which it is, what she had in its place, and the room it was in. `lost` once she's gone down without winning. */
export interface Loan { id: string; tool?: true; was: string | null; room: string; lost?: true }
/** What's hers for good, and what she'd have in her hands with only that. */
export type Hers = Pick<Run, 'weapon' | 'tool' | 'tools' | 'owns' | 'got'> & { hung?: string };

const wakeful = ({ growth, coming }: Fight): boolean => coming.length > 0 || growth.some((e) => e.health > 0 && !e.asleep);
/** Whether taking what's kept in this room starts something in it. */
const starts = ({ does }: Fight): boolean => does.some(({ part }) => part.do === 'pipes' || (part.do === 'rattles' && !!part.sleeps));
/** Whether the last of what holds the place has just gone, even if she went down along with it. */
function over({ fight }: Sim): boolean {
	const { boss, nests, growth } = fight;
	return boss ? boss.gone !== undefined || (boss.id !== null && !body(fight)) : nests > 0 && !growth.some((e) => e.nest && e.health > 0);
}
/** Whether that's won: the place is cleared, or everything that came out of the pipes behind it is dead. */
function won(s: Sim, { room }: Loan): boolean {
	const { fight, content, run } = s, end = content.rooms[fight.room]!.fits === 'end';
	return beaten(content, run) || (end && over(s)) || (fight.room === room && fight.does.some((h) => h.part.do === 'pipes' && (h as Pipes).now.left <= 0) && !wakeful(fight));
}

/** She has the use of a weapon that was kept in here. `was` is the one she had. */
export function lendWeapon(s: Sim, id: string, was: string): void { if (starts(s.fight) && !beaten(s.content, s.run)) s.run.loan = { id, was, room: s.fight.room }; }
/** The same for a tool, before anything stirs. */
export function lendTool(s: Sim, id: string, was: string | null): void { if (s.fight.kind === 'beyond' && (holdsOut(s.fight) || placeOf(s)?.turns) && !beaten(s.content, s.run)) s.run.loan = { id, tool: true, was, room: s.fight.room }; }

/** Once a step: whether it has just become hers, or she's gone down before it could. She might get up again. */
export function settles(s: Sim): void {
	const { run, fight } = s, { loan } = run;
	if (!loan || fight.kind !== 'beyond') return;
	if (fight.over !== 'down') delete loan.lost;
	else if (loan.lost) return;
	if (won(s, loan)) { delete run.loan; say(s, { type: 'hers', id: loan.id, x: fight.player.x, y: fight.player.y }); }
	else if (fight.over === 'down') loan.lost = true;
}

/** Everything that's hers, without what she only has the use of. */
export function hers({ weapon, tool, tools, owns, got, loan, beyond }: Run): Hers {
	const hung = beyond?.hung;
	if (!loan) return { weapon, tool, tools, owns, ...(got && { got }), ...(hung && { hung }) };
	const rest = (all: readonly string[]) => all.filter((id) => id !== loan.id);
	return loan.tool ? { weapon, tool: tool === loan.id ? loan.was : tool, tools: rest(tools), owns, ...(got && { got: rest(got) }), ...(hung && { hung }) } : { weapon: loan.was!, tool, tools, owns: rest(owns), ...(got && { got }) };
}
/** It goes back where it was. Returns which it was, if she had the use of something. */
export function giveBack(run: Run): string | undefined {
	const { loan, beyond } = run;
	if (!loan) return undefined;
	const { hung, ...all } = hers(run);
	Object.assign(run, all);
	if (beyond) { if (!hung) delete beyond.hung; delete beyond.fresh; }
	delete run.loan;
	return loan.id;
}
const named = ({ tools, weapons }: Pick<FightContent, 'tools' | 'weapons'>, id: string): { name: string; many: boolean } => { const name = (tools[id] ?? weapons[id])!.name.toLowerCase(); return { name, many: name.endsWith('s') }; };
/** Says that something's still where it was, or that it's hers now. */
export const stillThere = (content: Pick<FightContent, 'tools' | 'weapons'>, id: string, station: string): string => { const { name, many } = named(content, id); return `The ${name}${many ? ' are' : '\'s'} still at ${station}`; };
export const yours = (content: Pick<FightContent, 'tools' | 'weapons'>, id: string): string => { const { name, many } = named(content, id); return `The ${name} ${many ? 'are' : 'is'} yours`; };
