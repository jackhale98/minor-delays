// Whether an alert can be in a game. Some are about somebody who's hurt or in trouble, and the MBTA keeps those general: "police activity", "a medical emergency".
// So one's left out if it has any of those words, and if it gives a reason that isn't one of the railway's own, here.

const WORKED_ON = 'signal|switch|track|power|electrical|rail|tie|station|platform|elevator|escalator|staircase|stairwell|entrance|bridge|sewer|street|accessibility|safety';
/** The railway's own reasons, as the MBTA has put them in the recordings, or in its own list of causes. */
const KNOWN = {
	problem: '(?:signal|switch|track|power|mechanical|electrical|technical|door) (?:problem|issue)s?|disabled train|rail defect|speed restrictions?',
	work: `(?:(?:${WORKED_ON}) ){0,2}(?:maintenance|(?:re)?construction(?: work)?|repairs?|replacement|upgrades?|improvements?|renovations?|work)`,
	weather: '(?:severe|winter) weather|(?:heavy )?snow|(?:strong|high) winds|rough seas|slippery rails?|fallen (?:trees?|branch(?:es)?)'
};
const BEFORE = '(?:(?:an?|the|ongoing|scheduled|planned|overnight|weekend|emergency|earlier|major|minor|anticipated) )*';
/** Each kind of reason, as it goes in a pattern. Whatever's read out changes the whole of one, and nothing that isn't one. */
export const REASONS = Object.fromEntries(Object.entries(KNOWN).map(([kind, words]) => [kind, `${BEFORE}(?:${words})`])) as Record<keyof typeof KNOWN, string>;
const ANY = `(?:${Object.values(REASONS).join('|')})`;
/** A reason that isn't one or more of those, and then the end of the sentence or where and when it is. "Due to these" is about something it's said already. */
const UNKNOWN = new RegExp(`\\b(?:due to|because of|as a result of|caused by|(?<!the )following) (?!these |${ANY}(?:(?:,? and|,) ${ANY})*(?:[.,;)]|$| (?:at|between|near|on|in|from|until|through|this|today|tonight|starting|beginning)\\b))`, 'i');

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
	/unauthori[sz]ed|trespass|investigat|emergency(?! (?:track|signal|switch|power|rail|repairs?|maintenance|work))/
].map((r) => r.source).join('|'), 'i');

/** Whether there's nothing in an alert that could be about somebody. If we can't tell, there is. */
export const harmless = (...said: string[]): boolean => !said.map((t) => t.replace(/\s+/g, ' ')).some((t) => PEOPLE.test(t) || UNKNOWN.test(t));
