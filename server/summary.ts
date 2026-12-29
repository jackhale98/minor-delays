// Trips are kept whole only until newer ones need the room. What's worth knowing for good is counted up every night, a day at a time.

const TRIPS = 'reports JOIN versions USING (balance)', at = (field: string): string => `json_extract(report, '$.${field}')`, each = (field: string): string => `${TRIPS}, json_each(report, '$.${field}') AS e`;
/**
 * What's counted. `which` is what the count is of, `from` where to look, and `amount` something to add up. The home column says how many
 * of those trips got home, so each of these has a rate as well as a count.
 */
const COUNTS: Record<string, { which: string; amount?: string; from?: string }> = {
	trip: { which: at('end'), amount: at('stops') },
	weapon: { which: at('weapon'), amount: at('stops') },
	// Better players get farther and choose differently, so a weapon's only compared with others at the same point.
	'weapon by lit': { which: `${at('weapon')} || ' ' || ${at('lit')}`, amount: at('stops') },
	lit: { which: at('lit'), amount: at('stops') },
	kind: { which: at('kind') }, load: { which: at('load') }, alert: { which: at('alert') }, tool: { which: at('tool') },
	line: { which: at('line') }, to: { which: at('to') },
	owns: { which: 'e.value', from: each('owns') }, cleared: { which: 'e.value', from: each('cleared') },
	// A lit station where she sorted out a real alert.
	fixed: { which: 'e.value', from: each('fixed') },
	offered: { which: 'o.value', from: `${each('choices')}, json_each(e.value, '$.offered') AS o` }, took: { which: "json_extract(e.value, '$.took')", from: each('choices') },
	// Health lost. A car she'd made easier at the switchboard is counted by itself.
	hurt: { which: 'e.key', amount: 'e.value', from: each('hurtBy') }, room: { which: "json_extract(e.value, '$.room') || iif(json_extract(e.value, '$.less'), '/switched', '')", amount: "json_extract(e.value, '$.lost')", from: each('rooms') }
};

/** The most of one kind it counts in a day, commonest first, so made-up reports can't fill it with names that don't exist. */
const NAMES = 300;
/** Counts up one day, each version of the numbers by itself. Doing it again gives the same answer. Each takes the day. */
export const SUMMARY = Object.entries(COUNTS).map(([what, { which, amount = '0', from = TRIPS }]) => `INSERT OR REPLACE INTO summaries (day, version, what, which, trips, home, amount)
	SELECT day, version, '${what}', coalesce(${which}, 'none'), count(*), sum(${at('end')} = 'home'), round(sum(${amount}), 1) FROM ${from} WHERE day = ? GROUP BY version, 4 ORDER BY count(*) DESC LIMIT ${NAMES}`);

/** The days that are over and haven't been counted. */
export const UNCOUNTED = 'SELECT DISTINCT day FROM reports WHERE day < ? AND day NOT IN (SELECT day FROM summaries)';
