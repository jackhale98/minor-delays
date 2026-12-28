/** Where the trains are, in degrees. */
const [NORTH, EAST] = [42.36, -71.04], RADIANS = Math.PI / 180, DAY = 86_400_000;

/** How high the sun stands over Boston, in degrees. The usual short sum, right to well under a degree. */
export function sun(time: number): number {
	const days = time / DAY - 10957.5, sin = (a: number) => Math.sin(a * RADIANS), cos = (a: number) => Math.cos(a * RADIANS);
	const round = 357.529 + 0.98560028 * days, along = 280.459 + 0.98564736 * days + 1.915 * sin(round) + 0.02 * sin(2 * round), tilt = 23.439;
	const across = Math.atan2(cos(tilt) * sin(along), cos(along)) / RADIANS, up = Math.asin(sin(tilt) * sin(along)) / RADIANS;
	const turned = (18.697374558 + 24.06570982441908 * days) * 15 + EAST - across;
	return Math.asin(sin(NORTH) * sin(up) + cos(NORTH) * cos(up) * cos(turned)) / RADIANS;
}
/** What it's like outside: one of the hours in a line's windows.json. Dawn looks like dusk. */
export const sky = (time: number) => { const up = sun(time); return up > 6 ? 'day' : up > -6 ? 'dusk' : 'night'; };
