import type { Line } from '../content/types.ts';

// Whether an alert can be in a game. The MBTA writes them for people who are late, and some are about the worst day of somebody's life.
// Nobody could think of every way of saying that. So one only gets in if any reason it gives is on this short list, and if there's
// nothing in its header but words that are known here. Losing a few harmless ones is fine.

const WORKED_ON = 'signal|switch|track|power|electrical|rail|tie|station|platform|elevator|escalator|staircase|stairwell|entrance|bridge|sewer|street|accessibility|safety';
/** What the MBTA has given as a reason that nobody's hurt by, in the recordings or in its own list of causes. */
const KNOWN = {
	problem: '(?:signal|switch|track|power|mechanical|electrical|technical|door) (?:problem|issue)s?|disabled train|rail defect|speed restrictions?',
	work: `(?:(?:${WORKED_ON}) ){0,2}(?:maintenance|(?:re)?construction(?: work)?|repairs?|replacement|(?:up|down)grades?|improvements?|renovations?|work)`,
	weather: '(?:severe|winter) weather|(?:heavy )?snow|(?:strong|high) winds|rough seas|slippery rails?|fallen (?:trees?|branch(?:es)?)'
};
const BEFORE = '(?:(?:an?|the|ongoing|scheduled|planned|overnight|weekend|emergency|earlier|major|minor|anticipated) )*';
/** Each kind of reason, as it goes in a pattern. Whatever's read out changes the whole of one, and nothing that isn't one. */
export const REASONS = Object.fromEntries(Object.entries(KNOWN).map(([kind, words]) => [kind, `${BEFORE}(?:${words})`])) as Record<keyof typeof KNOWN, string>;
const ANY = `(?:${Object.values(REASONS).join('|')})`;
/** One of those or more, and then nothing but the end of the sentence or where and when it is. */
const REASON = new RegExp(`^${ANY}(?:(?:,? and|,) ${ANY})*(?:[.,;)]|$| (?:at|between|near|on|in|from|until|through|this|today|tonight|starting|beginning)\\b)`, 'i');
/** What a reason comes after. */
const WHY = /\b(due to|because|owing to|on account of|(?:in response|related|thanks) to|in (?:connection with|light of|honor of|memory of|the wake of)|out of (?:respect|concern|caution)|result(?:s|ed|ing)? (?:of|from)|(?:caused|blocked|affected|damaged) by|pending|amid(?:st)?|while|as(?! (?:of|well|soon|needed|usual|possible|a result|quickly|part of)\b)|(?<!the )following|after|since|during|for)\b(?: of\b)?[\s:]*/gi;
/** Some of those words are as often about how long, when, or which way. */
const WHEN = new RegExp(`^(?:(?:the|up|to|at|least|about|approximately|next|another|rest|remainder|of|rush|peak) )*(?:\\d|one\\b|two\\b|three\\b|noon|midnight|days?\\b|nights?\\b|evening|morning|weekends?\\b|weekdays?\\b|week\\b|hours?\\b|foreseeable future|further notice|(?:extra|additional) (?:travel )?time|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?s?\\b|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\b|(?:blue|orange|red|green|silver) line|(?:exit|enter|board|leav)ing\\b|(?:more|updated) information)`, 'i');
const reasoned = (text: string) => [...text.matchAll(WHY)].every((m) => { const rest = text.slice(m.index + m[0].length); return REASON.test(rest) || (/^(?:after|since|during|for|pending)$/i.test(m[1]!) && WHEN.test(rest)); });

/** Every word there can be in a header, besides names and numbers. None of them could be something that's happened to somebody. */
const WORDS = new Set(`a an the and or of to from at in on by is are was were be been being will may can could should has have had not no there this that these its it their all any both each every some more most only also than then if when where which while until through before after between near nearby around along via over up out with for due because as result about approximately least again now
mbta train trains service services sign signs signage access barriers installed located line lines station stations stop stops platform platforms track tracks shuttle shuttles bus buses busway route routes elevator elevators escalator escalators stairs staircase staircases stairwell stairway entrance entrances lobby lobbies mezzanine concourse fare gate gates ramp ramps bridge walkway pathway path garage parking street level plaza headhouse door doors pedestrian passengers riders customers personnel staff crews
unavailable closed open reopen reopened reopening available accessible suspended cancelled canceled delayed delay delays operating operate operates run runs running resume resumed resumes restored replace replaces replaced replacing held hold holding stand standing bypass bypassing skip skipping temporarily temporary permanently currently further notice regular normal schedule scheduled expected expect anticipated planned ongoing earlier continue continues continuing updated update reduced limited partial partially full fully major minor severe residual foreseeable future
minute minutes hour hours day days week weeks weekend weekends weekday weekdays night nights evening morning afternoon overnight today tonight tomorrow late early later am pm noon midnight month months year years beginning starting start starts end ends ending begin begins time times behind mon tue tues wed thu thur thurs fri sat sun monday tuesday wednesday thursday friday saturday sunday jan feb mar apr may jun jul aug sep sept oct nov dec january february march april june july august september october november december
allow accommodate use take board boarding exit exiting transfer travel traveling plan seek follow see visit please assist extra additional alternate alternative alternatives other another next nearest closest same different one two three
inbound outbound northbound southbound eastbound westbound bound north south east west northern southern eastern western direction directions both side center middle rear main upper lower
maintenance construction reconstruction project begun undergoing improve signal signals switch switches power mechanical electrical technical problem problems issue issues work works repair repairs replacement upgrade upgrades improvement improvements renovation renovations accessibility safety disabled defect tie rail rails sewer weather winter snow heavy strong high winds rough seas slippery trees tree branch branches fallen speed restriction restrictions following pending emergency`.split(/\s+/));
/** A header with its names and numbers out: where a lift goes, streets, and this line's own stations. */
const nameless = (header: string, line: Line) => {
	const names = [line.name, ...line.stations.map((s) => s.name), 'Orange Line', 'Red Line', 'Green Line', 'Silver Line'].sort((a, b) => b.length - a.length).map((n) => n.replace(/[^\w ]/g, '\\$&'));
	return header.replace(/((?:elevator|escalator) \d+ )\(([^)]*)\)/gi, (_, lift: string, where: string) => lift + where.replace(/\b[A-Z][\w'’]*/g, ''))
		.replace(new RegExp(`\\b(?:${names.join('|')})\\b`, 'g'), '').replace(/\b(?:[A-Z][\w'’]+ ){1,2}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Square|Sq|Plaza)\b\.?/g, '').replace(/\S*\d\S*/g, '');
};

// Someone may be hurt, or in trouble. These never appear, whatever else the alert says, and a harmless one lost to this list is a
// fair price. "Passengers" and "riders" are in most alerts; just one of them is a person something has happened to.
const PEOPLE = new RegExp([
	/\b(?:persons?|people|some(?:one|body)|individuals?|(?:bi)?cyclists?|child(?:ren)?|m[ae]n|wom[ae]n|teens?|teenagers?|juveniles?|students?)\b/,
	/\b(?:customer|rider|passenger|driver|motorist|operator|employee|worker|patron|body)\b/,
	/\b(?:customers|riders|passengers|patrons)\b[^.]{0,40}\b(?:on|onto|in|into|along|near) (?:the )?(?:tracks?|tunnels?|right)/,
	/\bpedestrians?\b(?! (?:bridge|plaza|tunnel|walkway|overpass|underpass|path|ramp|access|entrance))/,
	/medical|paramedic|ambulance|hospital|\bEM[ST]s?\b|responders?|police|security|\bfire|smoke|rescue|evacuat|overdose|incident/,
	/\b(?:ill|sick|unruly|unconscious|unresponsive|dead|died|deaths?)\b|injur|fatal|suicid/,
	/\bfell\b|\bfallen\b(?! (?:trees?|branch|branches|limbs?|wires?))|\bhit\b|struck|strikes?\b|collision|collided|crash|accident|derail/,
	/assault|altercation|\bfight|disturbance|disorderly|weapon|shooting|\bshots?\b|stabb|threat|suspicious|bomb|vandal/,
	/entrap|trapped|robb(?:ery|ed)|homicid|shooter|drown|health|trag(?:ic|ed)|vigil|protest|hazmat|hazardous|biohazard|gas leak|explosi|law enforcement/,
	/unauthori[sz]ed|trespass|investigat|emergency(?! (?:track|signal|switch|power|rail|repairs?|maintenance|work))/
].map((r) => r.source).join('|'), 'i');

/** Whether there's nothing in an alert that could be about somebody. If we can't tell, there is. */
export function harmless(line: Line, header: string, description: string): boolean {
	const said = [header, description].map((t) => t.replace(/\s+/g, ' ').trim()) as [string, string];
	return !said.some((t) => PEOPLE.test(t) || !reasoned(t)) && (nameless(said[0], line).match(/[a-z][a-z'’]*/gi) ?? []).every((w) => WORDS.has(w.toLowerCase()));
}
